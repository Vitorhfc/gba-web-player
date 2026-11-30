// GBA Player: interface para o EmulatorJS (núcleo mGBA).
// A ROM é lida localmente pelo navegador e não é enviada a nenhum servidor.

/* ========== Configuração ========== */

const EJS_CDN = 'https://cdn.emulatorjs.org/stable/data/';
const VALID_EXT = ['gba', 'zip', '7z'];

const SPEED_MIN = 1.1;
const SPEED_MAX = 20;
const SPEED_DEFAULT = 2;

const SAVE_MAX_BYTES = 131072; // 128 KB: maior save de GBA (flash)
const SAVE_DEFAULT_MSG = 'Salve dentro do jogo antes de exportar.';
const KEY_HINT = 'Clique em uma ação e aperte a nova tecla (Esc cancela).';

const STORAGE = {
  speed: 'gba.speed',
  keys: 'gba.keys',
  clientId: 'gba.drive.clientId',
};

// Deixe vazio para pedir o Client ID na tela do Drive (o valor digitado fica só no navegador)
const GOOGLE_CLIENT_ID = '';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file'; // só acessa arquivos criados por este site
const DRIVE_FOLDER = 'GBA Player Saves';
const DRIVE_FILES = 'https://www.googleapis.com/drive/v3/files';

/* ========== Utilitários ========== */

const $ = (id) => document.getElementById(id);
const getGM = () => window.EJS_emulator && window.EJS_emulator.gameManager;

function storageGet(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}

function storageSet(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { /* armazenamento indisponível */ }
}

function storageRemove(key) {
  try { localStorage.removeItem(key); } catch (e) { /* armazenamento indisponível */ }
}

/* ========== Definição das teclas ========== */

// idx = índice do botão no EmulatorJS (padrão libretro); pad = botão equivalente no gamepad
const KEY_ACTIONS = [
  { id: 'up',     label: 'Cima',     idx: 4,  def: 'up arrow',    pad: 'DPAD_UP' },
  { id: 'down',   label: 'Baixo',    idx: 5,  def: 'down arrow',  pad: 'DPAD_DOWN' },
  { id: 'left',   label: 'Esquerda', idx: 6,  def: 'left arrow',  pad: 'DPAD_LEFT' },
  { id: 'right',  label: 'Direita',  idx: 7,  def: 'right arrow', pad: 'DPAD_RIGHT' },
  { id: 'a',      label: 'A',        idx: 8,  def: 'x',           pad: 'BUTTON_1' },
  { id: 'b',      label: 'B',        idx: 0,  def: 'z',           pad: 'BUTTON_2' },
  { id: 'l',      label: 'L',        idx: 10, def: 'a',           pad: 'LEFT_TOP_SHOULDER' },
  { id: 'r',      label: 'R',        idx: 11, def: 's',           pad: 'RIGHT_TOP_SHOULDER' },
  { id: 'start',  label: 'Start',    idx: 3,  def: 'enter',       pad: 'START' },
  { id: 'select', label: 'Select',   idx: 2,  def: 'shift',       pad: 'SELECT' },
  // Ação do site (não é botão do GBA): liga/desliga a aceleração
  { id: 'ff',     label: 'Acelerar', def: 'q', custom: true },
];

const KEY_GROUPS = [
  ['Direcional', ['up', 'down', 'left', 'right']],
  ['Botões', ['a', 'b', 'l', 'r']],
  ['Sistema', ['start', 'select', 'ff']],
];

// keyCode -> nome da tecla no formato do EmulatorJS
const KEY_NAMES = (() => {
  const m = {
    8: 'backspace', 9: 'tab', 13: 'enter', 16: 'shift', 17: 'ctrl', 18: 'alt', 32: 'space',
    33: 'page up', 34: 'page down', 35: 'end', 36: 'home',
    37: 'left arrow', 38: 'up arrow', 39: 'right arrow', 40: 'down arrow',
    45: 'insert', 46: 'delete',
    186: 'semicolon', 187: 'equal sign', 188: 'comma', 189: 'dash', 190: 'period',
    191: 'forward slash', 192: 'grave accent', 219: 'open bracket', 220: 'back slash',
    221: 'close bracket', 222: 'single quote',
  };
  for (let c = 65; c <= 90; c++) m[c] = String.fromCharCode(c).toLowerCase();
  for (let c = 48; c <= 57; c++) m[c] = String.fromCharCode(c);
  for (let c = 96; c <= 105; c++) m[c] = 'numpad ' + (c - 96);
  return m;
})();

