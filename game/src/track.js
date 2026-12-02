// Sunset Apex GP — the circuit: a closed Catmull-Rom spline through the
// control points, resampled to uniform arc-length samples so the cars,
// the AI, the minimap and the lap logic all share one notion of "where
// on the track" something is.

import { TRACK_POINTS, TRACK } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline: dense raw points, then uniform spacing. */
export function buildTrack() {
  const n = TRACK_POINTS.length;
  const raw = [];
  const per = 48;
  for (let i = 0; i < n; i += 1) {
    const p0 = TRACK_POINTS[(i - 1 + n) % n];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % n];
    const p3 = TRACK_POINTS[(i + 2) % n];
    for (let k = 0; k < per; k += 1) raw.push(catmullRom(p0, p1, p2, p3, k / per));
  }
  // Cumulative length of the raw polyline.
  const cum = [0];
  for (let i = 1; i <= raw.length; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[raw.length];
  // Uniform samples, about one every 6 px.
  const spacing = 6;
  const count = Math.max(64, Math.round(total / spacing));
  const step = total / count;
  const samples = [];
  let seg = 0;
  for (let i = 0; i < count; i += 1) {
    const s = i * step;
    while (seg < raw.length - 1 && cum[seg + 1] < s) seg += 1;
    const a = raw[seg];
    const b = raw[(seg + 1) % raw.length];
    const segLen = cum[seg + 1] - cum[seg] || 1;
    const t = (s - cum[seg]) / segLen;
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t;
    const ahead = samples.length > 0 ? samples[samples.length - 1] : null;
    samples.push({ x, y, s, angle: 0, dx: 0, dy: 0 });
    if (ahead) {
      const ang = Math.atan2(y - ahead.y, x - ahead.x);
      ahead.angle = ang;
      ahead.dx = Math.cos(ang);
      ahead.dy = Math.sin(ang);
    }
  }
  // Close the tangent loop.
  const first = samples[0];
  const last = samples[samples.length - 1];
  last.angle = Math.atan2(first.y - last.y, first.x - last.x);
  last.dx = Math.cos(last.angle);
  last.dy = Math.sin(last.angle);
  first.angle = Math.atan2(samples[1].y - first.y, samples[1].x - first.x);
  first.dx = Math.cos(first.angle);
  first.dy = Math.sin(first.angle);

  const checkpointSamples = [];
  for (let i = 0; i < TRACK.checkpoints; i += 1) {
    checkpointSamples.push(Math.floor((i * count) / TRACK.checkpoints));
  }
  return { samples, count, length: total, step, checkpointSamples };
}

/** Nearest centreline sample to (x, y): { index, dist, s }. */
export function nearestSample(track, x, y) {
  let best = 0;
  let bestD = Infinity;
  const { samples } = track;
  for (let i = 0; i < samples.length; i += 1) {
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestD), s: samples[best].s };
}

/** Centreline sample at arc length s (wraps around the loop). */
export function sampleAt(track, s) {
  const wrapped = ((s % track.length) + track.length) % track.length;
  const index = Math.floor(wrapped / track.step) % track.count;
  return track.samples[index];
}

/** Sample index for arc length s. */
export function indexAt(track, s) {
  const wrapped = ((s % track.length) + track.length) % track.length;
  return Math.floor(wrapped / track.step) % track.count;
}

/** Signed angle from a to b, in (-PI, PI]. */
export function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}
