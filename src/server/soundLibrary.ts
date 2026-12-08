import fs from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR, assertInsideDir } from './contentBank.ts';
import { SOUND_LIBRARY_CATALOG, type SoundAssetMeta } from '../utils/soundCatalog.ts';

export const SAMPLE_RATE = 44100;
export const SOUND_LIBRARY_DIR = path.resolve(DATA_DIR, 'sound-library');
const PEAKS_CACHE_PATH = path.resolve(SOUND_LIBRARY_DIR, 'peaks-cache.json');

export interface StereoSamples {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
}

export interface SoundAssetWithPeaks extends SoundAssetMeta {
  url: string;
  peaks: number[];
}

let cachedPeaksMap: Record<string, number[]> | null = null;
let initPromise: Promise<void> | null = null;

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };
}

export function encodeStereoWav(left: Float32Array, right: Float32Array): Buffer {
  const numFrames = Math.min(left.length, right.length);
  const dataSize = numFrames * 4; // 2 channels * 2 bytes
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(2, 22); // Stereo (2 channels)
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 4, 28); // Byte rate
  buf.writeUInt16LE(4, 32); // Block align
  buf.writeUInt16LE(16, 34); // Bits per sample
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  let pos = 44;
  for (let i = 0; i < numFrames; i++) {
    const l = Math.max(-1, Math.min(1, Math.tanh(left[i])));
    const r = Math.max(-1, Math.min(1, Math.tanh(right[i])));
    buf.writeInt16LE(l < 0 ? Math.round(l * 0x8000) : Math.round(l * 0x7fff), pos);
    buf.writeInt16LE(r < 0 ? Math.round(r * 0x8000) : Math.round(r * 0x7fff), pos + 2);
    pos += 4;
  }
  return buf;
}

export function decodeWavBufferToStereo(wavBuf: Buffer): StereoSamples {
  if (wavBuf.length < 44 || wavBuf.toString('ascii', 0, 4) !== 'RIFF') {
    throw new Error('Invalid WAV header');
  }
  const channels = wavBuf.readUInt16LE(22);
  const sampleRate = wavBuf.readUInt32LE(24);
  const bitsPerSample = wavBuf.readUInt16LE(34);

  // Locate data chunk
  let offset = 12;
  let dataOffset = 44;
  let dataSize = wavBuf.length - 44;
  while (offset + 8 <= wavBuf.length) {
    const chunkId = wavBuf.toString('ascii', offset, offset + 4);
    const chunkSize = wavBuf.readUInt32LE(offset + 4);
    if (chunkId === 'data') {
      dataOffset = offset + 8;
      dataSize = Math.min(chunkSize, wavBuf.length - dataOffset);
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }

  const bytesPerSample = Math.max(1, bitsPerSample / 8);
  const frameCount = Math.floor(dataSize / (bytesPerSample * channels));
  const left = new Float32Array(frameCount);
  const right = new Float32Array(frameCount);

  for (let i = 0; i < frameCount; i++) {
    const frameOffset = dataOffset + i * channels * bytesPerSample;
    let lVal = 0;
    let rVal = 0;
    if (bitsPerSample === 16) {
      lVal = wavBuf.readInt16LE(frameOffset) / 32768;
      rVal = channels > 1 ? wavBuf.readInt16LE(frameOffset + 2) / 32768 : lVal;
    } else if (bitsPerSample === 24) {
      const b0 = wavBuf[frameOffset];
      const b1 = wavBuf[frameOffset + 1];
      const b2 = wavBuf[frameOffset + 2];
      let v = (b2 << 16) | (b1 << 8) | b0;
      if (v & 0x800000) v |= ~0xffffff;
      lVal = v / 8388608;
      if (channels > 1) {
        const rb0 = wavBuf[frameOffset + 3];
        const rb1 = wavBuf[frameOffset + 4];
        const rb2 = wavBuf[frameOffset + 5];
        let rv = (rb2 << 16) | (rb1 << 8) | rb0;
        if (rv & 0x800000) rv |= ~0xffffff;
        rVal = rv / 8388608;
      } else {
        rVal = lVal;
      }
    } else if (bitsPerSample === 32) {
      lVal = wavBuf.readFloatLE(frameOffset);
      rVal = channels > 1 ? wavBuf.readFloatLE(frameOffset + 4) : lVal;
    }
    left[i] = lVal;
    right[i] = rVal;
  }

  return { left, right, sampleRate };
}

export function computeWaveformPeaks(left: Float32Array, right: Float32Array, bars = 72): number[] {
  const len = Math.min(left.length, right.length);
  if (len === 0) return new Array(bars).fill(0.1);
  const step = Math.max(1, Math.floor(len / bars));
  const peaks: number[] = [];
  let globalMax = 0.001;

  for (let b = 0; b < bars; b++) {
    const start = b * step;
    const end = Math.min(len, start + step);
    let maxAmp = 0;
    for (let i = start; i < end; i++) {
      const amp = Math.max(Math.abs(left[i]), Math.abs(right[i]));
      if (amp > maxAmp) maxAmp = amp;
    }
    if (maxAmp > globalMax) globalMax = maxAmp;
    peaks.push(maxAmp);
  }

  return peaks.map((p) => Number(Math.max(0.05, Math.min(1, p / globalMax)).toFixed(3)));
}

function addStereoSample(
  L: Float32Array,
  R: Float32Array,
  idx: number,
  mono: number,
  pan = 0,
  gain = 1
): void {
  if (idx < 0 || idx >= L.length) return;
  const p = Math.max(-1, Math.min(1, pan));
  const lg = Math.cos(((p + 1) * Math.PI) / 4) * gain;
  const rg = Math.sin(((p + 1) * Math.PI) / 4) * gain;
  L[idx] += mono * lg;
  R[idx] += mono * rg;
}

function addToneBurst(
  L: Float32Array,
  R: Float32Array,
  startSec: number,
  durSec: number,
  freqStart: number,
  freqEnd: number,
  amp: number,
  pan = 0,
  harmonics: number[] = [1, 0.2, 0.06],
  decayRate = 6.5
): void {
  const start = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < len && start + i < L.length; i++) {
    const u = i / Math.max(1, len);
    const freq = freqStart * Math.pow(freqEnd / Math.max(20, freqStart), u);
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const attack = Math.min(1, i / (SAMPLE_RATE * 0.003));
    const env = attack * Math.exp(-decayRate * u);
    let sig = 0;
    harmonics.forEach((hAmp, hIdx) => {
      sig += Math.sin(phase * (hIdx + 1)) * hAmp;
    });
    addStereoSample(L, R, start + i, sig * env * amp, pan);
  }
}