const KEYCODE_BY_NAME = Object.fromEntries(
  Object.entries(KEY_NAMES).map(([code, name]) => [name, Number(code)])
);

const KEY_PRETTY = {
  'up arrow': '↑', 'down arrow': '↓', 'left arrow': '←', 'right arrow': '→',
  enter: 'Enter', shift: 'Shift', space: 'Espaço', ctrl: 'Ctrl', alt: 'Alt',
};

const KBD_TEXT = {
  active: 'Teclado ativo',
  window: 'Teclado inativo · clique na janela',
  field: 'Teclado em um campo de texto',
};

function prettyKey(name) {
  return KEY_PRETTY[name] || (name.length === 1 ? name.toUpperCase() : name);
}

function defaultKeys() {
  return Object.fromEntries(KEY_ACTIONS.map((a) => [a.id, a.def]));
}

function loadKeys() {
  const map = defaultKeys();
  try {
    const saved = JSON.parse(storageGet(STORAGE.keys) || '{}');
    KEY_ACTIONS.forEach((a) => {
      if (typeof saved[a.id] === 'string' && KEYCODE_BY_NAME[saved[a.id]]) map[a.id] = saved[a.id];
    });
  } catch (e) { /* JSON inválido: usa o padrão */ }
  return map;
}

/* ========== Elementos e estado ========== */
// Tudo que é declarado aqui precisa existir antes de qualquer função rodar.

const game = $('game');
const dropzone = $('dropzone');
const romInput = $('romInput');

const speedToggle = $('speedToggle');
const speedSegBtns = [...document.querySelectorAll('#speedSeg .seg-btn')];
const speedCustomWrap = $('speedCustomWrap');
const speedCustom = $('speedCustom');
const speedStatus = $('speedStatus');

const saveImportBtn = $('saveImport');
const saveExportBtn = $('saveExport');
const saveFileInput = $('saveFile');
const saveDriveBtn = $('saveDrive');
const saveStatus = $('saveStatus');

const keyGrid = $('keyGrid');
const keyStatus = $('keyStatus');
const playToggle = $('playToggle');
const fsToggle = $('fsToggle');

const driveDialog = $('driveDialog');
const driveConnect = $('driveConnect');
const driveConnected = $('driveConnected');
const driveClientId = $('driveClientId');
const driveMsg = $('driveMsg');

let emuReady = false;

let speedActive = false;
let speedValue = SPEED_DEFAULT;
let ffTimer = null;

let saveStatusTimer = null;

let keyMap = loadKeys();
let gameKeyCodes = new Set();
let listening = null; // { id, btn } enquanto aguarda uma nova tecla

const heldKeys = new Set();
let busyTimer = null;

let exitTimer = null;

let driveToken = null; // só em memória, nunca é gravado
let driveTokenExp = 0;
let driveEmail = '';
let gisPromise = null;

/* ========== Carregamento da ROM ========== */

function showError(msg) {
  $('error').textContent = msg;
  $('error').hidden = false;
}

function setChip(text, on) {
  $('statusText').textContent = text;
  $('led').classList.toggle('on', !!on);
}

