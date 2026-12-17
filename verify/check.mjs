const maxBytes = 40 * 1024 * 1024;
const filePath = /^attachments\/[^/\\]+$/u;
const validPath = path => typeof path === 'string' && filePath.test(path) && !/\/\.{1,2}$/.test(path);

async function hexDigest(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function verifyPacket(data, unzipSync) {
  if (data.byteLength > maxBytes) throw new Error('Choose an original handoff ZIP up to 40 MB.');
  const paths = new Set();
  const files = unzipSync(data, { filter(entry) {
    const path = entry.name;
    if (paths.has(path)) throw new Error('This ZIP contains duplicate file paths.');
    paths.add(path);
    if (entry.compression !== 0 || entry.size !== entry.originalSize ||
      (path !== 'manifest.json' && path !== 'index.html' && !validPath(path))) {
      throw new Error('Choose the original ZIP downloaded from Issue Handoff Pack.');
    }
    return true;
  } });
  if (!files['index.html'] || !files['manifest.json']) throw new Error('This ZIP is missing the overview or manifest.');
  const manifest = JSON.parse(new TextDecoder().decode(files['manifest.json']));
  if (manifest.version !== 1 || !Array.isArray(manifest.files)) throw new Error('This manifest version is unsupported.');
  const declared = new Set();
  const checks = [];
  for (const item of manifest.files) {
    if (!item || !validPath(item.path) || declared.has(item.path) || !Number.isSafeInteger(item.bytes) ||
      item.bytes < 0 || typeof item.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(item.sha256)) {
      throw new Error('The manifest contains an invalid attachment record.');
    }
    declared.add(item.path);
    const bytes = files[item.path];
    let reason = 'Matches';
    if (!bytes) reason = 'Missing from the ZIP';
    else if (bytes.length !== item.bytes) reason = 'Size differs from the manifest';
    else if (await hexDigest(bytes) !== item.sha256) reason = 'SHA-256 differs from the manifest';
    checks.push({ path: item.path, matches: reason === 'Matches', reason });
  }
  for (const path of paths) {
    if (validPath(path) && !declared.has(path)) checks.push({ path, matches: false, reason: 'Missing from the manifest' });
  }
  return checks;
}
