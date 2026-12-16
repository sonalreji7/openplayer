import "./style.css";
import { startCamera } from "./core/camera.js";
import { startLoop } from "./core/loop.js";
import { initHands, updateHand, hand } from "./input/hands.js";
import * as game from "./games/slingshot.js";
import { initCustomizeUI } from "./ui/customize.js";
import * as sfx from "./audio/sfx.js";

const video = document.getElementById("camera");
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const muteBtn = document.getElementById("btn-mute");
const restartBtn = document.getElementById("btn-restart");
const nextBtn = document.getElementById("btn-next");
const retryCenterBtn = document.getElementById("btn-retry-center");
const cameraStatusEl = document.getElementById("camera-status");

// Pointer fallback for desktop/touch when no hand is detected in camera.
const pointerHand = { x: 0, y: 0, visible: false, inBounds: true, pinched: false, openPalm: false };

function clientToCanvas(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const cw = canvas.width;
  const ch = canvas.height;
  // Account for CSS object-fit: cover scaling
  const scale = Math.max(rect.width / cw, rect.height / ch);
  const renderedW = cw * scale;
  const renderedH = ch * scale;
  const offsetX = (rect.width - renderedW) / 2;
  const offsetY = (rect.height - renderedH) / 2;
  return {
    x: (clientX - rect.left - offsetX) / scale,
    y: (clientY - rect.top - offsetY) / scale,
  };
}

function setupPointerFallback() {
  canvas.addEventListener("pointerdown", (e) => {
    // Allow clicking/tapping anywhere on the canvas to activate mid-flight power
    if (game.activatePower()) return;
    if (hand.visible) return;
    const pt = clientToCanvas(e.clientX, e.clientY);
    pointerHand.x = pt.x;
    pointerHand.y = pt.y;
    pointerHand.visible = true;
    pointerHand.pinched = true;
    canvas.setPointerCapture?.(e.pointerId);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!pointerHand.visible) return;
    const pt = clientToCanvas(e.clientX, e.clientY);
    pointerHand.x = pt.x;
    pointerHand.y = pt.y;
  });

  const release = () => {
    pointerHand.pinched = false;
    pointerHand.visible = false;
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
}

function drawCursor(activeInput) {
  if (!activeInput.visible || activeInput.inBounds === false) return;
  ctx.beginPath();
  ctx.arc(activeInput.x, activeInput.y, 12, 0, Math.PI * 2);
  ctx.fillStyle = activeInput.pinched ? "red" : "lime";
  ctx.fill();
  if (activeInput.openPalm) {
    ctx.beginPath();
    ctx.arc(activeInput.x, activeInput.y, 18, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#4ade80";
    ctx.stroke();
  }
}

async function main() {
  try {
    await startCamera(video, canvas);
    await initHands();
  } catch (err) {
    console.warn("Camera/hand tracking unavailable, falling back to mouse/touch:", err);
    canvas.width = 1280;
    canvas.height = 720;
    cameraStatusEl.textContent = "Camera unavailable — mouse/touch drag enabled";
    cameraStatusEl.hidden = false;
  }

  setupPointerFallback();

  const unlockOnce = () => sfx.unlockAudio();
  window.addEventListener("pointerdown", unlockOnce, { once: true });
  window.addEventListener("keydown", unlockOnce, { once: true });

  const syncMuteButton = () => {
    muteBtn.textContent = sfx.isMuted() ? "Sound: Off" : "Sound: On";
  };
  syncMuteButton();
  muteBtn.addEventListener("click", () => {
    sfx.toggleMute();
    syncMuteButton();
    if (!sfx.isMuted()) sfx.playClick();
  });

  let currentState = "idle";
  game.onStateChange((info) => {
    currentState = info.state;
    retryCenterBtn.hidden = info.state !== "failed";
  });

  restartBtn.addEventListener("click", () => {
    sfx.playClick();
    game.restartLevel();
  });
  if (import.meta.env.DEV && nextBtn) {
    nextBtn.hidden = false;
    nextBtn.addEventListener("click", () => {
      sfx.playClick();
      game.nextLevel();
    });
  } else {
    nextBtn?.remove();
  }
  retryCenterBtn.addEventListener("click", () => {
    sfx.playClick();
    game.startOver();
  });

  window.addEventListener("keydown", (e) => {
    if (document.activeElement?.tagName === "INPUT" || document.activeElement?.tagName === "SELECT") return;
    if (e.key === "m" || e.key === "M") {
      sfx.toggleMute();
      syncMuteButton();
      if (!sfx.isMuted()) sfx.playClick();
    } else if (e.key === "r" || e.key === "R") {
      if (currentState === "failed") {
        game.startOver();
      } else {
        game.restartLevel();
      }
    } else if (e.code === "Space") {
      if (game.activatePower()) e.preventDefault();
    }
  });

  initCustomizeUI({
    onModalToggle: (open) => game.setPaused(open),
  });

  function getRetryBoxInCanvas() {
    if (currentState !== "failed" || retryCenterBtn.hidden) return null;
    const rect = retryCenterBtn.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const tl = clientToCanvas(rect.left, rect.top);
    const br = clientToCanvas(rect.right, rect.bottom);
    const pad = 28;
    return {
      left: tl.x - pad,
      right: br.x + pad,
      top: tl.y - pad,
      bottom: br.y + pad,
    };
  }

  game.start(canvas);

  startLoop((dt) => {
    const retryBox = getRetryBoxInCanvas();
    updateHand(video, canvas, retryBox);
    const activeInput = hand.visible ? hand : pointerHand;
    game.update(dt, activeInput, retryBox);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    game.draw(ctx);
    if (hand.visible) drawCursor(hand);
  });
}

main();
