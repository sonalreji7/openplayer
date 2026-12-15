const MUTE_KEY = "openplayer_sfx_muted_v1";

let audioCtx = null;
let masterGain = null;
let noiseBuffer = null;
let muted = readMuted();

const lastPlayed = new Map();

function readMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function isMuted() {
  return muted;
}

export function setMuted(next) {
  muted = Boolean(next);
  try {
    localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    // ignore storage errors
  }
  if (masterGain && audioCtx) {
    masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, audioCtx.currentTime, 0.02);
  }
  return muted;
}

export function toggleMute() {
  return setMuted(!muted);
}

export function unlockAudio() {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.2;

    masterGain = audioCtx.createGain();
    masterGain.gain.value = muted ? 0 : 0.72;
    masterGain.connect(compressor);
    compressor.connect(audioCtx.destination);

    // Precompute 1.2s white noise buffer for whooshes, wood/stone/glass & blasts
    const len = Math.floor(audioCtx.sampleRate * 1.2);
    noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function canPlay(key, minGapMs = 45) {
  if (muted) return false;
  const ctx = unlockAudio();
  if (!ctx) return false;
  const now = performance.now();
  const prev = lastPlayed.get(key) || 0;
  if (now - prev < minGapMs) return false;
  lastPlayed.set(key, now);
  return true;
}

function playTone({
  type = "sine",
  freqStart = 440,
  freqEnd = 440,
  duration = 0.15,
  volume = 0.25,
  delay = 0,
}) {
  const ctx = unlockAudio();
  if (!ctx || muted) return;

  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freqStart), t0);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
  }

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(volume, t0 + Math.min(0.012, duration * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  osc.connect(gain);
  gain.connect(masterGain);

  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function playNoise({
  filterType = "bandpass",
  freqStart = 800,
  freqEnd = 400,
  q = 1.2,
  duration = 0.2,
  volume = 0.25,
  delay = 0,
}) {
  const ctx = unlockAudio();
  if (!ctx || muted || !noiseBuffer) return;

  const t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(Math.max(40, freqStart), t0);
  if (freqEnd !== freqStart) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
  }

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(volume, t0 + Math.min(0.015, duration * 0.15));
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);

  src.start(t0);
  src.stop(t0 + duration + 0.02);
}

// ---------- Public Sound Effects ----------

export function playStretch(ratio = 0.5) {
  if (!canPlay("stretch", 110)) return;
  const base = 135 + Math.min(1, Math.max(0, ratio)) * 120;
  playTone({ type: "triangle", freqStart: base, freqEnd: base * 1.12, duration: 0.055, volume: 0.09 });
}

export function playLaunch(ratio = 0.7) {
  if (!canPlay("launch", 80)) return;
  const pitch = 210 + ratio * 110;
  // Elastic band twang
  playTone({ type: "triangle", freqStart: pitch, freqEnd: 95, duration: 0.18, volume: 0.28 });
  playTone({ type: "sine", freqStart: pitch * 1.5, freqEnd: 140, duration: 0.12, volume: 0.14 });
  // Airy whoosh
  playNoise({
    filterType: "bandpass",
    freqStart: 420,
    freqEnd: 1400,
    q: 0.9,
    duration: 0.24,
    volume: 0.22,
  });
}

export function playPower(powerType) {
  if (!canPlay("power", 80)) return;
  if (powerType === "split") {
    playTone({ type: "sine", freqStart: 560, freqEnd: 780, duration: 0.08, volume: 0.22, delay: 0 });
    playTone({ type: "sine", freqStart: 720, freqEnd: 1020, duration: 0.08, volume: 0.2, delay: 0.04 });
    playTone({ type: "sine", freqStart: 920, freqEnd: 1320, duration: 0.11, volume: 0.22, delay: 0.08 });
  } else if (powerType === "boost") {
    playTone({ type: "sawtooth", freqStart: 280, freqEnd: 960, duration: 0.22, volume: 0.16 });
    playNoise({
      filterType: "highpass",
      freqStart: 900,
      freqEnd: 2600,
      q: 1.0,
      duration: 0.24,
      volume: 0.24,
    });
  } else if (powerType === "shockwave") {
    playTone({ type: "triangle", freqStart: 320, freqEnd: 110, duration: 0.22, volume: 0.3 });
    playNoise({
      filterType: "bandpass",
      freqStart: 700,
      freqEnd: 250,
      q: 1.5,
      duration: 0.2,
      volume: 0.2,
    });
  } else if (powerType === "bomb") {
    playExplosion();
  }
}

