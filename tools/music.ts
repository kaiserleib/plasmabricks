import {
  getVolume,
  installAudio,
  resume,
  setVolume,
  suspend,
  unlock,
  type Bus,
} from '../src/audio/audio';
import {
  currentSong,
  fadeTo,
  playSong,
  renderSong,
  setPaused,
  songPosition,
  stop,
} from '../src/audio/music';
import { rep } from '../src/audio/notes';
import { compileSong, type CompiledSong, type PatternDef, type SongDef } from '../src/audio/song';
import { SONG_IDS, SONGS } from '../src/audio/songs';
import { estimateLoudness } from '../src/audio/songs/loudness';

installAudio();

const root = document.getElementById('music')!;
const pos = document.getElementById('pos')!;
const order = document.getElementById('order')!;
const compiled = new Map<string, CompiledSong>(SONG_IDS.map((id) => [id, compileSong(SONGS[id]!)]));

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  parent: HTMLElement,
  text = '',
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.textContent = text;
  parent.append(e);
  return e;
}

function button(parent: HTMLElement, label: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', parent, label);
  b.addEventListener('click', () => {
    unlock();
    onClick();
  });
  return b;
}

const db = (x: number): string => (x > 0 ? (20 * Math.log10(x)).toFixed(1) : '-inf');

// --- songs -----------------------------------------------------------------

el('h2', root, 'Songs');
const wrap = el('div', root);
wrap.className = 'scroll';
const table = el('table', wrap);
const head = el('tr', table);
for (const h of ['', '', 'bpm', 'loop', 'bars', 'est. rms', 'est. peak', 'rendered']) {
  el('th', head, h);
}
const playButtons = new Map<string, HTMLButtonElement>();
const renderCells = new Map<string, HTMLElement>();
for (const id of SONG_IDS) {
  const s = compiled.get(id)!;
  const row = el('tr', table);
  playButtons.set(
    id,
    button(el('td', row), `▶ ${id}`, () => {
      if (currentSong() === id) stop(0.3);
      else playSong(id);
    }),
  );
  button(el('td', row), 'fade to', () => fadeTo(id, 2));
  el('td', row, String(s.def.bpm));
  const seconds = s.loop >= 0 ? s.loopSeconds : s.totalSteps * s.stepDur;
  el('td', row, s.loop >= 0 ? `${seconds.toFixed(1)} s` : `${seconds.toFixed(1)} s, once`);
  el('td', row, String(s.totalSteps / (s.def.stepsPerBeat * 4)));
  const est = estimateLoudness(s.def);
  el('td', row, `${db(est.rms)} dB`);
  el('td', row, est.peak.toFixed(2));
  renderCells.set(id, el('td', row, '—'));
}

const controls = el('p', root);
button(controls, '■ stop', () => stop(0.3));
let paused = false;
const pauseBtn = button(controls, 'pause', () => {
  paused = !paused;
  if (paused) suspend();
  else resume();
  setPaused(paused);
  pauseBtn.classList.toggle('on', paused);
});

// --- mixer -----------------------------------------------------------------

el('h2', root, 'Mixer');
for (const bus of ['master', 'music'] as Bus[]) {
  const l = el('label', root);
  const input = document.createElement('input');
  input.type = 'range';
  input.min = '0';
  input.max = '1';
  input.step = '0.05';
  input.value = String(getVolume(bus));
  input.addEventListener('input', () => setVolume(bus, Number(input.value)));
  l.append(bus.padEnd(7), input);
}

// --- offline analysis ------------------------------------------------------

export interface Analysis {
  id: string;
  seconds: number;
  /** Linear RMS and peak of the whole render, before the music bus gain. */
  rms: number;
  peak: number;
  /** RMS below 150 Hz, 150 Hz to 2 kHz, and above 2 kHz (one-pole splits). */
  low: number;
  mid: number;
  high: number;
  /** RMS of each bar, to see the arrangement's shape. */
  bars: number[];
}

/** The song with only the named channels and drum lanes left in, to measure one layer of the mix. */
function solo(s: CompiledSong, only: string[]): SongDef {
  const patterns: Record<string, PatternDef> = {};
  for (const [name, p] of Object.entries(s.def.patterns)) {
    const steps = s.entries.find((e) => e.name === name)?.pattern.steps ?? 16;
    const kept: Record<string, unknown> = { noise: rep('.', steps) };
    for (const [k, v] of Object.entries(p)) if (only.includes(k) || k === 'sweep') kept[k] = v;
    patterns[name] = kept;
  }
  return { ...s.def, patterns };
}

