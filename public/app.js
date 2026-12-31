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
    const manage = document.createElement('button');
    manage.type = 'button';
    manage.className = 'secondary';
    manage.textContent = 'Kelola project';
    manage.addEventListener('click', () => {
      selected = project.name;
      $('#manage-title').textContent = 'Kelola: ' + selected;
      $('#update-form').reset();
      $('#update-status').textContent = '';
      $('#manage').showModal();
    });
    card.append(title,link,manage);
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
    const name = $('#name').value.trim().toLowerCase();
    const data = await deploy(name,'create',$('#zip').files[0],$('#key').value);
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
