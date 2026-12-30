const $ = (selector) => document.querySelector(selector);
const form = $('#deploy');
const mode = $('#mode');
const statusEl = $('#status');
const result = $('#result');
const receipt = $('#receipt');
const button = form.querySelector('button');

function toggle() {
  const update = mode.value === 'update';
  $('#key-row').hidden = !update;
  $('#project-key').required = update;
  button.textContent = update ? 'Update website' : 'Deploy website';
}

mode.addEventListener('change', toggle);
toggle();

$('#copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('#saved-key').value);
    statusEl.textContent = 'Project Key disalin.';
  } catch {
    statusEl.textContent = 'Pilih dan salin key secara manual.';
  }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  button.disabled = true;
  result.hidden = true;
  receipt.hidden = true;
  statusEl.textContent = 'Sedang deploy...';

  try {
    const file = $('#zip').files[0];
    if (!file || file.size > 5 * 1024 * 1024) {
      throw Error('ZIP maksimal 5 MB.');
    }

    const name = $('#name').value.trim().toLowerCase();
    const response = await fetch('/api/deploy', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/zip',
        'X-Pecel-Key': $('#key').value,
        'X-Project-Name': name,
        'X-Deploy-Mode': mode.value,
        'X-Project-Key': $('#project-key').value
      },
      body: file
    });

    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'Deploy gagal.');

    statusEl.textContent = 'Berhasil: ' + data.url;
    result.href = data.url;
    result.hidden = false;
    $('#saved-key').value = data.projectKey;
    receipt.hidden = false;
  } catch (error) {
    statusEl.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
