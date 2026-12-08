import type { AnimatedStoryProject } from '../types/studio.ts';
import { computeAnimatedSoundCues, type MotionSoundCue } from './soundDesignEngine.ts';

const SAMPLE_RATE = 44100;

// Simple deterministic PRNG for silky filtered pink noise
function createDeterministicNoise(seed = 1337): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };
}

function addFilteredWhoosh(
  mix: Float32Array,
  startSec: number,
  durationSec: number,
  lowHz: number,
  peakHz: number,
  amplitude: number,
  seed: number
): void {
  const startIdx = Math.max(0, Math.floor(startSec * SAMPLE_RATE));
  const len = Math.floor(durationSec * SAMPLE_RATE);
  const rand = createDeterministicNoise(seed);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let lp = 0;
  let hpPrev = 0;
  let hpOut = 0;

  for (let i = 0; i < len && startIdx + i < mix.length; i++) {
    const u = i / Math.max(1, len);
    const white = rand();
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.065;
    b2 = 0.95 * b2 + white * 0.14;
    const pink = (b0 + b1 + b2 + white * 0.25) * 0.35;

    const cutoff =
      u < 0.45
        ? lowHz + (peakHz - lowHz) * (u / 0.45)
        : peakHz - (peakHz - lowHz * 1.2) * ((u - 0.45) / 0.55);

    const alphaLp = Math.min(0.95, (2 * Math.PI * cutoff) / SAMPLE_RATE);
    lp = lp + alphaLp * (pink - lp);

    const alphaHp = 0.985;
    hpOut = alphaHp * (hpOut + lp - hpPrev);
    hpPrev = lp;

    const env = Math.sin(Math.PI * u) * (u < 0.35 ? u / 0.35 : 1 - (u - 0.35) / 0.65);
    mix[startIdx + i] += hpOut * env * amplitude;
  }
}

function addFrequencySweepSine(
  mix: Float32Array,
  startSec: number,
  durationSec: number,
  startHz: number,
  endHz: number,
  amplitude: number
): void {
  const startIdx = Math.max(0, Math.floor(startSec * SAMPLE_RATE));
  const len = Math.floor(durationSec * SAMPLE_RATE);
  let phase = 0;

  for (let i = 0; i < len && startIdx + i < mix.length; i++) {
    const u = i / Math.max(1, len);
    const freq = startHz * Math.pow(endHz / Math.max(20, startHz), u);
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;

    const attack = Math.min(1, i / (SAMPLE_RATE * 0.008));
    const decay = Math.exp(-5.2 * u);
    mix[startIdx + i] += Math.sin(phase) * attack * decay * amplitude;
  }
}

function addBellTone(
  mix: Float32Array,
  startSec: number,
  durationSec: number,
  freqHz: number,
  amplitude: number
): void {
  const startIdx = Math.max(0, Math.floor(startSec * SAMPLE_RATE));
  const len = Math.floor(durationSec * SAMPLE_RATE);

  for (let i = 0; i < len && startIdx + i < mix.length; i++) {
    const t = i / SAMPLE_RATE;
    const u = i / Math.max(1, len);
    const attack = Math.min(1, t / 0.012);
    const decay = Math.exp(-4.5 * u);
    const s =
      Math.sin(2 * Math.PI * freqHz * t) * 0.8 +
      Math.sin(2 * Math.PI * freqHz * 2.0 * t) * 0.16;
    mix[startIdx + i] += s * attack * decay * amplitude;
  }
}

function renderCueIntoMix(
  mix: Float32Array,
  cue: MotionSoundCue,
  timeSec: number,
  gain: number,
  seed: number
): void {
  switch (cue) {
    case 'text_reveal':
    case 'card_entrance':
      addFilteredWhoosh(mix, timeSec, 0.24, 240, 880, 0.22 * gain, seed);
      addFrequencySweepSine(mix, timeSec + 0.01, 0.075, 160, 62, 0.14 * gain);
      break;
    case 'scene_transition':
      addFilteredWhoosh(mix, timeSec, 0.34, 180, 1180, 0.28 * gain, seed);
      addFrequencySweepSine(mix, timeSec + 0.02, 0.14, 220, 330, 0.09 * gain);
      break;
    case 'card_landing':
      addFrequencySweepSine(mix, timeSec, 0.095, 155, 52, 0.32 * gain);
      break;
    case 'soft_pop':
      addBellTone(mix, timeSec, 0.12, 880, 0.14 * gain);
      break;
    case 'text_highlight':
      addBellTone(mix, timeSec, 0.28, 587.33, 0.15 * gain);
      addBellTone(mix, timeSec + 0.04, 0.26, 880.0, 0.1 * gain);
      break;
    case 'line_connection':
      addBellTone(mix, timeSec, 0.18, 659.25, 0.14 * gain);
      addBellTone(mix, timeSec + 0.045, 0.18, 987.77, 0.11 * gain);
      break;
    case 'chart_tick':
      addFrequencySweepSine(mix, timeSec, 0.036, 1320, 820, 0.13 * gain);
      break;
    case 'final_signature':
      addBellTone(mix, timeSec, 0.65, 293.66, 0.12 * gain);
      addBellTone(mix, timeSec + 0.055, 0.62, 440.0, 0.1 * gain);
      addBellTone(mix, timeSec + 0.11, 0.58, 659.25, 0.09 * gain);
      break;
  }
}

