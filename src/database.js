// Shared JSON document per project. Public reads, authenticated-by-key writes.
const enc = new TextEncoder();
const response = (data,status=200) => Response.json(data,{status,headers:{
 'Cache-Control':'no-store',
 'Access-Control-Allow-Origin':'*',
 'Access-Control-Allow-Methods':'GET, PUT, OPTIONS',
 'Access-Control-Allow-Headers':'Content-Type, Authorization, X-Pecel-Key'
}});
async function publicKey(env,name){
 const key=await crypto.subtle.importKey('raw',enc.encode(env.PROJECT_SIGNING_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('pecel-public-write:'+name)));
 return 'pk_'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}
async function adminKey(env,name){
 const key=await crypto.subtle.importKey('raw',enc.encode(env.PROJECT_SIGNING_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('pecel-database:'+name)));
 return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}
async function matches(a,b){
 const [x,y]=await Promise.all([a,b].map(s=>crypto.subtle.digest('SHA-256',enc.encode(s))));
 const p=new Uint8Array(x),q=new Uint8Array(y);let d=0;for(let i=0;i<p.length;i++)d|=p[i]^q[i];return d===0;
}
export async function database(request,env,url,sign){
 const match=url.pathname.match(/^\/api\/database\/([a-z0-9-]+)(?:\/(data|config))?$/);
 if(!match)return response({error:'Endpoint tidak ditemukan.'},404);
 const name=match[1],endpoint=match[2]||'manage';
 if(name.length>58||!(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(name)))return response({error:'Nama tidak valid.'},400);
 if(request.method==='OPTIONS')return response({});
 if(!env.DB)return response({error:'D1 belum dikonfigurasi.'},503);
 if(!env.PROJECT_SIGNING_KEY)return response({error:'Konfigurasi belum lengkap.'},503);
 try{
  if(endpoint==='config'){
   if(request.method!=='GET')return response({error:'Method tidak valid.'},405);
   const row=await env.DB.prepare('SELECT version FROM project_databases WHERE project=?').bind(name).first();
   if(!row)return response({error:'Database belum aktif.'},404);
   // Public configuration contains only the public write key, never the admin key.
   return response({url:url.origin+'/api/database/'+name+'/data',apiKey:await publicKey(env,name)});
  }
  if(endpoint==='manage'){
   if(!['POST','GET'].includes(request.method))return response({error:'Method tidak valid.'},405);
   const origin=request.headers.get('Origin');
   if(origin&&origin!==url.origin)return Response.json({error:'Origin tidak valid.'},{status:403});
   if(!env.PECEL_DEMO_KEY||!await matches(request.headers.get('X-Pecel-Key')||'',env.PECEL_DEMO_KEY)||!await matches(request.headers.get('X-Project-Key')||'',await sign(env,name)))return Response.json({error:'Key tidak valid.'},{status:403});
   if(request.method==='POST'){
    await env.DB.prepare("INSERT INTO project_databases (project, data, version) VALUES (?, '{}', 0) ON CONFLICT(project) DO NOTHING").bind(name).run();
   }
   const row=await env.DB.prepare('SELECT version FROM project_databases WHERE project=?').bind(name).first();
   if(!row)return Response.json({error:'Database belum aktif.'},{status:404});
   return Response.json({url:url.origin+'/api/database/'+name+'/data',apiKey:await publicKey(env,name),adminKey:await adminKey(env,name),version:row.version},{headers:{'Cache-Control':'no-store'}});
  }
  const row=await env.DB.prepare('SELECT data, version FROM project_databases WHERE project=?').bind(name).first();
  if(!row)return response({error:'Database belum aktif.'},404);
  if(request.method==='GET')return response({data:JSON.parse(row.data),version:row.version});
  if(request.method!=='PUT')return response({error:'Method tidak valid.'},405);
  const authorization=request.headers.get('Authorization')||'';
  const isAdmin=await matches(authorization,'Bearer '+await adminKey(env,name));
  const isPublicWriter=await matches(request.headers.get('X-Pecel-Key')||'',await publicKey(env,name));
  if(!isAdmin&&!isPublicWriter)return response({error:'API key tidak valid.'},403);
  if(Number(request.headers.get('Content-Length')||0)>65536)return response({error:'Data maksimal 64 KiB.'},413);
  const reader=request.body?.getReader();if(!reader)return response({error:'Body kosong.'},400);
  let size=0,parts=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>65536){await reader.cancel();return response({error:'Data maksimal 64 KiB.'},413);}parts.push(value);}
  const bytes=new Uint8Array(size);let pos=0;for(const p of parts){bytes.set(p,pos);pos+=p.length;}
  let body;try{body=JSON.parse(new TextDecoder().decode(bytes));}catch{return response({error:'JSON tidak valid.'},400);}
  if(!body||!body.data||typeof body.data!=='object'||Array.isArray(body.data)||!Number.isSafeInteger(body.version)||body.version<0)return response({error:'Kirim data object dan version.'},400);
  const result=await env.DB.prepare('UPDATE project_databases SET data=?, version=version+1 WHERE project=? AND version=?').bind(JSON.stringify(body.data),name,body.version).run();
  if(!result.meta.changes)return response({error:'Data berubah. Ambil data terbaru sebelum menyimpan.',version:row.version},409);
  return response({ok:true,version:body.version+1});
 }catch{return response({error:'Database gagal. Periksa binding DB dan migrasi.'},503);}
}
