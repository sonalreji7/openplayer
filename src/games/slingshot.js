import Matter from "matter-js";
import { dist, clampToCircle } from "../utils/math.js";
import { WORLD_W, WORLD_H } from "../core/viewport.js";
import { levels } from "./levels.js";
import {
  BALL_POWERS,
  getBallSprites,
  pickRandomBallSprite,
  getTargetSprite,
  getBannerSprite,
  onSpritesChange,
} from "./assets.js";

const { Engine, Bodies, Body, Composite, Events, Vector } = Matter;

const BLOCK_MATERIALS = {
  wood: {
    density: 0.0022,
    friction: 0.65,
    restitution: 0.08,
    frictionAir: 0.005,
    hp: 18,
    hitThreshold: 2.8,
    destroyScore: 250,
    fill: "#c9a26b",
    stroke: "#6b4a1f",
  },
  glass: {
    density: 0.0013,
    friction: 0.25,
    restitution: 0.15,
    frictionAir: 0.004,
    hp: 6,
    hitThreshold: 1.5,
    destroyScore: 150,
    fill: "rgba(165, 232, 255, 0.56)",
    stroke: "#5dbbe0",
  },
  stone: {
    density: 0.0052,
    friction: 0.9,
    restitution: 0.04,
    frictionAir: 0.006,
    hp: 46,
    hitThreshold: 4.2,
    destroyScore: 450,
    fill: "#838b96",
    stroke: "#3e454f",
  },
  tnt: {
    density: 0.0018,
    friction: 0.65,
    restitution: 0.1,
    frictionAir: 0.005,
    hp: 4,
    hitThreshold: 2.1,
    destroyScore: 300,
    fill: "#d93829",
    stroke: "#5e140d",
  },
};

// All tunable numbers live here.
const CONFIG = {
  ballRadius: 17,
  grabRadius: 42,
  maxPull: 215,
  minPull: 35,
  anchorX: 0.19,
  anchorY: 0.66,
  power: 0.068,
  aimLift: 0.22,
  gravityY: 0.72,
  restitution: 0.32,
  friction: 0.06,
  frictionAir: 0.0015,
  ballDensity: 0.004,
  maxFlightTime: 5.5,
  stopSpeed: 0.35,
  previewSteps: 30,
  previewEvery: 3,
  defaultBalls: 3,
  targetHp: 10,
  targetScore: 1000,
  unusedBallBonus: 1000,
  targetBallDamping: 1.8,
  targetBlockDamping: 2.1,
  targetGroundDamping: 3.4,
  tntRadius: 185,
  tntForce: 15,
  tntDamage: 36,
  clearDelay: 3.0,
  settleSteps: 120,
  lastBallSettleDelay: 1.8,
  palmRetryHold: 0.85,
};

let engine;
let ball; // Primary ball on slingshot
let activeBalls = []; // All currently flying ball bodies (supports 3-way split!)
let activeBallMeta = null;
let ballQueue = [];
let powerUsed = false;
let prevPinched = false;
let sawOpenInFlight = false;
let palmHoldTimer = 0;
let activeRetryBox = null;

let anchor;
let groundY;
let W;
let H;
let state; // "idle" | "aiming" | "flying" | "settling" | "cleared" | "failed"
let flightTime = 0;
let lastBallTimer = 0;
let physicsAccumulator = 0;
let paused = false;
const FIXED_DT = 1 / 60;
const MAX_PHYSICS_STEPS = 6;

let levelIndex = 0;
let score = 0;
let levelStartScore = 0;
let unusedBonusAwarded = 0;

let levelBodies = [];
let toRemove = [];
let explosionQueue = [];
let particles = [];
let explosions = [];
let scorePopups = [];
let targetsLeft = 0;
let clearTimer = 0;
let armed = false;
let gameBegun = false;
let unsubscribeSprites = null;
let stateChangeCallback = null;

// ---------- Helpers ----------

function notifyState() {
  if (stateChangeCallback) {
    stateChangeCallback({
      state,
      levelIndex,
      totalLevels: levels.length,
      targetsLeft,
      ballsInQueue: ballQueue.length,
      score,
      hasActiveBall: Boolean(
        activeBallMeta && (state === "idle" || state === "aiming" || state === "flying")
      ),
    });
  }
}

function addScore(points, x, y, color = "#ffe066", prefix = "+") {
  const amt = Math.round(points);
  if (amt <= 0) return;
  score += amt;
  scorePopups.push({
    x,
    y: y - 10,
    vy: -42,
    text: `${prefix}${amt}`,
    color,
    life: 0.95,
    maxLife: 0.95,
  });
}

function spawnBannerPopup(text, x, y, color = "#7cd4ff") {
  scorePopups.push({
    x,
    y: y - 18,
    vy: -34,
    text,
    color,
    life: 0.95,
    maxLife: 0.95,
  });
}

