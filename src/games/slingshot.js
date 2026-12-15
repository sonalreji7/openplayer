import Matter from "matter-js";
import { dist, clampToCircle } from "../utils/math.js";

const { Engine, Bodies, Body, Composite } = Matter;

// All tunable numbers live here.
const CONFIG = {
  ballRadius: 18,
  grabRadius: 90,      // how close your pinch must be to grab the ball
  maxPull: 180,        // max distance the ball can be pulled from the anchor
  minPull: 25,         // pulls shorter than this cancel the shot
  anchorX: 0.2,        // slingshot position as a fraction of canvas size
  anchorY: 0.65,
  power: 0.09,         // launch speed per pixel of pull (tune this first)
  gravityY: 1,
  restitution: 0.5,    // bounciness of the ball
  friction: 0.05,
  maxFlightTime: 5,    // seconds before the ball is respawned
  stopSpeed: 0.3,      // below this speed the ball counts as stopped
  aimLift: 0.35,
frictionAir: 0.001,
  previewSteps: 30,    // how far ahead to simulate
  previewEvery: 4,     // draw one dot per this many steps
};

let engine;
let ground;
let ball;
let anchor;
let groundY;
let W;
let H;
let state;           // "idle" | "aiming" | "flying"
let flightTime;

function spawnBall() {
  if (ball) Composite.remove(engine.world, ball);
  ball = Bodies.circle(anchor.x, anchor.y, CONFIG.ballRadius, {
    restitution: CONFIG.restitution,
    friction: CONFIG.friction,
    frictionAir: CONFIG.frictionAir,   // use 0.001 if you haven't added this to CONFIG
  });
  Body.setStatic(ball, true);          // freeze it AFTER creation
  Composite.add(engine.world, ball);
  state = "idle";
}
function drawTrajectory(ctx) {
  const v = launchVelocity();
  let vx = v.x;
  let vy = v.y;
  let x = ball.position.x;
  let y = ball.position.y;

  // Matter's gravity per physics step at 60 fps
  const g = CONFIG.gravityY * 0.001 * (1000 / 60) ** 2;
  const air = 1 - CONFIG.frictionAir;

  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  for (let i = 1; i <= CONFIG.previewSteps; i++) {
    vx *= air;
    vy = vy * air + g;
    x += vx;
    y += vy;
    if (y > groundY - CONFIG.ballRadius) break;
    if (i % CONFIG.previewEvery === 0) {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function start(canvas) {
  W = canvas.width;
  H = canvas.height;
  anchor = { x: W * CONFIG.anchorX, y: H * CONFIG.anchorY };
  groundY = anchor.y + 120; // the slingshot stands on the ground

  engine = Engine.create();
  engine.gravity.y = CONFIG.gravityY;

  ground = Bodies.rectangle(W / 2, groundY + 50, W * 3, 100, { isStatic: true });
  Composite.add(engine.world, ground);

  ball = null;
  flightTime = 0;
  spawnBall();
}
function launchVelocity() {
  const dx = anchor.x - ball.position.x;
  const dy = anchor.y - ball.position.y;
  const pull = Math.hypot(dx, dy);
  return {
    x: dx * CONFIG.power,
    y: (dy - pull * CONFIG.aimLift) * CONFIG.power,  // negative y = upward
  };
}

function launch() {
  const v = launchVelocity();
  Body.setStatic(ball, false);
  Body.setVelocity(ball, v);
  state = "flying";
  flightTime = 0;
}

export function update(dt, hand) {
  if (state === "idle") {
    const nearBall = dist(hand.x, hand.y, ball.position.x, ball.position.y) < CONFIG.grabRadius;
    if (hand.visible && hand.pinched && nearBall) state = "aiming";
  } else if (state === "aiming") {
    if (!hand.visible) {
      // Tracking lost: cancel the shot instead of launching by accident.
      Body.setPosition(ball, { x: anchor.x, y: anchor.y });
      state = "idle";
    } else if (hand.pinched) {
      const p = clampToCircle(anchor.x, anchor.y, hand.x, hand.y, CONFIG.maxPull);
      Body.setPosition(ball, p);
    } else {
      // Pinch released while the hand is visible.
      const pull = dist(ball.position.x, ball.position.y, anchor.x, anchor.y);
      if (pull < CONFIG.minPull) {
        Body.setPosition(ball, { x: anchor.x, y: anchor.y });
        state = "idle";
      } else {
        launch();
      }
    }
  } else if (state === "flying") {
    flightTime += dt;
    const speed = Math.hypot(ball.velocity.x, ball.velocity.y);
    const offScreen = ball.position.x > W + 200 || ball.position.x < -200;
    const stopped = flightTime > 1 && speed < CONFIG.stopSpeed;
    if (offScreen || stopped || flightTime > CONFIG.maxFlightTime) spawnBall();
  }

  // Fixed step keeps the physics stable.
  Engine.update(engine, 1000 / 60);
}

export function draw(ctx) {
  const leftTip = { x: anchor.x - 25, y: anchor.y - 20 };
  const rightTip = { x: anchor.x + 25, y: anchor.y - 20 };

  // Ground
  ctx.fillStyle = "rgba(60, 40, 20, 0.6)";
  ctx.fillRect(0, groundY, W, H - groundY);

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

  // Rubber band (only while aiming)
  if (state === "aiming") {
    ctx.strokeStyle = "#3b1f0a";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(leftTip.x, leftTip.y);
    ctx.lineTo(ball.position.x, ball.position.y);
    ctx.lineTo(rightTip.x, rightTip.y);
    ctx.stroke();
    drawTrajectory(ctx);
  }

  // Ball
  ctx.fillStyle = "#e63946";
  ctx.beginPath();
  ctx.arc(ball.position.x, ball.position.y, CONFIG.ballRadius, 0, Math.PI * 2);
  ctx.fill();
}

export function stop() {
  Composite.clear(engine.world, false);
  Engine.clear(engine);
}