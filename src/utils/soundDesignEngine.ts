import type {
  AnimatedBeat,
  AnimatedStoryProject,
  TransitionSfxType,
  VoiceStoryProject,
} from '../types/studio.ts';

export type MotionSoundCue =
  | 'text_reveal'
  | 'text_highlight'
  | 'card_entrance'
  | 'card_landing'
  | 'line_connection'
  | 'chart_tick'
  | 'soft_pop'
  | 'scene_transition'
  | 'final_signature';

export type UiSoundCue =
  | 'ui_click'
  | 'ui_toggle'
  | 'popup_open'
  | 'popup_close'
  | 'success'
  | 'error';

export interface ScheduledAnimationCue {
  id: string;
  timeSec: number;
  cue: MotionSoundCue;
  beatIndex: number;
  gain?: number;
}

function createPinkNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;

  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    const out = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
    b6 = white * 0.115926;
    data[i] = Math.max(-1, Math.min(1, out));
  }
  return buffer;
}

export function createMasterSoundBus(
  ctx: AudioContext,
  destination: AudioNode,
  volume = 0.7
): GainNode {
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-12, ctx.currentTime);
  compressor.knee.setValueAtTime(18, ctx.currentTime);
  compressor.ratio.setValueAtTime(4, ctx.currentTime);
  compressor.attack.setValueAtTime(0.004, ctx.currentTime);
  compressor.release.setValueAtTime(0.14, ctx.currentTime);

  const bus = ctx.createGain();
  const safeVol = Math.max(0, Math.min(1, volume));
  bus.gain.setValueAtTime(safeVol, ctx.currentTime);

  bus.connect(compressor);
  compressor.connect(destination);
  return bus;
}

function jitter(base: number, pct = 0.035): number {
  return base * (1 + (Math.random() * 2 - 1) * pct);
}

export function scheduleMotionSoundCue(
  ctx: AudioContext,
  bus: AudioNode,
  cue: MotionSoundCue,
  whenSec: number,
  gainMultiplier = 1
): void {
  const t = Math.max(ctx.currentTime, whenSec);
  const gScale = Math.max(0, Math.min(1.2, gainMultiplier));
  if (gScale <= 0.005) return;

  if (cue === 'text_reveal' || cue === 'card_entrance') {
    const dur = cue === 'text_reveal' ? 0.24 : 0.28;
    const noise = ctx.createBufferSource();
    noise.buffer = createPinkNoiseBuffer(ctx, dur);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(1.15, t);
    bp.frequency.setValueAtTime(jitter(210), t);
    bp.frequency.exponentialRampToValueAtTime(jitter(880), t + dur * 0.45);
    bp.frequency.exponentialRampToValueAtTime(jitter(290), t + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.26 * gScale, t + dur * 0.36);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(bus);
    noise.start(t);
    noise.stop(t + dur);
    return;
  }

  if (cue === 'scene_transition') {
    const dur = 0.36;
    const noise = ctx.createBufferSource();
    noise.buffer = createPinkNoiseBuffer(ctx, dur);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(1.0, t);
    bp.frequency.setValueAtTime(jitter(140), t);
    bp.frequency.exponentialRampToValueAtTime(jitter(1280), t + dur * 0.48);
    bp.frequency.exponentialRampToValueAtTime(jitter(260), t + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.32 * gScale, t + dur * 0.4);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(bus);
    noise.start(t);
    noise.stop(t + dur);
    return;
  }

  if (cue === 'card_landing') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(jitter(142), t);
    osc.frequency.exponentialRampToValueAtTime(jitter(58), t + 0.075);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.24 * gScale, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(t);
    osc.stop(t + 0.085);
    return;
  }

  if (cue === 'soft_pop') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(jitter(390), t);
    osc.frequency.exponentialRampToValueAtTime(jitter(640), t + 0.045);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.16 * gScale, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(t);
    osc.stop(t + 0.075);
    return;
  }

  if (cue === 'text_highlight') {
    const freqs = [jitter(587.33, 0.02), jitter(880.0, 0.02)];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + idx * 0.035);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + idx * 0.035);
      g.gain.linearRampToValueAtTime((idx === 0 ? 0.13 : 0.085) * gScale, t + idx * 0.035 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + idx * 0.035 + 0.24);

      osc.connect(g);
      g.connect(bus);
      osc.start(t + idx * 0.035);
      osc.stop(t + idx * 0.035 + 0.26);
    });
    return;
  }

  if (cue === 'line_connection') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(jitter(660), t);
    osc.frequency.exponentialRampToValueAtTime(jitter(990), t + 0.085);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.11 * gScale, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(t);
    osc.stop(t + 0.14);
    return;
  }

  if (cue === 'chart_tick') {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(jitter(1320), t);
    osc.frequency.exponentialRampToValueAtTime(840, t + 0.022);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.09 * gScale, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(t);
    osc.stop(t + 0.032);
    return;
  }

  // 'final_signature'
  const chord = [293.66, 440.0, 659.25];
  chord.forEach((freq, idx) => {
    const start = t + idx * 0.055;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.095 * gScale, start + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.56);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(start);
    osc.stop(start + 0.58);
  });
}