function addMetallicTransient(
  L: Float32Array,
  R: Float32Array,
  startSec: number,
  durSec: number,
  baseHz: number,
  amp: number,
  pan: number,
  seed: number
): void {
  const start = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  const rand = createRng(seed);
  const ratios = [1, 1.47, 2.09, 2.86, 3.74, 4.92];
  let lp = 0;
  for (let i = 0; i < len && start + i < L.length; i++) {
    const t = i / SAMPLE_RATE;
    const u = i / Math.max(1, len);
    const attack = Math.min(1, t / 0.0012);
    const bodyDecay = Math.exp(-16 * u);
    const clickNoise = rand() * Math.exp(-48 * u) * 0.55;
    lp = lp * 0.55 + clickNoise * 0.45;

    let metal = 0;
    for (let r = 0; r < ratios.length; r++) {
      metal += Math.sin(2 * Math.PI * baseHz * ratios[r] * t) * Math.exp(-(8 + r * 4) * u) / (r + 1);
    }
    const sig = (metal * 0.72 + lp * 0.65) * attack * bodyDecay * amp;
    addStereoSample(L, R, start + i, sig, pan);
  }
}

function addAirSweep(
  L: Float32Array,
  R: Float32Array,
  startSec: number,
  durSec: number,
  lowHz: number,
  peakHz: number,
  endHz: number,
  amp: number,
  panStart: number,
  panEnd: number,
  seed: number
): void {
  const start = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  const randL = createRng(seed);
  const randR = createRng(seed + 7919);

  let b0L = 0, b1L = 0, lpL = 0, hpPrevL = 0, hpOutL = 0;
  let b0R = 0, b1R = 0, lpR = 0, hpPrevR = 0, hpOutR = 0;

  for (let i = 0; i < len && start + i < L.length; i++) {
    const u = i / Math.max(1, len);
    const wL = randL();
    const wR = randR();
    b0L = 0.996 * b0L + wL * 0.032;
    b1L = 0.982 * b1L + wL * 0.072;
    b0R = 0.996 * b0R + wR * 0.032;
    b1R = 0.982 * b1R + wR * 0.072;

    const pL = (b0L + b1L + wL * 0.14) * 0.38;
    const pR = (b0R + b1R + wR * 0.14) * 0.38;

    const cutoff =
      u < 0.48
        ? lowHz + (peakHz - lowHz) * Math.pow(u / 0.48, 1.3)
        : peakHz - (peakHz - endHz) * ((u - 0.48) / 0.52);

    const alphaLp = Math.min(0.85, (2 * Math.PI * cutoff) / SAMPLE_RATE);
    lpL += alphaLp * (pL - lpL);
    lpR += alphaLp * (pR - lpR);

    hpOutL = 0.98 * (hpOutL + lpL - hpPrevL);
    hpPrevL = lpL;
    hpOutR = 0.98 * (hpOutR + lpR - hpPrevR);
    hpPrevR = lpR;

    const env = Math.pow(Math.sin(Math.PI * u), 1.4);
    const pan = panStart + (panEnd - panStart) * u;
    const lg = Math.cos(((pan + 1) * Math.PI) / 4);
    const rg = Math.sin(((pan + 1) * Math.PI) / 4);

    if (start + i < L.length) {
      L[start + i] += hpOutL * env * amp * lg;
      R[start + i] += hpOutR * env * amp * rg;
    }
  }
}