function spawnParticles(x, y, color, count = 10, speedScale = 1) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const spd = (1.5 + Math.random() * 4.5) * speedScale;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd - 1.5,
      size: 3 + Math.random() * 5,
      color,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.8,
    });
  }
}

function queueRemoval(body) {
  if (!toRemove.includes(body)) toRemove.push(body);
}

function clearActiveBalls() {
  for (const b of activeBalls) {
    Composite.remove(engine.world, b);
  }
  activeBalls = [];
  ball = null;
}

function refreshBallQueueSprites() {
  const available = getBallSprites();
  const bySrc = new Map(available.map((s) => [s.src, s]));
  if (activeBallMeta) {
    const match = bySrc.get(activeBallMeta.sprite.src);
    activeBallMeta.sprite = match || pickRandomBallSprite();
  }
  for (const item of ballQueue) {
    const match = bySrc.get(item.sprite.src);
    item.sprite = match || pickRandomBallSprite();
  }
}

// ---------- Level ----------

function buildLevel(index, { resetScoreToLevelStart = false } = {}) {
  armed = false;
  gameBegun = false;
  for (const b of levelBodies) Composite.remove(engine.world, b);
  clearActiveBalls();

  levelBodies = [];
  toRemove = [];
  explosionQueue = [];
  particles = [];
  explosions = [];
  scorePopups = [];
  clearTimer = 0;
  lastBallTimer = 0;
  palmHoldTimer = 0;
  physicsAccumulator = 0;
  unusedBonusAwarded = 0;
  activeBallMeta = null;

  if (resetScoreToLevelStart) {
    score = levelStartScore;
  } else {
    levelStartScore = score;
  }

  const level = levels[index];

  for (const b of level.blocks) {
    const type = BLOCK_MATERIALS[b.type] ? b.type : "wood";
    const mat = BLOCK_MATERIALS[type];
    const body = Bodies.rectangle(W * b.x, groundY - b.y, b.w, b.h, {
      label: "block",
      density: mat.density,
      friction: mat.friction,
      restitution: mat.restitution,
      frictionAir: mat.frictionAir,
    });
    body.blockType = type;
    body.blockWidth = b.w;
    body.blockHeight = b.h;
    body.hp = mat.hp;
    body.maxHp = mat.hp;
    body.hitThreshold = mat.hitThreshold;
    body.exploded = false;
    levelBodies.push(body);
  }

  for (const t of level.targets) {
    const body = Bodies.circle(W * t.x, groundY - t.y, t.r, {
      label: "target",
      density: 0.0009,
      friction: 0.45,
      restitution: 0.15,
      frictionAir: 0.025,
    });
    body.hp = CONFIG.targetHp;
    body.maxHp = CONFIG.targetHp;
    levelBodies.push(body);
  }

  Composite.add(engine.world, levelBodies);

  // Let the structure settle before the game begins.
  for (let i = 0; i < CONFIG.settleSteps; i++) Engine.update(engine, 1000 / 60);

  // Zero residual micro-velocities so resting blocks don't trigger hits on frame 1.
  for (const b of levelBodies) {
    Body.setVelocity(b, { x: 0, y: 0 });
    Body.setAngularVelocity(b, 0);
  }

  // Build limited ball queue with random sprites from the configured pool.
  const totalBalls = Math.max(1, level.balls ?? CONFIG.defaultBalls);
  ballQueue = [];
  for (let i = 0; i < totalBalls; i++) {
    ballQueue.push({ sprite: pickRandomBallSprite() });
  }

  armed = true;
  gameBegun = true;
  targetsLeft = levelBodies.filter((b) => b.label === "target").length;
  loadNextBall();
}

function triggerBlast(cx, cy, radius, force, damage, sourceBody = null, ringColor = "#ff7b00") {
  explosions.push({
    x: cx,
    y: cy,
    r: 12,
    maxR: radius * 0.9,
    color: ringColor,
    life: 0.45,
    maxLife: 0.45,
  });
  spawnParticles(cx, cy, ringColor, 16, 1.8);
  spawnParticles(cx, cy, "#ffd166", 12, 1.4);
  spawnParticles(cx, cy, "#333333", 8, 1.0);

  const affected = [...levelBodies, ...activeBalls];

  for (const b of affected) {
    if (b === sourceBody) continue;
    const dx = b.position.x - cx;
    const dy = b.position.y - cy;
    const d = Math.hypot(dx, dy);
    if (d >= radius) continue;

    const falloff = 1 - d / radius;
    const nx = d > 0.001 ? dx / d : 0;
    const ny = d > 0.001 ? dy / d : -1;

    if (!b.isStatic) {
      Body.setVelocity(b, {
        x: b.velocity.x + nx * falloff * force,
        y: b.velocity.y + ny * falloff * force - falloff * 4.5,
      });
    }

    if (b.label === "target") {
      if (d < radius * 0.45) {
        queueRemoval(b);
      } else {
        b.hp -= falloff * 22;
        if (b.hp <= 0) {
          queueRemoval(b);
        } else {
          addScore(falloff * 140, b.position.x, b.position.y, "#a7f3d0");
        }
      }
    } else if (b.label === "block") {
      if (b.blockType === "tnt" && !b.exploded && d < radius * 0.9) {
        b.exploded = true;
        explosionQueue.push({
          body: b,
          x: b.position.x,
          y: b.position.y,
          radius: CONFIG.tntRadius,
          force: CONFIG.tntForce,
          damage: CONFIG.tntDamage,
          color: "#ff7b00",
        });
      } else {
        const dmg = falloff * damage;
        b.hp -= dmg;
        if (b.hp <= 0) {
          queueRemoval(b);
        } else if (dmg >= 1.5) {
          addScore(dmg * 5, b.position.x, b.position.y, "#fde68a");
        }
      }
    }
  }
}

