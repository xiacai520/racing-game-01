// Sunset Apex GP — race engine: car physics, AI drivers, lap counting,
// collisions and the title -> countdown -> race -> finish state machine.
// All updates use a fixed step from the caller, so a staged screenshot or
// a scripted test replays the same race every time.

import { VIEW, TRACK, RACE, CAR, CARS, KMH_PER_PXS } from './config.js';
import { buildTrack, nearestSample, sampleAt, angleDiff } from './track.js';
import { mulberry32, range } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_FINISH = 'finish';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createWorld(seed = 20261203) {
  const track = buildTrack();
  const rng = mulberry32(seed);
  // Static scenery: trees kept well clear of the asphalt.
  const trees = [];
  for (let tries = 0; tries < 400 && trees.length < 46; tries += 1) {
    const x = range(rng, 30, VIEW.width - 30);
    const y = range(rng, 30, VIEW.height - 30);
    if (nearestSample(track, x, y).dist > 175) trees.push({ x, y, r: range(rng, 9, 16) });
  }
  const world = {
    track,
    trees,
    screen: SCREEN_TITLE,
    cars: [],
    countdownMs: RACE.countdownMs,
    lastBeep: 4,
    raceTimeMs: 0,
    lapStartMs: 0,
    message: '',
    messageMs: 0,
    muted: false,
    seed,
    finishedOrder: [],
  };
  resetGrid(world);
  return world;
}

/** Place the four cars on the grid behind the start line, player last. */
export function resetGrid(world) {
  const { track } = world;
  world.cars = CARS.map((def, i) => {
    const row = Math.floor(i / 2); // 0 front row, 1 back row
    const side = i % 2 === 0 ? -1 : 1;
    const s = -46 - row * 52;
    const at = sampleAt(track, s);
    const nx = -at.dy;
    const ny = at.dx;
    const lateral = side * 26 + def.offset * 0.4;
    return {
      def,
      isPlayer: i === 0,
      x: at.x + nx * lateral,
      y: at.y + ny * lateral,
      angle: at.angle,
      speed: 0,
      s,
      sIdx: 0,
      progress: s, // unwrapped arc length since the start line
      lap: 0,
      nextCp: 1, // next checkpoint k (1..15) within the current lap
      armed: false, // all checkpoints of this lap passed
      lapTimes: [],
      finished: false,
      finishMs: 0,
      offTrack: false,
      skidding: false,
      bumpCooldown: 0,
    };
  });
  world.cars.forEach((car) => {
    car.sIdx = nearestSample(track, car.x, car.y).index;
  });
}

export function playerCar(world) {
  return world.cars[0];
}

/** Current position (1..4) of a car, by progress, finished cars first. */
export function positionOf(world, car) {
  const key = (c) => (c.finished ? 1e12 - c.finishMs : c.progress);
  const sorted = [...world.cars].sort((a, b) => key(b) - key(a));
  return sorted.indexOf(car) + 1;
}

export function lapTimeMs(world, car) {
  return world.raceTimeMs - world.lapStartMs;
}

function checkpointTarget(world, car) {
  return car.lap * world.track.length + (car.nextCp / TRACK.checkpoints) * world.track.length;
}

/** Pure-pursuit steering toward a point ahead on the centreline. */
function driveCar(world, car, dt) {
  const { track } = world;
  const lookahead = 95 + Math.max(0, car.speed) * 0.3;
  const target = sampleAt(track, car.s + lookahead);
  const tx = target.x - target.dy * car.def.offset;
  const ty = target.y + target.dx * car.def.offset;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const steer = clamp(angleDiff(car.angle, desired) * 2.4, -1, 1);
  // Target speed from the bend ahead: sharper bend, slower target.
  const a1 = sampleAt(track, car.s + 40).angle;
  const a2 = sampleAt(track, car.s + 190).angle;
  const bend = Math.abs(angleDiff(a1, a2));
  let targetSpeed = car.def.topSpeed;
  if (bend > 0.55) targetSpeed = Math.min(targetSpeed, 300);
  else if (bend > 0.3) targetSpeed = Math.min(targetSpeed, 390);
  // Ease off when a slower car is right ahead.
  for (const other of world.cars) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const ahead = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
    const side = Math.abs(-dx * Math.sin(car.angle) + dy * Math.cos(car.angle));
    if (ahead > 0 && ahead < 78 && side < 34 && other.speed < car.speed - 20) {
      targetSpeed = Math.min(targetSpeed, other.speed);
    }
  }
  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 45 ? 1 : 0;
  return { steer, throttle, brake };
}

