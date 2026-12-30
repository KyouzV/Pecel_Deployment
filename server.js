const express = require('express');
const multer = require('multer');
const AdmZip = require('adm-zip');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const app = express();
app.use(express.static(path.join(__dirname, 'public')));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1, fieldSize: 100 } });
const allowed = new Set(['.html','.css','.js','.png','.jpg','.jpeg','.gif','.svg','.webp','.ico','.woff','.woff2','.txt','.json']);
let busy = false;
app.post('/api/deploy', upload.single('website'), async (req,res) => {
  // Demo only: require a shared key so strangers cannot publish to your account.
  const key = process.env.PECEL_DEMO_KEY;
  if (!key || req.get('X-Pecel-Key') !== key) return res.status(403).json({error:'Kunci demo tidak valid.'});
  if (!process.env.CLOUDFLARE_API_TOKEN || !process.env.CLOUDFLARE_ACCOUNT_ID) return res.status(503).json({error:'Konfigurasi Cloudflare belum tersedia.'});
  if (busy) return res.status(429).json({error:'Deployment lain sedang berjalan.'});
  const name = String(req.body.name || '').trim().toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{0,56}[a-z0-9])?$/.test(name)) return res.status(400).json({error:'Nama project harus 1–58 karakter: huruf kecil, angka, tanda hubung.'});
  if (!req.file) return res.status(400).json({error:'Pilih ZIP website.'});
  busy = true;
  let dir;
  try {
    const zip = new AdmZip(req.file.buffer);
    const entries = zip.getEntries();
    if (entries.length > 200) throw new Error('Maksimal 200 entri ZIP.');
    let total = 0;
    const checked = [];
    for (const entry of entries) {
      const n = entry.entryName;
      if (!n || n.includes('\\') || n.startsWith('/') || n.split('/').some(p => p === '..' || p === '.' || p.includes(':'))) throw new Error('Path ZIP tidak valid.');
      if (entry.isDirectory) continue;
      if (((entry.header.attr >>> 16) & 0xF000) === 0xA000) throw new Error('Symlink tidak diizinkan.');
      if (!allowed.has(path.extname(n).toLowerCase())) throw new Error('Jenis file tidak didukung: ' + n);
      if (entry.header.size > 5 * 1024 * 1024 || (total += entry.header.size) > 10 * 1024 * 1024) throw new Error('ZIP terlalu besar setelah diekstrak.');
      checked.push(entry);
    }
    if (!checked.some(e => e.entryName === 'index.html')) throw new Error('index.html harus berada di root ZIP.');
    dir = await fs.mkdtemp(path.join(os.tmpdir(),'pecel-'));
    for (const entry of checked) {
      const target = path.join(dir, entry.entryName);
      await fs.mkdir(path.dirname(target), {recursive:true});
      await fs.writeFile(target, entry.getData());
    }
    // Project must already exist in Cloudflare Pages (Direct Upload).
    const bin = path.join(__dirname,'node_modules','wrangler','bin','wrangler.js');
    const output = await new Promise((resolve,reject) => {
      const child = spawn(process.execPath,[bin,'pages','deploy',dir,'--project-name',name,'--branch','main'],{env:{...process.env,CI:'true'},stdio:['ignore','pipe','pipe']});
      let out = '';
      const collect = b => { if (out.length < 100000) out += b.toString(); };
      child.stdout.on('data',collect); child.stderr.on('data',collect);
      const timer = setTimeout(()=>child.kill('SIGTERM'),180000);
      child.on('error',e=>{clearTimeout(timer);reject(e);});
      child.on('close',code=>{clearTimeout(timer); code === 0 ? resolve(out) : reject(new Error('Cloudflare gagal deploy. Periksa project dan konfigurasi token.'));});
    });
    const match = output.match(/https:\/\/[a-z0-9.-]+\.pages\.dev/i);
    if (!match) throw new Error('Deploy selesai tetapi URL tidak ditemukan. Periksa dashboard Cloudflare.');
    res.json({url:match[0]});
  } catch(e) { res.status(400).json({error:e.message || 'Deployment gagal.'}); }
  finally { if(dir) await fs.rm(dir,{recursive:true,force:true}).catch(()=>{}); busy=false; }
});
app.use((err,req,res,next)=>res.status(400).json({error:err.code === 'LIMIT_FILE_SIZE' ? 'ZIP maksimal 5 MB.' : 'Upload gagal.'}));
app.listen(process.env.PORT || 3000,'0.0.0.0',()=>console.log('Pecel running'));