function handleTargetHit(target, other, speed) {
  if (other.label === "ball") {
    if (speed >= CONFIG.targetBallDamping) {
      const dmg = Math.max(7, (speed - CONFIG.targetBallDamping + 1.4) * 4.5);
      target.hp -= dmg;
      if (target.hp <= 0) {
        queueRemoval(target);
      } else {
        addScore(dmg * 25, target.position.x, target.position.y, "#a7f3d0");
      }
    }
    return;
  }

  if (other.label === "block") {
    // Apply impact damping so resting micro-contacts are absorbed,
    // while genuine block hits (scaled by block mass) eliminate the target.
    const massFactor = Math.min(2.2, Math.max(0.75, other.mass / 1.8));
    const dampedImpact = speed * massFactor - CONFIG.targetBlockDamping;
    if (dampedImpact > 0) {
      const dmg = dampedImpact * 6;
      target.hp -= dmg;
      if (target.hp <= 0) {
        queueRemoval(target);
      } else {
        addScore(dmg * 25, target.position.x, target.position.y, "#a7f3d0");
      }
    }
    return;
  }

  if (other.label === "ground") {
    if (speed >= CONFIG.targetGroundDamping) {
      const dmg = (speed - CONFIG.targetGroundDamping + 0.8) * 6;
      target.hp -= dmg;
      if (target.hp <= 0) {
        queueRemoval(target);
      } else {
        addScore(dmg * 20, target.position.x, target.position.y, "#a7f3d0");
      }
    }
  }
}

function handleBlockHit(block, other, speed) {
  if (block.blockType === "tnt") {
    const triggerSpeed = other.label === "ball" ? 1.4 : block.hitThreshold;
    if (speed >= triggerSpeed && !block.exploded) {
      block.exploded = true;
      explosionQueue.push({
        body: block,
        x: block.position.x,
        y: block.position.y,
        radius: CONFIG.tntRadius,
        force: CONFIG.tntForce,
        damage: CONFIG.tntDamage,
        color: "#ff7b00",
      });
    }
    return;
  }

  let bonusMult = 1;
  if (other.label === "ball") {
    bonusMult = 2.5;
    if (other.powerType === "split" && block.blockType === "glass") bonusMult = 3.0;
    if (other.powerType === "boost" && block.blockType === "wood") bonusMult = 2.8;
    if (other.powerType === "shockwave" && block.blockType === "stone") bonusMult = 2.6;
  } else if (other.label === "ground") {
    bonusMult = 1.1;
  } else {
    bonusMult = Math.min(2.2, Math.max(0.65, other.mass / 2.2));
  }

  const impact = speed * bonusMult;
  if (impact > block.hitThreshold) {
    const dmg = (impact - block.hitThreshold) * 2.2;
    block.hp -= dmg;
    if (block.hp <= 0) {
      queueRemoval(block);
    } else if (dmg >= 0.8) {
      addScore(Math.min(90, Math.max(20, dmg * 10)), block.position.x, block.position.y, "#fde68a");
    }
  }
}

function onCollision(event) {
  if (!armed || !gameBegun) return;
  for (const pair of event.pairs) {
    const a = pair.bodyA;
    const b = pair.bodyB;
    const speed = Vector.magnitude(Vector.sub(a.velocity, b.velocity));

    if (a.label === "target") handleTargetHit(a, b, speed);
    if (b.label === "target") handleTargetHit(b, a, speed);

    if (a.label === "block") handleBlockHit(a, b, speed);
    if (b.label === "block") handleBlockHit(b, a, speed);
  }
}

// ---------- Ball, Queue & Sprite Powers ----------

function createBallBody(x, y, radius, powerType) {
  const b = Bodies.circle(x, y, radius, {
    label: "ball",
    density: CONFIG.ballDensity,
    restitution: CONFIG.restitution,
    friction: CONFIG.friction,
    frictionAir: CONFIG.frictionAir,
  });
  b.powerType = powerType;
  b.ballRadius = radius;
  return b;
}

