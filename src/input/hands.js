import { HandLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

// Shared hand data. Other files import this and read it.
export const hand = { x: 0, y: 0, visible: false ,pinched: false};

let landmarker = null;

// Call once at startup. Loads the AI model.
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

// Call every frame. Reads the video and updates `hand`.
export function updateHand(video, canvas) {
  if (!landmarker || video.readyState < 2) return;

  const result = landmarker.detectForVideo(video, performance.now());

  if (result.landmarks.length > 0) {
  const lm = result.landmarks[0];
  const thumb = lm[4];
  const index = lm[8];
  const wrist = lm[0];
  const middle_knuckle = lm[9];

  // full distance (x and y), not just x
  const hand_size = Math.hypot(wrist.x - middle_knuckle.x, wrist.y - middle_knuckle.y);
  const pinch_gap = Math.hypot(thumb.x - index.x, thumb.y - index.y);
  const ratio = pinch_gap / hand_size;

  hand.x = (1 - (thumb.x + index.x) / 2) * canvas.width;
  hand.y = ((thumb.y + index.y) / 2) * canvas.height;
  hand.pinched = ratio < 0.3;
  hand.visible = true;
  } else {
    hand.visible = false;
  }
}