export function playUiSoundCue(cue: UiSoundCue, volume = 0.55): void {
  if (typeof window === 'undefined') return;
  try {
    const ctx = new AudioContext();
    const bus = createMasterSoundBus(ctx, ctx.destination, volume);
    const t = ctx.currentTime + 0.005;

    if (cue === 'ui_click' || cue === 'ui_toggle') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(cue === 'ui_toggle' ? jitter(720) : jitter(560), t);
      osc.frequency.exponentialRampToValueAtTime(190, t + 0.024);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
      osc.connect(g);
      g.connect(bus);
      osc.start(t);
      osc.stop(t + 0.032);
    } else if (cue === 'popup_open' || cue === 'popup_close') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(cue === 'popup_open' ? 320 : 480, t);
      osc.frequency.exponentialRampToValueAtTime(cue === 'popup_open' ? 540 : 240, t + 0.09);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(g);
      g.connect(bus);
      osc.start(t);
      osc.stop(t + 0.12);
    } else if (cue === 'success') {
      [523.25, 659.25].forEach((freq, idx) => {
        const start = t + idx * 0.075;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(0.14, start + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.25);
        osc.connect(g);
        g.connect(bus);
        osc.start(start);
        osc.stop(start + 0.27);
      });
    } else if (cue === 'error') {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(310, t);
      osc.frequency.exponentialRampToValueAtTime(210, t + 0.18);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      osc.connect(g);
      g.connect(bus);
      osc.start(t);
      osc.stop(t + 0.22);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 500);
  } catch {
    // Ignore autoplay restrictions
  }
}

function mapSceneOverrideCue(soundEvent: AnimatedBeat['soundEvent']): MotionSoundCue | null {
  switch (soundEvent) {
    case 'none':
      return null;
    case 'whoosh':
      return 'scene_transition';
    case 'chime':
      return 'text_highlight';
    case 'pop':
      return 'soft_pop';
    case 'connection':
      return 'line_connection';
    case 'thock':
      return 'card_landing';
    case 'signature':
      return 'final_signature';
    default:
      return null;
  }
}

function mapBeatToPrimaryCue(
  sfxProfile: TransitionSfxType | undefined,
  beat: AnimatedBeat,
  beatIdx: number,
  totalBeats: number
): MotionSoundCue | null {
  const override = mapSceneOverrideCue(beat.soundEvent);
  if (beat.soundEvent === 'none') return null;
  if (override) return override;

  const mode = sfxProfile ?? 'smart_minimal';
  if (mode === 'none') return null;

  if (beatIdx === totalBeats - 1 && totalBeats > 1) {
    return 'scene_transition';
  }

  if (mode === 'click' || mode === 'tactile_ui') return 'card_landing';
  if (mode === 'whoosh' || mode === 'cinematic_whoosh') {
    return beatIdx === 0 ? 'text_reveal' : 'scene_transition';
  }
  if (mode === 'drop') return 'card_landing';
  if (mode === 'shatter' || mode === 'digital_precision') {
    return beat.diagramNodes.length > 0 ? 'line_connection' : 'text_highlight';
  }

  if (beatIdx === 0) return 'text_reveal';
  if (beat.visualArchetype === 'infographic_bars' || beat.visualArchetype === 'growth_curve') {
    return 'chart_tick';
  }
  if (beat.diagramNodes.length > 0) return 'card_entrance';
  return 'scene_transition';
}

