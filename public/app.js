const $ = (selector) => document.querySelector(selector);
const storageKey = 'pecel-projects-v1';
let selected = null;
let projects = [];
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (Array.isArray(saved)) projects = saved.filter(p => p && /^[a-z0-9](?:[a-z0-9-]{0,56}[a-z0-9])?$/.test(p.name));
} catch {}

function saveProjects() {
  try { localStorage.setItem(storageKey, JSON.stringify(projects)); }
  catch { $('#create-status').textContent += ' Daftar tidak dapat disimpan di browser.'; }
}

function showPage(page) {
  document.querySelectorAll('.page').forEach(el => { el.hidden = el.id !== page; });
  document.querySelectorAll('.nav').forEach(el => {
    el.classList.toggle('active', el.dataset.page === page);
    el.setAttribute('aria-current', el.dataset.page === page ? 'page' : 'false');
  });
  if (page === 'projects') renderProjects();
}

document.querySelectorAll('.nav').forEach(el => el.addEventListener('click', () => showPage(el.dataset.page)));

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
    link.textContent = 'Buka website ↗';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const manage = document.createElement('button');
    manage.type = 'button';
    manage.textContent = 'Kelola project';
    manage.addEventListener('click', () => {
      selected = project.name;
      $('#manage-title').textContent = 'Kelola: ' + selected;
      $('#update-form').reset();
      $('#update-status').textContent = '';
      $('#manage').hidden = false;
      $('#manage').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    card.append(title, link, manage);
    list.append(card);
  }
}

async function deploy(name, mode, file, demoKey, projectKey = '') {
  if (!file || file.size > 5 * 1024 * 1024) throw Error('ZIP maksimal 5 MB.');
  const response = await fetch('/api/deploy', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/zip',
      'X-Pecel-Key': demoKey,
      'X-Project-Name': name,
      'X-Deploy-Mode': mode,
      'X-Project-Key': projectKey
    },
    body: file
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'Deploy gagal.');
  return data;
}

$('#create-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button');
  const status = $('#create-status');
  button.disabled = true;
  status.textContent = 'Sedang deploy...';
  try {
    const name = $('#name').value.trim().toLowerCase();
    const data = await deploy(name, 'create', $('#zip').files[0], $('#key').value);
    if (!projects.some(p => p.name === name)) projects.push({ name });
    status.textContent = 'Berhasil: ' + data.url;
    saveProjects();
    form.reset();
    renderProjects();
    $('#saved-key').value = data.projectKey || '';
    $('#copy-status').textContent = '';
    $('#receipt').showModal();
  } catch (error) {
    status.textContent = error.message;
  } finally { button.disabled = false; }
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
$('#receipt').addEventListener('close', () => { $('#saved-key').value = ''; });

$('#update-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!selected) return;
  const form = event.currentTarget;
  const button = form.querySelector('button');
  const status = $('#update-status');
  button.disabled = true;
  status.textContent = 'Sedang update...';
  try {
    const data = await deploy(selected, 'update', $('#update-zip').files[0], $('#update-key').value, $('#project-key').value);
    status.textContent = 'Berhasil update: ' + data.url;
    form.reset();
  } catch (error) { status.textContent = error.message; }
  finally { button.disabled = false; }
});

showPage('dashboard');