function loadNextBall() {
  clearActiveBalls();
  powerUsed = false;
  sawOpenInFlight = false;

  if (ballQueue.length === 0) {
    activeBallMeta = null;
    if (targetsLeft > 0) {
      state = "settling";
      lastBallTimer = CONFIG.lastBallSettleDelay;
    }
    notifyState();
    return false;
  }

  activeBallMeta = ballQueue.shift();
  const powerType = activeBallMeta.sprite.power || "none";
  ball = createBallBody(anchor.x, anchor.y, CONFIG.ballRadius, powerType);
  Body.setStatic(ball, true); // freeze AFTER creation so mass is kept
  Composite.add(engine.world, ball);
  activeBalls = [ball];
  state = "idle";
  notifyState();
  return true;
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
  powerUsed = false;
  sawOpenInFlight = false;
  notifyState();
}

export function activatePower() {
  if (paused || state !== "flying" || powerUsed || activeBalls.length === 0) return false;
  const primary = activeBalls[0];
  const powerType = activeBallMeta?.sprite?.power || "none";
  if (powerType === "none") return false;

  powerUsed = true;

  if (powerType === "split") {
    // Blue bird power: split into 3 lighter pellets mid-flight!
    const vx = primary.velocity.x;
    const vy = primary.velocity.y;
    const speed = Math.max(5, Math.hypot(vx, vy) * 0.9);
    const baseAngle = Math.atan2(vy, vx);
    const smallR = Math.round(CONFIG.ballRadius * 0.72);

    spawnParticles(primary.position.x, primary.position.y, "#7cd4ff", 12, 1.1);
    spawnBannerPopup("SPLIT x3!", primary.position.x, primary.position.y, "#7cd4ff");

    for (const offsetAngle of [-0.26, 0.26]) {
      const ang = baseAngle + offsetAngle;
      const perpX = -Math.sin(ang) * (offsetAngle > 0 ? 14 : -14);
      const perpY = Math.cos(ang) * (offsetAngle > 0 ? 14 : -14);
      const clone = createBallBody(
        primary.position.x + perpX,
        primary.position.y + perpY,
        smallR,
        "split"
      );
      Body.setVelocity(clone, {
        x: Math.cos(ang) * speed,
        y: Math.sin(ang) * speed,
      });
      Composite.add(engine.world, clone);
      activeBalls.push(clone);
    }
    return true;
  }

  if (powerType === "boost") {
    // Yellow bird power: modest speed surge along flight path!
    const vx = primary.velocity.x;
    const vy = primary.velocity.y;
    const len = Math.hypot(vx, vy) || 1;
    const boostedSpeed = Math.min(24, Math.max(13, len * 1.55));
    Body.setVelocity(primary, {
      x: (vx / len) * boostedSpeed,
      y: (vy / len) * boostedSpeed,
    });
    spawnParticles(primary.position.x, primary.position.y, "#fff07c", 12, 1.3);
    spawnBannerPopup("TURBO!", primary.position.x, primary.position.y, "#fff07c");
    return true;
  }

  if (powerType === "bomb") {
    // Black/Bomb bird power: compact explosive blast!
    spawnBannerPopup("BOOM!", primary.position.x, primary.position.y, "#ff9f1c");
    triggerBlast(primary.position.x, primary.position.y, 145, 12, 24, primary, "#ff5400");
    Composite.remove(engine.world, primary);
    activeBalls = activeBalls.filter((b) => b !== primary);
    ball = activeBalls[0] || null;
    if (activeBalls.length === 0) {
      loadNextBall();
    }
    return true;
  }

  if (powerType === "shockwave") {
    // Red bird power: light sonic nudge!
    spawnBannerPopup("SHOCKWAVE!", primary.position.x, primary.position.y, "#ff6b6b");
    triggerBlast(primary.position.x, primary.position.y, 115, 8, 9, primary, "#ff6b6b");
    Body.setVelocity(primary, {
      x: primary.velocity.x * 1.08,
      y: primary.velocity.y * 1.04,
    });
    return true;
  }

  return false;
}

// ---------- Game interface ----------

export function setPaused(isPaused) {
  paused = Boolean(isPaused);
}

export function restartLevel() {
  buildLevel(levelIndex, { resetScoreToLevelStart: true });
}

export function startOver() {
  levelIndex = 0;
  score = 0;
  levelStartScore = 0;
  buildLevel(0);
}

export function nextLevel() {
  levelIndex = (levelIndex + 1) % levels.length;
  if (levelIndex === 0) {
    score = 0;
    levelStartScore = 0;
  }
  buildLevel(levelIndex);
}

export function onStateChange(fn) {
  stateChangeCallback = fn;
  notifyState();
}

export function start() {
  W = WORLD_W;
  H = WORLD_H;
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
  unsubscribeSprites = onSpritesChange(refreshBallQueueSprites);

  ball = null;
  activeBalls = [];
  flightTime = 0;
  levelIndex = 0;
  score = 0;
  levelStartScore = 0;
  levelBodies = [];
  buildLevel(levelIndex);
}

