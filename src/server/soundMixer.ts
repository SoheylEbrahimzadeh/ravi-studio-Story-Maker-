import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AnimatedStoryProject,
  AudioTrackState,
  SoundCueItem,
  SoundTrackType,
} from '../types/studio.ts';
import { DATA_DIR, assertInsideDir } from './contentBank.ts';
import { buildDefaultAudioTimeline, getStyleSoundIdentity } from '../utils/soundCatalog.ts';
import {
  SAMPLE_RATE,
  computeWaveformPeaks,
  decodeWavBufferToStereo,
  encodeStereoWav,
  ensureSoundLibraryReady,
  loadSoundAssetStereoSamples,
  type StereoSamples,
} from './soundLibrary.ts';

export const VOICE_OVER_DIR = path.resolve(DATA_DIR, 'voice-overs');

const FPS = 30;

function dbToLinear(db: number): number {
  if (db <= -60) return 0;
  return Math.pow(10, db / 20);
}

function readSampleLinear(arr: Float32Array, exactIdx: number): number {
  if (exactIdx < 0 || exactIdx >= arr.length) return 0;
  const i0 = Math.floor(exactIdx);
  const i1 = Math.min(arr.length - 1, i0 + 1);
  const frac = exactIdx - i0;
  return arr[i0] * (1 - frac) + arr[i1] * frac;
}

export async function resolveVoiceOverPath(audioUrl: string): Promise<string | null> {
  if (!audioUrl) return null;
  const filename = audioUrl.split('/').pop() || '';
  const clean = filename.split('?')[0];
  if (!/^[a-zA-Z0-9._-]+\.wav$/i.test(clean)) return null;
  const target = path.resolve(VOICE_OVER_DIR, clean);
  assertInsideDir(VOICE_OVER_DIR, target);
  try {
    await fs.access(target);
    return target;
  } catch {
    return null;
  }
}

export async function loadVoiceOverStereo(audioUrl: string): Promise<StereoSamples | null> {
  const voPath = await resolveVoiceOverPath(audioUrl);
  if (!voPath) return null;
  const buf = await fs.readFile(voPath);
  return decodeWavBufferToStereo(buf);
}

function renderContinuousTrackBuffer(params: {
  source: StereoSamples;
  totalSamples: number;
  track: AudioTrackState;
  loop: boolean;
  endingCadenceFrames: number;
  isMusic?: boolean;
}): StereoSamples {
  const { source, totalSamples, track, loop, endingCadenceFrames, isMusic } = params;
  const L = new Float32Array(totalSamples);
  const R = new Float32Array(totalSamples);

  const trackGain = dbToLinear(track.volumeDb ?? -12);
  if (trackGain <= 0.0001 || source.left.length === 0) {
    return { left: L, right: R, sampleRate: SAMPLE_RATE };
  }

  const rate = Math.max(0.5, Math.min(1.5, track.playbackRate ?? 1)) * (source.sampleRate / SAMPLE_RATE);
  const trimStartSamples = Math.max(0, Math.floor((track.trimStartSec ?? 0) * source.sampleRate));
  const trimEndSamples =
    typeof track.trimEndSec === 'number' && track.trimEndSec > (track.trimStartSec ?? 0) + 0.1
      ? Math.min(source.left.length, Math.floor(track.trimEndSec * source.sampleRate))
      : source.left.length;
  const playableLen = Math.max(1, trimEndSamples - trimStartSamples);

  const offsetSamples = Math.max(0, Math.round(((track.startOffsetFrame ?? 0) / FPS) * SAMPLE_RATE));
  const fadeInSamples = Math.max(1, Math.round(((track.fadeInFrames ?? 12) / FPS) * SAMPLE_RATE));
  const fadeOutSamples = Math.max(1, Math.round(((track.fadeOutFrames ?? 24) / FPS) * SAMPLE_RATE));
  const cadenceSamples = isMusic ? Math.max(fadeOutSamples, Math.round((endingCadenceFrames / FPS) * SAMPLE_RATE)) : fadeOutSamples;

  for (let i = offsetSamples; i < totalSamples; i++) {
    const localIdx = i - offsetSamples;
    const rawPos = localIdx * rate;
    if (!loop && rawPos >= playableLen) break;

    const srcPos = loop ? trimStartSamples + (rawPos % playableLen) : trimStartSamples + rawPos;
    // Crossfade loop boundary cleanly (~40ms) to avoid clicks when music/ambient wraps
    let sL = readSampleLinear(source.left, srcPos);
    let sR = readSampleLinear(source.right, srcPos);

    if (loop && playableLen > SAMPLE_RATE * 0.2) {
      const distFromLoopEnd = playableLen - (rawPos % playableLen);
      const xfadeSamples = Math.floor(SAMPLE_RATE * 0.04);
      if (distFromLoopEnd < xfadeSamples) {
        const blend = 1 - distFromLoopEnd / xfadeSamples;
        const headPos = trimStartSamples + (xfadeSamples - distFromLoopEnd);
        sL = sL * (1 - blend) + readSampleLinear(source.left, headPos) * blend;
        sR = sR * (1 - blend) + readSampleLinear(source.right, headPos) * blend;
      }
    }

    const fIn = localIdx < fadeInSamples ? Math.sin((localIdx / fadeInSamples) * (Math.PI / 2)) : 1;
    const remaining = totalSamples - 1 - i;
    const fOut =
      remaining < cadenceSamples
        ? Math.sin((Math.max(0, remaining) / cadenceSamples) * (Math.PI / 2))
        : 1;

    const g = trackGain * fIn * fOut;
    L[i] = sL * g;
    R[i] = sR * g;
  }

  return { left: L, right: R, sampleRate: SAMPLE_RATE };
}

