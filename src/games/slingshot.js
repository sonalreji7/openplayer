import { dist, clampToCircle } from "../utils/math.js";

// All tunable numbers live here.
const CONFIG = {
  ballRadius: 28,
  grabRadius: 90,    // how close your pinch must be to grab the ball
  maxPull: 180,      // max distance the ball can be pulled from the anchor
  anchorX: 0.2,      // slingshot position as a fraction of canvas size
  anchorY: 0.65,
};

let anchor;
let ball;
let state; // "idle" | "aiming"

export function start(canvas) {
  anchor = { x: canvas.width * CONFIG.anchorX, y: canvas.height * CONFIG.anchorY };
  ball = { x: anchor.x, y: anchor.y };
  state = "idle";
}

export function update(dt, hand) {
  if (state === "idle") {
    const nearBall = dist(hand.x, hand.y, ball.x, ball.y) < CONFIG.grabRadius;
    if (hand.visible && hand.pinched && nearBall) state = "aiming";
  } else if (state === "aiming") {
    if (hand.visible && hand.pinched) {
      const p = clampToCircle(anchor.x, anchor.y, hand.x, hand.y, CONFIG.maxPull);
      ball.x = p.x;
      ball.y = p.y;
    } else {
      // Released. Milestone 5 launches the ball here instead.
      state = "idle";
      ball.x = anchor.x;
      ball.y = anchor.y;
    }
  }
}

export function draw(ctx) {
  const leftTip = { x: anchor.x - 25, y: anchor.y - 20 };
  const rightTip = { x: anchor.x + 25, y: anchor.y - 20 };

  // Slingshot frame
  ctx.strokeStyle = "#8b5a2b";
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(anchor.x, anchor.y + 120);
  ctx.lineTo(anchor.x, anchor.y + 10);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(leftTip.x, leftTip.y);
  ctx.lineTo(anchor.x, anchor.y + 10);
  ctx.lineTo(rightTip.x, rightTip.y);
  ctx.stroke();

  // Rubber band
  if (state === "aiming") {
    ctx.strokeStyle = "#3b1f0a";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(leftTip.x, leftTip.y);
    ctx.lineTo(ball.x, ball.y);
    ctx.lineTo(rightTip.x, rightTip.y);
    ctx.stroke();
  }

  // Ball
  ctx.fillStyle = "#e63946";
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, CONFIG.ballRadius, 0, Math.PI * 2);
  ctx.fill();
}

export function stop() {}