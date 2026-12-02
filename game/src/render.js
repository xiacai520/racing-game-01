// Sunset Apex GP — all drawing: the circuit, the cars and the HUD.
// The track is drawn as stroked paths along the centreline: red/white
// kerb ring, asphalt, dashed centre line, then the chequered start line.

import { VIEW, TRACK, RACE, CAR, HUD } from './config.js';
import { positionOf, kmh, SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_FINISH } from './engine.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function fmtMs(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '--:--.---';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const rest = Math.floor(ms % 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(rest).padStart(3, '0')}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

function tracePath(ctx, samples) {
  ctx.beginPath();
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i += 1) ctx.lineTo(samples[i].x, samples[i].y);
  ctx.closePath();
}

function drawTrack(ctx, world) {
  const { samples } = world.track;
  // Kerb ring: red/white segments around the asphalt edge.
  const kerb = TRACK.halfWidth + 10;
  for (let i = 0; i < samples.length; i += 8) {
    const a = samples[i];
    const b = samples[(i + 8) % samples.length];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = Math.floor(i / 8) % 2 === 0 ? '#d23b2e' : '#f2ede2';
    ctx.lineWidth = kerb * 2;
    ctx.lineCap = 'butt';
    ctx.stroke();
  }
  // Asphalt.
  tracePath(ctx, samples);
  ctx.strokeStyle = '#3b3f47';
  ctx.lineWidth = TRACK.halfWidth * 2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // Asphalt texture: subtle inner edge lines.
  tracePath(ctx, samples);
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = TRACK.halfWidth * 2 - 14;
  ctx.stroke();
  // Centre dashed line.
  tracePath(ctx, samples);
  ctx.strokeStyle = 'rgba(255,214,90,0.75)';
  ctx.lineWidth = 3;
  ctx.setLineDash([22, 26]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Start / finish line: chequered band across the asphalt at s = 0.
  const s0 = samples[0];
  const nx = -s0.dy;
  const ny = s0.dx;
  const w = TRACK.halfWidth;
  const cell = 12;
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle);
  for (let r = -2; r < 2; r += 1) {
    for (let c = 0; c < Math.floor((w * 2) / cell); c += 1) {
      const dark = (r + c) % 2 === 0;
      ctx.fillStyle = dark ? '#111' : '#fff';
      ctx.fillRect(r * cell, -w + c * cell, cell, cell);
    }
  }
  ctx.restore();
}