function startEmulator(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (!VALID_EXT.includes(ext)) {
    showError('Formato inválido. Use .gba, .zip ou .7z');
    return;
  }

  $('error').hidden = true;
  dropzone.hidden = true;
  $('stage').hidden = false;
  $('romName').textContent = file.name;
  document.body.classList.add('playing');
  setChip('Carregando…', false);

  // Configuração global lida pelo loader do EmulatorJS
  window.EJS_player = '#game';
  window.EJS_core = 'gba';
  window.EJS_gameUrl = URL.createObjectURL(file);
  window.EJS_gameName = file.name.replace(/\.[^.]+$/, '');
  window.EJS_pathtodata = EJS_CDN;
  window.EJS_startOnLoaded = true;
  window.EJS_color = '#c2371f';
  window.EJS_language = 'pt-BR';
  window.EJS_onGameStart = onGameStart;
  window.EJS_defaultControls = buildDefaultControls(keyMap);
  window.EJS_hideSettings = ['ff-ratio']; // a velocidade é controlada pelo painel do site

  const script = document.createElement('script');
  script.src = EJS_CDN + 'loader.js';
  script.onerror = () => {
    $('stage').hidden = true;
    dropzone.hidden = false;
    document.body.classList.remove('playing');
    setChip('Aguardando ROM', false);
    showError('Não consegui carregar o emulador. Verifique sua internet.');
  };
  document.body.appendChild(script);
}

function onGameStart() {
  emuReady = true;
  installEmuHooks(window.EJS_emulator);
  speedToggle.disabled = false;
  saveImportBtn.disabled = false;
  saveExportBtn.disabled = false;
  saveDriveBtn.disabled = false;
  syncPlayUI();
  applySpeed();
  refreshKbd();
}

dropzone.addEventListener('click', () => romInput.click());
dropzone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    romInput.click();
  }
});
romInput.addEventListener('change', () => {
  if (romInput.files[0]) startEmulator(romInput.files[0]);
});

['dragenter', 'dragover'].forEach((ev) =>
  dropzone.addEventListener(ev, (e) => {
    e.preventDefault();
    dropzone.classList.add('drag');
  })
);
['dragleave', 'drop'].forEach((ev) =>
  dropzone.addEventListener(ev, (e) => {
    e.preventDefault();
    dropzone.classList.remove('drag');
  })
);
dropzone.addEventListener('drop', (e) => {
  const file = e.dataTransfer.files[0];
  if (file) startEmulator(file);
});

// Recarregar a página é o jeito mais limpo de reiniciar o emulador
$('changeRom').addEventListener('click', () => location.reload());

/* ========== Velocidade ========== */

function clampSpeed(v) {
  const n = parseFloat(v);
  if (isNaN(n)) return SPEED_DEFAULT;
  return Math.min(SPEED_MAX, Math.max(SPEED_MIN, n));
}

function fmtSpeed(v) {
  return (Number.isInteger(v) ? v : v.toFixed(1)).toString().replace('.', ',') + 'x';
}

function applySpeed() {
  const gm = getGM();
  if (emuReady && gm) {
    // O núcleo só relê a proporção com a aceleração desligada: desliga, ajusta e religa
    clearTimeout(ffTimer);
    try {
      gm.toggleFastForward(0);
      if (speedActive) {
        gm.setFastForwardRatio(speedValue);
        ffTimer = setTimeout(() => {
          if (speedActive) gm.toggleFastForward(1);
        }, 30);
      }
    } catch (err) {
      console.warn('Falha ao ajustar a velocidade:', err);
    }
  }
  const emu = window.EJS_emulator;
  if (emu) emu.isFastForward = speedActive;
  updateSpeedUI();
}

function updateSpeedUI() {
  speedToggle.setAttribute('aria-pressed', String(speedActive));
  speedToggle.querySelector('span').textContent = speedActive ? 'Acelerando' : 'Acelerar';
  $('speedKeyHint').textContent = prettyKey(keyMap.ff);
  speedStatus.textContent = speedActive
    ? 'Acelerado: ' + fmtSpeed(speedValue)
    : 'Velocidade normal (1x)';
  $('roSpeed').classList.toggle('active', speedActive);
  $('roSpeedText').textContent = speedActive ? fmtSpeed(speedValue) : '1x';
}

function setSpeed(v, persist) {
  speedValue = clampSpeed(v);
  const preset = speedSegBtns.find((b) => b.dataset.speed !== 'custom' && parseFloat(b.dataset.speed) === speedValue);
  speedSegBtns.forEach((b) => b.setAttribute('aria-pressed', String(preset ? b === preset : b.dataset.speed === 'custom')));
  speedCustomWrap.hidden = !!preset;
  if (!preset) speedCustom.value = speedValue;
  if (persist) storageSet(STORAGE.speed, String(speedValue));
  applySpeed();
}

