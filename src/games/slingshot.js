import Matter from "matter-js";
import { dist, clampToCircle } from "../utils/math.js";
import { levels } from "./levels.js";

const { Engine, Bodies, Body, Composite, Events, Vector } = Matter;

// All tunable numbers live here. Keep your own tuned values for
// power, maxPull, gravityY and aimLift if you changed them.
const CONFIG = {
  ballRadius: 18,
  grabRadius: 60,
  maxPull: 220,
  minPull: 25,
  anchorX: 0.2,
  anchorY: 0.65,
  power: 0.1,
  aimLift: 0.35,
  gravityY: 0.6,
  restitution: 0.5,
  friction: 0.05,
  frictionAir: 0.001,
  ballDensity: 0.004,   // heavier ball hits harder
  maxFlightTime: 5,
  stopSpeed: 0.3,
  previewSteps: 30,
  previewEvery: 4,
  hitSpeed: 6,          // collision speed that destroys a target
  clearDelay: 2.5,      // seconds before the next level loads
  settleSteps: 120,     // physics steps to let the structure settle
};

let engine;
let ball;
let anchor;
let groundY;
let W;
let H;
let state;            // "idle" | "aiming" | "flying"
let flightTime;

let levelIndex = 0;
let levelBodies = [];
let toRemove = [];
let targetsLeft = 0;
let clearTimer = 0;
let armed = false;    // collisions only count after the level has settled

// ---------- Level ----------

function buildLevel(index) {
  armed = false;
  for (const b of levelBodies) Composite.remove(engine.world, b);
  levelBodies = [];
  toRemove = [];
  clearTimer = 0;

  const level = levels[index];

  for (const b of level.blocks) {
    levelBodies.push(
      Bodies.rectangle(W * b.x, groundY - b.y, b.w, b.h, {
        label: "block",
        density: 0.002,
        friction: 0.6,
        restitution: 0.1,
      })
    );
  }
  for (const t of level.targets) {
    levelBodies.push(
      Bodies.circle(W * t.x, groundY - t.y, t.r, {
        label: "target",
        density: 0.0008,
        friction: 0.4,
        restitution: 0.2,
      })
    );
  }
  Composite.add(engine.world, levelBodies);

  // Let the structure settle before the player can hit it.
  for (let i = 0; i < CONFIG.settleSteps; i++) Engine.update(engine, 1000 / 60);
  armed = true;
}

function onCollision(event) {
  if (!armed) return;
  for (const pair of event.pairs) {
    const a = pair.bodyA;
    const b = pair.bodyB;
    const speed = Vector.magnitude(Vector.sub(a.velocity, b.velocity));
    if (speed < CONFIG.hitSpeed) continue;
    for (const body of [a, b]) {
      if (body.label === "target" && !toRemove.includes(body)) toRemove.push(body);
    }
  }
}

// ---------- Ball ----------

function spawnBall() {
  if (ball) Composite.remove(engine.world, ball);
  ball = Bodies.circle(anchor.x, anchor.y, CONFIG.ballRadius, {
    label: "ball",
    density: CONFIG.ballDensity,
    restitution: CONFIG.restitution,
    friction: CONFIG.friction,
    frictionAir: CONFIG.frictionAir,
  });
  Body.setStatic(ball, true);   // freeze AFTER creation so mass is kept
  Composite.add(engine.world, ball);
  state = "idle";
}

function launchVelocity() {
  const dx = anchor.x - ball.position.x;
  const dy = anchor.y - ball.position.y;
  const pull = Math.hypot(dx, dy);
  return {
    x: dx * CONFIG.power,
    y: (dy - pull * CONFIG.aimLift) * CONFIG.power,
  };
}

function launch() {
  Body.setStatic(ball, false);
  Body.setVelocity(ball, launchVelocity());
  state = "flying";
  flightTime = 0;
}

// ---------- Game interface ----------

export function start(canvas) {
  W = canvas.width;
  H = canvas.height;
  anchor = { x: W * CONFIG.anchorX, y: H * CONFIG.anchorY };
  groundY = anchor.y + 120;

  engine = Engine.create();
  engine.gravity.y = CONFIG.gravityY;

  const ground = Bodies.rectangle(W / 2, groundY + 50, W * 3, 100, {
    isStatic: true,
    friction: 0.8,
    label: "ground",
  });
  Composite.add(engine.world, ground);

  Events.on(engine, "collisionStart", onCollision);

  ball = null;
  flightTime = 0;
  levelIndex = 0;
  levelBodies = [];
  buildLevel(levelIndex);
  spawnBall();
}

