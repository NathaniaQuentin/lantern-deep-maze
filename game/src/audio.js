// Sound, synthesized live: soft steps, shard chimes, sentry stings,
// and a slow two-note drone under it all. No audio files, no network.

let ctx = null;
let master = null;
let muted = false;
let droneStarted = false;

function ensure() {
  if (ctx) return true;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    return true;
  } catch {
    return false;
  }
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

function tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
  if (!ensure()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur, gain = 0.08, delay = 0) {
  if (!ensure()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const g = ctx.createGain();
  g.gain.value = gain;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

export function startDrone() {
  if (droneStarted || !ensure()) return;
  droneStarted = true;
  const notes = [110, 164.81, 130.81, 98];
  let i = 0;
  const swell = () => {
    if (!ctx) return;
    tone(notes[i % notes.length], 4.6, 'triangle', 0.045);
    tone(notes[i % notes.length] * 2, 4.6, 'sine', 0.016);
    i++;
    setTimeout(swell, 4200);
  };
  swell();
}

export function playEvent(name) {
  switch (name) {
    case 'step':
      noise(0.05, 0.025);
      break;
    case 'bump':
      tone(82, 0.09, 'square', 0.05, 60);
      break;
    case 'shard':
      tone(880, 0.5, 'sine', 0.14);
      tone(1318.5, 0.7, 'sine', 0.12, null, 0.09);
      tone(1760, 0.9, 'sine', 0.08, null, 0.18);
      break;
    case 'thorn':
      noise(0.16, 0.1);
      tone(220, 0.2, 'sawtooth', 0.06, 140);
      break;
    case 'caught':
    case 'failed':
      tone(392, 0.5, 'sawtooth', 0.1, 196);
      tone(196, 0.8, 'triangle', 0.14, 98, 0.12);
      noise(0.3, 0.08);
      break;
    case 'compass':
      tone(659.3, 0.8, 'sine', 0.1, 987.8);
      tone(1318.5, 0.6, 'sine', 0.05, null, 0.22);
      break;
    case 'chalk':
    case 'chalk-off':
      noise(0.07, 0.05);
      break;
    case 'sealed':
      tone(164.8, 0.4, 'triangle', 0.12);
      tone(155.6, 0.5, 'triangle', 0.12, null, 0.14);
      break;
    case 'finish':
      [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) => tone(f, 0.9, 'triangle', 0.13, null, i * 0.13));
      break;
    case 'click':
      tone(740, 0.07, 'sine', 0.07);
      break;
    default:
      break;
  }
}