function restoreSpeed() {
  setSpeed(parseFloat(storageGet(STORAGE.speed)) || SPEED_DEFAULT, false);
}

speedToggle.addEventListener('click', () => {
  speedActive = !speedActive;
  applySpeed();
});

speedSegBtns.forEach((b) =>
  b.addEventListener('click', () => {
    if (b.dataset.speed === 'custom') {
      setSpeed(speedCustom.value || speedValue, false);
      speedCustomWrap.hidden = false;
      speedCustom.focus();
      speedCustom.select();
    } else {
      setSpeed(b.dataset.speed, true);
    }
  })
);

speedCustom.addEventListener('change', () => {
  speedCustom.value = clampSpeed(speedCustom.value);
  setSpeed(speedCustom.value, true);
});

/* ========== Save do jogo ========== */

function setSaveStatus(msg, isError) {
  saveStatus.textContent = msg;
  saveStatus.classList.toggle('error', !!isError);
  clearTimeout(saveStatusTimer);
  saveStatusTimer = setTimeout(() => {
    saveStatus.textContent = SAVE_DEFAULT_MSG;
    saveStatus.classList.remove('error');
  }, 8000);
}

function saveFileName() {
  return (window.EJS_gameName || 'jogo') + '.sav';
}

// Lê o save da memória do emulador (ou avisa se ainda não existe)
async function getSaveData() {
  const gm = getGM();
  if (!emuReady || !gm) return null;
  try {
    const data = await gm.getSaveFile();
    if (!data || !data.length) {
      setSaveStatus('Nenhum save encontrado. Salve dentro do jogo primeiro.', true);
      return null;
    }
    return data;
  } catch (err) {
    console.warn('Falha ao ler o save:', err);
    setSaveStatus('Erro ao ler o save. Veja o console (F12).', true);
    return null;
  }
}

async function exportSave() {
  const data = await getSaveData();
  if (!data) return;
  const url = URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = saveFileName();
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setSaveStatus('Save exportado (' + data.length + ' bytes).');
}

// source: File (upload) ou Uint8Array (Drive)
async function importSave(source, label) {
  const gm = getGM();
  if (!emuReady || !gm) return false;
  let bytes = source;
  try {
    if (!(source instanceof Uint8Array)) bytes = new Uint8Array(await source.arrayBuffer());
  } catch (err) {
    bytes = null;
  }
  if (!bytes || !bytes.length || bytes.length > SAVE_MAX_BYTES) {
    setSaveStatus('Arquivo de save inválido (tamanho fora do esperado).', true);
    return false;
  }
  if (!confirm('Importar ' + label + ' vai substituir o save atual e reiniciar o jogo. Continuar?')) return false;
  try {
    gm.FS.writeFile(gm.getSaveFilePath(), bytes);
    gm.loadSaveFiles();
    gm.restart();
    setTimeout(applySpeed, 500); // reaplica a velocidade após o reinício
    setSaveStatus('Save importado (' + label + ') e jogo reiniciado.');
    return true;
  } catch (err) {
    console.warn('Falha ao importar save:', err);
    setSaveStatus('Erro ao importar o save. Veja o console (F12).', true);
    return false;
  }
}

saveExportBtn.addEventListener('click', exportSave);
saveImportBtn.addEventListener('click', () => saveFileInput.click());
saveFileInput.addEventListener('change', () => {
  const file = saveFileInput.files[0];
  saveFileInput.value = ''; // permite escolher o mesmo arquivo de novo
  if (file) importSave(file, 'o arquivo "' + file.name + '"');
});

/* ========== Remapeamento de teclas ========== */

function saveKeys() {
  storageSet(STORAGE.keys, JSON.stringify(keyMap));
}

function onKeysChanged() {
  gameKeyCodes = new Set(
    KEY_ACTIONS.filter((a) => !a.custom).map((a) => KEYCODE_BY_NAME[keyMap[a.id]])
  );
  updateSpeedUI();
}