export function playImpact(material, intensity = 0.5, destroyed = false) {
  const level = Math.min(1, Math.max(0.15, intensity));
  const key = destroyed ? `break_${material}` : `hit_${material}`;
  if (!canPlay(key, destroyed ? 35 : 55)) return;

  if (material === "glass") {
    const f = 1750 + Math.random() * 650;
    playTone({ type: "sine", freqStart: f, freqEnd: f * 0.92, duration: 0.09, volume: 0.15 * level });
    if (destroyed) {
      playNoise({
        filterType: "highpass",
        freqStart: 2400,
        freqEnd: 4200,
        q: 1.4,
        duration: 0.22,
        volume: 0.26,
      });
      playTone({ type: "triangle", freqStart: 2600, freqEnd: 1400, duration: 0.12, volume: 0.15, delay: 0.03 });
      playTone({ type: "sine", freqStart: 3200, freqEnd: 2100, duration: 0.1, volume: 0.12, delay: 0.06 });
    }
    return;
  }

  if (material === "stone") {
    playTone({
      type: "sine",
      freqStart: 120 + Math.random() * 30,
      freqEnd: 45,
      duration: destroyed ? 0.22 : 0.12,
      volume: (destroyed ? 0.36 : 0.24) * level,
    });
    playNoise({
      filterType: "lowpass",
      freqStart: destroyed ? 650 : 380,
      freqEnd: 120,
      q: 0.8,
      duration: destroyed ? 0.28 : 0.12,
      volume: (destroyed ? 0.34 : 0.2) * level,
    });
    return;
  }

  if (material === "wood") {
    playTone({
      type: "triangle",
      freqStart: 260 + Math.random() * 80,
      freqEnd: 120,
      duration: 0.09,
      volume: 0.22 * level,
    });
    playNoise({
      filterType: "bandpass",
      freqStart: destroyed ? 1100 : 650,
      freqEnd: 320,
      q: 2.0,
      duration: destroyed ? 0.2 : 0.1,
      volume: (destroyed ? 0.3 : 0.16) * level,
    });
    return;
  }

  // Generic ball / ground thud
  playTone({ type: "sine", freqStart: 130, freqEnd: 55, duration: 0.09, volume: 0.16 * level });
}

export function playExplosion() {
  if (!canPlay("explosion", 75)) return;
  playTone({ type: "sine", freqStart: 125, freqEnd: 28, duration: 0.45, volume: 0.48 });
  playTone({ type: "triangle", freqStart: 85, freqEnd: 26, duration: 0.38, volume: 0.3 });
  playNoise({
    filterType: "lowpass",
    freqStart: 1100,
    freqEnd: 140,
    q: 0.7,
    duration: 0.55,
    volume: 0.46,
  });
}

export function playTargetHit() {
  if (!canPlay("target_hit", 70)) return;
  playTone({ type: "triangle", freqStart: 380, freqEnd: 250, duration: 0.11, volume: 0.2 });
}

export function playTargetPop() {
  if (!canPlay("target_pop", 45)) return;
  playTone({ type: "sine", freqStart: 320, freqEnd: 740, duration: 0.11, volume: 0.28 });
  playTone({ type: "triangle", freqStart: 640, freqEnd: 1080, duration: 0.14, volume: 0.18, delay: 0.04 });
}

export function playLevelClear() {
  if (!canPlay("level_clear", 400)) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    playTone({
      type: "triangle",
      freqStart: freq,
      freqEnd: freq,
      duration: i === notes.length - 1 ? 0.42 : 0.16,
      volume: 0.24,
      delay: i * 0.11,
    });
    playTone({
      type: "sine",
      freqStart: freq * 2,
      freqEnd: freq * 2,
      duration: i === notes.length - 1 ? 0.35 : 0.12,
      volume: 0.09,
      delay: i * 0.11,
    });
  });
}

export function playLevelFail() {
  if (!canPlay("level_fail", 400)) return;
  const notes = [349.23, 329.63, 311.13, 277.18];
  notes.forEach((freq, i) => {
    playTone({
      type: "sawtooth",
      freqStart: freq,
      freqEnd: i === notes.length - 1 ? freq * 0.88 : freq * 0.98,
      duration: i === notes.length - 1 ? 0.48 : 0.18,
      volume: 0.14,
      delay: i * 0.16,
    });
  });
}

export function playClick() {
  if (!canPlay("click", 40)) return;
  playTone({ type: "sine", freqStart: 620, freqEnd: 420, duration: 0.055, volume: 0.15 });
}

export function playPalmStartOver() {
  if (!canPlay("palm_retry", 300)) return;
  playTone({ type: "sine", freqStart: 440, freqEnd: 660, duration: 0.12, volume: 0.22 });
  playTone({ type: "sine", freqStart: 660, freqEnd: 880, duration: 0.16, volume: 0.22, delay: 0.08 });
}
