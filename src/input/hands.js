import { HandLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

// Shared hand data. Other files import this and read it.
export const hand = { x: 0, y: 0, visible: false };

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
    const lm = result.landmarks[0];          // the 21 points of the first hand
    const thumb = lm[4];                     // thumb tip
    const index = lm[8];                     // index fingertip
    hand.x = (1 - (thumb.x + index.x) / 2) * canvas.width;  // 1 - x = mirror
    hand.y = ((thumb.y + index.y) / 2) * canvas.height;
    hand.visible = true;
  } else {
    hand.visible = false;
  }
}