// Formato lido pelo EmulatorJS antes de iniciar o jogo
function buildDefaultControls(map) {
  const player = {};
  KEY_ACTIONS.filter((a) => !a.custom).forEach((a) => {
    player[a.idx] = { value: map[a.id], value2: a.pad };
  });
  // O EmulatorJS percorre os 4 jogadores; 1-3 ficam vazios
  return { 0: player, 1: {}, 2: {}, 3: {} };
}

// Aplica as teclas no jogo que já está rodando
function applyKeysLive() {
  const emu = window.EJS_emulator;
  if (!emuReady || !emu || !emu.controls || !emu.controls[0]) return;
  try {
    KEY_ACTIONS.filter((a) => !a.custom).forEach((a) => {
      const c = emu.controls[0][a.idx];
      if (c) c.value = KEYCODE_BY_NAME[keyMap[a.id]];
    });
  } catch (err) {
    console.warn('Falha ao aplicar teclas ao vivo:', err);
  }
}

function setKeyStatus(msg, isError) {
  keyStatus.textContent = msg;
  keyStatus.classList.toggle('error', !!isError);
}

function renderKeys() {
  keyGrid.innerHTML = '';
  KEY_GROUPS.forEach(([title, ids]) => {
    const head = document.createElement('div');
    head.className = 'key-group';
    head.textContent = title;
    keyGrid.appendChild(head);
    ids.forEach((id) => {
      const a = KEY_ACTIONS.find((x) => x.id === id);
      const row = document.createElement('div');
      row.className = 'key-row';
      row.dataset.action = a.id;
      const label = document.createElement('span');
      label.className = 'key-label';
      label.textContent = a.label;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn key-btn';
      btn.textContent = prettyKey(keyMap[a.id]);
      btn.setAttribute('aria-label', 'Mudar tecla de ' + a.label);
      btn.addEventListener('click', () => startListening(a.id, btn));
      row.append(label, btn);
      keyGrid.appendChild(row);
    });
  });
}

function startListening(id, btn) {
  stopListening();
  listening = { id, btn };
  btn.classList.add('listening');
  btn.textContent = 'Aperte…';
  setKeyStatus('Aperte a nova tecla para "' + KEY_ACTIONS.find((a) => a.id === id).label + '" (Esc cancela).');
}

function stopListening() {
  if (!listening) return;
  listening = null;
  renderKeys();
}

// Captura antes do emulador, para a tecla não virar comando no jogo
window.addEventListener('keydown', (e) => {
  if (!listening) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.keyCode === 27) { // Esc
    stopListening();
    setKeyStatus(KEY_HINT);
    return;
  }
  const name = KEY_NAMES[e.keyCode];
  if (!name) {
    setKeyStatus('Essa tecla não é suportada. Tente outra.', true);
    return;
  }
  const id = listening.id;
  const other = KEY_ACTIONS.find((a) => a.id !== id && keyMap[a.id] === name);
  let msg = KEY_ACTIONS.find((a) => a.id === id).label + ' = ' + prettyKey(name);
  if (other) {
    keyMap[other.id] = keyMap[id]; // troca as duas para não ficar tecla duplicada
    msg += ' (trocada com ' + other.label + ')';
  }
  keyMap[id] = name;
  saveKeys();
  onKeysChanged();
  applyKeysLive();
  listening = null;
  renderKeys();
  setKeyStatus(msg);
}, true);

window.addEventListener('keyup', (e) => {
  if (listening) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);

$('keysReset').addEventListener('click', () => {
  listening = null;
  keyMap = defaultKeys();
  storageRemove(STORAGE.keys);
  onKeysChanged();
  applyKeysLive();
  renderKeys();
  setKeyStatus('Teclas restauradas para o padrão.');
});

/* ========== Indicador de teclado e envio das teclas ao jogo ========== */
// O EmulatorJS só escuta o teclado quando o foco está dentro da tela. Aqui as teclas do
// jogo são repassadas a partir da janela inteira, e o indicador mostra se estão chegando.

function kbdState() {
  if (!document.hasFocus()) return 'window';
  const el = document.activeElement;
  if (el && el.closest && el.closest('dialog[open]')) return 'field';
  if (el && (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) || el.isContentEditable)) return 'field';
  return 'active';
}