function stepCar(world, car, input, dt, audio) {
  const { track } = world;
  const prevIdx = car.sIdx;
  // --- longitudinal ---
  const onGrass = car.offTrack;
  const top = onGrass ? Math.min(car.def.topSpeed, CAR.grassMaxSpeed) : car.def.topSpeed;
  if (input.throttle) {
    car.speed += CAR.accel * (onGrass ? CAR.offTrackAccelFactor : 1) * dt;
  }
  if (input.brake) {
    car.speed -= (car.speed > 5 ? CAR.brake : CAR.reverseAccel) * dt;
  }
  if (!input.throttle && car.speed > 0) car.speed -= (CAR.drag * car.speed + 26) * dt;
  if (car.speed < 0) car.speed = Math.max(car.speed, -CAR.maxReverse);
  if (onGrass && car.speed > 0) car.speed -= CAR.grassDrag * dt;
  car.speed = clamp(car.speed, -CAR.maxReverse, top);
  if (Math.abs(car.speed) < 2 && !input.throttle && !input.brake) car.speed = 0;
  // --- steering ---
  const steerAuthority = clamp(Math.abs(car.speed) / 200, 0, 1);
  car.angle += input.steer * CAR.turnRate * steerAuthority * dt * (car.speed >= 0 ? 1 : -1);
  car.skidding = Math.abs(input.steer) > 0.9 && Math.abs(car.speed) > 380;
  // --- integrate ---
  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;
  // --- track: windowed nearest sample, then grass / wall ---
  const count = track.count;
  let best = prevIdx;
  let bestD = Infinity;
  for (let k = -24; k <= 64; k += 1) {
    const i = (prevIdx + k + count) % count;
    const s = track.samples[i];
    const dx = s.x - car.x;
    const dy = s.y - car.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  let near = track.samples[best];
  let dist = Math.sqrt(bestD);
  if (dist > 200) {
    // Lost the window (e.g. after a big knock): full scan to recover.
    const full = nearestSample(track, car.x, car.y);
    best = full.index;
    near = track.samples[best];
    dist = full.dist;
  }
  let delta = best - prevIdx;
  if (delta > count / 2) delta -= count;
  if (delta < -count / 2) delta += count;
  car.sIdx = best;
  car.s += delta * track.step;
  car.progress += delta * track.step;
  car.offTrack = dist > TRACK.halfWidth;
  if (dist > TRACK.barrier) {
    // Hard wall: clamp back onto the barrier ring and bleed speed.
    const nx = (car.x - near.x) / (dist || 1);
    const ny = (car.y - near.y) / (dist || 1);
    car.x = near.x + nx * TRACK.barrier;
    car.y = near.y + ny * TRACK.barrier;
    if (Math.abs(car.speed) > 200 && car.bumpCooldown <= 0) {
      if (audio) audio.bump();
      car.bumpCooldown = 0.6;
    }
    car.speed *= 0.55;
  }
  car.bumpCooldown = Math.max(0, car.bumpCooldown - dt);
  // --- lap logic ---
  if (!car.finished) {
    if (car.nextCp <= TRACK.checkpoints - 1 && car.progress >= checkpointTarget(world, car)) {
      car.nextCp += 1;
      if (car.nextCp === TRACK.checkpoints) car.armed = true;
    }
    const line = (car.lap + 1) * track.length;
    if (car.armed && car.progress >= line) {
      car.lap += 1;
      car.nextCp = 1;
      car.armed = false;
      const lapMs = world.raceTimeMs - world.lapStartMs;
      car.lapTimes.push(lapMs);
      if (car.isPlayer) world.lapStartMs = world.raceTimeMs;
      if (car.isPlayer) {
        if (audio) audio.lapChime();
        if (car.lap >= RACE.laps) {
          car.finished = true;
          car.finishMs = world.raceTimeMs;
          world.finishedOrder.push(car);
          world.screen = SCREEN_FINISH;
          world.message = 'FINISH!';
          world.messageMs = 3000;
          if (audio) audio.fanfare();
        } else {
          world.message = car.lap === RACE.laps - 1 ? 'FINAL LAP' : `LAP ${car.lap + 1}`;
          world.messageMs = 1600;
        }
      } else if (car.lap >= RACE.laps) {
        car.finished = true;
        car.finishMs = world.raceTimeMs;
        world.finishedOrder.push(car);
      }
    }
  }
}

/** Push overlapping cars apart; both lose a little speed. */
function collideCars(world) {
  const cars = world.cars;
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CAR.radius * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        a.speed *= 0.97;
        b.speed *= 0.97;
      }
    }
  }
}

/**
 * One fixed step. `input` is the player input ({steer, throttle, brake});
 * when `autoplay` is true the player car is driven by the AI instead.
 * `audio` may be null (headless / shot staging).
 */
export function step(world, dt, input, audio, autoplay = false) {
  if (world.screen === SCREEN_TITLE) return;
  if (world.screen === SCREEN_COUNTDOWN) {
    world.countdownMs -= dt * 1000;
    const sec = Math.ceil(world.countdownMs / 1000);
    if (sec < world.lastBeep && sec >= 1) {
      world.lastBeep = sec;
      if (audio) audio.beep(false);
    }
    if (world.countdownMs <= 0) {
      world.screen = SCREEN_RACE;
      world.raceTimeMs = 0;
      world.lapStartMs = 0;
      world.message = 'GO!';
      world.messageMs = 900;
      if (audio) audio.beep(true);
    }
    return;
  }
  if (world.screen !== SCREEN_RACE) return;
  world.raceTimeMs += dt * 1000;
  world.messageMs = Math.max(0, world.messageMs - dt * 1000);
  const player = playerCar(world);
  const playerInput = autoplay ? driveCar(world, player, dt) : input;
  stepCar(world, player, playerInput, dt, audio);
  for (let i = 1; i < world.cars.length; i += 1) {
    const ai = world.cars[i];
    if (ai.finished) continue;
    stepCar(world, ai, driveCar(world, ai, dt), dt, null);
  }
  collideCars(world);
  if (audio) {
    const ratio = clamp(Math.abs(player.speed) / CAR.maxSpeed, 0, 1);
    audio.engine(ratio, playerInput.throttle ? 1 : 0, player.skidding);
  }
}

export function startCountdown(world) {
  resetGrid(world);
  world.screen = SCREEN_COUNTDOWN;
  world.countdownMs = RACE.countdownMs;
  world.lastBeep = 4;
  world.raceTimeMs = 0;
  world.lapStartMs = 0;
  world.message = '';
  world.messageMs = 0;
  world.finishedOrder = [];
}

export function kmh(speed) {
  return Math.round(Math.abs(speed) * KMH_PER_PXS);
}