function synthesizeMusicStem(meta: SoundAssetMeta, L: Float32Array, R: Float32Array): void {
  const bpm = meta.bpm ?? 110;
  const beatDur = 60 / bpm;
  const totalSec = meta.durationSec;

  // Different harmonic scales & timbres per track
  let chords: number[][] = [
    [130.81, 196.0, 246.94, 329.63], // Cmaj7
    [110.0, 164.81, 220.0, 261.63],  // Am7
    [87.31, 130.81, 174.61, 261.63], // Fmaj7
    [98.0, 146.83, 196.0, 293.66],   // G6
  ];
  let arpStyle: 'pulse' | 'tech' | 'piano' | 'marimba' | 'cinematic' = 'pulse';

  if (meta.id === 'music-tech-momentum-118bpm') {
    chords = [
      [146.83, 220.0, 261.63, 329.63], // Dm7
      [116.54, 174.61, 220.0, 293.66], // Bbmaj7
      [130.81, 196.0, 246.94, 329.63], // Cmaj7
      [110.0, 164.81, 220.0, 329.63],  // Am9
    ];
    arpStyle = 'tech';
  } else if (meta.id === 'music-luxury-editorial-92bpm') {
    chords = [
      [164.81, 246.94, 329.63, 392.0], // Em7
      [130.81, 196.0, 246.94, 293.66], // Cmaj9
      [110.0, 164.81, 220.0, 293.66],  // Am9
      [123.47, 185.0, 246.94, 369.99], // Bm7
    ];
    arpStyle = 'piano';
  } else if (meta.id === 'music-minimal-focus-96bpm') {
    chords = [
      [130.81, 196.0, 261.63, 392.0],
      [146.83, 220.0, 293.66, 440.0],
      [110.0, 164.81, 220.0, 329.63],
      [130.81, 196.0, 293.66, 392.0],
    ];
    arpStyle = 'marimba';
  } else if (meta.id === 'music-ai-cinematic-104bpm') {
    chords = [
      [110.0, 164.81, 220.0, 329.63],
      [87.31, 130.81, 174.61, 261.63],
      [98.0, 146.83, 220.0, 293.66],
      [110.0, 164.81, 246.94, 329.63],
    ];
    arpStyle = 'cinematic';
  }

  const totalBeats = Math.floor(totalSec / beatDur);
  const rand = createRng(meta.id.length * 9137);

  // Layer 1: Warm evolving stereo pad across chord bars (4 beats per chord)
  for (let i = 0; i < L.length; i++) {
    const t = i / SAMPLE_RATE;
    const beatPos = t / beatDur;
    const chordIdx = Math.floor(beatPos / 4) % chords.length;
    const nextChordIdx = (chordIdx + 1) % chords.length;
    const barFrac = (beatPos % 4) / 4;
    const crossfade = barFrac > 0.85 ? (barFrac - 0.85) / 0.15 : 0;

    const c0 = chords[chordIdx];
    const c1 = chords[nextChordIdx];

    let padL = 0;
    let padR = 0;
    for (let n = 0; n < 4; n++) {
      const f0 = c0[n];
      const f1 = c1[n];
      const detuneL = 1 - 0.0022 * (n + 1);
      const detuneR = 1 + 0.0022 * (n + 1);
      const v0L = Math.sin(2 * Math.PI * f0 * detuneL * t);
      const v0R = Math.sin(2 * Math.PI * f0 * detuneR * t);
      const v1L = Math.sin(2 * Math.PI * f1 * detuneL * t);
      const v1R = Math.sin(2 * Math.PI * f1 * detuneR * t);
      const w = n === 0 ? 0.22 : 0.14;
      padL += ((1 - crossfade) * v0L + crossfade * v1L) * w;
      padR += ((1 - crossfade) * v0R + crossfade * v1R) * w;
    }

    const fadeOutTail = Math.min(1, Math.max(0, (totalSec - t) / 1.1));
    const fadeInHead = Math.min(1, t / 0.35);
    const padGain = (arpStyle === 'cinematic' ? 0.36 : 0.26) * fadeInHead * fadeOutTail;
    L[i] += padL * padGain;
    R[i] += padR * padGain;
  }

  // Layer 2: Musical rhythm, warm sub-bass & arpeggiated plucks per beat/8th-note
  for (let b = 0; b < totalBeats; b++) {
    const bTime = b * beatDur;
    if (bTime > totalSec - 0.4) break;
    const chord = chords[Math.floor(b / 4) % chords.length];
    const rootBass = chord[0] * 0.5;

    // Soft warm kick pulse on beats 0 and 2 (except very delicate editorial piano)
    if (arpStyle !== 'piano' && (b % 2 === 0)) {
      addToneBurst(L, R, bTime, 0.2, 92, 42, arpStyle === 'tech' ? 0.24 : 0.18, 0, [1, 0.12], 8.5);
    }

    // Bass groove on beat start and syncopated 8th
    addToneBurst(L, R, bTime, beatDur * 0.72, rootBass, rootBass, 0.24, 0, [1, 0.28, 0.08], 3.4);

    // Melodic Pluck / Piano / Marimba arpeggio on 8th notes
    const subSteps = arpStyle === 'tech' || arpStyle === 'pulse' ? 2 : 1;
    for (let sub = 0; sub < subSteps; sub++) {
      const noteTime = bTime + sub * (beatDur * 0.5);
      if (noteTime > totalSec - 0.45) break;
      const noteFreq = chord[(b * 2 + sub) % chord.length] * (sub === 1 ? 2 : 1);
      const pan = ((b + sub) % 2 === 0 ? -0.32 : 0.32);

      if (arpStyle === 'piano') {
        addToneBurst(L, R, noteTime, beatDur * 1.35, noteFreq, noteFreq, 0.16, pan, [1, 0.35, 0.14, 0.04], 3.8);
      } else if (arpStyle === 'marimba') {
        addToneBurst(L, R, noteTime, 0.32, noteFreq * 2, noteFreq * 2, 0.15, pan, [1, 0.08, 0.18], 9.2);
      } else {
        addToneBurst(L, R, noteTime, 0.26, noteFreq, noteFreq, 0.14, pan, [1, 0.4, 0.18, 0.05], 7.5);
      }
    }

    // Ultra-subtle closed hi-hat brush on off-beats for tech & corporate momentum
    if ((arpStyle === 'tech' || arpStyle === 'pulse') && bTime + beatDur * 0.5 < totalSec - 0.4) {
      const hatStart = Math.floor((bTime + beatDur * 0.5) * SAMPLE_RATE);
      const hatLen = Math.floor(0.045 * SAMPLE_RATE);
      let prev = 0;
      for (let h = 0; h < hatLen && hatStart + h < L.length; h++) {
        const w = rand();
        const hp = w - prev;
        prev = w * 0.92;
        const env = Math.exp(-32 * (h / hatLen));
        addStereoSample(L, R, hatStart + h, hp * env * 0.045, (b % 2 === 0 ? 0.25 : -0.25));
      }
    }
  }
}

