import {
  activeVoices,
  currentSong,
  fadeTo,
  getVolume,
  installAudio,
  isJetActive,
  isMuted,
  jetParams,
  pentatonicPitch,
  playSfx,
  playSong,
  resumeAudio,
  SFX_IDS,
  setJetEmit,
  setMuted,
  setVolume,
  SONG_IDS,
  stopMusic,
  suspendAudio,
  unlockAudio,
  type Bus,
} from '../src/audio';

installAudio();

const root = document.getElementById('audio')!;
const stats = document.getElementById('stats')!;

function section(title: string): HTMLElement {
  const h = document.createElement('h2');
  h.textContent = title;
  const grid = document.createElement('div');
  grid.className = 'grid';
  root.append(h, grid);
  return grid;
}

function button(parent: HTMLElement, label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = label;
  b.addEventListener('click', () => {
    unlockAudio();
    onClick();
  });
  parent.append(b);
  return b;
}

function slider(
  parent: HTMLElement,
  label: string,
  min: number,
  max: number,
  step: number,
  value: number,
  onInput: (v: number) => string | undefined,
): HTMLInputElement {
  const l = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  const readout = document.createElement('span');
  const update = (): void => {
    readout.textContent = onInput(Number(input.value)) ?? input.value;
  };
  input.addEventListener('input', () => {
    unlockAudio();
    update();
  });
  l.append(label, input, readout);
  parent.append(l);
  readout.textContent = String(value);
  return input;
}

const mixer = section('Mixer');
for (const bus of ['master', 'sfx', 'music'] as Bus[]) {
  slider(mixer, bus.padEnd(6), 0, 1, 0.05, getVolume(bus), (v) => {
    setVolume(bus, v);
    return undefined;
  });
}
const mute = button(mixer, 'Mute', () => {
  setMuted(!isMuted());
  mute.classList.toggle('on', isMuted());
});
let paused = false;
const pause = button(mixer, 'Game pause', () => {
  paused = !paused;
  if (paused) suspendAudio();
  else resumeAudio();
  pause.classList.toggle('on', paused);
});

// Semitones rather than a raw multiplier, so the slider is even across octaves.
let pitch = 1;
const sfx = section('SFX');
slider(sfx, 'pitch ', -12, 24, 1, 0, (semis) => {
  pitch = Math.pow(2, semis / 12);
  return `${semis >= 0 ? '+' : ''}${semis} st (×${pitch.toFixed(2)})`;
});
sfx.append(document.createElement('br'));
for (const id of SFX_IDS) button(sfx, id, () => playSfx(id, { pitch }));

// What the bricks module will do: one break per combo step, up the scale.
const combo = section('Combo');
let comboTimer = 0;
function runCombo(steps: number, gapMs: number): void {
  clearInterval(comboTimer);
  let step = 0;
  comboTimer = window.setInterval(() => {
    playSfx('brick_break', { pitch: pentatonicPitch(step), pan: Math.sin(step) });
    if (++step >= steps) {
      clearInterval(comboTimer);
      if (steps >= 16) window.setTimeout(() => playSfx('combo_max'), gapMs);
    }
  }, gapMs);
}
button(combo, '×8, steady', () => runCombo(8, 180));
button(combo, '×16, steady', () => runCombo(16, 180));
button(combo, '×16, fast', () => runCombo(16, 70));

const pan = section('Pan');
button(pan, 'brick_break left', () => playSfx('brick_break', { pan: -1, pitch }));
button(pan, 'brick_break right', () => playSfx('brick_break', { pan: 1, pitch }));

const jet = section('Jet');
const throttle = slider(jet, 'throttle', -1, 1, 0.05, 0, (v) => {
  setJetEmit(v);
  const p = jetParams(v);
  const mode = v > 0 ? 'jet' : 'intake';
  return p.gain === 0 ? 'off' : `${mode} ${v.toFixed(2)} · ${Math.round(p.freq)} Hz · Q ${p.q}`;
});
function setThrottle(v: number): void {
  throttle.value = String(v);
  throttle.dispatchEvent(new Event('input'));
}
button(jet, 'off', () => setThrottle(0));
button(jet, 'full jet', () => setThrottle(1));
button(jet, 'full intake', () => setThrottle(-1));
// Hard on/off at 8 Hz: the worst case for clicks.
let tapTimer = 0;
const taps = button(jet, 'tap test', () => {
  if (tapTimer) {
    clearInterval(tapTimer);
    tapTimer = 0;
    setThrottle(0);
    taps.classList.remove('on');
    return;
  }
  taps.classList.add('on');
  let on = false;
  tapTimer = window.setInterval(() => {
    on = !on;
    setThrottle(on ? 1 : 0);
  }, 125);
});
// The sim reports emission in steps of 0.1; this sweeps the same way.
button(jet, 'sweep', () => {
  let t = 0;
  const id = window.setInterval(() => {
    t += 0.05;
    setThrottle(Math.round(Math.sin(t * Math.PI) * 10) / 10);
    if (t >= 2) {
      clearInterval(id);
      setThrottle(0);
    }
  }, 50);
});

const songs = section('Songs');
for (const id of SONG_IDS) button(songs, id, () => playSong(id));
for (const id of SONG_IDS) button(songs, `fade → ${id}`, () => fadeTo(id, 2));
button(songs, 'stop', () => stopMusic(0.5));

// A multiball frenzy: the limiter should hold this at a few voices, not climb.
const stress = section('Stress');
let stressTimer = 0;
let stressEnd = 0;
const stressBtn = button(stress, 'Multiball frenzy, 30 s', () => {
  if (stressTimer) {
    clearInterval(stressTimer);
    stressTimer = 0;
    stressBtn.classList.remove('on');
    return;
  }
  stressEnd = performance.now() + 30_000;
  stressBtn.classList.add('on');
  let tick = 0;
  stressTimer = window.setInterval(() => {
    tick++;
    const p = Math.sin(tick / 10);
    if (tick % 2 === 0)
      playSfx('brick_break', { pan: p, pitch: pentatonicPitch((tick >> 3) % 16) });
    if (tick % 3 === 0) playSfx('wall_hit', { pan: -p });
    if (tick % 4 === 0) playSfx('brick_hit', { pan: p });
    if (tick % 7 === 0) playSfx('paddle_hit');
    if (tick % 20 === 0) playSfx('steel_hit', { pan: Math.cos(tick) });
    if (tick % 90 === 0) playSfx('bomb');
    if (performance.now() > stressEnd) stressBtn.click();
  }, 1000 / 60);
});

let peak = 0;
function updateStats(): void {
  const v = activeVoices();
  peak = Math.max(peak, v);
  stats.textContent = `voices ${v} (peak ${peak}) · jet ${isJetActive() ? 'on' : 'off'} · song ${currentSong() ?? '—'}`;
  requestAnimationFrame(updateStats);
}
updateStats();