function renderCueIntoTrack(
  L: Float32Array,
  R: Float32Array,
  source: StereoSamples,
  cue: SoundCueItem,
  trackGain: number
): void {
  const startSample = Math.max(0, Math.round((cue.startFrame / FPS) * SAMPLE_RATE));
  if (startSample >= L.length) return;

  const cueGain = dbToLinear(cue.volumeDb ?? -6) * trackGain;
  if (cueGain <= 0.0001) return;

  const rate = Math.max(0.5, Math.min(1.5, cue.playbackRate ?? 1)) * (source.sampleRate / SAMPLE_RATE);
  const trimStartSamples = Math.max(0, Math.floor((cue.trimStartSec ?? 0) * source.sampleRate));
  const requestedSamples = Math.max(
    Math.round((cue.durationFrames / FPS) * SAMPLE_RATE),
    256
  );
  const maxAvailableSamples = Math.floor((source.left.length - trimStartSamples) / rate);
  const renderLen = Math.min(requestedSamples, Math.max(0, maxAvailableSamples), L.length - startSample);

  const fadeInSamples = Math.max(0, Math.round((cue.fadeInFrames / FPS) * SAMPLE_RATE));
  const fadeOutSamples = Math.max(48, Math.round((cue.fadeOutFrames / FPS) * SAMPLE_RATE));

  for (let i = 0; i < renderLen; i++) {
    const srcPos = trimStartSamples + i * rate;
    const sL = readSampleLinear(source.left, srcPos);
    const sR = readSampleLinear(source.right, srcPos);

    const fIn = fadeInSamples > 0 && i < fadeInSamples ? i / fadeInSamples : 1;
    const rem = renderLen - 1 - i;
    const fOut = rem < fadeOutSamples ? Math.max(0, rem / fadeOutSamples) : 1;

    const g = cueGain * fIn * fOut;
    L[startSample + i] += sL * g;
    R[startSample + i] += sR * g;
  }
}

export interface MixAuditMetrics {
  sampleRate: number;
  channels: number;
  durationSec: number;
  peakLinear: number;
  rmsDb: number;
  activeTracks: SoundTrackType[];
  duckingApplied: boolean;
}

