export const WORLD_W = 1280;
export const WORLD_H = 720;

const state = {
  cssW: WORLD_W,
  cssH: WORLD_H,
  dpr: 1,
  scale: 1,
  offsetX: 0,
  offsetY: 0,
};

export function updateViewport(stage, canvas) {
  const rect = stage.getBoundingClientRect();
  const cssW = Math.max(1, rect.width || window.innerWidth);
  const cssH = Math.max(1, rect.height || window.innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

  const nextW = Math.max(1, Math.round(cssW * dpr));
  const nextH = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== nextW) canvas.width = nextW;
  if (canvas.height !== nextH) canvas.height = nextH;

  const scale = Math.min(cssW / WORLD_W, cssH / WORLD_H);
  const offsetX = (cssW - WORLD_W * scale) / 2;
  // In portrait, place the logical world lower so ground sits near the bottom.
  const offsetY =
    cssH > cssW ? (cssH - WORLD_H * scale) * 0.72 : (cssH - WORLD_H * scale) / 2;

  state.cssW = cssW;
  state.cssH = cssH;
  state.dpr = dpr;
  state.scale = scale;
  state.offsetX = offsetX;
  state.offsetY = offsetY;

  return state;
}

export function clearViewport(ctx, canvas) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

export function applyWorldTransform(ctx) {
  const m = state.dpr * state.scale;
  ctx.setTransform(m, 0, 0, m, state.dpr * state.offsetX, state.dpr * state.offsetY);
}

export function clientToWorld(clientX, clientY, rect) {
  return {
    x: (clientX - rect.left - state.offsetX) / state.scale,
    y: (clientY - rect.top - state.offsetY) / state.scale,
  };
}

/**
 * Converts MediaPipe normalized landmark coords (0..1) on a mirrored,
 * object-fit:cover <video> into logical 1280x720 world coordinates.
 */
export function videoNormToWorld(nx, ny, video) {
  const vw = video?.videoWidth || state.cssW;
  const vh = video?.videoHeight || state.cssH;
  const vScale = Math.max(state.cssW / vw, state.cssH / vh);
  const vOffX = (state.cssW - vw * vScale) / 2;
  const vOffY = (state.cssH - vh * vScale) / 2;

  const screenX = (1 - nx) * vw * vScale + vOffX;
  const screenY = ny * vh * vScale + vOffY;

  return {
    x: (screenX - state.offsetX) / state.scale,
    y: (screenY - state.offsetY) / state.scale,
  };
}

export function getVisibleWorldBounds() {
  return {
    left: -state.offsetX / state.scale,
    top: -state.offsetY / state.scale,
    right: (state.cssW - state.offsetX) / state.scale,
    bottom: (state.cssH - state.offsetY) / state.scale,
  };
}
