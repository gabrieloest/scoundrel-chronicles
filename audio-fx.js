(function (global) {
  'use strict';

  let ctx = null;
  let enabled = true;

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function setEnabled(val) {
    enabled = !!val;
  }

  function playTone(freqStart, freqEnd, duration, type, volume) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume || 0.12, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoise(duration, filterFreq, volume) {
    const c = ensureContext();
    if (!c) return;
    const bufferSize = Math.floor(c.sampleRate * duration);
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = c.createBufferSource();
    noise.buffer = buffer;

    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq || 1200;
    filter.Q.value = 1.2;

    const gain = c.createGain();
    const now = c.currentTime;
    gain.gain.setValueAtTime(volume || 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    noise.start(now);
    noise.stop(now + duration + 0.02);
  }

  const SFX = {
    setEnabled,
    // Deslizar/virar carta
    cardFlip() {
      playNoise(0.07, 1800, 0.06);
    },
    // Equipar arma (som metálico de lâmina)
    equipWeapon() {
      playTone(620, 1480, 0.18, 'triangle', 0.11);
      playNoise(0.12, 3200, 0.05);
    },
    // Golpe com arma / abate
    slash(hasDamage) {
      playNoise(0.11, 2400, 0.1);
      playTone(hasDamage ? 220 : 380, 80, 0.14, 'sawtooth', 0.09);
    },
    // Receber dano pesado
    hit() {
      playTone(130, 42, 0.22, 'sawtooth', 0.16);
      playNoise(0.14, 420, 0.1);
    },
    // Beber poção (gotejo/brilho crescente)
    potion() {
      playTone(380, 680, 0.12, 'sine', 0.1);
      setTimeout(() => playTone(520, 880, 0.16, 'sine', 0.09), 70);
    },
    // Fugir da sala (rajada rápida)
    flee() {
      playNoise(0.18, 900, 0.08);
      playTone(320, 140, 0.18, 'triangle', 0.08);
    },
    // Vitória
    victory() {
      [440, 554, 659, 880].forEach((f, i) => {
        setTimeout(() => playTone(f, f * 1.01, 0.28, 'triangle', 0.1), i * 95);
      });
    },
    // Derrota
    defeat() {
      [260, 220, 180, 130].forEach((f, i) => {
        setTimeout(() => playTone(f, f * 0.92, 0.3, 'sawtooth', 0.09), i * 120);
      });
    }
  };

  global.ScoundrelAudio = SFX;
})(window);