function synthesizeAssetStereo(meta: SoundAssetMeta): StereoSamples {
  const numFrames = Math.max(512, Math.floor(meta.durationSec * SAMPLE_RATE));
  const L = new Float32Array(numFrames);
  const R = new Float32Array(numFrames);
  const rand = createRng(meta.id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7));

  if (meta.category === 'background_music') {
    synthesizeMusicStem(meta, L, R);
    return { left: L, right: R, sampleRate: SAMPLE_RATE };
  }

  switch (meta.id) {
    // MECHANICAL
    case 'mechanical-lock-01':
      // 1) Deadbolt metal strike + 2) Heavy bolt slide + 3) Dual crisp latch click
      addToneBurst(L, R, 0.0, 0.085, 220, 68, 0.52, -0.1, [1, 0.55, 0.3], 12);
      addMetallicTransient(L, R, 0.004, 0.16, 480, 0.62, -0.18, 41);
      addMetallicTransient(L, R, 0.095, 0.22, 920, 0.58, 0.15, 79);
      addToneBurst(L, R, 0.10, 0.18, 165, 58, 0.42, 0.08, [1, 0.3, 0.12], 9);
      break;

    case 'mechanical-latch-02':
      addMetallicTransient(L, R, 0.0, 0.12, 1180, 0.52, -0.12, 101);
      addMetallicTransient(L, R, 0.065, 0.15, 760, 0.58, 0.14, 137);
      addToneBurst(L, R, 0.065, 0.09, 190, 82, 0.32, 0, [1, 0.3], 14);
      break;

    case 'mechanical-gear-turn-01':
      for (let step = 0; step < 6; step++) {
        addMetallicTransient(L, R, step * 0.085, 0.075, 640 + step * 70, 0.34, (step % 2 === 0 ? -0.25 : 0.25), 200 + step);
        addToneBurst(L, R, step * 0.085, 0.05, 145 + step * 10, 95, 0.18, 0, [1, 0.2], 14);
      }
      break;

    case 'mechanical-switch-01':
      addMetallicTransient(L, R, 0.0, 0.09, 1350, 0.48, 0, 307);
      addToneBurst(L, R, 0.002, 0.065, 280, 95, 0.42, 0, [1, 0.25], 16);
      break;

    // IMPACTS
    case 'impact-sub-boom-01':
      addMetallicTransient(L, R, 0.0, 0.06, 260, 0.38, 0, 401);
      addToneBurst(L, R, 0.0, 0.68, 118, 38, 0.72, 0, [1, 0.22, 0.06], 5.2);
      addAirSweep(L, R, 0.01, 0.45, 90, 420, 110, 0.28, -0.45, 0.45, 409);
      break;

    case 'impact-punch-tight-01':
      addMetallicTransient(L, R, 0.0, 0.04, 420, 0.42, 0, 503);
      addToneBurst(L, R, 0.0, 0.24, 165, 48, 0.7, 0, [1, 0.3, 0.08], 9.5);
      break;

    case 'impact-soft-thump-01':
      addToneBurst(L, R, 0.0, 0.21, 132, 52, 0.56, 0, [1, 0.15], 10);
      break;

    case 'low-bass-drop-01':
      addToneBurst(L, R, 0.0, 0.88, 128, 36, 0.75, 0, [1, 0.24, 0.06], 4.2);
      addAirSweep(L, R, 0.0, 0.55, 650, 180, 75, 0.22, -0.3, 0.3, 557);
      break;

    // DIGITAL TECH
    case 'digital-alert-01':
      addToneBurst(L, R, 0.0, 0.14, 1046.5, 1046.5, 0.36, -0.22, [1, 0.25, 0.1], 11);
      addToneBurst(L, R, 0.16, 0.22, 1318.5, 1318.5, 0.38, 0.22, [1, 0.25, 0.1], 9);
      break;

    case 'digital-sync-pulse-01':
      [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => {
        addToneBurst(L, R, i * 0.14, 0.22, hz, hz * 1.01, 0.28, -0.45 + i * 0.3, [1, 0.18, 0.05], 8.5);
      });
      break;

    case 'digital-tick-cluster-01':
      for (let i = 0; i < 6; i++) {
        const hz = 1480 + i * 160;
        addToneBurst(L, R, i * 0.075, 0.045, hz, hz * 0.72, 0.24, (i % 2 === 0 ? -0.3 : 0.3), [1, 0.12], 18);
      }
      break;

    case 'digital-data-flow-01':
      [440, 554.37, 659.25, 880, 1108.73, 1318.51].forEach((hz, i) => {
        addToneBurst(L, R, i * 0.095, 0.18, hz, hz, 0.22, -0.5 + i * 0.2, [1, 0.15, 0.04], 10);
      });
      break;

    case 'digital-scan-01':
      addToneBurst(L, R, 0.02, 0.85, 340, 960, 0.22, -0.35, [1, 0.2, 0.08], 3.2);
      addToneBurst(L, R, 0.04, 0.85, 342, 964, 0.22, 0.35, [1, 0.2, 0.08], 3.2);
      break;

    // BUSINESS
    case 'business-bell-warm':
      addToneBurst(L, R, 0.0, 0.7, 587.33, 587.33, 0.34, -0.1, [1, 0.28, 0.09, 0.03], 5.5);
      addToneBurst(L, R, 0.0, 0.7, 880.0, 880.0, 0.18, 0.14, [1, 0.2], 6.5);
      break;

    case 'business-cash-sync':
      addMetallicTransient(L, R, 0.0, 0.05, 1650, 0.3, -0.15, 601);
      addToneBurst(L, R, 0.04, 0.26, 783.99, 783.99, 0.26, -0.15, [1, 0.2, 0.05], 9);
      addToneBurst(L, R, 0.15, 0.35, 1174.66, 1174.66, 0.3, 0.18, [1, 0.22, 0.06], 7);
      break;

    case 'business-executive-tone':
      addToneBurst(L, R, 0.0, 0.82, 293.66, 293.66, 0.26, -0.25, [1, 0.22, 0.05], 4.8);
      addToneBurst(L, R, 0.04, 0.82, 440.0, 440.0, 0.24, 0, [1, 0.18, 0.04], 5.2);
      addToneBurst(L, R, 0.08, 0.78, 659.25, 659.25, 0.22, 0.25, [1, 0.14], 5.5);
      break;

    // UI / INTERFACE
    case 'ui-soft-tap-01':
      addToneBurst(L, R, 0.0, 0.085, 420, 145, 0.42, 0, [1, 0.14], 15);
      break;

    case 'ui-modal-open-01':
      addToneBurst(L, R, 0.0, 0.2, 330, 620, 0.25, -0.18, [1, 0.15], 9);
      addToneBurst(L, R, 0.04, 0.22, 660, 880, 0.2, 0.18, [1, 0.1], 8.5);
      break;

    case 'ui-toggle-crisp-01':
      addToneBurst(L, R, 0.0, 0.06, 840, 1120, 0.28, -0.12, [1, 0.18], 16);
      addToneBurst(L, R, 0.055, 0.11, 1260, 1480, 0.24, 0.14, [1, 0.12], 12);
      break;

    case 'ui-hover-tick-01':
      addToneBurst(L, R, 0.0, 0.048, 1380, 740, 0.26, 0.08, [1, 0.1], 18);
      break;

    // TRANSITIONS
    case 'trans-sweep-air-01':
      addAirSweep(L, R, 0.0, meta.durationSec, 180, 1150, 240, 0.42, -0.65, 0.65, 701);
      addToneBurst(L, R, 0.08, 0.24, 220, 330, 0.08, 0, [1], 8);
      break;

    case 'trans-reverse-cymbal-01': {
      // Reverse envelope metallic shimmer culminating right before end
      for (let i = 0; i < numFrames; i++) {
        const u = i / Math.max(1, numFrames);
        const t = i / SAMPLE_RATE;
        const env = Math.pow(u, 2.8) * (u > 0.94 ? (1 - u) / 0.06 : 1);
        const shimmerL =
          (Math.sin(2 * Math.PI * 1940 * t) * 0.3 +
            Math.sin(2 * Math.PI * 3120 * t) * 0.25 +
            rand() * 0.38) *
          0.34;
        const shimmerR =
          (Math.sin(2 * Math.PI * 1955 * t) * 0.3 +
            Math.sin(2 * Math.PI * 3145 * t) * 0.25 +
            rand() * 0.38) *
          0.34;
        L[i] = shimmerL * env;
        R[i] = shimmerR * env;
      }
      break;
    }

    case 'trans-glass-slide-01':
      addAirSweep(L, R, 0.0, 0.46, 320, 1650, 480, 0.26, -0.5, 0.5, 733);
      addToneBurst(L, R, 0.05, 0.42, 784, 1174.66, 0.22, -0.25, [1, 0.2], 6.5);
      addToneBurst(L, R, 0.09, 0.4, 1046.5, 1567.98, 0.18, 0.28, [1, 0.15], 6.5);
      break;

    case 'trans-glitch-burst-01':
      for (let s = 0; s < 5; s++) {
        addMetallicTransient(L, R, s * 0.045, 0.04, 880 + s * 410, 0.32, (s % 2 === 0 ? -0.6 : 0.6), 809 + s);
      }
      addToneBurst(L, R, 0.0, 0.14, 180, 62, 0.32, 0, [1, 0.35], 12);
      break;

    // CINEMATIC
    case 'cinematic-riser-01':
      addAirSweep(L, R, 0.0, meta.durationSec, 140, 1850, 2100, 0.38, -0.45, 0.45, 907);
      addToneBurst(L, R, 0.0, meta.durationSec, 110, 330, 0.26, -0.2, [1, 0.3, 0.1], 1.2);
      addToneBurst(L, R, 0.0, meta.durationSec, 110.5, 331.5, 0.26, 0.2, [1, 0.3, 0.1], 1.2);
      break;

    case 'cinematic-riser-deep':
      addAirSweep(L, R, 0.0, meta.durationSec, 85, 980, 1250, 0.36, -0.5, 0.5, 919);
      addToneBurst(L, R, 0.0, meta.durationSec, 55, 165, 0.4, 0, [1, 0.4, 0.16], 1.1);
      break;

    case 'cinematic-braam-01':
      addToneBurst(L, R, 0.0, 1.32, 73.42, 71.5, 0.45, -0.25, [1, 0.65, 0.4, 0.22, 0.12], 2.9);
      addToneBurst(L, R, 0.0, 1.32, 110.0, 108.5, 0.4, 0.25, [1, 0.5, 0.28, 0.12], 3.1);
      addAirSweep(L, R, 0.0, 0.5, 120, 620, 180, 0.24, -0.4, 0.4, 941);
      break;

    case 'cinematic-swell-01':
      addToneBurst(L, R, 0.05, 1.15, 220, 220, 0.22, -0.35, [1, 0.2, 0.05], 2.5);
      addToneBurst(L, R, 0.08, 1.12, 329.63, 329.63, 0.22, 0.35, [1, 0.18], 2.6);
      addAirSweep(L, R, 0.0, 1.0, 160, 740, 240, 0.18, -0.4, 0.4, 953);
      break;

    // AMBIENT
    case 'ambient-studio-hum':
    case 'ambient-server-room':
    case 'ambient-warm-air':
    case 'ambient-luxury-hall': {
      const rootHz =
        meta.id === 'ambient-server-room'
          ? 98.0
          : meta.id === 'ambient-luxury-hall'
          ? 146.83
          : 110.0;
      let lpL = 0;
      let lpR = 0;
      for (let i = 0; i < numFrames; i++) {
        const t = i / SAMPLE_RATE;
        const env = Math.min(1, t / 0.6) * Math.min(1, Math.max(0, (meta.durationSec - t) / 0.6));
        const droneL =
          Math.sin(2 * Math.PI * rootHz * t) * 0.28 +
          Math.sin(2 * Math.PI * rootHz * 1.498 * t) * 0.18 +
          (meta.id === 'ambient-luxury-hall' ? Math.sin(2 * Math.PI * rootHz * 3.0 * t) * 0.08 : 0);
        const droneR =
          Math.sin(2 * Math.PI * (rootHz * 1.002) * t) * 0.28 +
          Math.sin(2 * Math.PI * (rootHz * 1.503) * t) * 0.18 +
          (meta.id === 'ambient-luxury-hall' ? Math.sin(2 * Math.PI * rootHz * 3.01 * t) * 0.08 : 0);
        lpL = lpL * 0.97 + rand() * 0.03;
        lpR = lpR * 0.97 + rand() * 0.03;
        L[i] = (droneL + lpL * 0.35) * 0.32 * env;
        R[i] = (droneR + lpR * 0.35) * 0.32 * env;
      }
      break;
    }

    // SUCCESS / NOTIFICATIONS
    case 'success-chime-warm-01':
      addToneBurst(L, R, 0.0, 0.62, 523.25, 523.25, 0.3, -0.22, [1, 0.22, 0.06], 5.2);
      addToneBurst(L, R, 0.08, 0.72, 659.25, 659.25, 0.3, 0.05, [1, 0.2, 0.05], 4.8);
      addToneBurst(L, R, 0.16, 0.72, 783.99, 783.99, 0.32, 0.24, [1, 0.18, 0.04], 4.5);
      break;

    case 'success-resolve-chord-01':
      [261.63, 329.63, 392.0, 523.25, 659.25].forEach((hz, idx) => {
        addToneBurst(L, R, idx * 0.045, 1.15 - idx * 0.04, hz, hz, 0.22, -0.4 + idx * 0.2, [1, 0.2, 0.05], 3.8);
      });
      break;

    case 'notify-subtle-ping-01':
    default:
      addToneBurst(L, R, 0.0, 0.44, 880.0, 880.0, 0.26, -0.1, [1, 0.16, 0.04], 7.2);
      addToneBurst(L, R, 0.02, 0.42, 1318.51, 1318.51, 0.14, 0.18, [1, 0.1], 8);
      break;
  }

  return { left: L, right: R, sampleRate: SAMPLE_RATE };
}