/** Renders one pass of a song offline and measures it. The numbers are what the mix was tuned by. */
export async function analyze(id: string, only?: string[]): Promise<Analysis> {
  const s = compiled.get(id)!;
  const seconds = s.totalSteps * s.stepDur + (s.loop < 0 ? 1.2 : 0);
  const buf = await renderSong(only ? solo(s, only) : s.def, seconds);
  const x = buf.getChannelData(0);
  const sr = buf.sampleRate;
  const kLow = 1 - Math.exp((-2 * Math.PI * 150) / sr);
  const kHigh = 1 - Math.exp((-2 * Math.PI * 2000) / sr);
  let lp1 = 0;
  let lp2 = 0;
  let sum = 0;
  let low = 0;
  let mid = 0;
  let high = 0;
  let peak = 0;
  const barLen = Math.round(s.stepDur * s.def.stepsPerBeat * 4 * sr);
  const bars: number[] = [];
  let barSum = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i]!;
    lp1 += kLow * (v - lp1);
    lp2 += kHigh * (v - lp2);
    sum += v * v;
    low += lp1 * lp1;
    mid += (lp2 - lp1) * (lp2 - lp1);
    high += (v - lp2) * (v - lp2);
    if (Math.abs(v) > peak) peak = Math.abs(v);
    barSum += v * v;
    if ((i + 1) % barLen === 0) {
      bars.push(Math.sqrt(barSum / barLen));
      barSum = 0;
    }
  }
  const n = x.length;
  const r = (e: number): number => Math.sqrt(e / n);
  return { id, seconds, rms: r(sum), peak, low: r(low), mid: r(mid), high: r(high), bars };
}

el('h2', root, 'Offline analysis');
const analyzeBtn = button(el('p', root), 'render and measure every song', () => {
  analyzeBtn.disabled = true;
  void (async () => {
    for (const id of SONG_IDS) {
      const cell = renderCells.get(id)!;
      cell.textContent = '…';
      const a = await analyze(id);
      cell.textContent =
        `rms ${db(a.rms)} dB · peak ${a.peak.toFixed(2)} · ` +
        `low ${db(a.low)} mid ${db(a.mid)} high ${db(a.high)}`;
    }
    analyzeBtn.disabled = false;
  })();
});

// For scripted checks from a browser console or a headless run.
(window as unknown as { analyze: typeof analyze }).analyze = analyze;

// --- position --------------------------------------------------------------

let shown = '';
function drawOrder(id: string, entry: number): void {
  const key = `${id}:${entry}`;
  if (key === shown) return;
  shown = key;
  order.textContent = '';
  const s = compiled.get(id);
  if (!s) return;
  s.entries.forEach((e, i) => {
    const t = e.transpose ? (e.transpose > 0 ? `+${e.transpose}` : String(e.transpose)) : '';
    const span = el('span', order, `${e.name}${t}`);
    if (i === entry) span.classList.add('now');
    if (i === s.loop) span.classList.add('loop');
  });
}

function frame(): void {
  const p = songPosition();
  const id = currentSong();
  for (const [sid, b] of playButtons) b.classList.toggle('on', sid === id);
  if (p) {
    const bar = Math.floor(p.step / p.barSteps) + 1;
    const beat = Math.floor((p.step % p.barSteps) / (p.barSteps / 4)) + 1;
    const s = compiled.get(p.id)!;
    let before = 0;
    for (let i = 0; i < p.entry; i++) before += s.entries[i]!.pattern.steps;
    const t = (before + p.step) * s.stepDur;
    pos.textContent =
      `${p.id} · pattern ${p.pattern} (${p.entry + 1}/${p.entries}) · ` +
      `bar ${bar}/${p.steps / p.barSteps} beat ${beat} · step ${p.step + 1}/${p.steps}\n` +
      `${t.toFixed(1)} s into the song · ${'●'.repeat(beat)}${'○'.repeat(4 - beat)}`;
    drawOrder(p.id, p.entry);
  } else {
    pos.textContent = id ? `${id} (waiting for a tap to unlock audio)` : 'stopped';
    drawOrder('', -1);
  }
  requestAnimationFrame(frame);
}
frame();
