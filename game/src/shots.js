// Sunset Apex GP — deterministic screenshot scenes for ?shot=.
// Each scene replays the real engine forward from the grid with fixed
// 1/60 s steps and the autopilot driving, so the frame is what a real
// race looks like and the same seed always gives the same frame.
// Nothing here depends on wall time or audio.

import { SCREEN_TITLE, SCREEN_RACE, SCREEN_FINISH, step, startCountdown, playerCar, positionOf } from './engine.js';
import { draw } from './render.js';

const STEP = 1 / 60;
const NO_INPUT = { steer: 0, throttle: 0, brake: 0 };

function runSeconds(world, seconds, capSeconds = 180) {
  const total = Math.min(seconds, capSeconds);
  for (let i = 0; i < total / STEP; i += 1) {
    step(world, STEP, NO_INPUT, null, true);
    if (world.screen === SCREEN_FINISH) break;
  }
}

function runUntil(world, predicate, capSeconds = 180) {
  for (let i = 0; i < capSeconds / STEP; i += 1) {
    step(world, STEP, NO_INPUT, null, true);
    if (world.screen === SCREEN_FINISH || predicate(world)) break;
  }
}

export function stageShot(mode, world, ctx, ui) {
  if (mode === 'title') {
    world.screen = SCREEN_TITLE;
    draw(ctx, world, ui);
  } else if (mode === 'race') {
    startCountdown(world);
    // Mid-race, lap 2, in the pack.
    runUntil(world, (w) => playerCar(w).lap >= 1 && w.raceTimeMs >= 12000, 120);
    world.message = '';
    world.messageMs = 0;
    draw(ctx, world, ui);
  } else if (mode === 'battle') {
    startCountdown(world);
    // A close fight mid-race: only once the pack has spread out, stop the
    // moment the player is right behind a rival.
    runUntil(world, (w) => {
      const p = playerCar(w);
      if (w.screen !== SCREEN_RACE || w.raceTimeMs < 8000) return false;
      return w.cars.some((c) => {
        if (c === p) return false;
        const dx = c.x - p.x;
        const dy = c.y - p.y;
        const ahead = dx * Math.cos(p.angle) + dy * Math.sin(p.angle);
        return ahead > 0 && ahead < 110 && Math.abs(-dx * Math.sin(p.angle) + dy * Math.cos(p.angle)) < 40;
      });
    }, 120);
    world.message = '';
    world.messageMs = 0;
    draw(ctx, world, ui);
  } else if (mode === 'finish') {
    startCountdown(world);
    runSeconds(world, 180, 180);
    if (world.screen !== SCREEN_FINISH) {
      // The autopilot always finishes well inside the cap; if it ever did
      // not, force the results screen rather than ship a mid-race frame.
      world.screen = SCREEN_FINISH;
      world.message = 'FINISH!';
    }
    draw(ctx, world, ui);
  } else {
    return false;
  }
  window.__shotReady = true;
  window.__shotScreen = world.screen;
  window.__shotPosition = positionOf(world, playerCar(world));
  window.__shotLap = playerCar(world).lap;
  return true;
}
