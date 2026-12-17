import { verifyPacket } from './check.mjs';

const input = document.getElementById('zip');
const sample = document.getElementById('sample');
const status = document.getElementById('status');
const results = document.getElementById('results');

async function run(load) {
  input.disabled = true;
  sample.disabled = true;
  results.replaceChildren();
  status.textContent = 'Checking the archive…';
  try {
    const data = await load();
    const checked = await verifyPacket(new Uint8Array(data), globalThis.fflate.unzipSync);
    const failures = checked.filter(item => !item.matches).length;
    status.textContent = failures ? `${failures} ${failures === 1 ? 'file needs' : 'files need'} attention.` :
      checked.length === 1 ? 'The attachment matches the manifest.' :
      checked.length ? `All ${checked.length} attachments match the manifest.` : 'This handoff contains no attachments to verify.';
    results.replaceChildren(...checked.map(item => {
      const li = document.createElement('li');
      li.textContent = `${item.reason} — ${item.path}`;
      return li;
    }));
  } catch (error) {
    status.textContent = error instanceof SyntaxError ? 'The manifest is not valid JSON.' : error.message;
  } finally {
    input.disabled = false;
    sample.disabled = false;
  }
}

input.addEventListener('change', () => {
  const file = input.files[0];
  if (!file) return;
  run(() => {
    if (file.size > 40 * 1024 * 1024) throw new Error('Choose an original handoff ZIP up to 40 MB.');
    return file.arrayBuffer();
  });
});
sample.addEventListener('click', () => run(async () => {
  const response = await fetch('../sample-handoff.zip');
  if (!response.ok) throw new Error('The sample is unavailable. Try again shortly.');
  return response.arrayBuffer();
}));