export async function mixAnimatedStoryAudioWav(
  project: AnimatedStoryProject
): Promise<{ wavBuffer: Buffer; metrics: MixAuditMetrics; waveformPeaks: number[] }> {
  await ensureSoundLibraryReady();

  const totalDurationSec = Math.max(2, project.totalDurationSec || 15);
  const totalSamples = Math.ceil(totalDurationSec * SAMPLE_RATE);

  const styleId = project.settings?.animationStyle ?? 'luxury_kinetic_typography';
  const identity = getStyleSoundIdentity(styleId as Parameters<typeof getStyleSoundIdentity>[0]);

  const timeline =
    project.audioTimeline ??
    buildDefaultAudioTimeline(project.beats, identity.styleId, {
      sfxEnabled: project.settings?.sfxEnabled ?? project.sfxEnabled ?? true,
      musicEnabled: project.settings?.musicEnabled ?? true,
      sfxVolume: project.settings?.sfxVolume ?? project.sfxVolume ?? 0.72,
      musicVolume: project.settings?.musicVolume ?? project.musicVolume ?? 0.32,
    });

  const tracks = timeline.tracks;
  const anySolo =
    Boolean(tracks.music.solo) ||
    Boolean(tracks.sfx.solo) ||
    Boolean(tracks.voice.solo) ||
    Boolean(tracks.ambient.solo);

  const isTrackActive = (t: SoundTrackType): boolean => {
    const state = tracks[t];
    if (state.muted) return false;
    if (anySolo) return Boolean(state.solo);
    return true;
  };

  const activeTracks: SoundTrackType[] = [];

  // 1. Render Voice Over first so we can compute sample-accurate Voice Activity Ducking Envelope
  const voiceL = new Float32Array(totalSamples);
  const voiceR = new Float32Array(totalSamples);
  let hasVoiceSignal = false;

  if (isTrackActive('voice') && timeline.voiceOver?.audioUrl) {
    const voSamples = await loadVoiceOverStereo(timeline.voiceOver.audioUrl);
    if (voSamples && voSamples.left.length > 0) {
      const renderedVo = renderContinuousTrackBuffer({
        source: voSamples,
        totalSamples,
        track: tracks.voice,
        loop: false,
        endingCadenceFrames: 6,
      });
      voiceL.set(renderedVo.left);
      voiceR.set(renderedVo.right);
      hasVoiceSignal = true;
      activeTracks.push('voice');
    }
  }

  // Compute smooth ducking envelope from Voice Over energy (fast 35ms attack, smooth 320ms release)
  const voiceEnvelope = new Float32Array(totalSamples);
  let duckingApplied = false;
  if (hasVoiceSignal && timeline.autoDucking !== false) {
    const attackCoeff = Math.exp(-1 / (SAMPLE_RATE * 0.035));
    const releaseCoeff = Math.exp(-1 / (SAMPLE_RATE * 0.32));
    let env = 0;
    for (let i = 0; i < totalSamples; i++) {
      const amp = Math.max(Math.abs(voiceL[i]), Math.abs(voiceR[i]));
      if (amp > env) {
        env = attackCoeff * env + (1 - attackCoeff) * amp;
      } else {
        env = releaseCoeff * env + (1 - releaseCoeff) * amp;
      }
      // Above -34dBFS threshold triggers smooth ducking ramp
      const activeRatio = Math.max(0, Math.min(1, (env - 0.018) / 0.08));
      voiceEnvelope[i] = activeRatio;
      if (activeRatio > 0.05) duckingApplied = true;
    }
  }

  // 2. Render Background Music track (looped, faded, cadence resolved, ducked under Voice)
  const musicL = new Float32Array(totalSamples);
  const musicR = new Float32Array(totalSamples);
  if (isTrackActive('music')) {
    const musicId = tracks.music.assetId || identity.musicAssetId;
    const musicSource = await loadSoundAssetStereoSamples(musicId);
    if (musicSource) {
      const renderedMusic = renderContinuousTrackBuffer({
        source: musicSource,
        totalSamples,
        track: tracks.music,
        loop: true,
        endingCadenceFrames: timeline.endingCadenceFrames ?? 36,
        isMusic: true,
      });
      const duckMin =
        tracks.music.duckUnderVoice !== false ? dbToLinear(tracks.music.duckDb ?? -10) : 1;
      for (let i = 0; i < totalSamples; i++) {
        const duck = 1 - (1 - duckMin) * voiceEnvelope[i];
        musicL[i] = renderedMusic.left[i] * duck;
        musicR[i] = renderedMusic.right[i] * duck;
      }
      activeTracks.push('music');
    }
  }

  // 3. Render Ambient track (ducked slightly under Voice)
  const ambientL = new Float32Array(totalSamples);
  const ambientR = new Float32Array(totalSamples);
  if (isTrackActive('ambient')) {
    const ambientId = tracks.ambient.assetId || identity.ambientAssetId;
    const ambientSource = await loadSoundAssetStereoSamples(ambientId);
    if (ambientSource) {
      const renderedAmb = renderContinuousTrackBuffer({
        source: ambientSource,
        totalSamples,
        track: tracks.ambient,
        loop: true,
        endingCadenceFrames: 24,
      });
      const duckMin =
        tracks.ambient.duckUnderVoice !== false ? dbToLinear(tracks.ambient.duckDb ?? -8) : 1;
      for (let i = 0; i < totalSamples; i++) {
        const duck = 1 - (1 - duckMin) * voiceEnvelope[i];
        ambientL[i] = renderedAmb.left[i] * duck;
        ambientR[i] = renderedAmb.right[i] * duck;
      }
      activeTracks.push('ambient');
    }
  }

  // 4. Render Sound Effects cues with sample-accurate frame placement
  const sfxL = new Float32Array(totalSamples);
  const sfxR = new Float32Array(totalSamples);
  if (isTrackActive('sfx') && Array.isArray(timeline.cues)) {
    const sfxTrackGain = dbToLinear(tracks.sfx.volumeDb ?? 0);
    const cache = new Map<string, StereoSamples | null>();
    const sfxCues = timeline.cues.filter((c) => c.track === 'sfx');

    for (const cue of sfxCues) {
      let src = cache.get(cue.assetId);
      if (src === undefined) {
        src = await loadSoundAssetStereoSamples(cue.assetId);
        cache.set(cue.assetId, src);
      }
      if (src) {
        renderCueIntoTrack(sfxL, sfxR, src, cue, sfxTrackGain);
      }
    }
    if (sfxCues.length > 0) activeTracks.push('sfx');
  }

  // 5. Sum all 4 tracks into Master Stereo Bus & apply transparent Peak Limiting (-1dBTP)
  const masterL = new Float32Array(totalSamples);
  const masterR = new Float32Array(totalSamples);
  let sumSquares = 0;
  let peakLinear = 0;

  for (let i = 0; i < totalSamples; i++) {
    const rawL = musicL[i] + ambientL[i] + voiceL[i] + sfxL[i];
    const rawR = musicR[i] + ambientR[i] + voiceR[i] + sfxR[i];
    // Transparent soft limiter preserving dynamics and staying safely under 0dBFS (-1dBTP ~ 0.891)
    const limL = Math.abs(rawL) > 0.82 ? Math.sign(rawL) * (0.82 + 0.14 * Math.tanh((Math.abs(rawL) - 0.82) / 0.3)) : rawL;
    const limR = Math.abs(rawR) > 0.82 ? Math.sign(rawR) * (0.82 + 0.14 * Math.tanh((Math.abs(rawR) - 0.82) / 0.3)) : rawR;
    masterL[i] = Math.max(-0.96, Math.min(0.96, limL));
    masterR[i] = Math.max(-0.96, Math.min(0.96, limR));

    const p = Math.max(Math.abs(masterL[i]), Math.abs(masterR[i]));
    if (p > peakLinear) peakLinear = p;
    sumSquares += 0.5 * (masterL[i] * masterL[i] + masterR[i] * masterR[i]);
  }

  const rms = Math.sqrt(sumSquares / Math.max(1, totalSamples));
  const rmsDb = rms > 1e-6 ? Number((20 * Math.log10(rms)).toFixed(1)) : -90;
  const wavBuffer = encodeStereoWav(masterL, masterR);
  const waveformPeaks = computeWaveformPeaks(masterL, masterR, 96);

  return {
    wavBuffer,
    metrics: {
      sampleRate: SAMPLE_RATE,
      channels: 2,
      durationSec: totalDurationSec,
      peakLinear: Number(peakLinear.toFixed(4)),
      rmsDb,
      activeTracks,
      duckingApplied,
    },
    waveformPeaks,
  };
}
