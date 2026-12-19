(function () {
  'use strict';

  const STORAGE_KEY = 'scoundrel_chronicles_state_v1';
  const SCHEMA_VERSION = 2;
  const MAX_HP = 20;

  let deferredInstallPrompt = null;
  let isUnlocked = false;
  let historyFilter = 'all';

  function defaultSettings() {
    return {
      haptics: true,
      sound: true,
      confirmBarehanded: true,
      onboardingDone: false,
      pinHash: null
    };
  }

  function defaultState() {
    return {
      version: SCHEMA_VERSION,
      settings: defaultSettings(),
      bestiary: {}, // { 'S-14': { seen: true, slain: 0, deaths: 0 } }
      history: [],
      game: createFreshGame('')
    };
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0);
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildDeck() {
    const deck = [];
    ['S', 'C'].forEach((suit) => {
      for (let rank = 2; rank <= 14; rank++) {
        deck.push({ id: `${suit}-${rank}`, suit, rank, type: 'monster' });
      }
    });
    for (let rank = 2; rank <= 10; rank++) {
      deck.push({ id: `D-${rank}`, suit: 'D', rank, type: 'weapon' });
    }
    for (let rank = 2; rank <= 10; rank++) {
      deck.push({ id: `H-${rank}`, suit: 'H', rank, type: 'potion' });
    }
    return deck;
  }

  function shuffleDeck(deck, seedText) {
    const arr = deck.slice();
    const rng = seedText ? mulberry32(hashString(seedText)) : Math.random;
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function createFreshGame(seedText) {
    const deck = shuffleDeck(buildDeck(), seedText || '');
    const room = [];
    while (room.length < 4 && deck.length > 0) {
      room.push(deck.shift());
    }
    return {
      deck,
      room,
      carriedCardId: null,
      hp: MAX_HP,
      weapon: null, // { card, slain: [] }
      potionUsedThisRoom: false,
      fledLastRoom: false,
      shrineTriggeredThisRoom: false,
      roomsCleared: 0,
      monstersSlainRun: 0,
      slainBy: null,
      lastCardResolved: null,
      chronicle: '',
      status: 'playing',
      score: 0,
      seed: seedText || '',
      logs: ['Você desce para o abismo. Escolha 3 cartas ou fuja da sala.'],
      startedAt: new Date().toISOString()
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      return {
        version: SCHEMA_VERSION,
        settings: Object.assign(base.settings, parsed.settings || {}),
        bestiary: parsed.bestiary && typeof parsed.bestiary === 'object' ? parsed.bestiary : {},
        history: Array.isArray(parsed.history) ? parsed.history : [],
        game: parsed.game && Array.isArray(parsed.game.deck) ? Object.assign(base.game, parsed.game) : base.game
      };
    } catch (err) {
      return defaultState();
    }
  }

  let state = loadState();

  function persistState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      showRuntimeError('Não foi possível salvar no armazenamento local: ' + err.message);
    }
  }

  function vibrate(ms) {
    if (state.settings.haptics && navigator.vibrate) {
      try { navigator.vibrate(ms); } catch (_) {}
    }
  }

  function suitSymbol(suit) {
    return suit === 'S' ? '♠' : suit === 'C' ? '♣' : suit === 'D' ? '♦' : '♥';
  }

  function rankLabel(rank) {
    if (rank === 11) return 'J';
    if (rank === 12) return 'Q';
    if (rank === 13) return 'K';
    if (rank === 14) return 'A';
    return String(rank);
  }

  function addLog(msg) {
    state.game.logs.unshift(msg);
    if (state.game.logs.length > 25) state.game.logs.length = 25;
  }

  function recordBestiary(card, outcome) {
    if (!card || card.type !== 'monster') return;
    if (!state.bestiary[card.id]) {
      state.bestiary[card.id] = { seen: true, slain: 0, deaths: 0 };
    }
    const entry = state.bestiary[card.id];
    entry.seen = true;
    if (outcome === 'slain') entry.slain += 1;
    if (outcome === 'death') entry.deaths += 1;
  }

  function weaponLimit(weapon) {
    if (!weapon || !weapon.slain || weapon.slain.length === 0) return Infinity;
    return weapon.slain[weapon.slain.length - 1].rank;
  }

  function canUseWeaponOn(weapon, monster) {
    if (!weapon) return false;
    return monster.rank <= weaponLimit(weapon);
  }

  function remainingMonstersSum(game) {
    const all = game.deck.concat(game.room);
    return all.reduce((sum, c) => (c.type === 'monster' ? sum + c.rank : sum), 0);
  }

  function generateChronicle(g, status) {
    const weaponText = g.weapon
      ? `empunhando ${window.ScoundrelArt.getCardTitle(g.weapon.card)} (${g.weapon.card.rank}♦)`
      : 'de mãos vazias';

    if (status === 'victory') {
      if (g.hp === MAX_HP) {
        return `Lenda intacta! Após atravessar ${g.roomsCleared} salões e abater ${g.monstersSlainRun} criaturas, você emergiu do abismo sem um arranhão, ${weaponText}.`;
      }
      return `Sobrevivente do abismo: com apenas ${g.hp} de Vida restante e ${g.monstersSlainRun} inimigos caídos, você conquistou a masmorra ${weaponText}.`;
    }

    const killer = g.slainBy ? window.ScoundrelArt.getCardTitle(g.slainBy) : 'a escuridão';
    return `No ${g.roomsCleared + 1}º salão, após derrotar ${g.monstersSlainRun} criaturas, seu sangue escorreu diante de ${killer} enquanto lutava ${weaponText}.`;
  }

  function finalizeGame(status) {
    const g = state.game;
    g.status = status;
    if (status === 'defeat') {
      g.score = g.hp - remainingMonstersSum(g);
      addLog(`Derrota! Pontuação final: ${g.score}.`);
      if (window.ScoundrelAudio) window.ScoundrelAudio.defeat();
    } else {
      let score = g.hp;
      if (g.hp === MAX_HP && g.lastCardResolved && g.lastCardResolved.type === 'potion') {
        score += g.lastCardResolved.rank;
      }
      g.score = score;
      addLog(`Vitória! Masmorra limpa com ${g.score} pontos.`);
      if (window.ScoundrelAudio) window.ScoundrelAudio.victory();
    }

    g.chronicle = generateChronicle(g, status);

    state.history.unshift({
      id: Date.now(),
      date: new Date().toISOString(),
      status,
      score: g.score,
      hp: g.hp,
      roomsCleared: g.roomsCleared,
      seed: g.seed || 'aleatório',
      chronicle: g.chronicle
    });
    if (state.history.length > 100) state.history.length = 100;

    persistState();
    showGameOverOverlay();
  }

  function checkShrineEvent() {
    const g = state.game;
    if (g.status !== 'playing' || g.shrineTriggeredThisRoom || g.room.length !== 4) return;
    const weapons = g.room.filter((c) => c.type === 'weapon').length;
    const potions = g.room.filter((c) => c.type === 'potion').length;
    if (weapons === 2 && potions === 2) {
      g.shrineTriggeredThisRoom = true;
      showOverlay('event-overlay');
    }
  }

  function advanceRoomIfNeeded() {
    const g = state.game;
    if (g.status !== 'playing') return;

    if (g.room.length === 0 && g.deck.length === 0) {
      finalizeGame('victory');
      return;
    }

    if (g.room.length <= 1 && g.deck.length > 0) {
      g.carriedCardId = g.room.length === 1 ? g.room[0].id : null;
      g.roomsCleared += 1;
      g.potionUsedThisRoom = false;
      g.fledLastRoom = false;
      g.shrineTriggeredThisRoom = false;
      while (g.room.length < 4 && g.deck.length > 0) {
        g.room.push(g.deck.shift());
      }
      addLog(`Nova sala (${g.room.length} cartas).`);
      if (window.ScoundrelAudio) window.ScoundrelAudio.cardFlip();
      checkShrineEvent();
    }
  }

  function removeCardFromRoom(cardId) {
    const g = state.game;
    const idx = g.room.findIndex((c) => c.id === cardId);
    if (idx === -1) return null;
    const [card] = g.room.splice(idx, 1);
    if (g.carriedCardId === cardId) g.carriedCardId = null;
    return card;
  }

  function pulseHudClass(cls) {
    const hud = document.getElementById('hud-section');
    if (!hud) return;
    hud.classList.remove(cls);
    void hud.offsetWidth;
    hud.classList.add(cls);
  }

  function resolveCard(cardId, useWeapon) {
    const g = state.game;
    if (g.status !== 'playing') return;
    const card = g.room.find((c) => c.id === cardId);
    if (!card) return;

    if (card.type === 'weapon') {
      removeCardFromRoom(cardId);
      g.weapon = { card, slain: [] };
      g.lastCardResolved = card;
      addLog(`Equipou ${window.ScoundrelArt.getCardTitle(card)} (${card.rank}♦).`);
      if (window.ScoundrelAudio) window.ScoundrelAudio.equipWeapon();
      vibrate(25);
      pulseHudClass('weapon-glow');
    } else if (card.type === 'potion') {
      removeCardFromRoom(cardId);
      g.lastCardResolved = card;
      if (g.potionUsedThisRoom) {
        addLog(`Poção descartada (${card.rank}♥): já usou 1 nesta sala.`);
        if (window.ScoundrelAudio) window.ScoundrelAudio.cardFlip();
      } else {
        const before = g.hp;
        g.hp = Math.min(MAX_HP, g.hp + card.rank);
        g.potionUsedThisRoom = true;
        addLog(`Bebeu ${window.ScoundrelArt.getCardTitle(card)}: +${g.hp - before} HP.`);
        if (window.ScoundrelAudio) window.ScoundrelAudio.potion();
      }
      vibrate(20);
    } else if (card.type === 'monster') {
      const allowed = useWeapon && canUseWeaponOn(g.weapon, card);
      if (!allowed && useWeapon) return;

      if (!useWeapon && g.weapon && state.settings.confirmBarehanded) {
        const ok = window.confirm(`Enfrentar ${window.ScoundrelArt.getCardTitle(card)} (${card.rank}) DESARMADO e receber ${card.rank} de dano?`);
        if (!ok) return;
      }

      removeCardFromRoom(cardId);
      g.lastCardResolved = card;

      let dmg = card.rank;
      if (allowed) {
        dmg = Math.max(0, card.rank - g.weapon.card.rank);
        g.weapon.slain.push(card);
        addLog(`Abateu ${window.ScoundrelArt.getCardTitle(card)} (${card.rank}${suitSymbol(card.suit)}) com arma. Dano: ${dmg}.`);
        if (window.ScoundrelAudio) window.ScoundrelAudio.slash(dmg > 0);
      } else {
        addLog(`Combateu ${window.ScoundrelArt.getCardTitle(card)} (${card.rank}${suitSymbol(card.suit)}) desarmado. Dano: ${dmg}.`);
        if (window.ScoundrelAudio) window.ScoundrelAudio.hit();
      }

      g.hp -= dmg;
      if (dmg > 0) {
        vibrate([35, 30, 35]);
        pulseHudClass('shake');
      }

      if (g.hp <= 0) {
        g.slainBy = card;
        recordBestiary(card, 'death');
        finalizeGame('defeat');
        renderAll();
        return;
      } else {
        g.monstersSlainRun += 1;
        recordBestiary(card, 'slain');
      }
    }

    advanceRoomIfNeeded();
    persistState();
    renderAll();
  }

  function fleeRoom() {
    const g = state.game;
    if (g.status !== 'playing') return;
    if (g.fledLastRoom) {
      addLog('Você não pode fugir de duas salas seguidas!');
      renderLogs();
      return;
    }
    if (g.room.length !== 4) {
      addLog('Só é possível fugir com as 4 cartas ainda na sala.');
      renderLogs();
      return;
    }
    while (g.room.length > 0) {
      g.deck.push(g.room.shift());
    }
    g.carriedCardId = null;
    g.fledLastRoom = true;
    g.potionUsedThisRoom = false;
    g.shrineTriggeredThisRoom = false;
    while (g.room.length < 4 && g.deck.length > 0) {
      g.room.push(g.deck.shift());
    }
    addLog('Você fugiu! As 4 cartas voltaram ao fundo da masmorra.');
    if (window.ScoundrelAudio) window.ScoundrelAudio.flee();
    vibrate(25);
    checkShrineEvent();
    persistState();
    renderAll();
  }

  function startNewRun(seedText) {
    state.game = createFreshGame(seedText || '');
    hideOverlay('gameover-overlay');
    hideOverlay('event-overlay');
    if (window.ScoundrelAudio) window.ScoundrelAudio.cardFlip();
    persistState();
    renderAll();
    switchView('dungeon');
    checkShrineEvent();
  }

  // Renderers
  function safeRender(fn, name) {
    try {
      fn();
    } catch (err) {
      showRuntimeError(`Falha ao renderizar ${name}: ${err.message}`);
    }
  }

  function renderHud() {
    const g = state.game;
    const el = document.getElementById('hud-section');
    const hpPct = Math.max(0, Math.min(100, (g.hp / MAX_HP) * 100));
    const lim = weaponLimit(g.weapon);
    const limText = !g.weapon ? '—' : lim === Infinity ? 'Sem limite' : `≤ ${lim}`;
    const fleeBadge = g.fledLastRoom
      ? '<span class="badge warn">Fuga bloqueada</span>'
      : '<span class="badge ok">Pode fugir</span>';

    const slainHtml = g.weapon && g.weapon.slain.length > 0
      ? g.weapon.slain.map((m) => `<span class="pill">${rankLabel(m.rank)}${suitSymbol(m.suit)}</span>`).join('')
      : '<span style="color:var(--text-muted);font-size:0.75rem;">Nenhum abate</span>';

    const notchesHtml = g.weapon
      ? `<div class="weapon-durability">
           <span style="font-size:0.7rem;color:var(--text-muted);">Ranhuras (${g.weapon.slain.length}):</span>
           <div class="notch-bar">${g.weapon.slain.length > 0 ? g.weapon.slain.map(() => '<span class="notch blood"></span>').join('') : '<span class="notch"></span>'}</div>
         </div>`
      : '';

    el.innerHTML = `
      <div class="hud">
        <div class="hero-portrait">${window.ScoundrelArt.getHeroPortraitSvg(g.hp, !!g.weapon)}</div>
        <div class="hud-stats">
          <div class="hud-row">
            <strong>Vida: ${g.hp} / ${MAX_HP}</strong>
            ${fleeBadge}
          </div>
          <div class="hp-bar"><div class="hp-fill" style="width:${hpPct}%"></div></div>
          <div class="hud-row" style="font-size:0.76rem;color:var(--text-muted);">
            <span>Masmorra: ${g.deck.length} cartas</span>
            <span>Salas: ${g.roomsCleared}</span>
          </div>
        </div>
      </div>
      <div class="weapon-tray">
        <div>
          <strong style="color:var(--weapon);">Arma:</strong>
          ${g.weapon ? `${g.weapon.card.rank}♦ (limite ${limText})` : 'Desarmado'}
        </div>
        <div class="slain-pills">${slainHtml}</div>
      </div>
      ${notchesHtml}
    `;
  }

  function renderRoom() {
    const g = state.game;
    const el = document.getElementById('room-section');
    const canFlee = g.status === 'playing' && !g.fledLastRoom && g.room.length === 4;

    const cardsHtml = g.room.map((card) => {
      const carried = g.carriedCardId === card.id ? ' carried' : '';
      const title = window.ScoundrelArt.getCardTitle(card);
      const art = window.ScoundrelArt.getCardSvg(card);
      let meta = '';
      let actions = '';

      if (card.type === 'monster') {
        const wAllowed = canUseWeaponOn(g.weapon, card);
        const wDmg = wAllowed ? Math.max(0, card.rank - g.weapon.card.rank) : card.rank;
        meta = `Dano base: ${card.rank}`;
        if (wAllowed) {
          actions += `<button class="btn btn-primary btn-sm" type="button" data-action="play-weapon" data-card-id="${card.id}">Usar arma (dano ${wDmg})</button>`;
        } else if (g.weapon) {
          meta += ` • Acima do limite (${weaponLimit(g.weapon)})`;
        }
        actions += `<button class="btn btn-danger btn-sm" type="button" data-action="play-bare" data-card-id="${card.id}">Desarmado (dano ${card.rank})</button>`;
      } else if (card.type === 'weapon') {
        meta = `Reduz dano em ${card.rank}`;
        actions = `<button class="btn btn-primary btn-sm" type="button" data-action="play-bare" data-card-id="${card.id}">Equipar ${card.rank}♦</button>`;
      } else {
        meta = g.potionUsedThisRoom ? 'Já usou poção (descarta)' : `Cura até +${card.rank} HP`;
        actions = `<button class="btn btn-sm" type="button" data-action="play-bare" data-card-id="${card.id}">${g.potionUsedThisRoom ? 'Descartar' : 'Beber'} ${card.rank}♥</button>`;
      }

      return `
        <article class="card-tile suit-${card.suit}${carried}">
          <div class="card-top">
            <span>${rankLabel(card.rank)}${suitSymbol(card.suit)}</span>
            <span>${card.rank}</span>
          </div>
          <div class="card-art">${art}</div>
          <div class="card-title">${title}</div>
          <div class="card-meta">${meta}</div>
          <div class="card-actions">${actions}</div>
        </article>
      `;
    }).join('');

    const hintHtml = canFlee ? '<div class="swipe-hint">← Deslize a sala para a esquerda para fugir</div>' : '';

    el.innerHTML = `
      <div class="room-controls" style="margin-bottom:10px;">
        <h2 class="serif" style="font-size:1rem;color:var(--accent);">Sala Atual (${g.room.length})</h2>
        <button class="btn btn-sm" type="button" data-action="flee-room" ${canFlee ? '' : 'disabled'}>Fugir da Sala</button>
      </div>
      <div class="room-grid">${cardsHtml || '<p style="grid-column:1/-1;text-align:center;color:var(--text-muted);">Sala vazia.</p>'}</div>
      ${hintHtml}
    `;
  }

  function renderLogs() {
    const el = document.getElementById('log-list');
    el.innerHTML = state.game.logs.map((l) => `<div class="log-entry">${l}</div>`).join('');
  }

  function renderCompendium() {
    const el = document.getElementById('compendium-gallery');
    const monsters = [];
    ['S', 'C'].forEach((suit) => {
      for (let rank = 2; rank <= 14; rank++) {
        monsters.push({ id: `${suit}-${rank}`, suit, rank, type: 'monster' });
      }
    });

    el.innerHTML = monsters.map((c) => {
      const info = state.bestiary[c.id];
      const unlocked = !!(info && info.seen);
      const name = unlocked ? window.ScoundrelArt.getCardTitle(c) : '???';
      const stats = unlocked
        ? `⚔️ ${info.slain} • 💀 ${info.deaths}`
        : 'Não descoberto';
      return `
        <div class="comp-card${unlocked ? '' : ' locked'}">
          ${window.ScoundrelArt.getCardSvg(c)}
          <div><strong>${rankLabel(c.rank)}${suitSymbol(c.suit)}</strong></div>
          <div style="color:var(--text-muted);">${name}</div>
          <div style="font-size:0.65rem;color:var(--accent);margin-top:2px;">${stats}</div>
        </div>
      `;
    }).join('');
  }

  function renderChronicles() {
    const h = state.history;
    const wins = h.filter((r) => r.status === 'victory').length;
    const best = h.length ? Math.max(...h.map((r) => r.score)) : 0;
    const rate = h.length ? Math.round((wins / h.length) * 100) : 0;

    document.getElementById('chronicles-kpis').innerHTML = `
      <div class="kpi"><strong>${h.length}</strong><span>Partidas</span></div>
      <div class="kpi"><strong>${wins}</strong><span>Vitórias</span></div>
      <div class="kpi"><strong>${rate}%</strong><span>Taxa de Vitória</span></div>
      <div class="kpi"><strong>${best}</strong><span>Melhor Pontuação</span></div>
    `;

    const filtered = historyFilter === 'all' ? h : h.filter((r) => r.status === historyFilter);
    const listEl = document.getElementById('history-list');
    if (filtered.length === 0) {
      listEl.innerHTML = '<p style="color:var(--text-muted);font-size:0.84rem;text-align:center;">Nenhuma run registrada neste filtro.</p>';
      return;
    }
    listEl.innerHTML = filtered.map((r) => {
      const dateStr = new Date(r.date).toLocaleDateString('pt-BR');
      const badge = r.status === 'victory'
        ? '<span class="badge ok">Vitória</span>'
        : '<span class="badge warn">Derrota</span>';
      const quote = r.chronicle ? `<div class="chronicle-quote">${r.chronicle}</div>` : '';
      return `
        <div class="history-item history-item-col">
          <div class="history-head">
            <div>
              <div>${badge} <strong style="margin-left:6px;">${r.score} pts</strong></div>
              <div style="font-size:0.74rem;color:var(--text-muted);margin-top:3px;">${dateStr} • Salas: ${r.roomsCleared} • Seed: ${r.seed}</div>
            </div>
            <div style="font-size:0.8rem;color:var(--text-muted);">HP: ${r.hp}</div>
          </div>
          ${quote}
        </div>
      `;
    }).join('');
  }

  function renderSettings() {
    document.getElementById('opt-haptics').checked = !!state.settings.haptics;
    const soundEl = document.getElementById('opt-sound');
    if (soundEl) soundEl.checked = state.settings.sound !== false;
    document.getElementById('opt-confirm-bare').checked = !!state.settings.confirmBarehanded;
    if (window.ScoundrelAudio) {
      window.ScoundrelAudio.setEnabled(state.settings.sound !== false);
    }
  }

  function renderAll() {
    safeRender(renderHud, 'HUD');
    safeRender(renderRoom, 'Sala');
    safeRender(renderLogs, 'Diário');
    safeRender(renderCompendium, 'Compêndio');
    safeRender(renderChronicles, 'Crônicas');
    safeRender(renderSettings, 'Ajustes');
  }

  function switchView(viewName) {
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
    const targetView = document.getElementById(`view-${viewName}`);
    const targetBtn = document.querySelector(`.nav-btn[data-view="${viewName}"]`);
    if (targetView) targetView.classList.add('active');
    if (targetBtn) targetBtn.classList.add('active');
  }

  function showOverlay(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('active');
  }

  function hideOverlay(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('active');
  }

  function showGameOverOverlay() {
    const g = state.game;
    document.getElementById('go-title').textContent = g.status === 'victory' ? 'Masmorra Conquistada!' : 'Você Sucumbiu...';
    document.getElementById('go-desc').textContent = g.status === 'victory'
      ? `Você sobreviveu com ${g.hp} de Vida após limpar todas as 44 cartas.`
      : `Os monstros restantes cobraram seu preço no abismo.`;
    document.getElementById('go-score').textContent = `Pontuação: ${g.score}`;
    const chronEl = document.getElementById('go-chronicle');
    if (chronEl) chronEl.textContent = g.chronicle || '';
    showOverlay('gameover-overlay');
  }

  function showRuntimeError(msg) {
    const box = document.getElementById('runtime-error-box');
    const txt = document.getElementById('runtime-error-msg');
    if (box && txt) {
      txt.textContent = msg;
      box.style.display = 'block';
    }
  }

  // Crypto helpers
  async function sha256Hex(text) {
    if (window.crypto && window.crypto.subtle) {
      const data = new TextEncoder().encode(text);
      const buf = await window.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    return 'fallback-' + hashString(text).toString(16);
  }

  async function deriveAesKey(password, salt) {
    const enc = new TextEncoder();
    const keyMat = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      keyMat,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function exportBackup() {
    const pass = (document.getElementById('backup-pass').value || '').trim();
    const json = JSON.stringify(state);
    let payload = json;
    if (pass && window.crypto && window.crypto.subtle) {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const key = await deriveAesKey(pass, salt);
      const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(json));
      payload = JSON.stringify({
        encrypted: true,
        salt: btoa(String.fromCharCode(...salt)),
        iv: btoa(String.fromCharCode(...iv)),
        data: btoa(String.fromCharCode(...new Uint8Array(cipher)))
      });
    }
    const blob = new Blob([payload], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `scoundrel-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function importBackup(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      let imported = parsed;
      if (parsed.encrypted) {
        const pass = (document.getElementById('backup-pass').value || '').trim() || window.prompt('Digite a senha do backup:');
        if (!pass) return;
        const salt = Uint8Array.from(atob(parsed.salt), (c) => c.charCodeAt(0));
        const iv = Uint8Array.from(atob(parsed.iv), (c) => c.charCodeAt(0));
        const data = Uint8Array.from(atob(parsed.data), (c) => c.charCodeAt(0));
        const key = await deriveAesKey(pass, salt);
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
        imported = JSON.parse(new TextDecoder().decode(plain));
      }
      if (imported && imported.game) {
        state = Object.assign(defaultState(), imported);
        persistState();
        renderAll();
        alert('Backup importado com sucesso!');
      }
    } catch (err) {
      alert('Falha ao importar backup: ' + err.message);
    }
  }

  // Event Delegation
  document.addEventListener('click', async (event) => {
    const viewBtn = event.target.closest('[data-view]');
    if (viewBtn) {
      switchView(viewBtn.getAttribute('data-view'));
      return;
    }

    const actionEl = event.target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.getAttribute('data-action');

    switch (action) {
      case 'new-run':
        startNewRun('');
        break;
      case 'new-seeded-run':
        startNewRun((document.getElementById('seed-input').value || '').trim());
        break;
      case 'play-weapon':
        resolveCard(actionEl.getAttribute('data-card-id'), true);
        break;
      case 'play-bare':
        resolveCard(actionEl.getAttribute('data-card-id'), false);
        break;
      case 'flee-room':
        fleeRoom();
        break;
      case 'event-pray':
        state.game.hp = Math.min(MAX_HP, state.game.hp + 3);
        addLog('Altar Esquecido: você rezou e recuperou +3 HP.');
        if (window.ScoundrelAudio) window.ScoundrelAudio.potion();
        hideOverlay('event-overlay');
        persistState();
        renderAll();
        break;
      case 'event-profane':
        state.game.hp = Math.max(1, state.game.hp - 3);
        if (state.game.weapon) {
          state.game.weapon.card.rank += 2;
          addLog('Altar Esquecido: você profanou (-3 HP) e forjou +2 na sua arma!');
        } else {
          addLog('Altar Esquecido: você profanou (-3 HP), mas não tinha arma equipada.');
        }
        if (window.ScoundrelAudio) window.ScoundrelAudio.hit();
        hideOverlay('event-overlay');
        persistState();
        renderAll();
        break;
      case 'event-ignore':
        addLog('Você ignorou o Altar Esquecido.');
        hideOverlay('event-overlay');
        renderLogs();
        break;
      case 'dismiss-onboarding':
        state.settings.onboardingDone = true;
        persistState();
        hideOverlay('onboarding-overlay');
        break;
      case 'save-pin': {
        const pin = (document.getElementById('pin-input').value || '').trim();
        if (!/^\d{4}$/.test(pin)) {
          alert('Informe exatamente 4 dígitos numéricos.');
          return;
        }
        state.settings.pinHash = await sha256Hex(pin);
        isUnlocked = true;
        document.getElementById('pin-input').value = '';
        persistState();
        alert('PIN ativado com sucesso.');
        break;
      }
      case 'remove-pin':
        state.settings.pinHash = null;
        persistState();
        alert('PIN removido.');
        break;
      case 'unlock-pin': {
        const entered = (document.getElementById('pin-unlock-input').value || '').trim();
        const hash = await sha256Hex(entered);
        if (hash === state.settings.pinHash) {
          isUnlocked = true;
          hideOverlay('pin-overlay');
          document.getElementById('pin-error').textContent = '';
          document.getElementById('pin-unlock-input').value = '';
        } else {
          document.getElementById('pin-error').textContent = 'PIN incorreto.';
        }
        break;
      }
      case 'export-backup':
        await exportBackup();
        break;
      case 'print-chronicles':
        window.print();
        break;
      case 'reload-app':
        window.location.reload();
        break;
      case 'reset-all':
        if (window.confirm('Apagar todo o progresso, histórico, bestiário e ajustes locais?')) {
          localStorage.removeItem(STORAGE_KEY);
          state = defaultState();
          renderAll();
          hideOverlay('pin-overlay');
          hideOverlay('gameover-overlay');
          hideOverlay('event-overlay');
          document.getElementById('runtime-error-box').style.display = 'none';
        }
        break;
    }
  });

  document.addEventListener('change', (event) => {
    const el = event.target.closest('[data-action]');
    if (!el) return;
    const action = el.getAttribute('data-action');

    if (action === 'toggle-setting') {
      const key = el.getAttribute('data-key');
      state.settings[key] = !!el.checked;
      if (key === 'sound' && window.ScoundrelAudio) {
        window.ScoundrelAudio.setEnabled(!!el.checked);
      }
      persistState();
    } else if (action === 'filter-history') {
      historyFilter = el.value;
      renderChronicles();
    } else if (action === 'import-backup') {
      importBackup(el.files[0]);
      el.value = '';
    }
  });

  // Gesto de Swipe na área da sala
  (function initRoomSwipe() {
    let startX = 0;
    let startY = 0;
    const roomEl = document.getElementById('room-section');
    if (!roomEl) return;

    roomEl.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    }, { passive: true });

    roomEl.addEventListener('touchend', (e) => {
      if (e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) > 90 && Math.abs(dy) < 50 && dx < 0) {
        fleeRoom();
      }
    }, { passive: true });
  })();

  // PWA Install Prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const btn = document.getElementById('install-btn');
    if (btn) btn.style.display = 'inline-block';
  });

  const installBtn = document.getElementById('install-btn');
  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      installBtn.style.display = 'none';
    });
  }

  window.addEventListener('error', (e) => {
    showRuntimeError(e.message || 'Erro inesperado.');
  });

  window.addEventListener('load', () => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('./sw.js')
        .then((reg) => {
          if (reg && typeof reg.update === 'function') reg.update();
        })
        .catch(() => {});
    }
  });

  // Init
  renderAll();
  if (!state.settings.onboardingDone) {
    showOverlay('onboarding-overlay');
  }
  if (state.settings.pinHash && !isUnlocked) {
    showOverlay('pin-overlay');
  }
})();
