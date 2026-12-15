import "./style.css";
import { startCamera } from "./core/camera.js";
import { startLoop } from "./core/loop.js";
import { initHands, updateHand, hand } from "./input/hands.js";
import * as game from "./games/slingshot.js";

const video = document.getElementById("camera");
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

function drawCursor() {
  if (!hand.visible) return;
  ctx.beginPath();
  ctx.arc(hand.x, hand.y, 12, 0, Math.PI * 2);
  ctx.fillStyle = hand.pinched ? "red" : "lime";
  ctx.fill();
}

async function main() {
  await startCamera(video, canvas);
  await initHands();
  game.start(canvas);

  startLoop((dt) => {
    updateHand(video, canvas);
    game.update(dt, hand);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    game.draw(ctx);
    drawCursor();
  });
}

main();