function mapAssetIdToFallbackCue(assetId: string): MotionSoundCue {
  if (assetId.includes('lock') || assetId.includes('latch') || assetId.includes('impact') || assetId.includes('bass')) {
    return 'card_landing';
  }
  if (assetId.includes('alert') || assetId.includes('sync') || assetId.includes('data')) {
    return 'line_connection';
  }
  if (assetId.includes('tick') || assetId.includes('switch')) {
    return 'chart_tick';
  }
  if (assetId.includes('success') || assetId.includes('resolve') || assetId.includes('bell')) {
    return 'final_signature';
  }
  if (assetId.includes('sweep') || assetId.includes('riser') || assetId.includes('glass') || assetId.includes('glitch')) {
    return 'scene_transition';
  }
  return 'text_highlight';
}

export function synthesizeMotionSoundtrackWav(project: AnimatedStoryProject): Uint8Array {
  const totalDurationSec = Math.max(2, project.totalDurationSec || 15);
  const totalSamples = Math.ceil(totalDurationSec * SAMPLE_RATE);
  const mix = new Float32Array(totalSamples);

  const timeline = project.audioTimeline;
  const musicMuted = timeline ? timeline.tracks.music.muted : !(project.settings?.musicEnabled ?? true);
  const sfxMuted = timeline ? timeline.tracks.sfx.muted : !(project.settings?.sfxEnabled ?? true);

  const sfxVol = sfxMuted
    ? 0
    : Math.max(0, Math.min(1, project.settings?.sfxVolume ?? project.sfxVolume ?? 0.72));
  const musicVol = musicMuted
    ? 0
    : Math.max(0, Math.min(0.4, project.settings?.musicVolume ?? project.musicVolume ?? 0.32));

  // Musical harmonic chord bed fallback
  if (musicVol > 0.005) {
    const chords = [
      [146.83, 220.0, 261.63, 329.63],
      [116.54, 174.61, 220.0, 293.66],
      [130.81, 196.0, 246.94, 329.63],
      [110.0, 164.81, 220.0, 329.63],
    ];
    const amp = musicVol * 0.22;
    for (let i = 0; i < totalSamples; i++) {
      const t = i / SAMPLE_RATE;
      const fadeIn = Math.min(1, t / 0.5);
      const fadeOut = Math.min(1, Math.max(0, (totalDurationSec - t) / 1.1));
      const env = fadeIn * fadeOut;
      const chord = chords[Math.floor(t / 2) % chords.length];
      const pad =
        Math.sin(2 * Math.PI * chord[0] * t) * 0.35 +
        Math.sin(2 * Math.PI * chord[1] * t) * 0.25 +
        Math.sin(2 * Math.PI * chord[2] * t) * 0.2 +
        Math.sin(2 * Math.PI * chord[3] * t) * 0.15;
      mix[i] += pad * env * amp;
    }
  }

  // Visual-event-synchronized SFX from timeline cues or computed fallback
  if (sfxVol > 0.005) {
    if (timeline?.cues && timeline.cues.length > 0) {
      timeline.cues.forEach((cue, idx) => {
        if (cue.track !== 'sfx') return;
        const gain = Math.pow(10, (cue.volumeDb ?? -6) / 20) * sfxVol;
        renderCueIntoMix(
          mix,
          mapAssetIdToFallbackCue(cue.assetId),
          cue.startFrame / 30,
          gain,
          1009 + idx * 97
        );
      });
    } else {
      const cues = computeAnimatedSoundCues(project);
      cues.forEach((cue, idx) => {
        renderCueIntoMix(mix, cue.cue, cue.timeSec, sfxVol * (cue.gain ?? 1), 1009 + idx * 97);
      });
    }
  }

  // Soft-clip limiter & 16-bit PCM WAV encoding
  const headerSize = 44;
  const dataSize = totalSamples * 2;
  const out = new Uint8Array(headerSize + dataSize);
  const view = new DataView(out.buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let pos = headerSize;
  for (let i = 0; i < totalSamples; i++) {
    const limited = Math.tanh(mix[i] * 1.15);
    const pcm = Math.max(-1, Math.min(1, limited));
    view.setInt16(pos, pcm < 0 ? pcm * 0x8000 : pcm * 0x7fff, true);
    pos += 2;
  }

  return out;
}

export interface SmartVideoTimelineSlot {
  sceneId: string;
  editedStartSec: number;
  editedEndSec: number;
  editedDurationSec: number;
  animationStartOffsetSec: number;
  soundEvent: string;
  sfxGain: number;
  visualMode: string;
}

export function synthesizeSmartVideoSfxWav(params: {
  totalDurationSec: number;
  slots: SmartVideoTimelineSlot[];
  sfxEnabled: boolean;
  sfxVolume: number;
  musicEnabled: boolean;
  musicVolume: number;
}): Uint8Array {
  const totalDurationSec = Math.max(0.5, params.totalDurationSec);
  const totalSamples = Math.ceil(totalDurationSec * SAMPLE_RATE);
  const mix = new Float32Array(totalSamples);

  const musicVol = params.musicEnabled
    ? Math.max(0, Math.min(0.25, params.musicVolume))
    : 0;

  // Ultra-subtle ducked ambient pad beneath speaker voice
  if (musicVol > 0.004) {
    const freqs = [146.83, 220.0, 293.66];
    const amp = musicVol * 0.11;
    for (let i = 0; i < totalSamples; i++) {
      const t = i / SAMPLE_RATE;
      const fadeIn = Math.min(1, t / 0.8);
      const fadeOut = Math.min(1, Math.max(0, (totalDurationSec - t) / 0.9));
      const env = fadeIn * fadeOut;
      const pad =
        Math.sin(2 * Math.PI * freqs[0] * t) * 0.45 +
        Math.sin(2 * Math.PI * freqs[1] * t) * 0.3 +
        Math.sin(2 * Math.PI * freqs[2] * t) * 0.25;
      mix[i] += pad * env * amp;
    }
  }

  // Soft minimal motion SFX timed to scene changes and graphic overlay entrances
  const sfxVol = params.sfxEnabled ? Math.max(0, Math.min(1, params.sfxVolume)) : 0;
  if (sfxVol > 0.005) {
    params.slots.forEach((slot, idx) => {
      if (slot.soundEvent === 'none' || slot.sfxGain <= 0.01) return;
      const gain = sfxVol * Math.max(0, Math.min(1, slot.sfxGain)) * 0.42;
      const cueTime = Math.max(
        0.02,
        Math.min(
          totalDurationSec - 0.15,
          slot.editedStartSec + Math.max(0, slot.animationStartOffsetSec)
        )
      );

      let mappedCue: MotionSoundCue = 'card_entrance';
      if (slot.soundEvent === 'whoosh') mappedCue = 'scene_transition';
      else if (slot.soundEvent === 'chime') mappedCue = 'text_highlight';
      else if (slot.soundEvent === 'pop') mappedCue = 'soft_pop';
      else if (slot.soundEvent === 'connection') mappedCue = 'line_connection';
      else if (slot.soundEvent === 'thock') mappedCue = 'card_landing';
      else if (slot.soundEvent === 'signature') mappedCue = 'final_signature';
      else {
        // auto: pick clean subtle cue matching visualMode
        mappedCue =
          slot.visualMode === 'motion_full'
            ? 'scene_transition'
            : slot.visualMode === 'user_with_overlay'
            ? 'soft_pop'
            : slot.visualMode === 'split_focus'
            ? 'line_connection'
            : idx === 0
            ? 'text_reveal'
            : 'card_landing';
      }

      renderCueIntoMix(mix, mappedCue, cueTime, gain, 3001 + idx * 131);
    });
  }

  const headerSize = 44;
  const dataSize = totalSamples * 2;
  const out = new Uint8Array(headerSize + dataSize);
  const view = new DataView(out.buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let pos = headerSize;
  for (let i = 0; i < totalSamples; i++) {
    const limited = Math.tanh(mix[i] * 1.1);
    const pcm = Math.max(-1, Math.min(1, limited));
    view.setInt16(pos, pcm < 0 ? pcm * 0x8000 : pcm * 0x7fff, true);
    pos += 2;
  }

  return out;
}
