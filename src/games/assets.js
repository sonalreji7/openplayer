const STORAGE_KEY = "openplayer_custom_sprites_v1";

export const BALL_POWERS = {
  split: { id: "split", label: "Split x3", hint: "Splits into 3 balls mid-flight" },
  boost: { id: "boost", label: "Turbo Dash", hint: "Surges forward at high speed" },
  bomb: { id: "bomb", label: "Bomb Blast", hint: "Explodes on activation" },
  shockwave: { id: "shockwave", label: "Shockwave", hint: "Sonic push + heavy hit" },
  none: { id: "none", label: "None", hint: "Standard ball" },
};

// Default built-in sprite paths (can also be replaced in public/sprites/ or via UI)
export const DEFAULT_SPRITES = {
  balls: [
    { name: "Red", src: "/sprites/ball-red.svg", power: "shockwave" },
    { name: "Blue", src: "/sprites/ball-blue.svg", power: "split" },
    { name: "Yellow", src: "/sprites/ball-yellow.svg", power: "boost" },
    { name: "Bomb", src: "/sprites/ball-black.svg", power: "bomb" },
  ],
  target: "/sprites/target.svg",
  banner: "/sprites/level-clear-banner.svg",
};

const imageCache = new Map();
const listeners = new Set();

function inferPower(b) {
  if (b.power && BALL_POWERS[b.power]) return b.power;
  const match = DEFAULT_SPRITES.balls.find((d) => d.src === b.src || d.name === b.name);
  return match ? match.power : "none";
}

function loadImage(src) {
  if (!src) return null;
  if (imageCache.has(src)) return imageCache.get(src);

  const entry = { src, img: new Image(), loaded: false, error: false };
  entry.img.crossOrigin = "anonymous";
  entry.img.onload = () => {
    entry.loaded = true;
    entry.error = false;
  };
  entry.img.onerror = () => {
    entry.loaded = false;
    entry.error = true;
  };
  entry.img.src = src;
  imageCache.set(src, entry);
  return entry;
}

function readStoredConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

let config = loadInitialConfig();

function loadInitialConfig() {
  const stored = readStoredConfig();
  const balls =
    Array.isArray(stored?.balls) && stored.balls.length > 0
      ? stored.balls
          .filter((b) => b && typeof b.src === "string" && b.src.trim())
          .map((b) => ({ name: b.name || "Custom Ball", src: b.src, power: inferPower(b) }))
      : DEFAULT_SPRITES.balls.map((b) => ({ ...b }));

  const target =
    typeof stored?.target === "string" && stored.target.trim()
      ? stored.target
      : DEFAULT_SPRITES.target;

  const banner =
    typeof stored?.banner === "string" && stored.banner.trim()
      ? stored.banner
      : DEFAULT_SPRITES.banner;

  const state = {
    balls: balls.length > 0 ? balls : DEFAULT_SPRITES.balls.map((b) => ({ ...b })),
    target,
    banner,
  };

  for (const b of state.balls) loadImage(b.src);
  loadImage(state.target);
  loadImage(state.banner);
  return state;
}

function persistAndNotify() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch (err) {
    console.warn("Could not save custom sprites to localStorage:", err);
  }
  for (const fn of listeners) fn(config);
}

export function onSpritesChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getBallSprites() {
  return config.balls.map((b, idx) => ({
    index: idx,
    name: b.name || `Ball ${idx + 1}`,
    src: b.src,
    power: inferPower(b),
    entry: loadImage(b.src),
  }));
}

export function pickRandomBallSprite() {
  const list = getBallSprites();
  return list[Math.floor(Math.random() * list.length)];
}

export function getTargetSprite() {
  return {
    src: config.target,
    entry: loadImage(config.target),
  };
}

export function getBannerSprite() {
  return {
    src: config.banner,
    entry: loadImage(config.banner),
  };
}

export function addBallSprite(src, name = "Custom Ball", power = "split") {
  if (!src || !src.trim()) return;
  loadImage(src.trim());
  config.balls.push({ name, src: src.trim(), power: BALL_POWERS[power] ? power : "none" });
  persistAndNotify();
}

export function setBallSpritePower(index, power) {
  if (!config.balls[index] || !BALL_POWERS[power]) return;
  config.balls[index].power = power;
  persistAndNotify();
}

export function removeBallSprite(index) {
  if (config.balls.length <= 1) return false;
  config.balls.splice(index, 1);
  persistAndNotify();
  return true;
}

export function setTargetSprite(src) {
  if (!src || !src.trim()) return;
  config.target = src.trim();
  loadImage(config.target);
  persistAndNotify();
}

export function setBannerSprite(src) {
  if (!src || !src.trim()) return;
  config.banner = src.trim();
  loadImage(config.banner);
  persistAndNotify();
}

export function resetBallSprites() {
  config.balls = DEFAULT_SPRITES.balls.map((b) => ({ ...b }));
  for (const b of config.balls) loadImage(b.src);
  persistAndNotify();
}

export function resetAllSprites() {
  config = {
    balls: DEFAULT_SPRITES.balls.map((b) => ({ ...b })),
    target: DEFAULT_SPRITES.target,
    banner: DEFAULT_SPRITES.banner,
  };
  for (const b of config.balls) loadImage(b.src);
  loadImage(config.target);
  loadImage(config.banner);
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  for (const fn of listeners) fn(config);
}

/**
 * Reads a user-selected File as a data URL, downscaling large raster images
 * so they remain crisp while fitting comfortably inside localStorage.
 */
export function fileToSpriteDataUrl(file, maxDim = 512) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl !== "string") {
        reject(new Error("Invalid file data"));
        return;
      }
      if (file.type === "image/svg+xml") {
        resolve(dataUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        if (scale >= 1 && dataUrl.length < 350_000) {
          resolve(dataUrl);
          return;
        }
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        const cctx = c.getContext("2d");
        cctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/png"));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