export async function ensureSoundLibraryReady(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    await fs.mkdir(SOUND_LIBRARY_DIR, { recursive: true });
    let peaksMap: Record<string, number[]> = {};
    try {
      const raw = await fs.readFile(PEAKS_CACHE_PATH, 'utf-8');
      peaksMap = JSON.parse(raw) as Record<string, number[]>;
    } catch {
      peaksMap = {};
    }

    let peaksDirty = false;
    for (const meta of SOUND_LIBRARY_CATALOG) {
      const wavPath = path.resolve(SOUND_LIBRARY_DIR, `${meta.id}.wav`);
      assertInsideDir(SOUND_LIBRARY_DIR, wavPath);
      let exists = false;
      try {
        await fs.access(wavPath);
        exists = true;
      } catch {
        exists = false;
      }

      if (!exists || !Array.isArray(peaksMap[meta.id])) {
        const stereo = exists
          ? decodeWavBufferToStereo(await fs.readFile(wavPath))
          : synthesizeAssetStereo(meta);
        if (!exists) {
          const wavBuf = encodeStereoWav(stereo.left, stereo.right);
          await fs.writeFile(wavPath, wavBuf);
        }
        peaksMap[meta.id] = computeWaveformPeaks(stereo.left, stereo.right, 64);
        peaksDirty = true;
      }
    }

    if (peaksDirty) {
      await fs.writeFile(PEAKS_CACHE_PATH, JSON.stringify(peaksMap, null, 2), 'utf-8');
    }
    cachedPeaksMap = peaksMap;
  })();
  return initPromise;
}

export async function getSoundWavPath(assetId: string): Promise<string | null> {
  await ensureSoundLibraryReady();
  const safeId = assetId.replace(/\.wav$/i, '');
  if (!/^[a-zA-Z0-9_-]+$/.test(safeId)) return null;
  const target = path.resolve(SOUND_LIBRARY_DIR, `${safeId}.wav`);
  assertInsideDir(SOUND_LIBRARY_DIR, target);
  try {
    await fs.access(target);
    return target;
  } catch {
    return null;
  }
}

export async function loadSoundAssetStereoSamples(assetId: string): Promise<StereoSamples | null> {
  const wavPath = await getSoundWavPath(assetId);
  if (!wavPath) return null;
  const buf = await fs.readFile(wavPath);
  return decodeWavBufferToStereo(buf);
}

export async function getSoundLibraryWithPeaks(): Promise<SoundAssetWithPeaks[]> {
  await ensureSoundLibraryReady();
  const peaksMap = cachedPeaksMap ?? {};
  return SOUND_LIBRARY_CATALOG.map((meta) => ({
    ...meta,
    url: `/api/sound-library/file/${meta.id}.wav`,
    peaks: peaksMap[meta.id] ?? [],
  }));
}
