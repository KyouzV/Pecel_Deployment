const $ = selector => document.querySelector(selector);
const storageKey = 'pecel-projects-v1';
const activityKey = 'pecel-activity-v1';
const validName = name => typeof name === 'string' && /^[a-z0-9](?:[a-z0-9-]{0,56}[a-z0-9])?$/.test(name);
let selected = null;
let projects = [];
let activity = [];
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (Array.isArray(saved)) projects = saved.filter(p => p && validName(p.name));
} catch {}
try {
  const saved = JSON.parse(localStorage.getItem(activityKey) || '[]');
  if (Array.isArray(saved)) activity = saved.filter(a => a && validName(a.name) && ['create','update'].includes(a.mode) && Number.isFinite(a.time) && Math.abs(a.time) < 8640000000000000).slice(0,50);
} catch {}
function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(projects));
    localStorage.setItem(activityKey, JSON.stringify(activity));
    return true;
  } catch { return false; }
}
function showPage(page) {
  if (!['dashboard','projects'].includes(page)) page = 'dashboard';
  document.querySelectorAll('.page').forEach(el => { el.hidden = el.id !== page; });
  document.querySelectorAll('.nav').forEach(el => {
    el.classList.toggle('active', el.dataset.page === page);
    if (el.dataset.page === page) el.setAttribute('aria-current','page');
    else el.removeAttribute('aria-current');
  });
  if (page === 'projects') renderProjects();
  else renderDashboard();
}
document.querySelectorAll('.nav').forEach(el => el.addEventListener('click', () => {
  location.hash = el.dataset.page;
  showPage(el.dataset.page);
}));
window.addEventListener('hashchange', () => showPage(location.hash.slice(1)));
document.querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', () => {
  $('#' + el.dataset.close).close();
}));
$('#open-create').addEventListener('click', () => {
  $('#create-form').reset();
  $('#create-status').textContent = '';
  $('#create-dialog').showModal();
});
function renderDashboard() {
  $('#stat-projects').textContent = projects.length;
  $('#stat-deploys').textContent = activity.length;
  const list = $('#activity-list');
  list.replaceChildren();
  if (!activity.length) {
    const empty = document.createElement('p');
    empty.textContent = 'Belum ada aktivitas deployment yang tercatat.';
    list.append(empty);
    return;
  }
  for (const item of activity.slice(0,5)) {
    const row = document.createElement('div');
    row.className = 'activity-row';
    const name = document.createElement('span');
    name.textContent = item.name + ' · ' + (item.mode === 'create' ? 'Project created' : 'Website updated');
    const time = document.createElement('time');
    const date = new Date(item.time);
    time.dateTime = date.toISOString();
    time.textContent = date.toLocaleString('id-ID', {dateStyle:'medium',timeStyle:'short'});
    row.append(name,time);
    list.append(row);
  }
}
async function checkHealth() {
  try {
    const response = await fetch('/api/health', {cache:'no-store'});
    const data = await response.json();
    if (!response.ok || !data.ok) throw Error('Unavailable');
    $('#api-status').textContent = 'Online';
  } catch { $('#api-status').textContent = 'Unavailable'; }
}
function renderProjects() {
  const list = $('#project-list');
  list.replaceChildren();
  $('#empty').hidden = projects.length > 0;
  for (const project of projects) {
    const card = document.createElement('article');
    card.className = 'project-card';
    const title = document.createElement('h3');
    title.textContent = project.name;
    const link = document.createElement('a');
    link.href = 'https://' + project.name + '.pages.dev';
    link.textContent = project.name + '.pages.dev ↗';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const gear = document.createElement('button');
    gear.type='button'; gear.className='gear'; gear.setAttribute('aria-label','Menu project '+project.name); gear.setAttribute('aria-expanded','false'); gear.textContent='⚙';
    const menu=document.createElement('div'); menu.className='project-menu'; menu.hidden=true;
    const add=(label,cls,action)=>{const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=label;b.addEventListener('click',()=>{menu.hidden=true;gear.setAttribute('aria-expanded','false');action();});menu.append(b);};
    add('Update website','',()=>{selected=project.name;$('#manage-title').textContent='Kelola: '+selected;$('#update-form').reset();$('#update-status').textContent='';$('#manage').showModal();});
    add('Database / API','',()=>{selected=project.name;$('#database-title').textContent='Database: '+selected;$('#database-form').reset();$('#db-result').hidden=true;$('#db-url').value='';$('#db-public').value='';$('#db-admin').value='';$('#db-status').textContent='';$('#database-dialog').showModal();});
    add('File Manager','',()=>{selected=project.name;$('#files-form').reset();$('#files-list').replaceChildren();$('#files-status').textContent='';$('#files-title').textContent='File Manager: '+selected;$('#files-dialog').showModal();});
    add('Delete project','menu-danger',()=>{selected=project.name;$('#delete-form').reset();$('#delete-status').textContent='';$('#delete-title').textContent='Delete: '+selected;$('#delete-dialog').showModal();});
    gear.addEventListener('click',()=>{const open=menu.hidden;document.querySelectorAll('.project-menu').forEach(m=>m.hidden=true);document.querySelectorAll('.gear').forEach(g=>g.setAttribute('aria-expanded','false'));menu.hidden=!open;gear.setAttribute('aria-expanded',String(open));});
    const top=document.createElement('div');top.className='card-top';top.append(title,gear);
    card.append(top,link,menu);
    list.append(card);
  }
}
function record(name,mode) {
  activity.unshift({name,mode,time:Date.now()});
  activity = activity.slice(0,50);
  const saved = save();
  renderDashboard();
  return saved;
}
async function deploy(name,mode,file,demoKey,projectKey='') {
  if (!file || file.size > 5 * 1024 * 1024) throw Error('ZIP maksimal 5 MB.');
  const response = await fetch('/api/deploy', {
    method:'POST',
    headers:{'Content-Type':'application/zip','X-Pecel-Key':demoKey,'X-Project-Name':name,'X-Deploy-Mode':mode,'X-Project-Key':projectKey},
    body:file
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'Deploy gagal.');
  return data;
}
$('#create-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('[type=submit]');
  const status = $('#create-status');
  button.disabled = true;
  status.textContent = 'Sedang deploy...';
  try {
    const requested = $('#name').value.trim().toLowerCase();
    const data = await deploy(requested,'create',$('#zip').files[0],$('#key').value);
    const name = data.name;
    if (!projects.some(p => p.name === name)) projects.push({name});
    const saved = record(name,'create');
    form.reset();
    renderProjects();
    $('#create-dialog').close();
    location.hash = 'projects';
    showPage('projects');
    $('#saved-key').value = data.projectKey || '';
    $('#copy-status').textContent = saved ? '' : 'Daftar project gagal disimpan di browser. Simpan URL dan key secara manual.';
    $('#receipt').showModal();
  } catch (error) { status.textContent = error.message; }
  finally { button.disabled = false; }
});
$('#copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('#saved-key').value);
    $('#copy-status').textContent = 'Key disalin.';
  } catch {
    $('#saved-key').select();
    $('#copy-status').textContent = 'Salin key secara manual.';
  }
});
$('#close-receipt').addEventListener('click', () => $('#receipt').close());
$('#receipt').addEventListener('close', () => { $('#saved-key').value = ''; $('#copy-status').textContent = ''; });
$('#update-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!selected) return;
  const name = selected;
  const form = event.currentTarget;
  const button = form.querySelector('[type=submit]');
  const status = $('#update-status');
  button.disabled = true;
  status.textContent = 'Sedang update...';
  try {
    const data = await deploy(name,'update',$('#update-zip').files[0],$('#update-key').value,$('#project-key').value);
    const saved = record(name,'update');
    status.textContent = 'Berhasil update: ' + data.url + (saved ? '' : ' (aktivitas gagal disimpan di browser)');
    form.reset();
  } catch (error) { status.textContent = error.message; }
  finally { button.disabled = false; }
});
$('#manage').addEventListener('close', () => { $('#update-form').reset(); selected = null; });
showPage(location.hash.slice(1));
checkHealth();