export function update(dt, hand) {
  // --- slingshot input ---
  if (state === "idle") {
    const nearBall =
      dist(hand.x, hand.y, ball.position.x, ball.position.y) < CONFIG.grabRadius;
    if (hand.visible && hand.pinched && nearBall) state = "aiming";
  } else if (state === "aiming") {
    if (!hand.visible) {
      Body.setPosition(ball, { x: anchor.x, y: anchor.y });
      state = "idle";
    } else if (hand.pinched) {
      const p = clampToCircle(anchor.x, anchor.y, hand.x, hand.y, CONFIG.maxPull);
      Body.setPosition(ball, p);
    } else {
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

  // --- physics ---
  Engine.update(engine, 1000 / 60);

  // Targets knocked far off screen also count as destroyed.
  for (const b of levelBodies) {
    if (
      b.label === "target" &&
      (b.position.x > W + 300 || b.position.x < -300 || b.position.y > H + 300)
    ) {
      toRemove.push(b);
    }
  }

  // Remove destroyed targets (done after the step, not inside the event).
  if (toRemove.length) {
    for (const t of toRemove) {
      Composite.remove(engine.world, t);
      levelBodies = levelBodies.filter((b) => b !== t);
    }
    toRemove = [];
  }

  // --- level progress ---
  targetsLeft = levelBodies.filter((b) => b.label === "target").length;
  if (targetsLeft === 0 && clearTimer === 0) clearTimer = CONFIG.clearDelay;
  if (clearTimer > 0) {
    clearTimer -= dt;
    if (clearTimer <= 0) {
      levelIndex = (levelIndex + 1) % levels.length;
      buildLevel(levelIndex);
      spawnBall();
    }
  }
}

function drawTrajectory(ctx) {
  const v = launchVelocity();
  let vx = v.x;
  let vy = v.y;
  let x = ball.position.x;
  let y = ball.position.y;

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

function drawText(ctx, text, x, y, size, align) {
  ctx.font = `bold ${size}px sans-serif`;
  ctx.textAlign = align;
  ctx.lineWidth = 5;
  ctx.strokeStyle = "rgba(0, 0, 0, 0.7)";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = "white";
  ctx.fillText(text, x, y);
}

export function draw(ctx) {
  const leftTip = { x: anchor.x - 25, y: anchor.y - 20 };
  const rightTip = { x: anchor.x + 25, y: anchor.y - 20 };

  // Ground
  ctx.fillStyle = "rgba(60, 40, 20, 0.6)";
  ctx.fillRect(0, groundY, W, H - groundY);

  // Blocks and targets
  for (const b of levelBodies) {
    if (b.label === "block") {
      const v = b.vertices;
      ctx.beginPath();
      ctx.moveTo(v[0].x, v[0].y);
      for (let i = 1; i < v.length; i++) ctx.lineTo(v[i].x, v[i].y);
      ctx.closePath();
      ctx.fillStyle = "#c9a26b";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#6b4a1f";
      ctx.stroke();
    } else {
      const r = b.circleRadius;
      ctx.beginPath();
      ctx.arc(b.position.x, b.position.y, r, 0, Math.PI * 2);
      ctx.fillStyle = "#6fcf4f";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#2f6b1f";
      ctx.stroke();
      // eyes
      ctx.fillStyle = "white";
      for (const dx of [-r * 0.35, r * 0.35]) {
        ctx.beginPath();
        ctx.arc(b.position.x + dx, b.position.y - r * 0.15, r * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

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

  // Rubber band and preview while aiming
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

  // HUD
  drawText(ctx, `Level ${levelIndex + 1}/${levels.length}`, 24, 44, 28, "left");
  drawText(ctx, `Targets left: ${targetsLeft}`, 24, 80, 28, "left");
  if (clearTimer > 0) drawText(ctx, "Level cleared!", W / 2, H * 0.3, 56, "center");
}

export function stop() {
  Events.off(engine, "collisionStart", onCollision);
  Composite.clear(engine.world, false);
  Engine.clear(engine);
}