export function computeAnimatedSoundCues(
  project: AnimatedStoryProject
): ScheduledAnimationCue[] {
  const sfxEnabled = project.settings?.sfxEnabled ?? project.sfxEnabled ?? true;
  const sfxType = project.settings?.sfxType ?? project.sfxType ?? 'smart_minimal';
  const syncEnabled = project.settings?.syncSfxWithVisualEvents ?? true;

  if (!sfxEnabled || sfxType === 'none') return [];

  const speedMult =
    project.settings?.animationSpeed === 'fast'
      ? 0.78
      : project.settings?.animationSpeed === 'slow'
      ? 1.2
      : 1;

  const cues: ScheduledAnimationCue[] = [];
  let beatStart = 0;
  const total = project.beats.length;

  project.beats.forEach((beat, idx) => {
    const primary = mapBeatToPrimaryCue(sfxType, beat, idx, total);
    if (primary) {
      cues.push({
        id: `beat-${idx}-enter`,
        timeSec: Number((beatStart + 0.04).toFixed(3)),
        cue: primary,
        beatIndex: idx,
        gain: 1,
      });
    }

    if (syncEnabled && beat.durationSec >= 2.2) {
      if (idx === total - 1) {
        cues.push({
          id: `beat-${idx}-signature`,
          timeSec: Number(
            (beatStart + Math.min(beat.durationSec * 0.55, 0.9 * speedMult)).toFixed(3)
          ),
          cue: 'final_signature',
          beatIndex: idx,
          gain: 0.95,
        });
      } else if (
        beat.visualArchetype === 'connected_network' ||
        beat.visualArchetype === 'ai_collector' ||
        beat.diagramNodes.length > 0
      ) {
        cues.push({
          id: `beat-${idx}-diagram`,
          timeSec: Number(
            (beatStart + Math.min(beat.durationSec * 0.45, 0.85 * speedMult)).toFixed(3)
          ),
          cue: 'line_connection',
          beatIndex: idx,
          gain: 0.9,
        });
      } else if (beat.visualArchetype === 'infographic_bars' || beat.visualArchetype === 'growth_curve') {
        cues.push({
          id: `beat-${idx}-chart`,
          timeSec: Number(
            (beatStart + Math.min(beat.durationSec * 0.42, 0.72 * speedMult)).toFixed(3)
          ),
          cue: 'chart_tick',
          beatIndex: idx,
          gain: 0.9,
        });
      }

      if (beat.emojis && beat.emojis.length > 0 && (project.settings?.emojiUsage ?? 'normal') !== 'off') {
        cues.push({
          id: `beat-${idx}-emoji-pop`,
          timeSec: Number(
            (beatStart + Math.min(beat.durationSec * 0.62, 1.35 * speedMult)).toFixed(3)
          ),
          cue: 'soft_pop',
          beatIndex: idx,
          gain: 0.72,
        });
      } else if (beat.accentMetricLabel && beat.accentMetricLabel.trim().length > 0) {
        cues.push({
          id: `beat-${idx}-highlight`,
          timeSec: Number(
            (beatStart + Math.min(beat.durationSec * 0.58, 1.15 * speedMult)).toFixed(3)
          ),
          cue: 'text_highlight',
          beatIndex: idx,
          gain: 0.85,
        });
      }
    }

    beatStart += beat.durationSec;
  });

  return cues;
}

export function computeVoiceSoundCues(
  project: VoiceStoryProject,
  totalDurationSec: number
): ScheduledAnimationCue[] {
  if (project.sfxEnabled === false || project.sfxType === 'none') return [];

  const cues: ScheduledAnimationCue[] = [];
  const total = project.segments.length;
  const profile = project.sfxType ?? 'smart_minimal';

  project.segments.forEach((seg, idx) => {
    const segStart =
      typeof seg.startSec === 'number'
        ? seg.startSec
        : (idx / Math.max(1, total)) * totalDurationSec;

    if (idx === 0 || segStart >= totalDurationSec - 0.35) return;

    let cue: MotionSoundCue = 'scene_transition';
    if (profile === 'digital_precision' || profile === 'shatter') {
      cue = seg.diagramNodes.length > 0 ? 'line_connection' : 'text_highlight';
    } else if (profile === 'tactile_ui' || profile === 'click' || profile === 'drop') {
      cue = 'card_landing';
    } else if (idx === total - 1) {
      cue = 'final_signature';
    } else if (seg.diagramNodes.length > 0) {
      cue = 'card_entrance';
    }

    cues.push({
      id: `vseg-${idx}-transition`,
      timeSec: Number(segStart.toFixed(3)),
      cue,
      beatIndex: idx,
    });
  });

  return cues;
}

export function createDuckedAmbientPad(
  ctx: AudioContext,
  destination: AudioNode,
  musicVolume: number,
  durationSec: number,
  duckForVoice = false
): () => void {
  const safeVol = Math.max(0, Math.min(0.4, musicVolume));
  if (safeVol <= 0.005) return () => {};

  const duckFactor = duckForVoice ? 0.38 : 0.72;
  const targetGain = safeVol * 0.22 * duckFactor;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(targetGain, ctx.currentTime + 1.0);
  gain.gain.setValueAtTime(
    targetGain,
    Math.max(ctx.currentTime + 1.0, ctx.currentTime + durationSec - 1.0)
  );
  gain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + durationSec);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(440, ctx.currentTime);

  gain.connect(lp);
  lp.connect(destination);

  const freqs = [146.83, 220.0, 293.66];
  const oscs = freqs.map((f, idx) => {
    const osc = ctx.createOscillator();
    osc.type = idx === 0 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(f, ctx.currentTime);
    const g = ctx.createGain();
    g.gain.setValueAtTime(idx === 0 ? 0.35 : 0.2, ctx.currentTime);
    osc.connect(g);
    g.connect(gain);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + durationSec + 0.1);
    return osc;
  });

  return () => {
    oscs.forEach((o) => {
      try {
        o.stop();
      } catch {
        // ignore
      }
    });
  };
}
