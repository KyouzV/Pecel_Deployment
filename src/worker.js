import { database } from './database.js';
import { unzipSync } from 'fflate';
import { blake3 } from '@noble/hashes/blake3';
import { bytesToHex } from '@noble/hashes/utils';
const MAX=5*1024*1024, TOTAL=10*1024*1024;
const mime={html:'text/html',css:'text/css',js:'text/javascript',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',svg:'image/svg+xml',webp:'image/webp',ico:'image/x-icon',woff:'font/woff',woff2:'font/woff2',txt:'text/plain',json:'application/json'};
const enc=new TextEncoder();
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
function fail(message,status=400){const e=new Error(message);e.status=status;throw e;}
function b64(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);}
async function sign(env,name){
 const k=await crypto.subtle.importKey('raw',enc.encode(env.PROJECT_SIGNING_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return bytesToHex(new Uint8Array(await crypto.subtle.sign('HMAC',k,enc.encode('pecel-project:'+name))));
}
async function equal(a,b){
 const p=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(a))),q=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(b)));
 let diff=0;for(let i=0;i<p.length;i++)diff|=p[i]^q[i];return diff===0;
}
async function cf(env,path,{method='GET',body,token,headers={}}={}){
 const h=new Headers(headers);h.set('Authorization','Bearer '+(token||env.CLOUDFLARE_API_TOKEN));
 const r=await fetch('https://api.cloudflare.com/client/v4'+path,{method,headers:h,body});
 const j=await r.json().catch(()=>null);
 if(!r.ok||!j?.success)fail('Cloudflare: '+(j?.errors?.[0]?.message||'permintaan gagal'),502);
 return j.result;
}
const json=x=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(x)});
function unpack(bytes){
 let total=0,count=0;const names=new Set();let files;
 try{files=unzipSync(bytes,{filter(f){
 const n=f.name;count++;if(count>200)fail('Maksimal 200 entri ZIP.');
 if(!n||n.startsWith('/')||n.includes('\\')||n.includes(':')||n.split('/').some(p=>p==='..'||p==='.')||/[\x00-\x1f]/.test(n))fail('Path ZIP tidak valid.');
 if(n.endsWith('/'))return false;
 if(names.has(n))fail('Nama file duplikat.');names.add(n);
 const ext=n.split('.').pop().toLowerCase();
 if(!n.includes('.')||!mime[ext])fail('Jenis file tidak didukung: '+n);
 if(f.originalSize>MAX||(total+=f.originalSize)>TOTAL)fail('ZIP terlalu besar setelah diekstrak.');
 return true;
 }});}catch(e){if(e.status)throw e;fail('ZIP rusak atau tidak didukung.');}
 if(!Object.hasOwn(files,'index.html'))fail('index.html harus berada di root ZIP.');
 return files;
}
// PECEL injects its browser SDK during deployment so website owners do not
// need to add a script tag or copy the SDK URL into their source files.
const PECEL_SDK_SCRIPT = 'https://apps.pecel.workers.dev/pecel.js';
function injectPecelSdk(files){
 const tag='<script src="'+PECEL_SDK_SCRIPT+'" defer data-pecel-sdk></script>';
 for(const [path,bytes] of Object.entries(files)){
  if(!/\\.html?$/i.test(path))continue;
  let source=new TextDecoder().decode(bytes);
  if(/<script\\b[^>]*(?:data-pecel-sdk|src\\s*=\\s*["'][^"']*\\/pecel\\.js(?:[?#][^"']*)?["'])/i.test(source))continue;
  if(/<\\/head\\s*>/i.test(source))source=source.replace(/<\\/head\\s*>/i,tag+'</head>');
  else if(/<body\\b/i.test(source))source=source.replace(/<body\\b/i,tag+'<body');
  else source=tag+source;
  files[path]=enc.encode(source);
 }
}
async function publish(env,name,files){
 const project='/accounts/'+encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID)+'/pages/projects/'+encodeURIComponent(name);
 const t=await cf(env,project+'/upload-token');const token=t?.jwt;
 if(!token)fail('Upload token tidak tersedia.',502);
 const manifest={},assets=new Map();
 for(const [path,bytes] of Object.entries(files)){
 const ext=path.split('.').pop().toLowerCase(),value=b64(bytes);
 const hash=bytesToHex(blake3(enc.encode(value+ext))).slice(0,32);
 manifest['/'+path]=hash;assets.set(hash,{key:hash,value,base64:true,metadata:{contentType:mime[ext]}});
 }
 const hashes=[...assets.keys()];
 const missing=await cf(env,'/pages/assets/check-missing',{...json({hashes}),token});
 if(!Array.isArray(missing))fail('Respons aset tidak valid.',502);
 for(let i=0;i<missing.length;i+=25){
 const batch=missing.slice(i,i+25).map(h=>assets.get(h));if(batch.some(x=>!x))fail('Hash aset tidak dikenal.',502);
 const result=await cf(env,'/pages/assets/upload',{...json(batch),token});
 if(result?.unsuccessful_keys?.length)fail('Sebagian aset gagal diunggah.',502);
 }
 await cf(env,'/pages/assets/upsert-hashes',{...json({hashes}),token});
 const form=new FormData();form.set('manifest',JSON.stringify(manifest));form.set('branch','main');
 const d=await cf(env,project+'/deployments',{method:'POST',body:form});
 if(!d.url)fail('URL deployment tidak tersedia dari Cloudflare.',502);
 return {url:'https://'+name+'.pages.dev',deploymentUrl:d.url,deploymentId:d.id};
}
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(request);
 if(url.pathname.startsWith('/api/database/'))return database(request,env,url,sign);
 if(url.pathname==='/api/health'&&request.method==='GET')return reply({ok:true});
 if(url.pathname==='/api/project'&&request.method==='DELETE'){
 try{
 if(!env.CLOUDFLARE_ACCOUNT_ID||!env.CLOUDFLARE_API_TOKEN||!env.PECEL_DEMO_KEY||!env.PROJECT_SIGNING_KEY)fail('Konfigurasi backend belum lengkap.',503);
 if(!await equal(request.headers.get('X-Pecel-Key')||'',env.PECEL_DEMO_KEY))fail('Kunci demo tidak valid.',403);
 const name=(request.headers.get('X-Project-Name')||'').trim().toLowerCase();
 if(!/^[a-z0-9](?:[a-z0-9-]{0,56}[a-z0-9])?$/.test(name))fail('Nama project tidak valid.');
 if(!await equal(request.headers.get('X-Project-Key')||'',await sign(env,name)))fail('Project Key tidak valid.',403);
 await cf(env,'/accounts/'+encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID)+'/pages/projects/'+encodeURIComponent(name)+'?force=true',{method:'DELETE'});
 if(env.DB){try{await env.DB.prepare('DELETE FROM project_databases WHERE project=?').bind(name).run();}catch{return reply({error:'Project terhapus, tetapi data D1 gagal dibersihkan. Hapus data project secara manual di D1.'},500);}}
 return reply({ok:true});
 }catch(e){return reply({error:e.status?e.message:'Penghapusan gagal.'},e.status||500);}
 }
 if(url.pathname!=='/api/deploy'||request.method!=='POST')return reply({error:'Tidak ditemukan.'},404);
 try{
 if(!env.CLOUDFLARE_ACCOUNT_ID||!env.CLOUDFLARE_API_TOKEN||!env.PECEL_DEMO_KEY||!env.PROJECT_SIGNING_KEY)fail('Konfigurasi backend belum lengkap.',503);
 if(!await equal(request.headers.get('X-Pecel-Key')||'',env.PECEL_DEMO_KEY))fail('Kunci demo tidak valid.',403);
 let name=(request.headers.get('X-Project-Name')||'').trim().toLowerCase();
 if(!/^[a-z0-9](?:[a-z0-9-]{0,47}[a-z0-9])?$/.test(name))fail('Nama project tidak valid.');
 const mode=request.headers.get('X-Deploy-Mode');
 if(!['create','update','files','remove'].includes(mode))fail('Mode tidak valid.');
 if(mode==='create'&&!name.endsWith('-pecel'))name=name+'-pecel';
 const key=await sign(env,name);
 if(mode!=='create'&&!await equal(request.headers.get('X-Project-Key')||'',key))fail('Project Key tidak valid.',403);
 if(Number(request.headers.get('Content-Length')||0)>MAX)fail('ZIP maksimal 5 MB.',413);
 const reader=request.body?.getReader();if(!reader)fail('Pilih ZIP.');
 const chunks=[];let size=0;
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX){await reader.cancel();fail('ZIP maksimal 5 MB.',413);}chunks.push(value);}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
 const files=unpack(bytes);
 if(mode==='files')return reply({files:Object.keys(files)});
 if(mode==='remove'){
 let paths;try{paths=JSON.parse(decodeURIComponent(request.headers.get('X-Remove-Paths')||''));}catch{fail('Daftar file tidak valid.');}
 if(!Array.isArray(paths)||!paths.length||paths.some(p=>typeof p!=='string'||p==='index.html'||!Object.hasOwn(files,p)))fail('File tidak valid; index.html wajib ada.');
 for(const p of paths)delete files[p];
 }
 if(mode==='create'){
 const p='/accounts/'+encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID)+'/pages/projects';
 await cf(env,p,json({name,production_branch:'main'}));
 }
 injectPecelSdk(files);\n const result=await publish(env,name,files);return reply({...result,name,projectKey:key});
 }catch(e){return reply({error:e.status?e.message:'Deploy gagal. Periksa konfigurasi Cloudflare.'},e.status||500);}
}};
