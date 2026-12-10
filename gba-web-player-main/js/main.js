// main.js: inicialização. Carregado por último, depois de todos os módulos.

restoreSpeed();
onKeysChanged();
renderKeys();
refreshKbd();
if (!GOOGLE_CLIENT_ID) driveClientId.value = savedClientId();
