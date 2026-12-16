import { HandLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { dist } from "../utils/math.js";
import { WORLD_W, WORLD_H, videoNormToWorld } from "../core/viewport.js";

// Shared hand data (in 1280x720 logical world coordinates). Games only read this.
export const hand = {
  x: 0,
  y: 0,
  visible: false,
  inBounds: false,
  pinched: false,
  openPalm: false,
};

const WASM_ROOT = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL_ASSET_PATH =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

const PINCH_ON = 0.35;    // ratio below this starts a pinch
const PINCH_OFF = 0.5;    // ratio above this ends a pinch (hysteresis)
const LOST_FRAMES = 6;    // frames of no detection before the hand counts as gone
const EDGE_MARGIN = 16;   // logical px margin from world edges
const PINCH_CONFIRM = 2;  // consecutive frames needed to engage a pinch

let fileset = null;
let landmarker = null;
let activeDelegate = null;
let fallingBack = false;
let lostCount = 0;
let pinchConfirmFrames = 0;

function isFingerExtended(lm, tipIdx, pipIdx, wrist, vw, vh) {
  const tipDist = dist(lm[tipIdx].x * vw, lm[tipIdx].y * vh, wrist.x * vw, wrist.y * vh);
  const pipDist = dist(lm[pipIdx].x * vw, lm[pipIdx].y * vh, wrist.x * vw, wrist.y * vh);
  return tipDist > pipDist * 1.15;
}

function canUseWebGL() {
  try {
    const probe = document.createElement("canvas");
    const gl =
      probe.getContext("webgl2", { failIfMajorPerformanceCaveat: true }) ||
      probe.getContext("webgl", { failIfMajorPerformanceCaveat: true }) ||
      probe.getContext("webgl2") ||
      probe.getContext("webgl");
    return Boolean(gl && !gl.isContextLost());
  } catch {
    return false;
  }
}

async function createLandmarker(delegate) {
  if (!fileset) {
    fileset = await FilesetResolver.forVisionTasks(WASM_ROOT);
  }
  const instance = await HandLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: MODEL_ASSET_PATH,
      delegate,
    },
    runningMode: "VIDEO",
    numHands: 1,
  });
  activeDelegate = delegate;
  return instance;
}

async function fallbackToCpu(reason) {
  if (fallingBack || activeDelegate === "CPU") return;
  fallingBack = true;
  console.warn("GPU hand tracking unusable, switching to CPU delegate:", reason);
  try {
    landmarker?.close?.();
  } catch {
    // ignore cleanup errors
  }
  landmarker = null;
  try {
    landmarker = await createLandmarker("CPU");
  } catch (err) {
    console.error("CPU hand tracking fallback failed:", err);
  } finally {
    fallingBack = false;
  }
}

export function getActiveDelegate() {
  return activeDelegate;
}

export async function initHands() {
  if (!fileset) {
    fileset = await FilesetResolver.forVisionTasks(WASM_ROOT);
  }
  if (canUseWebGL()) {
    try {
      landmarker = await createLandmarker("GPU");
      return;
    } catch (err) {
      console.warn("GPU delegate unavailable, falling back to CPU:", err);
    }
  } else {
    console.warn("WebGL unavailable, initializing hand tracking with CPU delegate.");
  }
  landmarker = await createLandmarker("CPU");
}

function isInsideRegion(x, y, region) {
  if (!region) return false;
  return x >= region.left && x <= region.right && y >= region.top && y <= region.bottom;
}

export function updateHand(video, palmRegion = null) {
  if (!landmarker || fallingBack || video.readyState < 2) return;

  let result;
  try {
    result = landmarker.detectForVideo(video, performance.now());
  } catch (err) {
    if (activeDelegate === "GPU") {
      fallbackToCpu(err);
    }
    return;
  }

  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  const minHandSize = Math.max(12, Math.min(vw, vh) * 0.03);

  if (result.landmarks.length > 0) {
    lostCount = 0;
    const lm = result.landmarks[0];
    const thumb = lm[4];
    const index = lm[8];
    const wrist = lm[0];
    const knuckle = lm[9];

    // Measure proportions in camera pixels so screen aspect ratio never skews pinch ratios.
    const handSize = dist(wrist.x * vw, wrist.y * vh, knuckle.x * vw, knuckle.y * vh);
    const gap = dist(thumb.x * vw, thumb.y * vh, index.x * vw, index.y * vh);
    const ratio = handSize > 0 ? gap / handSize : 1;

    const worldPos = videoNormToWorld((thumb.x + index.x) / 2, (thumb.y + index.y) / 2, video);
    const hx = worldPos.x;
    const hy = worldPos.y;
    const inBounds =
      hx >= EDGE_MARGIN &&
      hx <= WORLD_W - EDGE_MARGIN &&
      hy >= EDGE_MARGIN &&
      hy <= WORLD_H - EDGE_MARGIN &&
      handSize >= minHandSize;

    hand.x = hx;
    hand.y = hy;
    hand.inBounds = inBounds;
    hand.visible = true;

    if (!inBounds) {
      pinchConfirmFrames = 0;
      hand.pinched = false;
      hand.openPalm = false;
      return;
    }

    if (hand.pinched) {
      hand.pinched = ratio < PINCH_OFF;
      if (!hand.pinched) pinchConfirmFrames = 0;
    } else if (ratio < PINCH_ON) {
      pinchConfirmFrames++;
      if (pinchConfirmFrames >= PINCH_CONFIRM) {
        hand.pinched = true;
      }
    } else {
      pinchConfirmFrames = 0;
    }

    // Palm detection only activates when the hand is inside the retry box.
    if (isInsideRegion(hx, hy, palmRegion)) {
      const thumbOpen =
        dist(thumb.x * vw, thumb.y * vh, lm[5].x * vw, lm[5].y * vh) > handSize * 0.45;
      hand.openPalm =
        !hand.pinched &&
        ratio > PINCH_OFF &&
        thumbOpen &&
        isFingerExtended(lm, 8, 6, wrist, vw, vh) &&
        isFingerExtended(lm, 12, 10, wrist, vw, vh) &&
        isFingerExtended(lm, 16, 14, wrist, vw, vh) &&
        isFingerExtended(lm, 20, 18, wrist, vw, vh);
    } else {
      hand.openPalm = false;
    }
  } else {
    lostCount++;
    pinchConfirmFrames = 0;
    hand.pinched = false;
    hand.openPalm = false;
    hand.inBounds = false;
    if (lostCount > LOST_FRAMES) {
      hand.visible = false;
    }
  }
}