export function update(dt, hand, retryBox = null) {
  if (paused) {
    prevPinched = Boolean(hand.pinched);
    return;
  }

  activeRetryBox = retryBox || {
    left: W / 2 - 155,
    right: W / 2 + 155,
    top: H * 0.52 - 50,
    bottom: H * 0.52 + 50,
  };

  const handInCanvas =
    hand.visible &&
    hand.inBounds !== false &&
    hand.x >= 20 &&
    hand.x <= W - 20 &&
    hand.y >= 20 &&
    hand.y <= H - 20;
  const pinchJustPressed = handInCanvas && hand.pinched && !prevPinched;

  // --- slingshot & mid-flight power input ---
  if (state === "idle" && ball) {
    const nearBall =
      dist(hand.x, hand.y, ball.position.x, ball.position.y) < CONFIG.grabRadius;
    if (handInCanvas && hand.pinched && nearBall) state = "aiming";
  } else if (state === "aiming" && ball) {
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

    // Require seeing an open hand inside the canvas after launch so
    // leaving/re-entering the frame never auto-triggers a power.
    if (handInCanvas && !hand.pinched) {
      sawOpenInFlight = true;
    }

    // Trigger sprite power on deliberate mid-flight pinch inside canvas
    if (sawOpenInFlight && pinchJustPressed && flightTime > 0.15 && !powerUsed) {
      activatePower();
    }

    // Check if ALL active balls (e.g. all 3 split balls) have stopped/left screen
    let anyMoving = false;
    for (const b of activeBalls) {
      const speed = Math.hypot(b.velocity.x, b.velocity.y);
      const offScreen = b.position.x > W + 200 || b.position.x < -200 || b.position.y > H + 200;
      const stopped = flightTime > 1 && speed < CONFIG.stopSpeed;
      if (!offScreen && !stopped) {
        anyMoving = true;
        break;
      }
    }
    if (activeBalls.length === 0 || !anyMoving || flightTime > CONFIG.maxFlightTime) {
      loadNextBall();
    }
  } else if (state === "failed") {
    const box = activeRetryBox;
    const inRetryBox =
      box &&
      hand.x >= box.left &&
      hand.x <= box.right &&
      hand.y >= box.top &&
      hand.y <= box.bottom;
    if (handInCanvas && hand.openPalm && inRetryBox) {
      palmHoldTimer += dt;
      if (palmHoldTimer >= CONFIG.palmRetryHold) {
        prevPinched = Boolean(handInCanvas && hand.pinched);
        startOver();
        return;
      }
    } else {
      palmHoldTimer = Math.max(0, palmHoldTimer - dt * 2);
    }
  }

  prevPinched = Boolean(handInCanvas && hand.pinched);

  // --- physics (fixed 60Hz accumulator so speed matches real time on 15fps..120fps devices) ---
  physicsAccumulator += dt;
  let steps = 0;
  while (physicsAccumulator >= FIXED_DT && steps < MAX_PHYSICS_STEPS) {
    Engine.update(engine, 1000 / 60);
    physicsAccumulator -= FIXED_DT;
    steps++;

    // Process triggered TNT / Blast chain reactions safely outside collision callback
    while (explosionQueue.length > 0) {
      const ex = explosionQueue.shift();
      if (ex.body) queueRemoval(ex.body);
      triggerBlast(ex.x, ex.y, ex.radius, ex.force, ex.damage, ex.body, ex.color);
    }

    // Targets knocked far off screen also count as destroyed.
    for (const b of levelBodies) {
      if (
        b.label === "target" &&
        (b.position.x > W + 300 || b.position.x < -300 || b.position.y > H + 300)
      ) {
        queueRemoval(b);
      }
    }

    // Remove destroyed targets & blocks (with shatter particles & scores)
    if (toRemove.length) {
      for (const body of toRemove) {
        if (body.label === "target") {
          spawnParticles(body.position.x, body.position.y, "#8ce96c", 12, 1.1);
          addScore(CONFIG.targetScore, body.position.x, body.position.y, "#74f97a");
        } else if (body.label === "block") {
          const mat = BLOCK_MATERIALS[body.blockType] || BLOCK_MATERIALS.wood;
          if (body.blockType !== "tnt") {
            spawnParticles(body.position.x, body.position.y, mat.fill, 10, 1.0);
          }
          addScore(mat.destroyScore, body.position.x, body.position.y, "#ffd166");
        }
        Composite.remove(engine.world, body);
        levelBodies = levelBodies.filter((b) => b !== body);
      }
      toRemove = [];
      notifyState();
    }
  }
  if (steps >= MAX_PHYSICS_STEPS) {
    physicsAccumulator = 0;
  }

  // Update visual effects (time-scaled so particles match physics speed)
  const frameScale = dt * 60;
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * frameScale;
    p.y += p.vy * frameScale;
    p.vy += 0.15 * frameScale;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
  for (let i = explosions.length - 1; i >= 0; i--) {
    const ex = explosions[i];
    ex.life -= dt;
    const progress = 1 - Math.max(0, ex.life / ex.maxLife);
    ex.r = 16 + (ex.maxR - 16) * progress;
    if (ex.life <= 0) explosions.splice(i, 1);
  }
  for (let i = scorePopups.length - 1; i >= 0; i--) {
    const sp = scorePopups[i];
    sp.y += sp.vy * dt;
    sp.life -= dt;
    if (sp.life <= 0) scorePopups.splice(i, 1);
  }

  // --- level progress ---
  const prevTargets = targetsLeft;
  targetsLeft = levelBodies.filter((b) => b.label === "target").length;
  if (targetsLeft !== prevTargets) notifyState();

  if (targetsLeft === 0 && state !== "cleared") {
    state = "cleared";
    clearTimer = CONFIG.clearDelay;
    if (ballQueue.length > 0) {
      unusedBonusAwarded = ballQueue.length * CONFIG.unusedBallBonus;
      score += unusedBonusAwarded;
    }
    notifyState();
  }

  if (state === "cleared") {
    clearTimer -= dt;
    if (clearTimer <= 0) {
      nextLevel();
    }
  } else if (state === "settling") {
    lastBallTimer -= dt;
    if (lastBallTimer <= 0 && explosions.length === 0) {
      state = "failed";
      palmHoldTimer = 0;
      notifyState();
    }
  }
}