$('#delete-form').addEventListener('submit',async event=>{
 event.preventDefault(); const name=selected; if(!name)return;
 const button=event.currentTarget.querySelector('[type=submit]'); const status=$('#delete-status');
 if($('#delete-confirm').value.trim()!==name){status.textContent='Nama konfirmasi tidak cocok.';return;}
 button.disabled=true; status.textContent='Menghapus project...';
 try{
 const r=await fetch('/api/project',{method:'DELETE',headers:{'X-Project-Name':name,'X-Project-Key':$('#delete-project-key').value,'X-Pecel-Key':$('#delete-demo-key').value}});
 const data=await r.json(); if(!r.ok)throw Error(data.error||'Gagal menghapus.');
 projects=projects.filter(p=>p.name!==name); save(); $('#delete-dialog').close(); renderProjects(); renderDashboard();
 }catch(e){status.textContent=e.message;}finally{button.disabled=false;}
});
$('#delete-dialog').addEventListener('close',()=>{$('#delete-form').reset();selected=null;});
let removed=[], fileNames=[], fileSession=null;
async function fileRequest(mode,paths=[]){
 if(!selected)throw Error('Project tidak dipilih.');
 const file=$('#files-zip').files[0]; if(!file||file.size>5*1024*1024)throw Error('ZIP maksimal 5 MB.');
 const r=await fetch('/api/deploy',{method:'POST',headers:{'Content-Type':'application/zip','X-Pecel-Key':$('#files-demo-key').value,'X-Project-Name':selected,'X-Deploy-Mode':mode,'X-Project-Key':$('#files-project-key').value,'X-Remove-Paths':encodeURIComponent(JSON.stringify(paths))},body:file});
 const data=await r.json(); if(!r.ok)throw Error(data.error||'Permintaan gagal.');return data;
}
function renderFiles(){
 const list=$('#files-list');list.replaceChildren();
 for(const path of fileNames.filter(p=>!removed.includes(p))){
 const row=document.createElement('div');row.className='file-row';
 const label=document.createElement('span');label.textContent=path;
 const button=document.createElement('button');button.type='button';button.className='danger';button.textContent='Hapus';button.disabled=path==='index.html';
 button.addEventListener('click',async()=>{
 if(!confirm('Hapus '+path+' dan deploy ulang website?'))return;
 const status=$('#files-status');const buttons=[...list.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);status.textContent='Deploy ulang...';
 try{const next=[...removed,path];await fileRequest('remove',next);removed=next;record(selected,'update');renderFiles();status.textContent='File dihapus dari deployment baru.';}
 catch(e){status.textContent=e.message;buttons.forEach(b=>b.disabled=false);renderFiles();}
 });row.append(label,button);list.append(row);
 }
}
$('#files-form').addEventListener('submit',async event=>{
 event.preventDefault();const button=event.currentTarget.querySelector('[type=submit]');const status=$('#files-status');button.disabled=true;status.textContent='Membaca ZIP...';
 try{const data=await fileRequest('files');fileNames=data.files;removed=[];fileSession=$('#files-zip').files[0];renderFiles();status.textContent='Daftar file dari ZIP yang diunggah.';}
 catch(e){status.textContent=e.message;}finally{button.disabled=false;}
});
$('#files-zip').addEventListener('change',()=>{fileNames=[];removed=[];fileSession=null;$('#files-list').replaceChildren();$('#files-status').textContent='';});
$('#files-dialog').addEventListener('close',()=>{$('#files-form').reset();$('#files-list').replaceChildren();$('#files-status').textContent='';removed=[];fileNames=[];fileSession=null;selected=null;});

