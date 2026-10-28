// all sounds are generated with the Web Audio API, so there are no audio files

const MUTED_KEY = "vinyl_sounds_muted";

const MASTER_VOLUME = 0.6;
const SCRATCH_VOLUME = 0.5;

// record speed (degrees per second) that gives the loudest, highest scratch
const SCRATCH_FULL_SPEED = 720;

let ctx = null;
let master = null;
let noiseBuffer = null;

let scratch = null;

let muted = localStorage.getItem(MUTED_KEY) === "1";

const ready = () => ctx?.state === "running";

function makeNoise() {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < data.length; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  return buffer;
}

// browsers only allow audio after the user interacts with the page
function unlock() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_VOLUME;
    master.connect(ctx.destination);
    noiseBuffer = makeNoise();
  }

  if (ctx.state === "suspended") ctx.resume();
}

// capture phase, so the context exists before the click's own handler runs
window.addEventListener("pointerdown", unlock, true);
window.addEventListener("keydown", unlock, true);

function noiseBurst({ at, filter, frequency, volume, length }) {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;

  const shape = ctx.createBiquadFilter();
  shape.type = filter;
  shape.frequency.value = frequency;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);

  source.connect(shape).connect(gain).connect(master);
  source.start(at, Math.random());
  source.stop(at + length + 0.05);
}

function thump({ at, from, to, volume, length }) {
  const osc = ctx.createOscillator();
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + length);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);

  osc.connect(gain).connect(master);
  osc.start(at);
  osc.stop(at + length + 0.05);
}

// soft thud plus a little scrape as the needle touches the groove
export function needleDrop(delayMs = 0) {
  if (!ready()) return;

  const at = ctx.currentTime + delayMs / 1000;

  thump({ at, from: 90, to: 40, volume: 0.5, length: 0.25 });
  noiseBurst({
    at,
    filter: "bandpass",
    frequency: 2500,
    volume: 0.25,
    length: 0.08
  });
  noiseBurst({
    at: at + 0.05,
    filter: "highpass",
    frequency: 4000,
    volume: 0.08,
    length: 0.15
  });
}

// short click as the needle leaves the record
export function needleLift() {
  if (!ready()) return;

  const at = ctx.currentTime;

  thump({ at, from: 160, to: 90, volume: 0.12, length: 0.06 });
  noiseBurst({
    at,
    filter: "highpass",
    frequency: 3000,
    volume: 0.15,
    length: 0.04
  });
}

// filtered noise that gets louder and higher the faster the record turns
export function startScratch() {
  if (!ready() || scratch) return;

  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;
  source.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 3;
  filter.frequency.value = 300;

  const gain = ctx.createGain();
  gain.gain.value = 0;

  source.connect(filter).connect(gain).connect(master);
  source.start();

  scratch = { source, filter, gain };
}

export function updateScratch(degreesPerSecond) {
  if (!scratch) return;

  const speed = Math.min(
    1,
    Math.abs(degreesPerSecond) / SCRATCH_FULL_SPEED
  );
  const t = ctx.currentTime;
  const { source, filter, gain } = scratch;

  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(gain.gain.value, t);
  gain.gain.setTargetAtTime(speed * SCRATCH_VOLUME, t, 0.015);
  // fades out on its own if the record stops moving
  gain.gain.setTargetAtTime(0, t + 0.06, 0.04);

  filter.frequency.setTargetAtTime(300 + speed * 2700, t, 0.02);
  source.playbackRate.setTargetAtTime(0.5 + speed * 1.5, t, 0.02);
}

export function stopScratch() {
  if (!scratch) return;

  const t = ctx.currentTime;
  scratch.gain.gain.cancelScheduledValues(t);
  scratch.gain.gain.setTargetAtTime(0, t, 0.03);
  scratch.source.stop(t + 0.3);

  scratch = null;
}

export const isMuted = () => muted;

export function setMuted(value) {
  muted = value;
  localStorage.setItem(MUTED_KEY, value ? "1" : "0");

  if (master) {
    master.gain.setTargetAtTime(
      value ? 0 : MASTER_VOLUME,
      ctx.currentTime,
      0.05
    );
  }
}
