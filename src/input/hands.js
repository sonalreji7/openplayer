import { HandLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { dist } from "../utils/math.js";

// Shared hand data. Games only read this.
export const hand = { x: 0, y: 0, visible: false, pinched: false };

const PINCH_ON = 0.35;   // ratio below this starts a pinch
const PINCH_OFF = 0.5;   // ratio above this ends a pinch (hysteresis)
const LOST_FRAMES = 6;   // frames of no detection before the hand counts as gone

let landmarker = null;
let lostCount = 0;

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
    const ratio = gap / handSize;

    hand.x = (1 - (thumb.x + index.x) / 2) * W;   // 1 - x = mirror
    hand.y = ((thumb.y + index.y) / 2) * H;
    hand.pinched = hand.pinched ? ratio < PINCH_OFF : ratio < PINCH_ON;
    hand.visible = true;
  } else {
    lostCount++;
    if (lostCount > LOST_FRAMES) {
      hand.visible = false;
      hand.pinched = false;
    }
  }
}