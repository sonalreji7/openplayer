import './style.css';
import { initHands, updateHand, hand } from "./input/hands.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const video = document.getElementById('camera');

async function start() {
  const stream = await navigator.mediaDevices.getUserMedia({ video: true });
  video.srcObject = stream;
  await video.play();

  canvas.width = video.videoWidth;     // match the canvas to the video
  canvas.height = video.videoHeight;

  await initHands();                   // load the model (needs internet)
  loop();
}

function loop() {
  updateHand(video, canvas);
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (hand.visible) {
    ctx.beginPath();
    ctx.arc(hand.x, hand.y, 15, 0, Math.PI * 2);
    if (hand.pinched) {
      ctx.fillStyle = "red";
    } else {
      ctx.fillStyle = "lime";
    }
    ctx.fill();
  }
  requestAnimationFrame(loop);
}

start();