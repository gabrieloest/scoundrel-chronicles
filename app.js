(function () {
  "use strict";

  const STORAGE_KEY = "scoundrel_chronicles_state_v1";
  const SCHEMA_VERSION = 14;
  const XP_THRESHOLDS = [25, 55, 90];

  const CLASS_INFO = {
    rogue: { name: "Ladino", maxHp: 20 },
    paladin: { name: "Paladino", maxHp: 22 },
    barbarian: { name: "Bárbaro", maxHp: 20 },
    alchemist: { name: "Alquimista", maxHp: 20 },
  };

  const BLESSING_POOL = [
    {
      id: "vitality",
      label: "Vigor Antigo",
      desc: "+2 Vida Máx. e cura +2 HP",
    },
    {
      id: "sharpen",
      label: "Afiar Lâmina",
      desc: "+1 de força na arma equipada (ou +3 HP se desarmado)",
    },
    {
      id: "cleanse",
      label: "Purificar Aço",
      desc: "Limpa o histórico de abates da arma atual",
    },
    { id: "rest", label: "Fôlego do Abismo", desc: "Cura +5 HP imediatamente" },
  ];

  const ACHIEVEMENTS = [
    {
      id: "first_blood",
      title: "Primeiro Sangue",
      desc: "Abata 10 monstros em uma única run.",
    },
    {
      id: "survivor",
      title: "Sobrevivente",
      desc: "Vença uma partida em qualquer modo.",
    },
    {
      id: "unscathed",
      title: "Lenda Intacta",
      desc: "Vença com a Vida no máximo.",
    },
    {
      id: "barehanded",
      title: "Mãos Vazias",
      desc: "Vença sem equipar nenhuma arma.",
    },
    {
      id: "daily_runner",
      title: "Viajante do Dia",
      desc: "Complete um Desafio Diário.",
    },
  ];

  let deferredInstallPrompt = null;
  let isUnlocked = false;
  let historyFilter = "all";
  let state = null;

  function getTodaySeed() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `DIARIO-${y}-${m}-${day}`;
  }

  function defaultCurses() {
    return {
      cursedHp: false,
      abyssFury: false,
      thirst: false,
    };
  }

  function defaultSettings() {
    return {
      haptics: true,
      sound: true,
      confirmBarehanded: true,
      mode: "classic",
      heroClass: "rogue",
      curses: defaultCurses(),
      onboardingDone: false,
      pinHash: null,
    };
  }

  function defaultState() {
    const settings = defaultSettings();
    return {
      version: SCHEMA_VERSION,
      settings,
      bestiary: {},
      achievements: {},
      history: [],
      game: createFreshGame("", "classic", "rogue", false, settings.curses),
    };
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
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
    ["S", "C"].forEach((suit) => {
      for (let rank = 2; rank <= 14; rank++) {
        deck.push({ id: `${suit}-${rank}`, suit, rank, type: "monster" });
      }
    });
    for (let rank = 2; rank <= 10; rank++) {
      deck.push({ id: `D-${rank}`, suit: "D", rank, type: "weapon" });
    }
    for (let rank = 2; rank <= 10; rank++) {
      deck.push({ id: `H-${rank}`, suit: "H", rank, type: "potion" });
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

  function createFreshGame(seedText, mode, heroClass, isDaily, cursesInput) {
    const useMode = mode === "chronicles" ? "chronicles" : "classic";
    const useClass = CLASS_INFO[heroClass] ? heroClass : "rogue";
    const curses = Object.assign(defaultCurses(), cursesInput || {});
    let maxHp =
      useMode === "chronicles" ? CLASS_INFO[useClass]?.maxHp || 20 : 20;
    if (curses.cursedHp) maxHp = Math.max(10, maxHp - 4);

    const deck = shuffleDeck(buildDeck(), seedText || "");
    const room = [];
    while (room.length < 4 && deck.length > 0) {
      room.push(deck.shift());
    }
    const hiddenCardId =
      useMode === "chronicles" && room.length === 4 ? room[3].id : null;

    return {
      mode: useMode,
      heroClass: useClass,
      isDaily: !!isDaily,
      curses,
      maxHp,
      hp: maxHp,
      torch: 100,
      xp: 0,
      level: 0,
      deck,
      room,
      carriedCardId: null,
      hiddenCardId,
      weapon: null,
      equippedAnyWeapon: false,
      potionUsedThisRoom: false,
      fledLastRoom: false,
      shrineTriggeredThisRoom: false,
      rogueDoubleFleeUsed: false,
      barbarianSmashReady: false,
      barbarianSmashUsed: false,
      storedPotion: null,
      roomsCleared: 0,
      monstersSlainRun: 0,
      slainBy: null,
      lastCardResolved: null,
      chronicle: "",
      status: "playing",
      score: 0,
      seed: seedText || "",
      logs: [
        `Você desce${isDaily ? " no Desafio Diário" : ""} no modo ${useMode === "chronicles" ? "Crônicas (" + CLASS_INFO[useClass].name + ")" : "Clássico"}.`,
      ],
      startedAt: new Date().toISOString(),
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      const mergedSettings = Object.assign(
        base.settings,
        parsed.settings || {},
      );
      mergedSettings.curses = Object.assign(
        defaultCurses(),
        (parsed.settings && parsed.settings.curses) || {},
      );
      return {
        version: SCHEMA_VERSION,
        settings: mergedSettings,
        bestiary:
          parsed.bestiary && typeof parsed.bestiary === "object"
            ? parsed.bestiary
            : {},
        achievements:
          parsed.achievements && typeof parsed.achievements === "object"
            ? parsed.achievements
            : {},
        history: Array.isArray(parsed.history) ? parsed.history : [],
        game:
          parsed.game && Array.isArray(parsed.game.deck)
            ? Object.assign(base.game, parsed.game)
            : base.game,
      };
    } catch (err) {
      return defaultState();
    }
  }

  state = loadState();

  function persistState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      showRuntimeError(
        "Não foi possível salvar no armazenamento local: " + err.message,
      );
    }
  }

  function vibrate(ms) {
    if (state.settings.haptics && navigator.vibrate) {
      try {
        navigator.vibrate(ms);
      } catch (_) {}
    }
  }

  function suitSymbol(suit) {
    return suit === "S" ? "♠" : suit === "C" ? "♣" : suit === "D" ? "♦" : "♥";
  }

  function rankLabel(rank) {
    if (rank === 11) return "J";
    if (rank === 12) return "Q";
    if (rank === 13) return "K";
    if (rank === 14) return "A";
    return String(rank);
  }

  function getFloorName(roomsCleared) {
    if (roomsCleared < 4) return "Andar I • Catacumbas";
    if (roomsCleared < 8) return "Andar II • Minas de Moria";
    return "Andar III • Santuário do Abismo";
  }

  function addLog(msg) {
    state.game.logs.unshift(msg);
    if (state.game.logs.length > 25) state.game.logs.length = 25;
  }

  function unlockAchievement(id) {
    if (!state.achievements[id]) {
      state.achievements[id] = true;
      const ach = ACHIEVEMENTS.find((a) => a.id === id);
      if (ach) addLog(`Conquista desbloqueada: ${ach.title}!`);
    }
  }

  function recordBestiary(card, outcome) {
    if (!card || card.type !== "monster") return;
    if (!state.bestiary[card.id]) {
      state.bestiary[card.id] = { seen: true, slain: 0, deaths: 0 };
    }
    const entry = state.bestiary[card.id];
    entry.seen = true;
    if (outcome === "slain") entry.slain += 1;
    if (outcome === "death") entry.deaths += 1;
  }

  function weaponLimit(weapon) {
    if (!weapon || !weapon.slain || weapon.slain.length === 0) return Infinity;
    return weapon.slain[weapon.slain.length - 1].rank;
  }

  function canUseWeaponOn(weapon, monster) {
    if (!weapon) return false;
    if (state.game.barbarianSmashReady) return true;
    return monster.rank <= weaponLimit(weapon);
  }

  function remainingMonstersSum(game) {
    const all = game.deck.concat(game.room);
    return all.reduce(
      (sum, c) => (c.type === "monster" ? sum + c.rank : sum),
      0,
    );
  }

  function generateChronicle(g, status) {
    const modeTag =
      g.mode === "chronicles"
        ? ` como ${CLASS_INFO[g.heroClass]?.name || "Herói"}`
        : "";
    const weaponText = g.weapon
      ? `empunhando ${window.ScoundrelArt.getCardTitle(g.weapon.card)} (${g.weapon.card.rank}♦)`
      : "de mãos vazias";

    if (status === "victory") {
      if (g.hp >= g.maxHp) {
        return `Lenda intacta${modeTag}! Após atravessar ${g.roomsCleared} salões e abater ${g.monstersSlainRun} criaturas, você emergiu do abismo sem um arranhão, ${weaponText}.`;
      }
      return `Sobrevivente do abismo${modeTag}: com apenas ${g.hp} de Vida restante e ${g.monstersSlainRun} inimigos caídos, você conquistou a masmorra ${weaponText}.`;
    }

    const killer = g.slainBy
      ? window.ScoundrelArt.getCardTitle(g.slainBy)
      : "a escuridão";
    return `No ${g.roomsCleared + 1}º salão${modeTag}, após derrotar ${g.monstersSlainRun} criaturas, seu sangue escorreu diante de ${killer} enquanto lutava ${weaponText}.`;
  }

  function buildShareText(run) {
    const resIcon = run.status === "victory" ? "🏆 VITÓRIA" : "💀 DERROTA";
    const modeName = run.mode === "chronicles" ? "Crônicas" : "Clássico";
    return [
      `Scoundrel Chronicles — ${resIcon}`,
      `Modo: ${modeName} | Pontos: ${run.score}`,
      `Salas: ${run.roomsCleared} | HP: ${run.hp}`,
      `Seed: ${run.seed || "aleatório"}`,
    ].join("\n");
  }

  async function copyShareText(run) {
    const text = buildShareText(run);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        notify("📋 Resumo copiado!", "heal");
        return;
      }
    } catch (_) {}
    window.prompt("Copie o resumo da sua run:", text);
  }

  function finalizeGame(status) {
    const g = state.game;
    g.status = status;
    if (status === "defeat") {
      g.score = g.hp - remainingMonstersSum(g);
      addLog(`Derrota! Pontuação final: ${g.score}.`);
      if (window.ScoundrelAudio) window.ScoundrelAudio.defeat();
    } else {
      let score = g.hp;
      if (
        g.hp === g.maxHp &&
        g.lastCardResolved &&
        g.lastCardResolved.type === "potion"
      ) {
        score += g.lastCardResolved.rank;
      }
      g.score = score;
      addLog(`Vitória! Masmorra limpa com ${g.score} pontos.`);
      if (window.ScoundrelAudio) window.ScoundrelAudio.victory();
      unlockAchievement("survivor");
      if (g.hp >= g.maxHp) unlockAchievement("unscathed");
      if (!g.equippedAnyWeapon) unlockAchievement("barehanded");
    }

    if (g.isDaily) unlockAchievement("daily_runner");
    g.chronicle = generateChronicle(g, status);

    state.history.unshift({
      id: Date.now(),
      date: new Date().toISOString(),
      status,
      score: g.score,
      hp: g.hp,
      roomsCleared: g.roomsCleared,
      seed: g.seed || "aleatório",
      mode: g.mode,
      isDaily: !!g.isDaily,
      chronicle: g.chronicle,
    });
    if (state.history.length > 100) state.history.length = 100;

    persistState();
    showGameOverOverlay();
  }

  function checkLevelUp() {
    const g = state.game;
    if (g.mode !== "chronicles" || g.status !== "playing") return;
    const nextThreshold = XP_THRESHOLDS[g.level];
    if (nextThreshold && g.xp >= nextThreshold) {
      g.level += 1;
      const shuffled = BLESSING_POOL.slice().sort(() => Math.random() - 0.5);
      const choices = shuffled.slice(0, 2);
      const container = document.getElementById("blessing-options");
      if (container) {
        container.innerHTML = choices
          .map(
            (b) => `
          <button class="btn btn-primary" type="button" data-action="pick-blessing" data-blessing-id="${b.id}">
            <strong>${b.label}</strong><br/>
            <span style="font-size:0.76rem;font-weight:400;">${b.desc}</span>
          </button>
        `,
          )
          .join("");
      }
      showOverlay("blessing-overlay");
    }
  }

  function applyBlessing(id) {
    const g = state.game;
    if (id === "vitality") {
      g.maxHp += 2;
      g.hp = Math.min(g.maxHp, g.hp + 2);
      addLog("Bênção Vigor Antigo: +2 HP máximo e +2 HP atual.");
    } else if (id === "sharpen") {
      if (g.weapon) {
        g.weapon.card.rank += 1;
        addLog("Bênção Afiar Lâmina: sua arma agora vale +1.");
      } else {
        g.hp = Math.min(g.maxHp, g.hp + 3);
        addLog("Bênção Afiar Lâmina (desarmado): recuperou +3 HP.");
      }
    } else if (id === "cleanse") {
      if (g.weapon) {
        g.weapon.slain = [];
        addLog("Bênção Purificar Aço: histórico da arma limpo!");
      } else {
        g.hp = Math.min(g.maxHp, g.hp + 3);
        addLog("Bênção Purificar Aço (desarmado): recuperou +3 HP.");
      }
    } else if (id === "rest") {
      g.hp = Math.min(g.maxHp, g.hp + 5);
      addLog("Bênção Fôlego do Abismo: recuperou +5 HP.");
    }
    if (window.ScoundrelAudio) window.ScoundrelAudio.potion();
    triggerFx("✨ Bênção!", "gold", false);
    hideOverlay("blessing-overlay");
    persistState();
    renderAll();
  }

  function checkShrineEvent() {
    const g = state.game;
    if (
      g.status !== "playing" ||
      g.shrineTriggeredThisRoom ||
      g.room.length !== 4
    )
      return;
    const weapons = g.room.filter((c) => c.type === "weapon").length;
    const potions = g.room.filter((c) => c.type === "potion").length;
    if (weapons === 2 && potions === 2) {
      g.shrineTriggeredThisRoom = true;
      showOverlay("event-overlay");
    }
  }

  function advanceRoomIfNeeded() {
    const g = state.game;
    if (g.status !== "playing") return;

    if (g.room.length === 0 && g.deck.length === 0) {
      finalizeGame("victory");
      return;
    }

    if (g.room.length <= 1 && g.deck.length > 0) {
      g.carriedCardId = g.room.length === 1 ? g.room[0].id : null;
      g.roomsCleared += 1;
      g.potionUsedThisRoom = false;
      g.fledLastRoom = false;
      g.shrineTriggeredThisRoom = false;

      if (g.mode === "chronicles") {
        g.torch = Math.max(0, (g.torch ?? 100) - 10);
        if (g.torch === 0) {
          addLog("A tocha se apagou! Monstros causam +1 de dano na escuridão.");
        }
      }

      while (g.room.length < 4 && g.deck.length > 0) {
        g.room.push(g.deck.shift());
      }
      g.hiddenCardId =
        g.mode === "chronicles" && g.room.length === 4 ? g.room[3].id : null;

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
    if (g.hiddenCardId === cardId) g.hiddenCardId = null;
    return card;
  }

  function revealHiddenIfAny() {
    const g = state.game;
    if (g.hiddenCardId) {
      const hidden = g.room.find((c) => c.id === g.hiddenCardId);
      g.hiddenCardId = null;
      if (hidden) {
        addLog(
          `Carta oculta revelada: ${window.ScoundrelArt.getCardTitle(hidden)} (${rankLabel(hidden.rank)}${suitSymbol(hidden.suit)}).`,
        );
      }
    }
  }

  function pulseHudClass(cls) {
    const hud = document.getElementById("hud-section");
    if (!hud) return;
    hud.classList.remove(cls);
    void hud.offsetWidth;
    hud.classList.add(cls);
  }

  function triggerFx(text, type, strongShake) {
    const toast = document.getElementById("fx-toast");
    const vig = document.getElementById("fx-vignette");
    if (toast) {
      toast.textContent = text;
      toast.className = "";
      void toast.offsetWidth;
      toast.classList.add("show", type || "gold");
    }
    if (vig) {
      vig.className = "";
      void vig.offsetWidth;
      vig.classList.add(type || "gold");
    }
    if (strongShake) {
      const room = document.getElementById("room-section");
      if (room) {
        room.classList.remove("room-shake");
        void room.offsetWidth;
        room.classList.add("room-shake");
      }
    }
  }

  async function resolveCard(cardId, useWeapon) {
    const g = state.game;
    if (g.status !== "playing") return;
    if (g.hiddenCardId === cardId) {
      addLog("Resolva outra carta primeiro para revelar a emboscada!");
      renderLogs();
      return;
    }
    const card = g.room.find((c) => c.id === cardId);
    if (!card) return;

    const darkPenalty =
      g.mode === "chronicles" && (g.torch ?? 100) === 0 ? 1 : 0;

    if (card.type === "weapon") {
      removeCardFromRoom(cardId);
      g.weapon = { card, slain: [] };
      g.equippedAnyWeapon = true;
      g.barbarianSmashReady = false;
      g.lastCardResolved = card;
      addLog(
        `Equipou ${window.ScoundrelArt.getCardTitle(card)} (${card.rank}♦).`,
      );
      if (window.ScoundrelAudio) window.ScoundrelAudio.equipWeapon();
      vibrate(25);
      pulseHudClass("weapon-glow");
      triggerFx(`⚔️ ${card.rank}♦ Equipada`, "gold", false);
      revealHiddenIfAny();
    } else if (card.type === "potion") {
      removeCardFromRoom(cardId);
      g.lastCardResolved = card;
      const thirstBlocked = g.curses && g.curses.thirst && g.hp > 15;
      if (g.potionUsedThisRoom) {
        if (
          g.mode === "chronicles" &&
          g.heroClass === "alchemist" &&
          !g.storedPotion
        ) {
          g.storedPotion = card;
          addLog(`Alquimista: guardou ${card.rank}♥ no cinto!`);
          triggerFx(`Guardou ${card.rank}♥`, "gold", false);
        } else {
          addLog(`Poção descartada (${card.rank}♥): já usou 1 nesta sala.`);
        }
        if (window.ScoundrelAudio) window.ScoundrelAudio.cardFlip();
      } else if (thirstBlocked) {
        addLog(
          `Maldição da Sede: poção descartada (${card.rank}♥) pois HP > 15.`,
        );
        if (window.ScoundrelAudio) window.ScoundrelAudio.cardFlip();
      } else {
        const bonus =
          g.mode === "chronicles" && g.heroClass === "paladin" ? 1 : 0;
        const before = g.hp;
        g.hp = Math.min(g.maxHp, g.hp + card.rank + bonus);
        g.potionUsedThisRoom = true;
        const healed = g.hp - before;
        addLog(
          `Bebeu ${window.ScoundrelArt.getCardTitle(card)}: +${healed} HP${bonus ? " (+1 Paladino)" : ""}.`,
        );
        if (window.ScoundrelAudio) window.ScoundrelAudio.potion();
        triggerFx(`+${healed} HP`, "heal", false);
      }
      vibrate(20);
      revealHiddenIfAny();
    } else if (card.type === "monster") {
      const allowed = useWeapon && canUseWeaponOn(g.weapon, card);
      if (!allowed && useWeapon) return;

      const abyssPenalty =
        !allowed && g.curses && g.curses.abyssFury && card.suit === "S" ? 1 : 0;
      const totalAttack = card.rank + darkPenalty + abyssPenalty;

      if (!useWeapon && g.weapon && state.settings.confirmBarehanded) {
        const ok = await showConfirm(
          "Combate Desarmado",
          `Enfrentar ${window.ScoundrelArt.getCardTitle(card)} (${totalAttack}) desarmado e receber ${totalAttack} de dano?`,
          { okText: "Enfrentar", cancelText: "Voltar", danger: true },
        );
        if (!ok) return;
      }

      removeCardFromRoom(cardId);
      g.lastCardResolved = card;

      let dmg = totalAttack;
      if (allowed) {
        if (g.barbarianSmashReady) {
          const smashVal = g.weapon.card.rank * 2;
          dmg = Math.max(0, totalAttack - smashVal);
          addLog(
            `FÚRIA BÁRBARA! Quebrou ${g.weapon.card.rank}♦ (força ${smashVal}) contra ${window.ScoundrelArt.getCardTitle(card)}. Dano: ${dmg}.`,
          );
          g.weapon = null;
          g.barbarianSmashReady = false;
          g.barbarianSmashUsed = true;
        } else {
          dmg = Math.max(0, totalAttack - g.weapon.card.rank);
          g.weapon.slain.push(card);
          addLog(
            `Abateu ${window.ScoundrelArt.getCardTitle(card)} (${card.rank}${suitSymbol(card.suit)}) com arma. Dano: ${dmg}.`,
          );
        }
        if (window.ScoundrelAudio) window.ScoundrelAudio.slash(dmg > 0);
      } else {
        addLog(
          `Combateu ${window.ScoundrelArt.getCardTitle(card)} (${card.rank}${suitSymbol(card.suit)}) desarmado. Dano: ${dmg}${abyssPenalty ? " (+1 Fúria)" : ""}.`,
        );
        if (window.ScoundrelAudio) window.ScoundrelAudio.hit();
      }

      g.hp -= dmg;
      if (dmg > 0) {
        vibrate([35, 30, 35]);
        pulseHudClass("shake");
        triggerFx(`−${dmg} HP`, "dmg", dmg >= 5);
      } else {
        triggerFx("⚔️ Bloqueado!", "gold", false);
      }

      if (g.hp <= 0) {
        g.slainBy = card;
        recordBestiary(card, "death");
        finalizeGame("defeat");
        renderAll();
        return;
      } else {
        g.monstersSlainRun += 1;
        g.xp += card.rank;
        recordBestiary(card, "slain");
        if (g.monstersSlainRun >= 10) unlockAchievement("first_blood");
        checkLevelUp();
      }
      revealHiddenIfAny();
    }

    advanceRoomIfNeeded();
    persistState();
    renderAll();
  }

  function fleeRoom() {
    const g = state.game;
    if (g.status !== "playing") return;
    const canDoubleFlee =
      g.mode === "chronicles" &&
      g.heroClass === "rogue" &&
      !g.rogueDoubleFleeUsed;
    if (g.fledLastRoom && !canDoubleFlee) {
      addLog("Você não pode fugir de duas salas seguidas!");
      renderLogs();
      return;
    }
    if (g.room.length !== 4) {
      addLog("Só é possível fugir com as 4 cartas ainda na sala.");
      renderLogs();
      return;
    }
    if (g.fledLastRoom && canDoubleFlee) {
      g.rogueDoubleFleeUsed = true;
      addLog("Ladino usou Fuga Dupla!");
    }
    if (g.mode === "chronicles") {
      g.torch = Math.max(0, (g.torch ?? 100) - 20);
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
    g.hiddenCardId =
      g.mode === "chronicles" && g.room.length === 4 ? g.room[3].id : null;
    addLog(
      `Você fugiu! As 4 cartas voltaram ao fundo.${g.mode === "chronicles" ? " Tocha -20%." : ""}`,
    );
    if (window.ScoundrelAudio) window.ScoundrelAudio.flee();
    vibrate(25);
    triggerFx("💨 Fuga!", "gold", false);
    checkShrineEvent();
    persistState();
    renderAll();
  }

  function startNewRun(seedText, overrideMode, isDaily) {
    const modeEl = document.getElementById("opt-mode");
    const classEl = document.getElementById("opt-class");
    const selectedMode =
      overrideMode ||
      (modeEl ? modeEl.value : state.settings.mode || "classic");
    const selectedClass = classEl
      ? classEl.value
      : state.settings.heroClass || "rogue";

    state.settings.mode = selectedMode;
    state.settings.heroClass = selectedClass;

    state.game = createFreshGame(
      seedText || "",
      selectedMode,
      selectedClass,
      !!isDaily,
      state.settings.curses,
    );
    hideOverlay("gameover-overlay");
    hideOverlay("event-overlay");
    hideOverlay("blessing-overlay");
    if (window.ScoundrelAudio) window.ScoundrelAudio.cardFlip();
    persistState();
    renderAll();
    switchView("dungeon");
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

  function renderModeBadge() {
    const label = document.getElementById("active-mode-label");
    const btn = document.getElementById("quick-mode-btn");
    const isChron = state.game.mode === "chronicles";
    if (label) {
      const dailyTag = state.game.isDaily ? " • Diário" : "";
      label.textContent =
        (isChron
          ? `Crônicas (${CLASS_INFO[state.game.heroClass]?.name || "Ladino"})`
          : "Clássico") + dailyTag;
    }
    if (btn) {
      btn.textContent = isChron ? "Mudar p/ Clássico" : "Jogar Crônicas";
    }
  }

  function renderHud() {
    const g = state.game;
    const el = document.getElementById("hud-section");
    const hpPct = Math.max(0, Math.min(100, (g.hp / g.maxHp) * 100));
    const lim = weaponLimit(g.weapon);
    const limText = !g.weapon
      ? "—"
      : g.barbarianSmashReady
        ? "FÚRIA (x2)"
        : lim === Infinity
          ? "Sem limite"
          : `≤ ${lim}`;
    const canDoubleFlee =
      g.mode === "chronicles" &&
      g.heroClass === "rogue" &&
      !g.rogueDoubleFleeUsed;
    const fleeBadge =
      g.fledLastRoom && !canDoubleFlee
        ? '<span class="badge warn">Fuga bloqueada</span>'
        : '<span class="badge ok">Pode fugir</span>';

    const slainHtml =
      g.weapon && g.weapon.slain.length > 0
        ? g.weapon.slain
            .map(
              (m) =>
                `<span class="pill">${rankLabel(m.rank)}${suitSymbol(m.suit)}</span>`,
            )
            .join("")
        : '<span style="color:var(--text-muted);font-size:0.75rem;">Nenhum abate</span>';

    const notchesHtml = g.weapon
      ? `<div class="weapon-durability">
           <span style="font-size:0.7rem;color:var(--text-muted);">Ranhuras (${g.weapon.slain.length}):</span>
           <div class="notch-bar">${g.weapon.slain.length > 0 ? g.weapon.slain.map(() => '<span class="notch blood"></span>').join("") : '<span class="notch"></span>'}</div>
         </div>`
      : "";

    let torchHtml = "";
    let classBarHtml = "";
    if (g.mode === "chronicles") {
      const torch = g.torch ?? 100;
      const floorName = getFloorName(g.roomsCleared);
      torchHtml = `
        <div class="torch-row">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="color:${torch === 0 ? "#fda4af" : "#facc15"};font-weight:600;">${torch === 0 ? "Escuridão (+1 dano)" : "Tocha: " + torch + "%"}</span>
            <span style="color:var(--text-muted);">${floorName}</span>
          </div>
          <div class="torch-bar"><div class="torch-fill" style="width:${torch}%"></div></div>
        </div>
      `;

      const nextXp = XP_THRESHOLDS[g.level] || g.xp || 1;
      const xpPct = Math.min(100, Math.round((g.xp / nextXp) * 100));
      let actionBtn = "";
      if (g.heroClass === "barbarian" && g.weapon && !g.barbarianSmashUsed) {
        actionBtn = `<button class="btn btn-sm ${g.barbarianSmashReady ? "btn-danger" : "btn-primary"}" type="button" data-action="barbarian-smash">${g.barbarianSmashReady ? "Fúria Armado!" : "Quebrar Arma"}</button>`;
      } else if (g.heroClass === "alchemist" && g.storedPotion) {
        actionBtn = `<button class="btn btn-primary btn-sm" type="button" data-action="drink-stored">Beber ${g.storedPotion.rank}♥</button>`;
      }
      classBarHtml = `
        <div class="class-bar">
          <div style="flex:1;">
            <strong style="color:var(--accent);">${CLASS_INFO[g.heroClass]?.name || "Herói"}</strong> • XP ${g.xp}${XP_THRESHOLDS[g.level] ? "/" + XP_THRESHOLDS[g.level] : " (MÁX)"}
            <div class="xp-bar"><div class="xp-fill" style="width:${xpPct}%"></div></div>
          </div>
          ${actionBtn}
        </div>
      `;
    }

    el.innerHTML = `
      <div class="hud">
        <div class="hero-portrait">${window.ScoundrelArt.getHeroPortraitHtml(g.hp, !!g.weapon)}</div>
        <div class="hud-stats">
          <div class="hud-row">
            <strong>Vida: ${g.hp} / ${g.maxHp}</strong>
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
          ${g.weapon ? `${g.weapon.card.rank}♦ (limite ${limText})` : "Desarmado"}
        </div>
        <div class="slain-pills">${slainHtml}</div>
      </div>
      ${notchesHtml}
      ${torchHtml}
      ${classBarHtml}
    `;
  }

  function renderRoom() {
    const g = state.game;
    const el = document.getElementById("room-section");
    const canDoubleFlee =
      g.mode === "chronicles" &&
      g.heroClass === "rogue" &&
      !g.rogueDoubleFleeUsed;
    const canFlee =
      g.status === "playing" &&
      (!g.fledLastRoom || canDoubleFlee) &&
      g.room.length === 4;
    const darkPenalty =
      g.mode === "chronicles" && (g.torch ?? 100) === 0 ? 1 : 0;

    const cardsHtml = g.room
      .map((card) => {
        if (g.hiddenCardId === card.id) {
          return `
          <article class="card-tile hidden-card">
            <div class="card-back">
              <div class="card-back-rune">?</div>
              <div style="font-size:0.78rem;font-weight:700;">Emboscada</div>
              <div style="font-size:0.68rem;color:var(--text-muted);">Resolva outra carta para revelar</div>
            </div>
          </article>
        `;
        }

        const carried = g.carriedCardId === card.id ? " carried" : "";
        const title = window.ScoundrelArt.getCardTitle(card);
        const art = window.ScoundrelArt.getCardArtHtml(card);
        let meta = "";
        let actions = "";

        if (card.type === "monster") {
          const wAllowed = canUseWeaponOn(g.weapon, card);
          const abyssPenalty =
            g.curses && g.curses.abyssFury && card.suit === "S" ? 1 : 0;
          const bareAttack = card.rank + darkPenalty + abyssPenalty;
          const weaponAttack = card.rank + darkPenalty;
          const effWeapon =
            g.barbarianSmashReady && g.weapon
              ? g.weapon.card.rank * 2
              : g.weapon
                ? g.weapon.card.rank
                : 0;
          const wDmg = wAllowed
            ? Math.max(0, weaponAttack - effWeapon)
            : bareAttack;
          meta = `Dano base: ${card.rank}${darkPenalty ? " (+1 escuro)" : ""}${abyssPenalty ? " (+1 ♠ desarmado)" : ""}`;
          if (wAllowed) {
            actions += `<button class="btn btn-primary btn-sm" type="button" data-action="play-weapon" data-card-id="${card.id}">${g.barbarianSmashReady ? "Fúria" : "Usar arma"} (dano ${wDmg})</button>`;
          } else if (g.weapon) {
            meta += ` • Acima do limite (${weaponLimit(g.weapon)})`;
          }
          actions += `<button class="btn btn-danger btn-sm" type="button" data-action="play-bare" data-card-id="${card.id}">Desarmado (dano ${bareAttack})</button>`;
        } else if (card.type === "weapon") {
          meta = `Reduz dano em ${card.rank}`;
          actions = `<button class="btn btn-primary btn-sm" type="button" data-action="play-bare" data-card-id="${card.id}">Equipar ${card.rank}♦</button>`;
        } else {
          const thirstBlocked = g.curses && g.curses.thirst && g.hp > 15;
          meta = thirstBlocked
            ? "Sede (HP > 15)"
            : g.potionUsedThisRoom
              ? "Já usou poção"
              : `Cura até +${card.rank} HP`;
          const label = thirstBlocked
            ? "Descartar"
            : g.potionUsedThisRoom
              ? g.mode === "chronicles" &&
                g.heroClass === "alchemist" &&
                !g.storedPotion
                ? "Guardar"
                : "Descartar"
              : "Beber";
          actions = `<button class="btn btn-sm" type="button" data-action="play-bare" data-card-id="${card.id}">${label} ${card.rank}♥</button>`;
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
      })
      .join("");

    const hintHtml = canFlee
      ? '<div class="swipe-hint">← Deslize a sala para a esquerda para fugir</div>'
      : "";

    el.innerHTML = `
      <div class="room-controls" style="margin-bottom:10px;">
        <h2 class="serif" style="font-size:1rem;color:var(--accent);">Sala Atual (${g.room.length})</h2>
        <button class="btn btn-sm" type="button" data-action="flee-room" ${canFlee ? "" : "disabled"}>Fugir da Sala</button>
      </div>
      <div class="room-grid">${cardsHtml || '<p style="grid-column:1/-1;text-align:center;color:var(--text-muted);">Sala vazia.</p>'}</div>
      ${hintHtml}
    `;
  }

  function renderLogs() {
    const el = document.getElementById("log-list");
    el.innerHTML = state.game.logs
      .map((l) => `<div class="log-entry">${l}</div>`)
      .join("");
  }

  function renderCompendium() {
    const el = document.getElementById("compendium-gallery");
    const monsters = [];
    ["S", "C"].forEach((suit) => {
      for (let rank = 2; rank <= 14; rank++) {
        monsters.push({ id: `${suit}-${rank}`, suit, rank, type: "monster" });
      }
    });

    el.innerHTML = monsters
      .map((c) => {
        const info = state.bestiary[c.id];
        const unlocked = !!(info && info.seen);
        const name = unlocked ? window.ScoundrelArt.getCardTitle(c) : "???";
        const stats = unlocked
          ? `⚔️ ${info.slain} • 💀 ${info.deaths}`
          : "Não descoberto";
        return `
        <div class="comp-card${unlocked ? "" : " locked"}">
          ${window.ScoundrelArt.getCardArtHtml(c)}
          <div><strong>${rankLabel(c.rank)}${suitSymbol(c.suit)}</strong></div>
          <div style="color:var(--text-muted);">${name}</div>
          <div style="font-size:0.65rem;color:var(--accent);margin-top:2px;">${stats}</div>
        </div>
      `;
      })
      .join("");
  }

  function renderChronicles() {
    const h = state.history;
    const wins = h.filter((r) => r.status === "victory").length;
    const best = h.length ? Math.max(...h.map((r) => r.score)) : 0;
    const rate = h.length ? Math.round((wins / h.length) * 100) : 0;

    document.getElementById("chronicles-kpis").innerHTML = `
      <div class="kpi"><strong>${h.length}</strong><span>Partidas</span></div>
      <div class="kpi"><strong>${wins}</strong><span>Vitórias</span></div>
      <div class="kpi"><strong>${rate}%</strong><span>Taxa de Vitória</span></div>
      <div class="kpi"><strong>${best}</strong><span>Melhor Pontuação</span></div>
    `;

    const achEl = document.getElementById("achievements-grid");
    if (achEl) {
      achEl.innerHTML = ACHIEVEMENTS.map((a) => {
        const ok = !!state.achievements[a.id];
        return `<div class="ach-card${ok ? " unlocked" : ""}"><strong>${ok ? "🏅 " : "🔒 "}${a.title}</strong><span>${a.desc}</span></div>`;
      }).join("");
    }

    const filtered =
      historyFilter === "all" ? h : h.filter((r) => r.status === historyFilter);
    const listEl = document.getElementById("history-list");
    if (filtered.length === 0) {
      listEl.innerHTML =
        '<p style="color:var(--text-muted);font-size:0.84rem;text-align:center;">Nenhuma run registrada neste filtro.</p>';
      return;
    }
    listEl.innerHTML = filtered
      .map((r) => {
        const dateStr = new Date(r.date).toLocaleDateString("pt-BR");
        const badge =
          r.status === "victory"
            ? '<span class="badge ok">Vitória</span>'
            : '<span class="badge warn">Derrota</span>';
        const dailyBadge = r.isDaily
          ? '<span class="badge daily" style="margin-left:4px;">Diário</span>'
          : "";
        const quote = r.chronicle
          ? `<div class="chronicle-quote">${r.chronicle}</div>`
          : "";
        return `
        <div class="history-item history-item-col">
          <div class="history-head">
            <div>
              <div>${badge}${dailyBadge} <strong style="margin-left:6px;">${r.score} pts</strong></div>
              <div style="font-size:0.74rem;color:var(--text-muted);margin-top:3px;">${dateStr} • Salas: ${r.roomsCleared} • Seed: ${r.seed}</div>
            </div>
            <button class="btn btn-sm no-print" type="button" data-action="share-run" data-run-id="${r.id}">Copiar</button>
          </div>
          ${quote}
        </div>
      `;
      })
      .join("");
  }

  function renderSettings() {
    document.getElementById("opt-haptics").checked = !!state.settings.haptics;
    const soundEl = document.getElementById("opt-sound");
    if (soundEl) soundEl.checked = state.settings.sound !== false;
    document.getElementById("opt-confirm-bare").checked =
      !!state.settings.confirmBarehanded;
    const modeEl = document.getElementById("opt-mode");
    if (modeEl) modeEl.value = state.settings.mode || "classic";
    const classEl = document.getElementById("opt-class");
    if (classEl) classEl.value = state.settings.heroClass || "rogue";
    const c = state.settings.curses || {};
    const cHp = document.getElementById("curse-cursed");
    const cAb = document.getElementById("curse-abyss");
    const cTh = document.getElementById("curse-thirst");
    if (cHp) cHp.checked = !!c.cursedHp;
    if (cAb) cAb.checked = !!c.abyssFury;
    if (cTh) cTh.checked = !!c.thirst;
    if (window.ScoundrelAudio) {
      window.ScoundrelAudio.setEnabled(state.settings.sound !== false);
    }
  }

  function renderAll() {
    safeRender(renderModeBadge, "Modo");
    safeRender(renderHud, "HUD");
    safeRender(renderRoom, "Sala");
    safeRender(renderLogs, "Diário");
    safeRender(renderCompendium, "Compêndio");
    safeRender(renderChronicles, "Crônicas");
    safeRender(renderSettings, "Ajustes");
  }

  function switchView(viewName) {
    document
      .querySelectorAll(".view")
      .forEach((v) => v.classList.remove("active"));
    document
      .querySelectorAll(".nav-btn")
      .forEach((b) => b.classList.remove("active"));
    const targetView = document.getElementById(`view-${viewName}`);
    const targetBtn = document.querySelector(
      `.nav-btn[data-view="${viewName}"]`,
    );
    if (targetView) targetView.classList.add("active");
    if (targetBtn) targetBtn.classList.add("active");
  }

  function showOverlay(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add("active");
  }

  function hideOverlay(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove("active");
  }

  function notify(msg, type) {
    triggerFx(msg, type || "gold", false);
  }

  function showConfirm(title, message, options) {
    const opts = options || {};
    return new Promise((resolve) => {
      const overlay = document.getElementById("dialog-overlay");
      const titleEl = document.getElementById("dialog-title");
      const msgEl = document.getElementById("dialog-msg");
      const okBtn = document.getElementById("dialog-ok-btn");
      const cancelBtn = document.getElementById("dialog-cancel-btn");

      if (!overlay || !okBtn || !cancelBtn) {
        resolve(false);
        return;
      }

      titleEl.textContent = title || "Confirmação";
      msgEl.textContent = message || "";
      okBtn.textContent = opts.okText || "Confirmar";
      okBtn.className = `btn btn-sm ${opts.danger ? "btn-danger" : "btn-primary"}`;
      cancelBtn.textContent = opts.cancelText || "Cancelar";
      cancelBtn.style.display = opts.alertOnly ? "none" : "inline-block";

      const cleanup = (result) => {
        okBtn.onclick = null;
        cancelBtn.onclick = null;
        hideOverlay("dialog-overlay");
        resolve(result);
      };

      okBtn.onclick = () => cleanup(true);
      cancelBtn.onclick = () => cleanup(false);
      showOverlay("dialog-overlay");
    });
  }

  function showGameOverOverlay() {
    const g = state.game;
    document.getElementById("go-title").textContent =
      g.status === "victory" ? "Masmorra Conquistada!" : "Você Sucumbiu...";
    document.getElementById("go-desc").textContent =
      g.status === "victory"
        ? `Você sobreviveu com ${g.hp} de Vida após limpar todas as 44 cartas.`
        : `Os monstros restantes cobraram seu preço no abismo.`;
    document.getElementById("go-score").textContent = `Pontuação: ${g.score}`;
    const chronEl = document.getElementById("go-chronicle");
    if (chronEl) chronEl.textContent = g.chronicle || "";
    showOverlay("gameover-overlay");
  }

  function showRuntimeError(msg) {
    const box = document.getElementById("runtime-error-box");
    const txt = document.getElementById("runtime-error-msg");
    if (box && txt) {
      txt.textContent = msg;
      box.style.display = "block";
    }
  }

  // Crypto helpers
  async function sha256Hex(text) {
    if (window.crypto && window.crypto.subtle) {
      const data = new TextEncoder().encode(text);
      const buf = await window.crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
    return "fallback-" + hashString(text).toString(16);
  }

  async function deriveAesKey(password, salt) {
    const enc = new TextEncoder();
    const keyMat = await crypto.subtle.importKey(
      "raw",
      enc.encode(password),
      "PBKDF2",
      false,
      ["deriveKey"],
    );
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
      keyMat,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
  }

  async function exportBackup() {
    const pass = (document.getElementById("backup-pass").value || "").trim();
    const json = JSON.stringify(state);
    let payload = json;
    if (pass && window.crypto && window.crypto.subtle) {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const key = await deriveAesKey(pass, salt);
      const cipher = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        key,
        new TextEncoder().encode(json),
      );
      payload = JSON.stringify({
        encrypted: true,
        salt: btoa(String.fromCharCode(...salt)),
        iv: btoa(String.fromCharCode(...iv)),
        data: btoa(String.fromCharCode(...new Uint8Array(cipher))),
      });
    }
    const blob = new Blob([payload], { type: "application/json" });
    const a = document.createElement("a");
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
        const pass =
          (document.getElementById("backup-pass").value || "").trim() ||
          window.prompt("Digite a senha do backup:");
        if (!pass) return;
        const salt = Uint8Array.from(atob(parsed.salt), (c) => c.charCodeAt(0));
        const iv = Uint8Array.from(atob(parsed.iv), (c) => c.charCodeAt(0));
        const data = Uint8Array.from(atob(parsed.data), (c) => c.charCodeAt(0));
        const key = await deriveAesKey(pass, salt);
        const plain = await crypto.subtle.decrypt(
          { name: "AES-GCM", iv },
          key,
          data,
        );
        imported = JSON.parse(new TextDecoder().decode(plain));
      }
      if (imported && imported.game) {
        state = Object.assign(defaultState(), imported);
        persistState();
        renderAll();
        alert("Backup importado com sucesso!");
      }
    } catch (err) {
      alert("Falha ao importar backup: " + err.message);
    }
  }

  // Event Delegation
  document.addEventListener("click", async (event) => {
    const viewBtn = event.target.closest("[data-view]");
    if (viewBtn) {
      switchView(viewBtn.getAttribute("data-view"));
      return;
    }

    const actionEl = event.target.closest("[data-action]");
    if (!actionEl) return;
    const action = actionEl.getAttribute("data-action");

    switch (action) {
      case "quick-toggle-mode": {
        const nextMode =
          state.game.mode === "chronicles" ? "classic" : "chronicles";
        startNewRun("", nextMode, false);
        break;
      }
      case "start-daily-run":
        startNewRun(getTodaySeed(), null, true);
        break;
      case "new-run":
        startNewRun("", null, false);
        break;
      case "new-seeded-run":
        startNewRun(
          (document.getElementById("seed-input").value || "").trim(),
          null,
          false,
        );
        break;
      case "share-last-run":
        if (state.history[0]) await copyShareText(state.history[0]);
        break;
      case "share-run": {
        const id = Number(actionEl.getAttribute("data-run-id"));
        const found = state.history.find((r) => r.id === id);
        if (found) await copyShareText(found);
        break;
      }
      case "play-weapon":
        resolveCard(actionEl.getAttribute("data-card-id"), true);
        break;
      case "play-bare":
        resolveCard(actionEl.getAttribute("data-card-id"), false);
        break;
      case "flee-room":
        fleeRoom();
        break;
      case "barbarian-smash":
        if (state.game.weapon && !state.game.barbarianSmashUsed) {
          state.game.barbarianSmashReady = !state.game.barbarianSmashReady;
          addLog(
            state.game.barbarianSmashReady
              ? "Fúria Bárbara armada para o próximo golpe!"
              : "Fúria Bárbara cancelada.",
          );
          renderAll();
        }
        break;
      case "drink-stored":
        if (state.game.storedPotion) {
          const p = state.game.storedPotion;
          const before = state.game.hp;
          state.game.hp = Math.min(state.game.maxHp, state.game.hp + p.rank);
          state.game.storedPotion = null;
          const healed = state.game.hp - before;
          addLog(`Alquimista bebeu a poção do cinto: +${healed} HP.`);
          if (window.ScoundrelAudio) window.ScoundrelAudio.potion();
          triggerFx(`+${healed} HP`, "heal", false);
          persistState();
          renderAll();
        }
        break;
      case "pick-blessing":
        applyBlessing(actionEl.getAttribute("data-blessing-id"));
        break;
      case "event-pray":
        state.game.hp = Math.min(state.game.maxHp, state.game.hp + 3);
        addLog("Altar Esquecido: você rezou e recuperou +3 HP.");
        if (window.ScoundrelAudio) window.ScoundrelAudio.potion();
        triggerFx("+3 HP", "heal", false);
        hideOverlay("event-overlay");
        persistState();
        renderAll();
        break;
      case "event-profane":
        state.game.hp = Math.max(1, state.game.hp - 3);
        if (state.game.weapon) {
          state.game.weapon.card.rank += 2;
          addLog(
            "Altar Esquecido: você profanou (-3 HP) e forjou +2 na sua arma!",
          );
          triggerFx("−3 HP • +2♦", "dmg", false);
        } else {
          addLog(
            "Altar Esquecido: você profanou (-3 HP), mas não tinha arma equipada.",
          );
          triggerFx("−3 HP", "dmg", false);
        }
        if (window.ScoundrelAudio) window.ScoundrelAudio.hit();
        hideOverlay("event-overlay");
        persistState();
        renderAll();
        break;
      case "event-ignore":
        addLog("Você ignorou o Altar Esquecido.");
        hideOverlay("event-overlay");
        renderLogs();
        break;
      case "dismiss-onboarding":
        state.settings.onboardingDone = true;
        persistState();
        hideOverlay("onboarding-overlay");
        break;
      case "save-pin": {
        const pin = (document.getElementById("pin-input").value || "").trim();
        if (!/^\d{4}$/.test(pin)) {
          alert("Informe exatamente 4 dígitos numéricos.");
          return;
        }
        state.settings.pinHash = await sha256Hex(pin);
        isUnlocked = true;
        document.getElementById("pin-input").value = "";
        persistState();
        alert("PIN ativado com sucesso.");
        break;
      }
      case "remove-pin":
        state.settings.pinHash = null;
        persistState();
        alert("PIN removido.");
        break;
      case "unlock-pin": {
        const entered = (
          document.getElementById("pin-unlock-input").value || ""
        ).trim();
        const hash = await sha256Hex(entered);
        if (hash === state.settings.pinHash) {
          isUnlocked = true;
          hideOverlay("pin-overlay");
          document.getElementById("pin-error").textContent = "";
          document.getElementById("pin-unlock-input").value = "";
        } else {
          document.getElementById("pin-error").textContent = "PIN incorreto.";
        }
        break;
      }
      case "export-backup":
        await exportBackup();
        break;
      case "print-chronicles":
        window.print();
        break;
      case "reload-app":
        window.location.reload();
        break;
      case "reset-all": {
        const ok = await showConfirm(
          "Resetar Dados",
          "Apagar todo o progresso, histórico, bestiário, conquistas e ajustes locais?",
          { okText: "Apagar tudo", cancelText: "Cancelar", danger: true },
        );
        if (ok) {
          localStorage.removeItem(STORAGE_KEY);
          state = defaultState();
          renderAll();
          hideOverlay("pin-overlay");
          hideOverlay("gameover-overlay");
          hideOverlay("event-overlay");
          hideOverlay("blessing-overlay");
          document.getElementById("runtime-error-box").style.display = "none";
          notify("Dados resetados", "gold");
        }
        break;
      }
    }
  });

  document.addEventListener("change", (event) => {
    const el = event.target.closest("[data-action]");
    if (!el) return;
    const action = el.getAttribute("data-action");

    if (action === "toggle-setting") {
      const key = el.getAttribute("data-key");
      state.settings[key] = !!el.checked;
      if (key === "sound" && window.ScoundrelAudio) {
        window.ScoundrelAudio.setEnabled(!!el.checked);
      }
      persistState();
    } else if (action === "toggle-curse") {
      const key = el.getAttribute("data-key");
      if (!state.settings.curses) state.settings.curses = defaultCurses();
      state.settings.curses[key] = !!el.checked;
      persistState();
    } else if (action === "change-mode") {
      state.settings.mode = el.value;
      persistState();
    } else if (action === "change-class") {
      state.settings.heroClass = el.value;
      persistState();
    } else if (action === "filter-history") {
      historyFilter = el.value;
      renderChronicles();
    } else if (action === "import-backup") {
      importBackup(el.files[0]);
      el.value = "";
    }
  });

  // Gesto de Swipe na área da sala
  (function initRoomSwipe() {
    let startX = 0;
    let startY = 0;
    const roomEl = document.getElementById("room-section");
    if (!roomEl) return;

    roomEl.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length !== 1) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
      },
      { passive: true },
    );

    roomEl.addEventListener(
      "touchend",
      (e) => {
        if (e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;
        if (Math.abs(dx) > 90 && Math.abs(dy) < 50 && dx < 0) {
          fleeRoom();
        }
      },
      { passive: true },
    );
  })();

  // PWA Install Prompt
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const btn = document.getElementById("install-btn");
    if (btn) btn.style.display = "inline-block";
  });

  const installBtn = document.getElementById("install-btn");
  if (installBtn) {
    installBtn.addEventListener("click", async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      installBtn.style.display = "none";
    });
  }

  window.addEventListener("error", (e) => {
    showRuntimeError(e.message || "Erro inesperado.");
  });

  window.addEventListener("load", () => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("./sw.js")
        .then((reg) => {
          if (reg && typeof reg.update === "function") reg.update();
        })
        .catch(() => {});
    }
  });

  // Init
  renderAll();
  if (!state.settings.onboardingDone) {
    showOverlay("onboarding-overlay");
  }
  if (state.settings.pinHash && !isUnlocked) {
    showOverlay("pin-overlay");
  }
})();
