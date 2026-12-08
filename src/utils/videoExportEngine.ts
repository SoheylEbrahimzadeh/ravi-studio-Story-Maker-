import type {
  AnimatedStoryProject,
  AudioCutRange,
  VoiceStoryProject,
} from '../types/studio.ts';
import {
  ensureFontsLoaded,
  preloadAllStudioBackdrops,
  renderAnimatedFrameToCanvas,
  renderVoiceFrameToCanvas,
  STORY_H,
  STORY_W,
} from './luxuryCanvasEngine.ts';
import {
  computeAnimatedSoundCues,
  computeVoiceSoundCues,
  createDuckedAmbientPad,
  createMasterSoundBus,
  scheduleMotionSoundCue,
} from './soundDesignEngine.ts';
import { parseJsonSafely } from './safeFetchJson.ts';

function pickSupportedWebmMime(): string {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return 'video/webm';
}

// Encode AudioBuffer to clean 16-bit PCM WAV Blob
function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = 1; // PCM
  const bitDepth = 16;
  const length = buffer.length;
  const blockAlign = numChannels * (bitDepth / 8);
  const byteRate = sampleRate * blockAlign;
  const dataSize = length * blockAlign;
  const headerSize = 44;
  const arrayBuffer = new ArrayBuffer(headerSize + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, format, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export async function buildEditedVoiceBlob(
  originalBlob: Blob,
  trimStartSec: number,
  trimEndSec: number,
  cuts: AudioCutRange[]
): Promise<{ blob: Blob; durationSec: number }> {
  const ctx = new AudioContext();
  try {
    const arrBuf = await originalBlob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrBuf);
    const totalDur = decoded.duration;

    const safeStart = Math.max(0, Math.min(totalDur - 0.5, trimStartSec));
    const safeEnd = Math.max(safeStart + 0.5, Math.min(totalDur, trimEndSec));

    // Normalize and merge overlapping cut ranges within [safeStart, safeEnd]
    const sortedCuts = cuts
      .map((c) => ({
        start: Math.max(safeStart, Math.min(safeEnd, c.startSec)),
        end: Math.max(safeStart, Math.min(safeEnd, c.endSec)),
      }))
      .filter((c) => c.end - c.start > 0.08)
      .sort((a, b) => a.start - b.start);

    const mergedCuts: Array<{ start: number; end: number }> = [];
    for (const c of sortedCuts) {
      const prev = mergedCuts[mergedCuts.length - 1];
      if (!prev || c.start > prev.end) {
        mergedCuts.push({ ...c });
      } else {
        prev.end = Math.max(prev.end, c.end);
      }
    }

    // Compute kept slices
    const keptSlices: Array<{ start: number; end: number }> = [];
    let cursor = safeStart;
    for (const cut of mergedCuts) {
      if (cut.start > cursor + 0.05) {
        keptSlices.push({ start: cursor, end: cut.start });
      }
      cursor = Math.max(cursor, cut.end);
    }
    if (safeEnd > cursor + 0.05) {
      keptSlices.push({ start: cursor, end: safeEnd });
    }

    if (keptSlices.length === 0) {
      keptSlices.push({ start: safeStart, end: safeEnd });
    }

    const sr = decoded.sampleRate;
    const totalSamples = keptSlices.reduce((acc, s) => {
      const s0 = Math.floor(s.start * sr);
      const s1 = Math.min(decoded.length, Math.floor(s.end * sr));
      return acc + Math.max(0, s1 - s0);
    }, 0);

    const outBuffer = ctx.createBuffer(
      decoded.numberOfChannels,
      Math.max(sr * 0.5, totalSamples),
      sr
    );

    const fadeSamples = Math.min(Math.floor(sr * 0.012), 512);

    for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
      const src = decoded.getChannelData(ch);
      const dst = outBuffer.getChannelData(ch);
      let writePos = 0;

      for (const slice of keptSlices) {
        const s0 = Math.floor(slice.start * sr);
        const s1 = Math.min(decoded.length, Math.floor(slice.end * sr));
        const len = Math.max(0, s1 - s0);
        for (let i = 0; i < len; i++) {
          let val = src[s0 + i];
          if (i < fadeSamples) {
            val *= i / fadeSamples;
          } else if (i > len - fadeSamples) {
            val *= (len - i) / fadeSamples;
          }
          if (writePos < dst.length) {
            dst[writePos++] = val;
          }
        }
      }
    }

    const wavBlob = encodeAudioBufferToWav(outBuffer);
    return {
      blob: wavBlob,
      durationSec: Number((outBuffer.length / sr).toFixed(2)),
    };
  } finally {
    await ctx.close();
  }
}

