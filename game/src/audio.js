// Sunset Apex GP — all sound is synthesized with WebAudio: no audio files.
// Engine hum follows speed, plus skid noise, countdown beeps, a lap chime
// and a finish fanfare. Everything is guarded: in a headless run with no
// audio device the game simply stays silent.

export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    engineFilter: null,
    skidSrc: null,
    skidGain: null,
    muted: false,
    enabled: false,
  };

  function ensure() {
    if (audio.ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      audio.ctx = new AC();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.5;
      audio.master.connect(audio.ctx.destination);
      // Engine: two detuned saws through a lowpass.
      audio.engineOsc = audio.ctx.createOscillator();
      audio.engineOsc.type = 'sawtooth';
      audio.engineOsc.frequency.value = 55;
      audio.engineOsc2 = audio.ctx.createOscillator();
      audio.engineOsc2.type = 'square';
      audio.engineOsc2.frequency.value = 82;
      audio.engineFilter = audio.ctx.createBiquadFilter();
      audio.engineFilter.type = 'lowpass';
      audio.engineFilter.frequency.value = 700;
      audio.engineGain = audio.ctx.createGain();
      audio.engineGain.gain.value = 0;
      audio.engineOsc.connect(audio.engineFilter);
      audio.engineOsc2.connect(audio.engineFilter);
      audio.engineFilter.connect(audio.engineGain);
      audio.engineGain.connect(audio.master);
      audio.engineOsc.start();
      audio.engineOsc2.start();
      // Skid: looped noise buffer through a bandpass.
      const len = audio.ctx.sampleRate;
      const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      audio.skidSrc = audio.ctx.createBufferSource();
      audio.skidSrc.buffer = buf;
      audio.skidSrc.loop = true;
      const band = audio.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      band.Q.value = 0.8;
      audio.skidGain = audio.ctx.createGain();
      audio.skidGain.gain.value = 0;
      audio.skidSrc.connect(band);
      band.connect(audio.skidGain);
      audio.skidGain.connect(audio.master);
      audio.skidSrc.start();
      audio.enabled = true;
      return true;
    } catch {
      return false;
    }
  }

  audio.unlock = function unlock() {
    if (ensure() && audio.ctx.state === 'suspended') {
      audio.ctx.resume().catch(() => {});
    }
  };

  audio.setMuted = function setMuted(muted) {
    audio.muted = muted;
    if (audio.master) audio.master.gain.value = muted ? 0 : 0.5;
  };

  /** Continuous engine + skid levels, called every frame. */
  audio.engine = function engine(speedRatio, throttle, skidding) {
    if (!audio.enabled || !audio.ctx) return;
    const t = audio.ctx.currentTime;
    const freq = 55 + speedRatio * 175 + (throttle ? 12 : 0);
    audio.engineOsc.frequency.setTargetAtTime(freq, t, 0.05);
    audio.engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, t, 0.05);
    audio.engineFilter.frequency.setTargetAtTime(500 + speedRatio * 1400, t, 0.08);
    audio.engineGain.gain.setTargetAtTime(audio.muted ? 0 : 0.045 + speedRatio * 0.05 + (throttle ? 0.02 : 0), t, 0.08);
    audio.skidGain.gain.setTargetAtTime(skidding && !audio.muted ? 0.05 : 0, t, 0.05);
  };

  function tone(freq, dur, type, vol, when = 0) {
    if (!ensure() || audio.muted) return;
    try {
      const t0 = audio.ctx.currentTime + when;
      const osc = audio.ctx.createOscillator();
      const gain = audio.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain);
      gain.connect(audio.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch {
      // Silence is acceptable; the game must never crash on audio.
    }
  }

  audio.beep = function beep(final) {
    tone(final ? 880 : 440, final ? 0.5 : 0.18, 'sine', 0.22);
  };

  audio.lapChime = function lapChime() {
    tone(660, 0.16, 'triangle', 0.2);
    tone(880, 0.24, 'triangle', 0.2, 0.12);
  };

  audio.fanfare = function fanfare() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => tone(f, 0.35, 'triangle', 0.22, i * 0.13));
  };

  audio.bump = function bump() {
    tone(120, 0.12, 'sine', 0.25);
  };

  return audio;
}