function refreshKbd() {
  const st = kbdState();
  document.querySelectorAll('.kbd-ind').forEach((el) => {
    el.dataset.state = st;
    el.querySelector('.kbd-text').textContent = KBD_TEXT[st];
  });
  document.body.classList.toggle('kbd-off', st !== 'active');
}

function trackKey(e) {
  if (!gameKeyCodes.has(e.keyCode)) return;
  if (e.type === 'keydown') heldKeys.add(e.keyCode);
  else heldKeys.delete(e.keyCode);
  // Atrasa o apagar para toques rápidos ficarem visíveis
  clearTimeout(busyTimer);
  busyTimer = setTimeout(() => {
    document.querySelectorAll('.kbd-ind').forEach((el) => el.classList.toggle('busy', heldKeys.size > 0));
  }, e.type === 'keydown' ? 0 : 160);
}

function releaseHeldKeys() {
  heldKeys.clear();
  clearTimeout(busyTimer);
  document.querySelectorAll('.kbd-ind').forEach((el) => el.classList.remove('busy'));
}

function emuMenuIsOpen() {
  const emu = window.EJS_emulator;
  if (!emu) return false;
  const visible = (el) => !!el && el.style.display !== 'none';
  return !!emu.settingsMenuOpen || visible(emu.settingsMenu) || visible(emu.controlMenu);
}

// Manda a tecla direto ao núcleo, mesmo sem foco na tela do jogo
function forwardKey(e) {
  const gm = getGM();
  KEY_ACTIONS.forEach((a) => {
    if (!a.custom && KEYCODE_BY_NAME[keyMap[a.id]] === e.keyCode) {
      gm.simulateInput(0, a.idx, e.type === 'keyup' ? 0 : 1);
    }
  });
}

['focus', 'blur'].forEach((ev) =>
  window.addEventListener(ev, () => {
    releaseHeldKeys();
    refreshKbd();
  })
);
document.addEventListener('focusin', refreshKbd);
document.addEventListener('focusout', () => setTimeout(refreshKbd, 0));
document.addEventListener('visibilitychange', () => {
  releaseHeldKeys();
  refreshKbd();
});

window.addEventListener('keydown', (e) => {
  if (listening) return;
  const isGameKey = gameKeyCodes.has(e.keyCode);
  const isSpeedKey = e.keyCode === KEYCODE_BY_NAME[keyMap.ff];
  if (!isGameKey && !isSpeedKey) return;
  if (kbdState() !== 'active') return;
  if (!emuReady || emuMenuIsOpen()) return;
  e.preventDefault();
  if (isSpeedKey) {
    if (!e.repeat) {
      speedActive = !speedActive;
      applySpeed();
    }
    return;
  }
  trackKey(e);
  if (!e.repeat && !game.contains(e.target)) forwardKey(e);
}, true);

// O keyup sempre é repassado, para nenhuma tecla ficar "presa" no jogo
window.addEventListener('keyup', (e) => {
  if (listening) return;
  if (!gameKeyCodes.has(e.keyCode)) return;
  trackKey(e);
  if (emuReady && !game.contains(e.target)) forwardKey(e);
}, true);

/* ========== Botões do emulador (pausar, reiniciar, estado, ajustes) ========== */

function syncPlayUI() {
  const paused = !!(window.EJS_emulator && window.EJS_emulator.paused);
  playToggle.setAttribute('aria-pressed', String(paused));
  const label = paused ? 'Retomar' : 'Pausar';
  playToggle.setAttribute('aria-label', label);
  playToggle.title = label;
  if (emuReady) {
    const text = paused ? 'Pausado' : 'Em execução';
    $('roStateText').textContent = text;
    setChip(text, true);
  }
}

// A barra do EmulatorJS fica escondida, exceto no modo maximizado ou com um menu dele aberto
function syncEmuMenu() {
  const emu = window.EJS_emulator;
  if (!emuReady || !emu) return;
  const open = emuMenuIsOpen();
  document.body.classList.toggle('emu-menu', open);
  if (!open) emu.menu.close();
}

function observeEmuMenu(el) {
  if (el) new MutationObserver(syncEmuMenu).observe(el, { attributes: true, attributeFilter: ['style'] });
}

