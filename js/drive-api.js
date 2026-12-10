// drive-api.js: Google Drive: login (GIS), validação do token e chamadas à API do Drive.

const driveTokenValid = () => !!driveToken && Date.now() < driveTokenExp;
const driveQuote = (t) => t.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

function savedClientId() {
  return GOOGLE_CLIENT_ID || (storageGet(STORAGE.clientId) || '').trim();
}

function loadGIS() {
  if (gisPromise) return gisPromise;
  gisPromise = new Promise((resolve, reject) => {
    if (window.google && google.accounts && google.accounts.oauth2) return resolve();
    const sc = document.createElement('script');
    sc.src = 'https://accounts.google.com/gsi/client';
    sc.onload = () => resolve();
    sc.onerror = () => { gisPromise = null; reject(new Error('gis')); };
    document.head.appendChild(sc);
  });
  return gisPromise;
}

function requestDriveToken(clientId) {
  return loadGIS().then(() => new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if (resp.error) return reject(new Error(resp.error));
        resolve({ token: resp.access_token, expiresIn: Number(resp.expires_in) || 0 });
      },
      error_callback: (err) => reject(new Error((err && err.type) || 'popup')),
    });
    client.requestAccessToken();
  }));
}

// Confere se o token é válido e tem o escopo do Drive; devolve e-mail e validade
async function tokenInfo(token) {
  let info = null;
  try {
    const r = await fetch('https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=' + encodeURIComponent(token));
    if (!r.ok) throw new Error('token-invalid');
    info = await r.json();
  } catch (err) {
    if (err.message === 'token-invalid') throw err;
  }
  if (!info) return { expiresIn: 0, email: '' };
  const scopes = String(info.scope || '').split(' ');
  if (!scopes.includes(DRIVE_SCOPE)) throw new Error('token-scope');
  return { expiresIn: Number(info.expires_in) || 0, email: info.email || '' };
}

async function driveApi(url, opts) {
  const r = await fetch(url, {
    ...opts,
    headers: { Authorization: 'Bearer ' + driveToken, ...((opts && opts.headers) || {}) },
  });
  if (!r.ok) {
    if (r.status === 401) driveToken = null;
    throw new Error('drive-' + r.status);
  }
  return r.json();
}

async function ensureDriveFolder() {
  const q = "mimeType='application/vnd.google-apps.folder' and name='" + driveQuote(DRIVE_FOLDER) + "' and trashed=false";
  const found = await driveApi(DRIVE_FILES + '?fields=files(id)&q=' + encodeURIComponent(q));
  if (found.files.length) return found.files[0].id;
  const created = await driveApi(DRIVE_FILES + '?fields=id', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: DRIVE_FOLDER, mimeType: 'application/vnd.google-apps.folder' }),
  });
  return created.id;
}

async function findDriveFile(folderId, name) {
  const q = "name='" + driveQuote(name) + "' and '" + folderId + "' in parents and trashed=false";
  const res = await driveApi(DRIVE_FILES + '?fields=files(id,modifiedTime,size)&q=' + encodeURIComponent(q));
  return res.files[0] || null;
}

async function uploadSaveToDrive(folderId, name, data) {
  const existing = await findDriveFile(folderId, name);
  if (existing) {
    return driveApi('https://www.googleapis.com/upload/drive/v3/files/' + existing.id + '?uploadType=media&fields=id', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: new Blob([data]),
    });
  }
  const boundary = 'gba' + Date.now();
  const meta = JSON.stringify({ name, parents: [folderId] });
  const body = new Blob([
    '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + meta + '\r\n',
    '--' + boundary + '\r\nContent-Type: application/octet-stream\r\n\r\n',
    data,
    '\r\n--' + boundary + '--',
  ]);
  return driveApi('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'POST',
    headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
    body,
  });
}
