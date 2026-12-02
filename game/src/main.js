// Sunset Apex GP — game loop and boot.
// Modes from the query string:
//   ?shot=title|race|battle|finish — one deterministic staged frame.
//   ?autoplay=1 — the autopilot drives the player car (headless play test).
//   ?test=1 — run a full 3-lap race synchronously and report the result.
// Otherwise the live game: Enter / click to race, arrows or WASD to drive.

import { VIEW } from './config.js';
import { createWorld, step, startCountdown, playerCar, positionOf, kmh, SCREEN_TITLE, SCREEN_RACE, SCREEN_FINISH } from './engine.js';
import { sampleAt } from './track.js';
import { createAudio } from './audio.js';
import { attachInput } from './input.js';
import { draw, fmtMs } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '20261203') || 20261203;
const shot = params.get('shot');
const autoplay = params.get('autoplay') === '1';
const isTest = params.get('test') === '1';

const ctx = canvas.getContext('2d');
const dpr = Math.min(2, window.devicePixelRatio || 1);
canvas.width = VIEW.width * dpr;
canvas.height = VIEW.height * dpr;
ctx.scale(dpr, dpr);

// Collect page errors so a headless run can assert a clean console.
window.__errors = [];
window.addEventListener('error', (e) => window.__errors.push(String(e.message || e.error)));
const origConsoleError = console.error.bind(console);
console.error = (...args) => {
  window.__errors.push(args.map(String).join(' '));
  origConsoleError(...args);
};

const audio = createAudio();
const world = createWorld(seed);
const ui = { titleButton: null, againButton: null };
let paused = false;

function inRect(x, y, r) {
  return r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

const actions = {
  start() {
    if (world.screen === SCREEN_TITLE || world.screen === SCREEN_FINISH) {
      audio.unlock();
      paused = false;
      startCountdown(world);
    }
  },
  restart() {
    audio.unlock();
    paused = false;
    startCountdown(world);
  },
  togglePause() {
    if (world.screen === SCREEN_RACE) paused = !paused;
  },
  click(x, y) {
    if (world.screen === SCREEN_TITLE && inRect(x, y, ui.titleButton?.rect)) actions.start();
    else if (world.screen === SCREEN_FINISH && inRect(x, y, ui.againButton?.rect)) actions.restart();
  },
};

const input = attachInput(canvas, world, audio, actions);

function exposeRace() {
  const player = playerCar(world);
  window.__race = {
    screen: world.screen,
    lap: player.lap,
    lapsDone: player.lapTimes.length,
    lapTimesMs: player.lapTimes.slice(),
    bestLapMs: player.lapTimes.length ? Math.min(...player.lapTimes) : 0,
    speedKmh: kmh(player.speed),
    position: positionOf(world, player),
    raceTimeMs: world.raceTimeMs,
    finished: world.screen === SCREEN_FINISH,
    paused,
    x: Math.round(player.x),
    y: Math.round(player.y),
    angle: player.angle,
    trackAngle: world.track.samples[player.sIdx].angle,
    // Pure-pursuit target: the centreline point ahead, as the AI steers by
    // it. Steering at the tangent alone has no lateral correction: a car
    // that drifts off the line runs parallel to the track forever.
    targetX: Math.round(sampleAt(world.track, player.s + 95 + Math.max(0, player.speed) * 0.3).x),
    targetY: Math.round(sampleAt(world.track, player.s + 95 + Math.max(0, player.speed) * 0.3).y),
    bendAhead: (() => {
      const a1 = world.track.samples[Math.floor(((player.s + 40) / world.track.step) % world.track.count + world.track.count) % world.track.count].angle;
      const a2 = world.track.samples[Math.floor(((player.s + 190) / world.track.step) % world.track.count + world.track.count) % world.track.count].angle;
      let d = a2 - a1;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d <= -Math.PI) d += 2 * Math.PI;
      return Math.abs(d);
    })(),
  };
}

if (shot) {
  stageShot(shot, world, ctx, ui);
  exposeRace();
  document.title = `Sunset Apex GP — shot ${shot}`;
} else if (isTest) {
  // Synchronous full-race test: same engine, fixed steps, autopilot.
  startCountdown(world);
  const STEP = 1 / 60;
  const noInput = { steer: 0, throttle: 0, brake: 0 };
  let steps = 0;
  while (world.screen !== SCREEN_FINISH && steps < 60 * 240) {
    step(world, STEP, noInput, null, true);
    steps += 1;
  }
  draw(ctx, world, ui);
  exposeRace();
  const errors = window.__errors || [];
  const external = performance.getEntriesByType('resource')
    .map((e) => e.name)
    .filter((n) => !n.startsWith('http://localhost') && !n.startsWith('http://127.0.0.1') && !n.startsWith('file://') && !n.startsWith('data:'));
  const player = playerCar(world);
  const report = `TEST laps=${player.lapTimes.length} best=${fmtMs(window.__race.bestLapMs)} position=${window.__race.position} time=${fmtMs(world.raceTimeMs)} steps=${steps} errors=${errors.length} external=${external.length}`;
  const div = document.createElement('div');
  div.id = 'test-result';
  div.textContent = report;
  document.body.appendChild(div);
  document.title = report;
  window.__testDone = true;
} else {
  if (autoplay) startCountdown(world);
  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    if (!paused) {
      step(world, dt, { steer: input.steer(), throttle: input.throttle(), brake: input.brake() }, audio, autoplay);
    }
    draw(ctx, world, ui);
    if (paused) {
      ctx.fillStyle = 'rgba(8,12,10,0.6)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED — press P to resume', VIEW.width / 2, VIEW.height / 2);
    }
    exposeRace();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
