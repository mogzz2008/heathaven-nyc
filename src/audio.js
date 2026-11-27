const STORAGE_KEY = 'heathaven-mute';

let ctx = null;
let master = null;
let muted = readMute();

function readMute() {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function isMuted() {
  return muted;
}

export function setMuted(next) {
  muted = Boolean(next);
  try {
    localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
  } catch {
    /* ignore quota / private mode */
  }
  if (master) master.gain.value = muted ? 0 : 1;
  return muted;
}

export function toggleMuted() {
  return setMuted(!muted);
}

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

function env(duration, peak = 0.05) {
  if (!ctx || muted) return null;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(peak, ctx.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
  gain.connect(master);
  return gain;
}

export function playTone({ freq = 440, duration = 0.12, type = 'sine', peak = 0.04, freqEnd = null } = {}) {
  unlockAudio();
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (freqEnd != null) osc.frequency.exponentialRampToValueAtTime(freqEnd, ctx.currentTime + duration);
  const gain = env(duration, peak);
  if (!gain) return;
  osc.connect(gain);
  osc.start();
  osc.stop(ctx.currentTime + duration + 0.02);
}

export function tick() {
  playTone({ freq: 720, duration: 0.05, type: 'triangle', peak: 0.03 });
}

export function hoverTick() {
  playTone({ freq: 520, duration: 0.04, type: 'sine', peak: 0.015 });
}

export function chime() {
  playTone({ freq: 523.25, duration: 0.16, type: 'sine', peak: 0.035 });
  setTimeout(() => playTone({ freq: 659.25, duration: 0.22, type: 'sine', peak: 0.03 }), 70);
}

export function warnTone() {
  playTone({ freq: 220, duration: 0.28, type: 'sine', peak: 0.04, freqEnd: 160 });
}

export function whoosh() {
  playTone({ freq: 180, duration: 0.3, type: 'triangle', peak: 0.02, freqEnd: 90 });
}
