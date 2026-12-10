// drive-ui.js: Google Drive: janela de diálogo, mensagens e ações (enviar, baixar, trocar conta).

function setDriveMsg(msg, isError) {
  driveMsg.textContent = msg;
  driveMsg.classList.toggle('error', !!isError);
  driveMsg.hidden = !msg;
}

function fmtDriveDate(iso) {
  const d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function showDriveConnected() {
  driveConnect.hidden = true;
  driveConnected.hidden = false;
  const who = $('driveWho');
  who.textContent = '';
  const led = document.createElement('i');
  led.className = 'led on';
  const text = document.createElement('span');
  const until = driveTokenExp
    ? 'expira às ' + new Date(driveTokenExp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : 'validade desconhecida';
  text.textContent = driveEmail ? driveEmail + ' · ' + until : 'Conectado · ' + until;
  who.append(led, text);
}

function showDriveConnect() {
  driveConnected.hidden = true;
  driveConnect.hidden = false;
  $('driveInfo').textContent = '';
}

async function refreshDriveInfo() {
  const info = $('driveInfo');
  info.textContent = 'Procurando uma cópia de "' + saveFileName() + '" no Drive…';
  try {
    const folderId = await ensureDriveFolder();
    const file = await findDriveFile(folderId, saveFileName());
    info.textContent = file
      ? 'Última cópia no Drive: ' + fmtDriveDate(file.modifiedTime) + ' · ' + Math.max(1, Math.round(file.size / 1024)) + ' KB.'
      : 'Ainda não há cópia deste jogo no Drive.';
  } catch (err) {
    info.textContent = 'Não consegui ler a pasta "' + DRIVE_FOLDER + '" no Drive.';
    throw err;
  }
}

function driveErrorMessage(err) {
  const m = String((err && err.message) || err || '');
  if (m === 'gis') return 'Não consegui carregar o login do Google. Verifique sua internet.';
  if (m === 'popup_closed_by_user' || m === 'access_denied') return 'Login com o Google cancelado ou bloqueado.';
  if (m === 'token-invalid') return 'Este token não é válido (ou já expirou). Gere um novo e tente de novo.';
  if (m === 'token-scope') return 'Este token não dá acesso ao Drive. Gere um com o escopo ' + DRIVE_SCOPE + '.';
  if (m === 'drive-login') return 'A conexão com o Google expirou. Entre de novo.';
  if (m === 'drive-403') return 'Sem permissão no Drive. Ative a Google Drive API no projeto do Client ID.';
  if (/^drive-/.test(m)) return 'O Google Drive recusou a operação (' + m.slice(6) + ').';
  return 'Erro ao falar com o Google Drive. Veja o console (F12).';
}

async function acceptDriveToken(token, expiresIn, email) {
  driveToken = token;
  driveTokenExp = Date.now() + Math.max(60, (expiresIn || 3300) - 60) * 1000;
  driveEmail = email || '';
  showDriveConnected();
  await refreshDriveInfo();
}

async function loginWithGoogle(clientId) {
  const res = await requestDriveToken(clientId);
  let info = { expiresIn: 0, email: '' };
  try {
    info = await tokenInfo(res.token);
  } catch (err) {
    // Token vindo do próprio Google: segue sem validar se a checagem falhar
  }
  await acceptDriveToken(res.token, res.expiresIn || info.expiresIn, info.email);
}

// Usa o token atual ou abre o login do Google para obter outro
async function ensureDrive() {
  if (driveTokenValid()) return;
  const clientId = savedClientId();
  if (!clientId) throw new Error('drive-login');
  await loginWithGoogle(clientId);
}

async function runDriveAction(btn, label, action) {
  btn.disabled = true;
  setDriveMsg(label + '…');
  try {
    await ensureDrive();
    const msg = await action();
    setDriveMsg(msg || '');
  } catch (err) {
    console.warn('Falha no Google Drive:', err);
    if (!driveToken) showDriveConnect();
    setDriveMsg(driveErrorMessage(err), true);
  } finally {
    btn.disabled = false;
  }
}

$('driveLogin').addEventListener('click', async () => {
  const clientId = driveClientId.value.trim();
  if (!clientId) {
    setDriveMsg('Informe o Client ID (termina em .apps.googleusercontent.com) ou cole um token abaixo.', true);
    driveClientId.focus();
    return;
  }
  storageSet(STORAGE.clientId, clientId);
  const btn = $('driveLogin');
  btn.disabled = true;
  setDriveMsg('Abrindo o login do Google…');
  try {
    await loginWithGoogle(clientId);
    setDriveMsg('Conectado ao Google Drive.');
  } catch (err) {
    console.warn('Falha no login do Google:', err);
    setDriveMsg(driveErrorMessage(err), true);
  } finally {
    btn.disabled = false;
  }
});

$('driveClientIdForm').addEventListener('submit', (e) => {
  e.preventDefault();
  $('driveLogin').click();
});

$('driveTokenForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const token = $('driveToken').value.trim();
  const btn = e.target.querySelector('button[type="submit"]');
  btn.disabled = true;
  setDriveMsg('Verificando o token…');
  try {
    const info = await tokenInfo(token);
    await acceptDriveToken(token, info.expiresIn, info.email);
    $('driveToken').value = '';
    setDriveMsg('Token aceito. Já conectado ao Drive.');
  } catch (err) {
    console.warn('Falha ao usar o token:', err);
    setDriveMsg(driveErrorMessage(err), true);
  } finally {
    btn.disabled = false;
  }
});

$('driveUpload').addEventListener('click', () =>
  runDriveAction($('driveUpload'), 'Enviando o save', async () => {
    const data = await getSaveData();
    if (!data) return null;
    const folderId = await ensureDriveFolder();
    await uploadSaveToDrive(folderId, saveFileName(), data);
    await refreshDriveInfo();
    return 'Save enviado ao Drive (pasta "' + DRIVE_FOLDER + '").';
  })
);

$('driveDownload').addEventListener('click', () =>
  runDriveAction($('driveDownload'), 'Baixando do Drive', async () => {
    const folderId = await ensureDriveFolder();
    const file = await findDriveFile(folderId, saveFileName());
    if (!file) return 'Não há save deste jogo no Drive para baixar.';
    const r = await fetch(DRIVE_FILES + '/' + file.id + '?alt=media', {
      headers: { Authorization: 'Bearer ' + driveToken },
    });
    if (!r.ok) throw new Error('drive-' + r.status);
    const bytes = new Uint8Array(await r.arrayBuffer());
    return (await importSave(bytes, 'a cópia do Drive')) ? 'Save do Drive importado.' : null;
  })
);

$('driveDisconnect').addEventListener('click', () => {
  if (driveToken) {
    fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(driveToken), { method: 'POST' }).catch(() => {});
  }
  driveToken = null;
  driveTokenExp = 0;
  showDriveConnect();
  setDriveMsg('Desconectado. Entre com outra conta ou cole outro token.');
});

saveDriveBtn.addEventListener('click', () => {
  if (!driveTokenValid()) showDriveConnect();
  setDriveMsg('');
  driveDialog.showModal();
});

driveDialog.addEventListener('close', () => {
  if (driveTokenValid()) {
    setSaveStatus('Drive conectado' + (driveEmail ? ' (' + driveEmail + ')' : '') + '.');
  }
});

$('driveClose').addEventListener('click', () => driveDialog.close());
driveDialog.addEventListener('click', (e) => {
  if (e.target === driveDialog) driveDialog.close(); // clique fora da caixa
});