function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, -17, -11 + 3, 36, 24, 7);
  ctx.fill();
  ctx.rotate(car.angle);
  // Wheels.
  ctx.fillStyle = '#141414';
  ctx.fillRect(-13, -14, 9, 5);
  ctx.fillRect(6, -14, 9, 5);
  ctx.fillRect(-13, 9, 9, 5);
  ctx.fillRect(6, 9, 9, 5);
  // Body.
  ctx.fillStyle = car.def.color;
  roundRect(ctx, -18, -11, 36, 22, 7);
  ctx.fill();
  ctx.strokeStyle = car.def.dark;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Nose stripe.
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(10, -3, 7, 6);
  // Cockpit + helmet.
  ctx.fillStyle = '#1c2733';
  roundRect(ctx, -5, -7, 12, 14, 5);
  ctx.fill();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(1, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  // Rear wing.
  ctx.fillStyle = car.def.dark;
  ctx.fillRect(-20, -13, 4, 26);
  // Number.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.def.number), -11, 0);
  ctx.restore();
  // Player marker.
  if (isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.lineTo(6, -36);
    ctx.lineTo(-6, -36);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawMinimap(ctx, world) {
  const { x, y, w, h } = HUD.minimap;
  ctx.save();
  ctx.fillStyle = 'rgba(10,16,12,0.72)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const sx = w / VIEW.width;
  const sy = h / VIEW.height;
  ctx.beginPath();
  world.track.samples.forEach((s, i) => {
    const px = x + s.x * sx;
    const py = y + s.y * sy;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = '#cfd6dd';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const car of world.cars) {
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.arc(x + car.x * sx, y + car.y * sy, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('SUNSET APEX', x + 8, y + 16);
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,16,12,0.72)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawHUD(ctx, world) {
  const player = world.cars[0];
  const pos = positionOf(world, player);
  // Position + lap, top left.
  panel(ctx, 24, 20, 250, 84);
  ctx.fillStyle = player.def.color;
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(ordinal(pos), 40, 62);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap + 1, RACE.laps)}/${RACE.laps}`, 150, 58);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '13px sans-serif';
  ctx.fillText(player.lap >= RACE.laps ? 'RACE COMPLETE' : `CHECKPOINT ${player.nextCp}/16`, 40, 92);
  // Lap times, top right.
  panel(ctx, VIEW.width - 294, 20, 270, 84);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`TIME  ${fmtMs(world.raceTimeMs)}`, VIEW.width - 40, 48);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '15px sans-serif';
  const last = player.lapTimes[player.lapTimes.length - 1];
  ctx.fillText(`LAST  ${fmtMs(last)}`, VIEW.width - 40, 72);
  const best = player.lapTimes.length ? Math.min(...player.lapTimes) : 0;
  ctx.fillStyle = '#ffd94d';
  ctx.fillText(`BEST  ${fmtMs(best)}`, VIEW.width - 40, 94);
  // Speed, bottom right.
  panel(ctx, VIEW.width - 254, VIEW.height - 108, 230, 84);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh(player.speed)), VIEW.width - 96, VIEW.height - 48);
  ctx.font = 'bold 16px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillText('km/h', VIEW.width - 44, VIEW.height - 48);
  // Speed bar.
  const ratio = clamp(Math.abs(player.speed) / CAR.maxSpeed, 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(VIEW.width - 230, VIEW.height - 36, 182, 8);
  ctx.fillStyle = ratio > 0.85 ? '#ff5a3c' : ratio > 0.6 ? '#ffd94d' : '#37d67a';
  ctx.fillRect(VIEW.width - 230, VIEW.height - 36, 182 * ratio, 8);
  ctx.textAlign = 'left';
  // Controls hint, bottom centre.
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('↑ / W throttle · ↓ / S brake · ← → steer · P pause · R restart · M mute', VIEW.width / 2, VIEW.height - 12);
  drawMinimap(ctx, world);
  // Centre message.
  if (world.messageMs > 0 && world.message) {
    ctx.save();
    ctx.globalAlpha = clamp(world.messageMs / 500, 0, 1);
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 12;
    ctx.fillText(world.message, VIEW.width / 2, 190);
    ctx.restore();
  }
  // Countdown lights.
  if (world.screen === SCREEN_COUNTDOWN) {
    const lit = 3 - Math.ceil(world.countdownMs / 1000) + 1;
    const cx = VIEW.width / 2;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(cx - 70 + i * 70, 300, 26, 0, Math.PI * 2);
      ctx.fillStyle = i < lit ? '#ff3b30' : 'rgba(20,20,20,0.85)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GET READY', cx, 360);
  }
}

function overlay(ctx, title, lines, button) {
  ctx.fillStyle = 'rgba(8,12,10,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 64px sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 16;
  ctx.fillText(title, VIEW.width / 2, 250);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff';
  ctx.font = '22px sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 310 + i * 34));
  if (button) {
    const bx = VIEW.width / 2 - 130;
    const by = 310 + lines.length * 34 + 30;
    ctx.fillStyle = '#ff7a1a';
    roundRect(ctx, bx, by, 260, 56, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(button.label, VIEW.width / 2, by + 37);
    button.rect = { x: bx, y: by, w: 260, h: 56 };
  }
  return button;
}

export function draw(ctx, world, ui) {
  // Grass.
  ctx.fillStyle = '#2f7a33';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Mow stripes.
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let i = 0; i < 10; i += 1) {
    if (i % 2 === 0) ctx.fillRect(0, i * 80, VIEW.width, 80);
  }
  // Trees.
  for (const t of world.trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(t.x + 3, t.y + 4, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e5c24';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f8a3a';
    ctx.beginPath();
    ctx.arc(t.x - 3, t.y - 3, t.r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grandstand beside the start straight.
  ctx.fillStyle = '#5d6b7a';
  roundRect(ctx, 420, 18, 320, 42, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 12; i += 1) ctx.fillRect(432 + i * 26, 30, 14, 18);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SUNSET APEX GRANDSTAND', 580, 52);
  drawTrack(ctx, world);
  // Cars, back to front by progress so the leader draws on top.
  const ordered = [...world.cars].sort((a, b) => a.progress - b.progress);
  for (const car of ordered) drawCar(ctx, car, car.isPlayer);
  if (world.screen === SCREEN_TITLE) {
    ui.titleButton = overlay(ctx, 'SUNSET APEX GP', [
      '3 laps around the Sunset Apex circuit — beat NOVA, VEX and PIP.',
      'Cross the chequered line after all 16 checkpoints to count a lap.',
      '↑ / W accelerate · ↓ / S brake · ← → / A D steer · mouse works too',
    ], { label: 'START RACE  (Enter)' });
  } else if (world.screen === SCREEN_FINISH) {
    const player = world.cars[0];
    const pos = positionOf(world, player);
    const best = player.lapTimes.length ? Math.min(...player.lapTimes) : 0;
    const lines = [
      `You finished ${ordinal(pos)} of 4 — total ${fmtMs(world.raceTimeMs)}`,
      `Best lap ${fmtMs(best)}  ·  Laps: ${player.lapTimes.map(fmtMs).join('  ')}`,
      'Press R or click below to race again.',
    ];
    ui.againButton = overlay(ctx, pos === 1 ? 'YOU WIN!' : 'RACE OVER', lines, { label: 'RACE AGAIN  (R)' });
  } else {
    drawHUD(ctx, world);
  }
}