function barButton(name) {
  const emu = window.EJS_emulator;
  return emu && emu.elements.bottomBar[name] && emu.elements.bottomBar[name][0];
}

function openEmuMenu(button) {
  const emu = window.EJS_emulator;
  if (!emuReady || !emu || !button) return;
  document.body.classList.add('emu-menu');
  emu.menu.open(true);
  button.click();
  syncEmuMenu();
}

// Sincroniza a interface do site quando o próprio EmulatorJS muda algo
function installEmuHooks(emu) {
  const origOption = emu.changeSettingOption;
  emu.changeSettingOption = function (key, value) {
    const out = origOption.call(this, key, value);
    if (key === 'fastForward') {
      speedActive = value === 'enabled';
      applySpeed();
    }
    return out;
  };
  const origTogglePlaying = emu.togglePlaying;
  emu.togglePlaying = function (dontUpdate) {
    origTogglePlaying.call(this, dontUpdate);
    syncPlayUI();
  };
  if (emu.getSettingValue('fastForward') === 'enabled') speedActive = true;
  observeEmuMenu(emu.settingsMenu);
  observeEmuMenu(emu.controlMenu);
}

playToggle.addEventListener('click', () => {
  const emu = window.EJS_emulator;
  if (emuReady && emu) emu.togglePlaying();
});
$('restartBtn').addEventListener('click', () => {
  const gm = getGM();
  if (!emuReady || !gm) return;
  gm.restart();
  setTimeout(applySpeed, 500);
});
$('stateSave').addEventListener('click', () => { const b = barButton('saveState'); if (b) b.click(); });
$('stateLoad').addEventListener('click', () => { const b = barButton('loadState'); if (b) b.click(); });
$('gamepadBtn').addEventListener('click', () => openEmuMenu(barButton('gamepad')));
$('settingsBtn').addEventListener('click', () => openEmuMenu(barButton('settings')));

/* ========== Layout: modo maximizado e gaveta de painéis ========== */

// Avisa o emulador que o tamanho da área do jogo mudou
function nudgeResize() {
  requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
}

function showExitBtn() {
  document.body.classList.add('show-exit');
  clearTimeout(exitTimer);
  exitTimer = setTimeout(() => document.body.classList.remove('show-exit'), 2500);
}

// Esconde topo, painéis e barra, deixando só o jogo ocupando a janela
function setImmersive(on) {
  document.body.classList.toggle('immersive', on);
  document.body.classList.remove('drawer-open');
  fsToggle.setAttribute('aria-pressed', String(on));
  if (on) {
    // Tira o foco de botões e campos para o teclado ir direto ao jogo
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    showExitBtn();
  } else {
    clearTimeout(exitTimer);
    document.body.classList.remove('show-exit');
  }
  nudgeResize();
  refreshKbd();
}

function setDrawer(open) {
  document.body.classList.toggle('drawer-open', open);
  nudgeResize();
}

fsToggle.addEventListener('click', () => setImmersive(true));
$('fsExit').addEventListener('click', () => setImmersive(false));

['pointermove', 'pointerdown', 'touchstart'].forEach((ev) =>
  window.addEventListener(ev, () => {
    if (document.body.classList.contains('immersive')) showExitBtn();
  }, { passive: true })
);

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.body.classList.contains('immersive')) setImmersive(false);
});

$('panelToggle').addEventListener('click', () => setDrawer(!document.body.classList.contains('drawer-open')));
$('drawerClose').addEventListener('click', () => setDrawer(false));
$('drawerBackdrop').addEventListener('click', () => setDrawer(false));

/* ========== Google Drive ========== */

const driveTokenValid = () => !!driveToken && Date.now() < driveTokenExp;
const driveQuote = (t) => t.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

function setDriveMsg(msg, isError) {
  driveMsg.textContent = msg;
  driveMsg.classList.toggle('error', !!isError);
  driveMsg.hidden = !msg;
}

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

/* ========== Inicialização ========== */

restoreSpeed();
onKeysChanged();
renderKeys();
refreshKbd();
if (!GOOGLE_CLIENT_ID) driveClientId.value = savedClientId();
