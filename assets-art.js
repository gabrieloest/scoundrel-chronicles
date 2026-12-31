(function (global) {
  'use strict';

  const RANK_META = {
    2: { label: '2', monsterName: 'Goblin Batedor', weaponName: 'Adaga Enferrujada', potionName: 'Gota de Orvalho' },
    3: { label: '3', monsterName: 'Rato das Catacumbas', weaponName: 'Faca de Caça', potionName: 'Frasco Menor' },
    4: { label: '4', monsterName: 'Bandido do Abismo', weaponName: 'Espada Curta', potionName: 'Tintura de Ervas' },
    5: { label: '5', monsterName: 'Esqueleto Guarda', weaponName: 'Lança de Ferro', potionName: 'Vial Rubi' },
    6: { label: '6', monsterName: 'Orc Saqueador', weaponName: 'Machado de Guerra', potionName: 'Elixir da Vida' },
    7: { label: '7', monsterName: 'Espectro Errante', weaponName: 'Espada Longa', potionName: 'Cálice de Sangue' },
    8: { label: '8', monsterName: 'Troll da Caverna', weaponName: 'Martelo Rúnico', potionName: 'Poção Real' },
    9: { label: '9', monsterName: 'Cavaleiro Negro', weaponName: 'Montante Élfico', potionName: 'Ambrosia Antiga' },
    10: { label: '10', monsterName: 'Golem de Obsidiana', weaponName: 'Lâmina de Mithril', potionName: 'Essência de Fênix' },
    11: { label: 'J', monsterName: 'Arauto da Sombra', weaponName: '', potionName: '' },
    12: { label: 'Q', monsterName: 'Sacerdotisa Maldita', weaponName: '', potionName: '' },
    13: { label: 'K', monsterName: 'Rei Lichen', weaponName: '', potionName: '' },
    14: { label: 'A', monsterName: 'Dragão de Moria', weaponName: '', potionName: '' }
  };

  const SUIT_FOLDERS = {
    S: 'spades',
    C: 'clubs',
    D: 'diamonds',
    H: 'hearts'
  };

  function svgToDataUri(svg) {
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }

  function getCardWebpPath(card) {
    const folder = SUIT_FOLDERS[card.suit];
    if (!folder) return null;
    return `./assets/cards/${folder}/${card.suit}-${card.rank}.webp`;
  }

  function getHeroWebpPath(hp) {
    if (hp <= 7) return './assets/hud/hero-crit.webp';
    if (hp <= 13) return './assets/hud/hero-warn.webp';
    return './assets/hud/hero-ok.webp';
  }

  function getCardBackWebpPath() {
    return './assets/cards/card-back.webp';
  }

  function getCardSvg(card) {
    const suit = card.suit;
    const rank = card.rank;
    const meta = RANK_META[rank] || { label: String(rank), monsterName: 'Criatura', weaponName: 'Arma', potionName: 'Poção' };

    if (suit === 'S' || suit === 'C') {
      const primary = suit === 'S' ? '#9d4edd' : '#52b788';
      const secondary = suit === 'S' ? '#3c096c' : '#1b4332';
      let emblem = '';

      if (rank <= 4) {
        emblem = `<path d="M26 56 L36 30 L50 38 L64 30 L74 56 L62 72 L38 72 Z" fill="${primary}" fill-opacity="0.25" stroke="${primary}" stroke-width="2.5"/>
                  <circle cx="42" cy="52" r="3.5" fill="#f8fafc"/><circle cx="58" cy="52" r="3.5" fill="#f8fafc"/>
                  <path d="M40 64 Q50 58 60 64" stroke="#f8fafc" stroke-width="2" fill="none"/>`;
      } else if (rank <= 7) {
        emblem = `<path d="M30 74 L30 42 Q50 18 70 42 L70 74 L58 66 L50 74 L42 66 Z" fill="${primary}" fill-opacity="0.28" stroke="${primary}" stroke-width="2.5"/>
                  <path d="M36 46 L46 52 M64 46 L54 52" stroke="#d4a843" stroke-width="3" stroke-linecap="round"/>
                  <circle cx="42" cy="54" r="2.5" fill="#fff"/><circle cx="58" cy="54" r="2.5" fill="#fff"/>`;
      } else if (rank <= 10) {
        emblem = `<polygon points="50,18 76,34 72,68 50,82 28,68 24,34" fill="${primary}" fill-opacity="0.25" stroke="${primary}" stroke-width="2.5"/>
                  <path d="M34 42 H66 L60 56 H40 Z" fill="#0d0d10" stroke="#d4a843" stroke-width="2"/>
                  <line x1="50" y1="42" x2="50" y2="56" stroke="#d4a843" stroke-width="2"/>`;
      } else {
        emblem = `<path d="M18 32 L34 44 L50 20 L66 44 L82 32 L74 68 L50 84 L26 68 Z" fill="${primary}" fill-opacity="0.32" stroke="#d4a843" stroke-width="2.5"/>
                  <path d="M36 52 L46 48 L44 58 Z M64 52 L54 48 L56 58 Z" fill="#f8fafc"/>
                  <path d="M40 70 L45 64 L50 70 L55 64 L60 70" stroke="#d4a843" stroke-width="2" fill="none"/>`;
      }

      return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${meta.monsterName}">
        <defs>
          <radialGradient id="g-${suit}-${rank}" cx="50%" cy="40%" r="60%">
            <stop offset="0%" stop-color="${primary}" stop-opacity="0.35"/>
            <stop offset="100%" stop-color="${secondary}" stop-opacity="0.08"/>
          </radialGradient>
        </defs>
        <rect x="4" y="4" width="92" height="92" rx="12" fill="url(#g-${suit}-${rank})" stroke="${primary}" stroke-opacity="0.45" stroke-width="1.5"/>
        ${emblem}
      </svg>`;
    }

    if (suit === 'D') {
      let blade = '';
      if (rank <= 4) {
        blade = `<path d="M50 18 L60 44 L54 62 L46 62 L40 44 Z" fill="#cbd5e1" stroke="#38bdf8" stroke-width="2"/>
                 <rect x="38" y="62" width="24" height="6" rx="2" fill="#d4a843"/>
                 <rect x="47" y="68" width="6" height="16" rx="2" fill="#7c5c26"/>`;
      } else if (rank <= 7) {
        blade = `<path d="M50 14 L58 32 L55 64 L45 64 L42 32 Z" fill="#cbd5e1" stroke="#38bdf8" stroke-width="2"/>
                 <path d="M30 42 Q22 30 34 24 L44 38 Z M70 42 Q78 30 66 24 L56 38 Z" fill="#38bdf8" fill-opacity="0.5" stroke="#cbd5e1" stroke-width="1.5"/>
                 <rect x="34" y="64" width="32" height="6" rx="2" fill="#d4a843"/>
                 <rect x="47" y="70" width="6" height="16" rx="2" fill="#7c5c26"/>`;
      } else {
        blade = `<path d="M50 10 L62 34 L56 64 L44 64 L38 34 Z" fill="#e2e8f0" stroke="#38bdf8" stroke-width="2.5"/>
                 <line x1="50" y1="22" x2="50" y2="56" stroke="#38bdf8" stroke-width="2"/>
                 <path d="M28 64 L50 56 L72 64 L68 70 L32 70 Z" fill="#d4a843"/>
                 <rect x="46" y="70" width="8" height="14" rx="2" fill="#7c5c26"/>
                 <circle cx="50" cy="86" r="4" fill="#38bdf8"/>`;
      }

      return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${meta.weaponName}">
        <rect x="4" y="4" width="92" height="92" rx="12" fill="#38bdf8" fill-opacity="0.08" stroke="#38bdf8" stroke-opacity="0.4" stroke-width="1.5"/>
        ${blade}
      </svg>`;
    }

    const fillPct = Math.max(0.22, Math.min(1, rank / 10));
    const liquidTop = Math.round(78 - fillPct * 38);
    return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${meta.potionName}">
      <defs>
        <clipPath id="flask-${rank}">
          <path d="M40 30 H60 V40 L74 68 A16 16 0 0 1 60 84 H40 A16 16 0 0 1 26 68 L40 40 Z"/>
        </clipPath>
      </defs>
      <rect x="4" y="4" width="92" height="92" rx="12" fill="#e11d48" fill-opacity="0.09" stroke="#e11d48" stroke-opacity="0.45" stroke-width="1.5"/>
      <rect x="42" y="18" width="16" height="10" rx="2" fill="#d4a843"/>
      <path d="M40 30 H60 V40 L74 68 A16 16 0 0 1 60 84 H40 A16 16 0 0 1 26 68 L40 40 Z" fill="#17161b" stroke="#f8fafc" stroke-opacity="0.7" stroke-width="2"/>
      <g clip-path="url(#flask-${rank})">
        <rect x="20" y="${liquidTop}" width="60" height="60" fill="#e11d48" fill-opacity="0.88"/>
        <ellipse cx="50" cy="${liquidTop}" rx="22" ry="3.5" fill="#fb7185" fill-opacity="0.8"/>
      </g>
      <path d="M36 58 Q38 48 44 44" stroke="#fff" stroke-opacity="0.45" stroke-width="2.5" stroke-linecap="round" fill="none"/>
    </svg>`;
  }

  function getHeroPortraitSvg(hp, hasWeapon) {
    let statusColor = '#52b788';
    let mood = 'M40 62 Q50 58 60 62';
    if (hp <= 7) {
      statusColor = '#e11d48';
      mood = 'M40 65 Q50 56 60 65';
    } else if (hp <= 13) {
      statusColor = '#d4a843';
      mood = 'M40 62 H60';
    }

    const bladeMark = hasWeapon
      ? `<path d="M74 22 L84 32 L72 44 L66 38 Z" fill="#38bdf8" stroke="#cbd5e1" stroke-width="1.5"/>`
      : '';

    return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Retrato do Ladino">
      <rect x="4" y="4" width="92" height="92" rx="18" fill="#17161b" stroke="${statusColor}" stroke-width="3"/>
      <path d="M22 86 Q50 66 78 86 Z" fill="#242129" stroke="#d4a843" stroke-width="1.5"/>
      <path d="M30 48 Q50 14 70 48 L66 68 Q50 76 34 68 Z" fill="#0d0d10" stroke="${statusColor}" stroke-width="2"/>
      <circle cx="42" cy="48" r="3.5" fill="${statusColor}"/>
      <circle cx="58" cy="48" r="3.5" fill="${statusColor}"/>
      <path d="${mood}" stroke="#cbd5e1" stroke-width="2" fill="none" stroke-linecap="round"/>
      ${bladeMark}
    </svg>`;
  }

  function getCardImageUrl(card) {
    return svgToDataUri(getCardSvg(card));
  }

  function getCardTitle(card) {
    const meta = RANK_META[card.rank] || {};
    if (card.suit === 'S' || card.suit === 'C') return meta.monsterName || 'Monstro';
    if (card.suit === 'D') return meta.weaponName || 'Arma';
    return meta.potionName || 'Poção';
  }

  /**
   * Retorna HTML <img> tentando carregar o WebP local primeiro,
   * com fallback automático para o SVG vetorial embutido.
   */
  function getCardArtHtml(card) {
    const webp = getCardWebpPath(card);
    const fallback = getCardImageUrl(card);
    const alt = getCardTitle(card);
    if (!webp) return getCardSvg(card);
    return `<img src="${webp}" alt="${alt}" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:contain;border-radius:8px;" onerror="this.onerror=null;this.src='${fallback}';" />`;
  }

  function getHeroPortraitHtml(hp, hasWeapon) {
    const webp = getHeroWebpPath(hp);
    const fallback = svgToDataUri(getHeroPortraitSvg(hp, hasWeapon));
    return `<img src="${webp}" alt="Retrato do Ladino" decoding="async" style="width:100%;height:100%;object-fit:cover;display:block;" onerror="this.onerror=null;this.src='${fallback}';" />`;
  }

  global.ScoundrelArt = {
    RANK_META,
    getCardWebpPath,
    getHeroWebpPath,
    getCardBackWebpPath,
    getCardSvg,
    getCardImageUrl,
    getHeroPortraitSvg,
    getCardArtHtml,
    getHeroPortraitHtml,
    getCardTitle
  };
})(window);