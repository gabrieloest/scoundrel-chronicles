# Scoundrel Chronicles

Adaptação digital solo roguelike do clássico jogo de cartas **Scoundrel** (Zach Gage & Kurt Bieg, 2011), construída como um **PWA mobile-first, offline-first e privacy-first** hospedado no GitHub Pages.

## ✨ Recursos
- **Zero-Build & Offline-First**: HTML5, CSS3 e JavaScript puro com Service Worker (`sw.js`) e arte vetorial embutida (`assets-art.js`).
- **Privacy-First**: 100% dos dados ficam no `localStorage`, com bloqueio opcional por PIN de 4 dígitos (SHA-256) e backup local criptografado (**PBKDF2 + AES-GCM 256-bit**).
- **Regras Fiéis do Scoundrel**:
  - Baralho de 44 cartas (sem Jokers e sem A/J/Q/K de Copas e Ouros).
  - Vida inicial: **20**.
  - **Monstros (♠ e ♣)**: dano igual ao valor (2–10, J=11, Q=12, K=13, A=14).
  - **Armas (♦ 2–10)**: reduzem o dano em seu valor. Após o 1º abate, só podem ser usadas contra monstros de valor ≤ ao último monstro empilhado nela.
  - **Poções (♥ 2–10)**: curam até 20 de Vida (apenas 1 por sala).
  - **Fugir**: envia as 4 cartas ao fundo do baralho (proibido duas vezes seguidas).
- **Direção de Arte Dark Fantasy**: paleta ardósia sombria (`#0d0d10`), ouro élfico (`#d4a843`), retratos dinâmicos do ladino e ilustrações vetoriais por naipe e patente.

## 📁 Estrutura de Arquivos
- `index.html` — Estrutura semântica, navegação inferior, overlays e botão `#install-btn`.
- `styles.css` — Tema dark fantasy, responsividade mobile-first e `@media print`.
- `assets-art.js` — Módulo vetorial SVG local para cartas e retrato do herói.
- `app.js` — Motor do jogo, delegação de eventos, criptografia local e registro do SW.
- `manifest.json` — Configuração PWA com ícones SVG inline.
- `sw.js` — Service Worker Network-First para arquivos locais com fallback offline.

## 🚀 Deploy no GitHub Pages
1. Crie um repositório chamado `scoundrel-pwa` no GitHub.
2. Envie todos os arquivos acima para a raiz da branch `main`.
3. Vá em **Settings → Pages → Build and deployment**.
4. Selecione **Deploy from a branch**, escolha `main` e pasta `/ (root)`, e salve.
5. Acesse `https://[SEU-USUARIO].github.io/scoundrel-pwa/`.

## 📲 Instalação como PWA
- **Android (Chrome/Edge)**: toque no botão **Instalar** no cabeçalho ou no menu do navegador (*Adicionar à tela inicial*).
- **iOS (Safari)**: toque em **Compartilhar → Adicionar à Tela de Início**.

## 📄 Licença
MIT License. Baseado no jogo de cartas *Scoundrel* de Zach Gage e Kurt Bieg (2011).