document.addEventListener('click',e=>{if(!e.target.closest('.project-card')){document.querySelectorAll('.project-menu').forEach(m=>m.hidden=true);document.querySelectorAll('.gear').forEach(g=>g.setAttribute('aria-expanded','false'));}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){document.querySelectorAll('.project-menu').forEach(m=>m.hidden=true);document.querySelectorAll('.gear').forEach(g=>g.setAttribute('aria-expanded','false'));}});

$('#database-form').addEventListener('submit',async event=>{
 event.preventDefault();const name=selected;if(!name)return;
 const button=event.currentTarget.querySelector('[type=submit]');button.disabled=true;
 $('#db-result').hidden=true;$('#db-url').value='';$('#db-admin').value='';$('#db-status').textContent='Memproses...';
 try{
 const r=await fetch('/api/database/'+encodeURIComponent(name),{method:'POST',headers:{'X-Pecel-Key':$('#db-demo-key').value,'X-Project-Key':$('#db-project-key').value}});
 const data=await r.json();if(!r.ok)throw Error(data.error||'Gagal mengaktifkan database.');
 $('#db-url').value=data.url;$('#db-public').value=data.apiKey||'';$('#db-admin').value=data.adminKey;$('#db-result').hidden=false;$('#db-status').textContent='Database aktif. Public API Key dapat digunakan oleh SDK; Admin Key hanya untuk pengelola tepercaya.';
 }catch(e){$('#db-status').textContent=e.message;}finally{button.disabled=false;}
});
$('#database-dialog').addEventListener('close',()=>{$('#database-form').reset();$('#db-url').value='';$('#db-public').value='';$('#db-admin').value='';$('#db-result').hidden=true;$('#db-status').textContent='';selected=null;});
