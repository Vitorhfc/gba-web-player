# GBA Player

Emulador de Game Boy Advance que roda direto no navegador, sem instalação e sem servidor próprio. É uma interface em HTML, CSS e JavaScript puro sobre o [EmulatorJS](https://emulatorjs.org/), que usa o núcleo [mGBA](https://mgba.io/).

> **Aviso:** este projeto **não inclui nem distribui ROMs**. Use apenas ROMs de jogos que você possui. A ROM é lida localmente pelo navegador e não é enviada a nenhum servidor.

## Objetivo

Oferecer uma interface leve e organizada para jogar GBA no navegador, com recursos que o emulador padrão não entrega de forma prática: aceleração configurável, teclado remapeável, gerenciamento de saves e sincronização opcional com o Google Drive. O projeto não exige build nem dependências: é só servir a pasta por HTTP.

## Funcionalidades

- **Carregamento de ROM:** aceita `.gba`, `.zip` e `.7z`, por clique ou arrastando o arquivo.
- **Aceleração (fast-forward):** de 1,5x a 20x, com presets, valor personalizado e tecla de atalho (padrão `Q`).
- **Teclado remapeável:** painel para trocar qualquer tecla, com troca automática quando há conflito. Gamepad também é suportado.
- **Indicador de teclado:** mostra se as teclas estão chegando ao jogo e repassa o teclado ao emulador mesmo sem foco na tela do jogo.
- **Controles do emulador:** pausar, reiniciar, salvar/carregar estado (guardado no navegador) e acesso aos ajustes do EmulatorJS (vídeo, som, cheats).
- **Saves do jogo:** importar e exportar `.sav`/`.srm`.
- **Google Drive (opcional):** envia e baixa o save da pasta **GBA Player Saves**, com login Google ou token de acesso colado manualmente.
- **Modo maximizado:** esconde a interface e deixa só o jogo ocupando a janela.
- **Layout responsivo:** painéis laterais viram uma gaveta em telas menores e a interface se adapta a celulares.

## Controles padrão

| Tecla | Ação |
| --- | --- |
| `↑ ↓ ← →` | Direcional |
| `X` / `Z` | A / B |
| `A` / `S` | L / R |
| `Enter` | Start |
| `Shift` | Select |
| `Q` | Liga/desliga a aceleração |

Todas podem ser alteradas no painel **Teclas**. As preferências ficam no `localStorage` do navegador.

## Como usar localmente

O projeto é estático. Basta servir a pasta por HTTP:

```bash
# Python
python3 -m http.server 8000

# ou Node.js
npx serve .
```

Depois abra `http://localhost:8000`.

> Renomeie `_.gitignore` para `.gitignore` ao publicar o repositório. Ele impede o envio de ROMs e saves.

## Publicar no GitHub Pages

1. Envie os arquivos para um repositório no GitHub.
2. Em **Settings → Pages**, escolha **Deploy from a branch**, selecione a branch `main` e a pasta `/ (root)`.
3. Acesse `https://<seu-usuario>.github.io/<nome-do-repositorio>/`.

## Configurar o Google Drive (opcional)

O app usa o escopo `drive.file`, que só permite acessar arquivos criados por ele mesmo.

1. No [Google Cloud Console](https://console.cloud.google.com/), crie um projeto e ative a **Google Drive API**.
2. Crie um **ID do cliente OAuth** do tipo **Aplicativo da Web**.
3. Em **Origens JavaScript autorizadas**, adicione a URL onde o site roda (por exemplo `http://localhost:8000` e a do GitHub Pages).
4. Cole o Client ID na janela do Drive dentro do app. Ele fica salvo apenas no seu navegador.

Para deixar o Client ID fixo para todos os visitantes, preencha `GOOGLE_CLIENT_ID` em `js/config.js`. O Client ID não é segredo, mas **nunca** coloque *client secret* ou token de acesso no código.

## Estrutura

```
.
├── index.html     # página, ícones SVG e ordem de carga dos arquivos
├── css/           # estilos separados por área da interface
├── js/            # scripts clássicos (sem módulos), um por responsabilidade
└── docs/          # documentação adicional
```

A ordem dos `<link>` e `<script>` em `index.html` importa: os scripts compartilham o escopo global e os estilos dependem da cascata. Para o detalhamento de cada arquivo, veja [`CONTEXTO_PROJETO.md`](CONTEXTO_PROJETO.md).

## Privacidade e serviços externos

O site carrega recursos de terceiros, o que expõe o IP do visitante a esses serviços:

- **EmulatorJS** (`cdn.emulatorjs.org`): código do emulador e do núcleo mGBA.
- **Google Fonts**: fontes IBM Plex e Silkscreen.
- **Google Identity Services** (`accounts.google.com`): carregado só quando o login do Drive é usado.

Não há cookies, analytics nem rastreadores. Teclas, velocidade e Client ID ficam no `localStorage`. O token do Drive fica apenas na memória da página.

## Tecnologias

HTML, CSS e JavaScript puros, [EmulatorJS](https://emulatorjs.org/), [mGBA](https://mgba.io/) e Google Drive API v3.

## Licença

Defina a licença do seu código adicionando um arquivo `LICENSE` (por exemplo, MIT). O EmulatorJS e o mGBA têm licenças próprias, e este repositório não distribui nenhum deles: eles são carregados da CDN.

*Game Boy Advance é marca registrada da Nintendo. Este projeto não é afiliado nem endossado pela Nintendo.*
