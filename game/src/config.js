// Sunset Apex GP — track and tuning constants.
// A single-screen top-down circuit racer: the whole track is visible at once,
// so one screenshot shows the circuit, the cars, the lap counter and the speed.

export const VIEW = { width: 1280, height: 800 };

// Closed-loop control points of the Sunset Apex circuit, clockwise.
// Top straight (start/finish) -> fast right sweeper -> downhill esses ->
// hairpin -> back straight -> tight infield kink -> final corner.
export const TRACK_POINTS = [
  [205, 168],
  [470, 118],
  [760, 128],
  [1010, 182],
  [1122, 332],
  [1058, 522],
  [1140, 648],
  [922, 702],
  [702, 642],
  [642, 482],
  [432, 502],
  [332, 652],
  [172, 622],
  [132, 382],
];

export const TRACK = {
  halfWidth: 60, // asphalt half-width in px
  barrier: 112, // hard wall distance from the centreline
  grassSlow: 60, // beyond this the car is on grass / kerb
  checkpoints: 16, // lap-validity checkpoints around the loop
};

export const RACE = {
  laps: 3,
  countdownMs: 3000,
};

export const CAR = {
  radius: 15,
  accel: 470, // px/s^2
  brake: 760, // px/s^2
  reverseAccel: 320,
  maxSpeed: 545, // px/s, player
  maxReverse: 130,
  turnRate: 2.9, // rad/s at full lock
  drag: 0.1, // 1/s proportional drag
  grassDrag: 120, // extra px/s^2 decel off the asphalt (below the grass
  // acceleration of accel * offTrackAccelFactor, so a car that runs wide
  // can always fight its way back instead of beaching itself)
  grassMaxSpeed: 235,
  offTrackAccelFactor: 0.6,
};

// km/h shown for a speed in px/s.
export const KMH_PER_PXS = 0.36;

export const CARS = [
  { name: 'YOU', color: '#ff7a1a', dark: '#c85a00', number: 7, topSpeed: 545, skill: 1.0, offset: 0 },
  { name: 'NOVA', color: '#19b8c4', dark: '#0e7d86', number: 12, topSpeed: 478, skill: 0.94, offset: -26 },
  { name: 'VEX', color: '#9b59f0', dark: '#6d34b8', number: 23, topSpeed: 462, skill: 0.9, offset: 24 },
  { name: 'PIP', color: '#a8d420', dark: '#748f0e', number: 41, topSpeed: 445, skill: 0.86, offset: -12 },
];

export const HUD = {
  minimap: { x: 24, y: 600, w: 220, h: 140 },
};