// ---------- Drawing ----------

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

function drawText(ctx, text, x, y, size, align, fill = "white") {
  ctx.font = `bold ${size}px sans-serif`;
  ctx.textAlign = align;
  ctx.lineWidth = 5;
  ctx.strokeStyle = "rgba(0, 0, 0, 0.75)";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function drawCircleSprite(ctx, x, y, r, angle, spriteEntry, fallbackDrawer) {
  if (spriteEntry && spriteEntry.loaded && !spriteEntry.error) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(spriteEntry.img, -r, -r, r * 2, r * 2);
    ctx.restore();
  } else {
    fallbackDrawer(ctx, x, y, r);
  }
}

function drawBlock(ctx, b) {
  const type = b.blockType || "wood";
  const mat = BLOCK_MATERIALS[type] || BLOCK_MATERIALS.wood;
  const w = b.blockWidth;
  const h = b.blockHeight;

  ctx.save();
  ctx.translate(b.position.x, b.position.y);
  ctx.rotate(b.angle);

  ctx.fillStyle = mat.fill;
  ctx.fillRect(-w / 2, -h / 2, w, h);

  if (type === "wood") {
    ctx.strokeStyle = "rgba(107, 74, 31, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (w > h) {
      ctx.moveTo(-w * 0.4, -h * 0.15);
      ctx.lineTo(w * 0.4, -h * 0.15);
      ctx.moveTo(-w * 0.3, h * 0.2);
      ctx.lineTo(w * 0.35, h * 0.2);
    } else {
      ctx.moveTo(-w * 0.15, -h * 0.4);
      ctx.lineTo(-w * 0.15, h * 0.4);
      ctx.moveTo(w * 0.2, -h * 0.3);
      ctx.lineTo(w * 0.2, h * 0.35);
    }
    ctx.stroke();
  } else if (type === "glass") {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-w * 0.3, -h * 0.3);
    ctx.lineTo(w * 0.15, h * 0.15);
    ctx.moveTo(-w * 0.1, -h * 0.35);
    ctx.lineTo(w * 0.3, h * 0.05);
    ctx.stroke();
  } else if (type === "stone") {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
    ctx.lineWidth = 2;
    ctx.strokeRect(-w / 2 + 3, -h / 2 + 3, Math.max(0, w - 6), Math.max(0, h - 6));
  } else if (type === "tnt") {
    ctx.strokeStyle = "#f4a261";
    ctx.lineWidth = 4;
    ctx.strokeRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4);
    ctx.fillStyle = "#1f1410";
    ctx.fillRect(-w / 2 + 3, -10, w - 6, 20);
    ctx.fillStyle = "#ffe066";
    ctx.font = `900 ${Math.max(10, Math.min(16, w * 0.32))}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("TNT", 0, 1);
  }

  if (type !== "tnt" && b.hp < b.maxHp * 0.72) {
    ctx.strokeStyle = type === "glass" ? "rgba(255, 255, 255, 0.9)" : "rgba(25, 20, 15, 0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-w * 0.25, -h * 0.25);
    ctx.lineTo(0, 0);
    ctx.lineTo(w * 0.2, -h * 0.1);
    if (b.hp < b.maxHp * 0.4) {
      ctx.moveTo(0, 0);
      ctx.lineTo(-w * 0.15, h * 0.3);
      ctx.moveTo(0, 0);
      ctx.lineTo(w * 0.28, h * 0.25);
    }
    ctx.stroke();
  }

  ctx.lineWidth = 3;
  ctx.strokeStyle = mat.stroke;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.restore();
}

function drawTarget(ctx, b) {
  const r = b.circleRadius;
  const targetSprite = getTargetSprite();
  drawCircleSprite(ctx, b.position.x, b.position.y, r, b.angle, targetSprite.entry, (c, x, y, rad) => {
    c.beginPath();
    c.arc(x, y, rad, 0, Math.PI * 2);
    c.fillStyle = "#6fcf4f";
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = "#2f6b1f";
    c.stroke();
    c.fillStyle = "white";
    for (const dx of [-rad * 0.35, rad * 0.35]) {
      c.beginPath();
      c.arc(x + dx, y - rad * 0.15, rad * 0.22, 0, Math.PI * 2);
      c.fill();
    }
  });

  if (b.hp < b.maxHp) {
    const barW = r * 1.8;
    const barH = 5;
    const bx = b.position.x - barW / 2;
    const by = b.position.y - r - 11;
    const ratio = Math.max(0, b.hp / b.maxHp);
    ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    ctx.fillStyle = ratio > 0.45 ? "#4ade80" : "#f87171";
    ctx.fillRect(bx, by, barW * ratio, barH);
  }
}

function drawBallQueue(ctx) {
  if (ballQueue.length === 0) return;

  const r = CONFIG.ballRadius * 0.88;
  const startX = anchor.x - 58;
  const minX = r + 14;
  const maxSpan = Math.max(40, startX - minX);
  const step = ballQueue.length > 1 ? Math.min(44, maxSpan / (ballQueue.length - 1)) : 0;

  for (let i = 0; i < ballQueue.length; i++) {
    const item = ballQueue[i];
    const x = startX - i * step;
    const y = groundY - r;

    ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
    ctx.beginPath();
    ctx.ellipse(x, groundY - 2, r * 0.85, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    drawCircleSprite(ctx, x, y, r, 0, item.sprite.entry, (c, bx, by, br) => {
      c.fillStyle = "#e63946";
      c.beginPath();
      c.arc(bx, by, br, 0, Math.PI * 2);
      c.fill();
    });
  }
}

function drawBanner(ctx) {
  const banner = getBannerSprite();
  const elapsed = CONFIG.clearDelay - clearTimer;
  const pop = Math.min(1, elapsed / 0.28);
  const scale = 0.75 + 0.25 * (1 - Math.pow(1 - pop, 3));

  ctx.save();
  ctx.translate(W / 2, H * 0.29);
  ctx.scale(scale, scale);

  let bottomOffset = 44;
  if (banner.entry && banner.entry.loaded && !banner.entry.error) {
    const img = banner.entry.img;
    const natW = img.naturalWidth || 640;
    const natH = img.naturalHeight || 220;
    const maxW = Math.min(W * 0.65, 560);
    const maxH = Math.min(H * 0.34, 240);
    const ratio = Math.min(maxW / natW, maxH / natH);
    const drawW = natW * ratio;
    const drawH = natH * ratio;
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    bottomOffset = drawH / 2 + 34;
  } else {
    drawText(ctx, "Level cleared!", 0, 0, 56, "center");
  }

  const bonusText = unusedBonusAwarded > 0 ? ` (+${unusedBonusAwarded} ball bonus)` : "";
  drawText(ctx, `Score: ${score}${bonusText}`, 0, bottomOffset, 26, "center", "#ffe066");
  drawText(ctx, `Next level in ${Math.max(1, Math.ceil(clearTimer))}...`, 0, bottomOffset + 34, 21, "center");

  ctx.restore();
}

export function draw(ctx, visibleBounds = null) {
  const leftTip = { x: anchor.x - 25, y: anchor.y - 20 };
  const rightTip = { x: anchor.x + 25, y: anchor.y - 20 };

  // Extend ground to cover ultra-wide landscape or portrait screens seamlessly.
  const gLeft = Math.min(0, (visibleBounds?.left ?? 0) - 80);
  const gRight = Math.max(W, (visibleBounds?.right ?? W) + 80);
  const gBottom = Math.max(H, (visibleBounds?.bottom ?? H) + 80);

  // Ground
  ctx.fillStyle = "rgba(60, 40, 20, 0.65)";
  ctx.fillRect(gLeft, groundY, gRight - gLeft, gBottom - groundY);
  ctx.fillStyle = "rgba(95, 145, 65, 0.55)";
  ctx.fillRect(gLeft, groundY, gRight - gLeft, 8);

  // Blocks and targets
  for (const b of levelBodies) {
    if (b.label === "block") {
      drawBlock(ctx, b);
    } else if (b.label === "target") {
      drawTarget(ctx, b);
    }
  }

  // Waiting balls loaded on the side
  drawBallQueue(ctx);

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
  if (state === "aiming" && ball) {
    ctx.strokeStyle = "#3b1f0a";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(leftTip.x, leftTip.y);
    ctx.lineTo(ball.position.x, ball.position.y);
    ctx.lineTo(rightTip.x, rightTip.y);
    ctx.stroke();
    drawTrajectory(ctx);
  }

  // Active Flying / Aiming Balls (all 3 when split!)
  if (activeBallMeta && (state === "idle" || state === "aiming" || state === "flying")) {
    for (const ab of activeBalls) {
      drawCircleSprite(
        ctx,
        ab.position.x,
        ab.position.y,
        ab.ballRadius || CONFIG.ballRadius,
        ab.angle,
        activeBallMeta.sprite.entry,
        (c, x, y, r) => {
          c.fillStyle = "#e63946";
          c.beginPath();
          c.arc(x, y, r, 0, Math.PI * 2);
          c.fill();
        }
      );
    }
  }

  // Explosion shockwaves & particles
  for (const ex of explosions) {
    const alpha = Math.max(0, ex.life / ex.maxLife);
    ctx.save();
    ctx.beginPath();
    ctx.arc(ex.x, ex.y, ex.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 130, 20, ${alpha * 0.35})`;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = ex.color || `rgba(255, 220, 90, ${alpha * 0.85})`;
    ctx.globalAlpha = alpha;
    ctx.stroke();
    ctx.restore();
  }

  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    ctx.restore();
  }

  // Floating hit/destruction score popups
  for (const sp of scorePopups) {
    const alpha = Math.max(0, sp.life / sp.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    drawText(ctx, sp.text, sp.x, sp.y, 20, "center", sp.color);
    ctx.restore();
  }

  // HUD
  const remainingTotal =
    ballQueue.length + (state === "idle" || state === "aiming" ? 1 : 0);
  drawText(ctx, `Level ${levelIndex + 1}/${levels.length}`, 24, 42, 26, "left");
  drawText(ctx, `Score: ${score}`, 24, 76, 26, "left", "#ffe066");
  drawText(ctx, `Targets left: ${targetsLeft}`, 24, 110, 24, "left");
  drawText(ctx, `Balls left: ${remainingTotal}`, 24, 144, 24, "left");

  // Active ball power hint
  const currentPowerId = activeBallMeta?.sprite?.power || "none";
  const currentPower = BALL_POWERS[currentPowerId];
  if (currentPower && currentPowerId !== "none") {
    if (state === "idle" || state === "aiming") {
      drawText(ctx, `Power: ${currentPower.label} (${currentPower.hint})`, 24, 178, 18, "left", "#93c5fd");
    } else if (state === "flying" && !powerUsed) {
      drawText(ctx, `Pinch / Click / Space: ${currentPower.label}!`, W / 2, 46, 26, "center", "#7cd4ff");
    }
  }

  if (state === "cleared") {
    drawBanner(ctx);
  } else if (state === "failed") {
    const box = activeRetryBox || {
      left: W / 2 - 155,
      right: W / 2 + 155,
      top: H * 0.52 - 50,
      bottom: H * 0.52 + 50,
    };
    const bw = box.right - box.left;
    const bh = box.bottom - box.top;
    const palmActive = palmHoldTimer > 0.02;

    drawText(ctx, "Out of Balls!", W / 2, H * 0.31, 52, "center");
    drawText(ctx, `Score: ${score}`, W / 2, H * 0.31 + 42, 28, "center", "#ffe066");

    // Visible Retry Box zone for click and open-palm restart
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(box.left, box.top, bw, bh, 16);
    ctx.fillStyle = palmActive ? "rgba(74, 222, 128, 0.22)" : "rgba(15, 23, 42, 0.45)";
    ctx.fill();
    ctx.lineWidth = palmActive ? 3.5 : 2.5;
    if (!palmActive) ctx.setLineDash([8, 6]);
    ctx.strokeStyle = palmActive ? "#4ade80" : "rgba(255, 255, 255, 0.6)";
    ctx.stroke();
    ctx.restore();

    drawText(
      ctx,
      "Hold Open Palm inside Retry Box (or Click / Press R)",
      W / 2,
      box.bottom + 28,
      20,
      "center",
      "#a7f3d0"
    );

    if (palmActive) {
      const ratio = Math.min(1, palmHoldTimer / CONFIG.palmRetryHold);
      const barW = Math.max(220, bw);
      const barH = 12;
      const bx = W / 2 - barW / 2;
      const by = box.bottom + 42;
      ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
      ctx.fillRect(bx - 2, by - 2, barW + 4, barH + 4);
      ctx.fillStyle = "#4ade80";
      ctx.fillRect(bx, by, barW * ratio, barH);
    }
  }
}

export function stop() {
  if (unsubscribeSprites) {
    unsubscribeSprites();
    unsubscribeSprites = null;
  }
  Events.off(engine, "collisionStart", onCollision);
  Composite.clear(engine.world, false);
  Engine.clear(engine);
}
