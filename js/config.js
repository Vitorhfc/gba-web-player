// GBA Player: interface para o EmulatorJS (núcleo mGBA).
// A ROM é lida localmente pelo navegador e não é enviada a nenhum servidor.
//
// config.js: constantes e configurações do projeto.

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
