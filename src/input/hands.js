import { HandLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { dist } from "../utils/math.js";

// Shared hand data. Games only read this.
export const hand = {
  x: 0,
  y: 0,
  visible: false,
  inBounds: false,
  pinched: false,
  openPalm: false,
};

const PINCH_ON = 0.35;       // ratio below this starts a pinch
const PINCH_OFF = 0.5;       // ratio above this ends a pinch (hysteresis)
const LOST_FRAMES = 6;       // frames of no detection before the hand counts as gone
const EDGE_MARGIN = 20;      // px margin from canvas edges to avoid distorted edge landmarks
const MIN_HAND_SIZE = 18;    // minimum wrist-to-knuckle pixel size
const PINCH_CONFIRM = 2;     // consecutive frames needed to engage a pinch

let landmarker = null;
let lostCount = 0;
let pinchConfirmFrames = 0;

function isFingerExtended(lm, tipIdx, pipIdx, wrist, W, H) {
  const tipDist = dist(lm[tipIdx].x * W, lm[tipIdx].y * H, wrist.x * W, wrist.y * H);
  const pipDist = dist(lm[pipIdx].x * W, lm[pipIdx].y * H, wrist.x * W, wrist.y * H);
  return tipDist > pipDist * 1.15;
}

export async function initHands() {
  const fileset = await FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
  );
  landmarker = await HandLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath:
        "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
      delegate: "GPU",
    },
    runningMode: "VIDEO",
    numHands: 1,
  });
}

export function updateHand(video, canvas) {
  if (!landmarker || video.readyState < 2) return;

  const result = landmarker.detectForVideo(video, performance.now());
  const W = canvas.width;
  const H = canvas.height;

  if (result.landmarks.length > 0) {
    lostCount = 0;
    const lm = result.landmarks[0];
    const thumb = lm[4];
    const index = lm[8];
    const wrist = lm[0];
    const knuckle = lm[9];

    // Work in pixels so the wide video doesn't skew distances.
    const handSize = dist(wrist.x * W, wrist.y * H, knuckle.x * W, knuckle.y * H);
    const gap = dist(thumb.x * W, thumb.y * H, index.x * W, index.y * H);
    const ratio = handSize > 0 ? gap / handSize : 1;

    const hx = (1 - (thumb.x + index.x) / 2) * W; // 1 - x = mirror
    const hy = ((thumb.y + index.y) / 2) * H;
    const inBounds =
      hx >= EDGE_MARGIN &&
      hx <= W - EDGE_MARGIN &&
      hy >= EDGE_MARGIN &&
      hy <= H - EDGE_MARGIN &&
      handSize >= MIN_HAND_SIZE;

    hand.x = hx;
    hand.y = hy;
    hand.inBounds = inBounds;
    hand.visible = true;

    if (!inBounds) {
      // Never trigger or hold a pinch when the hand is outside/at the edge of the canvas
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

    const thumbOpen = dist(thumb.x * W, thumb.y * H, lm[5].x * W, lm[5].y * H) > handSize * 0.45;
    hand.openPalm =
      !hand.pinched &&
      ratio > PINCH_OFF &&
      thumbOpen &&
      isFingerExtended(lm, 8, 6, wrist, W, H) &&
      isFingerExtended(lm, 12, 10, wrist, W, H) &&
      isFingerExtended(lm, 16, 14, wrist, W, H) &&
      isFingerExtended(lm, 20, 18, wrist, W, H);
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