export async function exportAnimatedStoryMp4ViaRemotion(
  project: AnimatedStoryProject,
  onProgress: (pct: number, stageLabel: string) => void
): Promise<Blob> {
  onProgress(2, 'ارسال پروژه به موتور موشن گرافیک برای رندر ۱۰۸۰×۱۹۲۰...');

  const startRes = await fetch('/api/studio/export-animated-mp4', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project }),
  });
  const startData = await parseJsonSafely<{
    jobId?: string;
    progressPct?: number;
    stageLabel?: string;
    error?: string;
  }>(startRes, 'خطا در شروع رندر MP4');
  if (!startRes.ok || !startData.jobId) {
    throw new Error(startData.error || 'خطا در شروع رندر MP4');
  }

  const jobId = startData.jobId;
  onProgress(startData.progressPct ?? 4, startData.stageLabel ?? 'در حال آماده‌سازی رندر...');

  const startedAt = Date.now();
  while (Date.now() - startedAt < 240_000) {
    await new Promise((r) => setTimeout(r, 750));
    const statusRes = await fetch(`/api/studio/export-animated-mp4/${encodeURIComponent(jobId)}`);
    const statusData = await parseJsonSafely<{
      status?: string;
      progressPct?: number;
      stageLabel?: string;
      error?: string;
    }>(statusRes, 'خطا در دریافت وضعیت رندر');

    if (!statusRes.ok) {
      throw new Error(statusData.error || 'خطا در دریافت وضعیت رندر');
    }

    onProgress(
      statusData.progressPct ?? 50,
      statusData.stageLabel ?? 'در حال رندر فریم‌های ۱۰۸۰×۱۹۲۰...'
    );

    if (statusData.status === 'done') {
      const dlRes = await fetch(
        `/api/studio/export-animated-mp4/${encodeURIComponent(jobId)}/download`
      );
      if (!dlRes.ok) {
        throw new Error('خطا در دانلود فایل نهایی MP4');
      }
      onProgress(100, 'فایل MP4 آماده دانلود است');
      return await dlRes.blob();
    }

    if (statusData.status === 'error') {
      throw new Error(statusData.error || 'خطا در رندر ویدیوی MP4');
    }
  }

  throw new Error('زمان رندر ویدیو بیش از حد طولانی شد.');
}

export async function exportAnimatedStoryMp4(
  project: AnimatedStoryProject,
  onProgress: (pct: number, stageLabel: string) => void
): Promise<Blob> {
  return exportAnimatedStoryMp4ViaRemotion(project, onProgress);
}

export async function exportVoiceStoryMp4(
  project: VoiceStoryProject,
  voiceBlob: Blob,
  onProgress: (pct: number, stageLabel: string) => void
): Promise<Blob> {
  await Promise.all([ensureFontsLoaded(), preloadAllStudioBackdrops()]);

  const canvas = document.createElement('canvas');
  canvas.width = STORY_W;
  canvas.height = STORY_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('مرورگر امکان ایجاد بوم رندر ویدیو را ندارد.');

  const audioCtx = new AudioContext();
  const arrayBuf = await voiceBlob.arrayBuffer();
  const decodedVoice = await audioCtx.decodeAudioData(arrayBuf);
  const totalDuration = Math.max(1.5, decodedVoice.duration);

  const audioDest = audioCtx.createMediaStreamDestination();

  // Voice source -> destination + analyser for visual pulse (primary foreground audio)
  const voiceSource = audioCtx.createBufferSource();
  voiceSource.buffer = decodedVoice;
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 128;
  const dataArray = new Uint8Array(analyser.frequencyBinCount);

  voiceSource.connect(analyser);
  analyser.connect(audioDest);

  // Duck SFX and optional background music beneath user voice-over so speaker remains clear
  const sfxVol = typeof project.sfxVolume === 'number' ? project.sfxVolume : 0.6;
  const musicVol = typeof project.musicVolume === 'number' ? project.musicVolume : 0;
  const sfxBus = createMasterSoundBus(audioCtx, audioDest, sfxVol);
  const stopMusic = createDuckedAmbientPad(
    audioCtx,
    audioDest,
    musicVol,
    totalDuration,
    true
  );

  const cues = computeVoiceSoundCues(project, totalDuration);
  const baseTime = audioCtx.currentTime;
  for (const c of cues) {
    scheduleMotionSoundCue(audioCtx, sfxBus, c.cue, baseTime + c.timeSec, 0.45);
  }

  const stream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...stream.getVideoTracks(),
    ...audioDest.stream.getAudioTracks(),
  ]);

  const mimeType = pickSupportedWebmMime();
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 6_500_000,
  });

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  onProgress(5, 'در حال میکس صدای شما، افکت‌های ظریف و زیرنویس...');

  const webmBlob = await new Promise<Blob>((resolve, reject) => {
    recorder.onerror = () => reject(new Error('خطا در ضبط ویدیو.'));
    recorder.onstop = () => {
      stopMusic();
      try {
        voiceSource.stop();
      } catch {
        // ignore
      }
      void audioCtx.close();
      resolve(new Blob(chunks, { type: mimeType }));
    };

    recorder.start(250);
    voiceSource.start(audioCtx.currentTime);
    const startTs = performance.now();

    const step = () => {
      const elapsedSec = (performance.now() - startTs) / 1000;
      analyser.getByteFrequencyData(dataArray);
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
      const level = Math.min(1, sum / (dataArray.length * 140));

      if (elapsedSec >= totalDuration) {
        renderVoiceFrameToCanvas(ctx, project, totalDuration, totalDuration, 0.1);
        onProgress(72, 'در حال تبدیل نهایی به MP4...');
        recorder.stop();
        return;
      }

      renderVoiceFrameToCanvas(ctx, project, elapsedSec, totalDuration, level);
      const pct = 5 + Math.round((elapsedSec / totalDuration) * 65);
      onProgress(pct, 'در حال رندر ویدیو با صدای شما...');
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  onProgress(80, 'در حال تبدیل با FFmpeg به MP4 استاندارد...');
  const res = await fetch('/api/export-mp4', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: webmBlob,
  });

  if (!res.ok) {
    const errData = await parseJsonSafely<{ error?: string }>(
      res,
      'خطا در تبدیل ویدیو به MP4'
    );
    throw new Error(errData.error || 'خطا در تبدیل ویدیو به MP4');
  }

  onProgress(100, 'ویدیوی MP4 با صدای شما آماده است');
  return await res.blob();
}
