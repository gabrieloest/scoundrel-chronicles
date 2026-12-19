# Scoundrel Chronicles

Adaptação digital solo roguelike do clássico jogo de cartas **Scoundrel** (Zach Gage & Kurt Bieg, 2011), construída como um **PWA mobile-first, offline-first e privacy-first** hospedado no GitHub Pages.

- **Repositório:** `https://github.com/gabrieloest/scoundrel-chronicles`
- **URL de produção:** `https://gabrieloest.github.io/scoundrel-chronicles/`
- **Versão atual:** `v7` (cache `scoundrel-chronicles-cache-v7`)

---

## ✨ Recursos

### Modos de Jogo
- **Modo Clássico (2011):** 100% fiel às regras originais de Scoundrel.
- **Modo Crônicas (Expandido):**
  - **4 Classes Jogáveis:**
    - **Ladino:** pode fugir de duas salas seguidas *1x por run*.
    - **Paladino:** começa com **22 de Vida Máx.** e ganha **+1 de cura extra** em toda poção.
    - **Bárbaro:** habilidade ativa **Quebrar Arma** (*1x por run*) para causar o dobro do valor da arma no próximo monstro sem limite de nível.
    - **Alquimista:** pode guardar **1 poção extra no cinto** em vez de descartá-la.
  - **XP & Bênçãos:** monstros abatidos concedem XP (níveis em 25, 55 e 90 XP) com escolha entre 2 bênçãos aleatórias (*Vigor Antigo*, *Afiar Lâmina*, *Purificar Aço* e *Fôlego do Abismo*).
  - **Tocha & Andares:** começa em **100%** (−10% por sala limpa, −20% ao fugir). Em 0% (**Escuridão**), monstros causam **+1 de dano**. Progresso dividido em *Catacumbas*, *Minas de Moria* e *Santuário do Abismo*.
  - **Emboscada (Carta Oculta):** a 4ª carta de cada sala chega virada para baixo (`?`) e é revelada ao resolver outra carta.
  - **Altar Esquecido:** evento narrativo de escolha quando uma sala nasce com 2 Armas e 2 Poções.

### Rejogabilidade, Narrativa & UX
- **Desafio Diário (Daily Seed):** seed determinística baseada na data (`DIARIO-AAAA-MM-DD`) com botão **Copiar Resumo** estilo Wordle.
- **Maldições (Modificadores):** *Maldita* (−4 HP inicial), *Fúria do Abismo* (♠ +1 dano desarmado) e *Sede* (sem poção se HP > 15).
- **Conquistas Locais:** *Primeiro Sangue*, *Sobrevivente*, *Lenda Intacta*, *Mãos Vazias* e *Viajante do Dia*.
- **Bestiário Desbloqueável:** os 26 monstros (♠ e ♣) começam como silhuetas (`???`) e são revelados conforme enfrentados, registrando abates e mortes.
- **Crônica Literária & Impressão PDF:** cada run gera um parágrafo narrativo salvo na aba **Crônicas** com suporte a `@media print`.
- **Áudio Procedural & Tátil:** efeitos sonoros via **Web Audio API** (`audio-fx.js`, zero MP3), ranhuras visuais de desgaste na arma, vibração tátil e gesto de *swipe* para a esquerda na sala para fugir.

### Privacy-First & Offline-First
- **Zero-Build:** HTML5, CSS3 e JavaScript puro, sem frameworks ou dependências externas obrigatórias.
- **Armazenamento 100% local (`localStorage`):** nenhum dado sai do seu dispositivo.
- **Bloqueio opcional por PIN:** hash **SHA-256** via Web Crypto API.
- **Backup local:** exportação/importação em JSON simples ou criptografado ponta a ponta (**PBKDF2 + AES-GCM 256-bit**).

---

## 🃏 Regras Oficiais do Scoundrel
- **Baralho (44 cartas):** removidos os 2 Jokers e os Ases/figuras vermelhas (`A♥, J♥, Q♥, K♥, A♦, J♦, Q♦, K♦`).
- **Vida inicial:** `20` (máx. `20` no Clássico).
- **Monstros (♠ Espadas e ♣ Paus):** dano igual ao valor (`2–10`, `J=11`, `Q=12`, `K=13`, `A=14`).
- **Armas (♦ Ouros):** reduzem o dano em seu valor. Após o 1º abate, a arma só pode enfrentar monstros com valor **≤ ao último monstro empilhado** nela.
- **Poções (♥ Copas):** curam até a Vida Máxima (apenas **1 poção por sala**; extras são descartadas).
- **Fugir:** move as 4 cartas para o fundo do baralho (proibido duas vezes seguidas).
- **Pontuação:**
  - *Derrota:* HP restante − soma dos valores dos monstros restantes na masmorra.
  - *Vitória:* HP restante (se HP cheio e a última carta resolvida for poção, soma o valor dela).

---

## 📁 Estrutura de Arquivos
- `index.html` — Estrutura semântica, navegação inferior, overlays (Onboarding, PIN, Fim de Run, Altar Esquecido e Bênção) e botão `#install-btn`.
- `styles.css` — Tema dark fantasy (`#0d0d10` / `#d4a843`), responsividade mobile-first, animações e `@media print`.
- `assets-art.js` — Arte vetorial SVG local por naipe/patente e retrato dinâmico do herói.
- `audio-fx.js` — Sintetizador procedural de efeitos sonoros (Web Audio API).
- `app.js` — Motor do jogo, modos Clássico/Crônicas, delegação de eventos, criptografia local e registro do Service Worker.
- `manifest.json` — Configuração PWA (`start_url` e `scope` em `/scoundrel-chronicles/`) com ícones SVG inline.
- `sw.js` — Service Worker Network-First para arquivos locais com fallback offline.

---

## 🚀 Deploy no GitHub Pages
1. Envie todos os arquivos para a raiz da branch `main` do repositório `scoundrel-chronicles`.
2. No GitHub, acesse **Settings → Pages → Build and deployment**.
3. Selecione **Deploy from a branch**, escolha `main` e pasta `/ (root)`, e salve.
4. Acesse `https://gabrieloest.github.io/scoundrel-chronicles/`.

---

## 📲 Instalação como PWA
- **Android (Chrome/Edge):** toque no botão **Instalar** no cabeçalho ou no menu do navegador (*Adicionar à tela inicial*).
- **iOS (Safari):** toque em **Compartilhar → Adicionar à Tela de Início**.

> **Nota sobre atualizações:** após grandes mudanças de versão, se o app instalado exibir uma versão antiga, feche e abra o aplicativo duas vezes ou limpe o cache do site nas configurações do navegador.

---

## 📄 Licença
MIT License. Baseado no jogo de cartas *Scoundrel* de Zach Gage e Kurt Bieg (2011).
