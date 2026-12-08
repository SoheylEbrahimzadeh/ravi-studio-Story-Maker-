import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { createReadStream, createWriteStream } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { Request, Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  CameraMovementType,
  CredibilityBadge,
  SceneEmojiElement,
  SceneSoundEvent,
  SceneVisualPosition,
  SemanticIconId,
  SmartVideoAudioSettings,
  SmartVideoMetadata,
  SmartVideoProject,
  SmartVideoScene,
  SmartVideoVisualMode,
  SmartVideoWordTiming,
  SpeechIssueCandidate,
  SpeechIssueType,
  SubtitleWordImportance,
  VisualStoryArchetype,
} from '../types/studio.ts';
import { synthesizeSmartVideoSfxWav } from '../utils/motionAudioRenderer.ts';
import { normalizeAndRepairPersianText } from '../utils/persianTypography.ts';
import {
  computeSmartVideoTimelineSlots,
  DEFAULT_SMART_AUDIO_SETTINGS,
  DEFAULT_SUBTITLE_SETTINGS,
  normalizeSmartVideoProject,
  reconcileSceneWordTimings,
} from '../utils/smartVideoPresets.ts';
import { assertInsideDir, DATA_DIR } from './contentBank.ts';

const execFileAsync = promisify(execFile);

export const SMART_VIDEO_ROOT = path.resolve(DATA_DIR, 'smart-video');
const UPLOADS_DIR = path.resolve(SMART_VIDEO_ROOT, 'uploads');
const THUMBS_DIR = path.resolve(SMART_VIDEO_ROOT, 'thumbs');
const AUDIO_DIR = path.resolve(SMART_VIDEO_ROOT, 'audio');
const EXPORTS_DIR = path.resolve(SMART_VIDEO_ROOT, 'exports');

const ALLOWED_VIDEO_EXTS = new Set(['.mp4', '.mov', '.webm', '.mkv', '.m4v']);

async function pruneOldSmartVideoScratchFiles(): Promise<void> {
  const now = Date.now();
  const cleanDirOlderThan = async (dir: string, maxAgeMs: number, filterFn?: (name: string) => boolean) => {
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      await Promise.all(
        entries.map(async (ent) => {
          if (!ent.isFile()) return;
          if (filterFn && !filterFn(ent.name)) return;
          const full = path.join(dir, ent.name);
          const st = await fs.stat(full).catch(() => null);
          if (st && now - st.mtimeMs > maxAgeMs) {
            await fs.unlink(full).catch(() => {});
          }
        })
      );
    } catch {
      // ignore non-fatal cleanup errors
    }
  };

  await Promise.all([
    cleanDirOlderThan(UPLOADS_DIR, 2 * 60 * 60 * 1000, (n) => n.includes('.raw')),
    cleanDirOlderThan(EXPORTS_DIR, 2 * 60 * 60 * 1000),
    cleanDirOlderThan(AUDIO_DIR, 24 * 60 * 60 * 1000),
    cleanDirOlderThan(THUMBS_DIR, 48 * 60 * 60 * 1000),
  ]);
}

async function assertAvailableDiskSpace(incomingBytes = 0): Promise<void> {
  try {
    const stat = await fs.statfs(SMART_VIDEO_ROOT);
    const freeBytes = Number(stat.bavail) * Number(stat.bsize);
    const minNeeded = Math.max(150 * 1024 * 1024, Math.round(incomingBytes * 1.15));
    if (Number.isFinite(freeBytes) && freeBytes < minNeeded) {
      throw new Error('فضای آزاد دیسک سرور برای پردازش این فایل کافی نیست.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('فضای آزاد دیسک')) {
      throw err;
    }
  }
}

export interface SmartVideoExportJobState {
  id: string;
  status: 'queued' | 'audio' | 'bundling' | 'rendering' | 'encoding' | 'done' | 'error';
  progressPct: number;
  stageLabel: string;
  outputPath?: string;
  audioKey?: string;
  error?: string;
  createdAt: number;
}

export interface SmartUploadJobState {
  id: string;
  rawPath: string;
  cleanName: string;
  ext: string;
  receivedBytes: number;
  status: 'uploading' | 'processing' | 'done' | 'error';
  progressPct: number;
  stageLabel: string;
  video?: SmartVideoMetadata;
  error?: string;
  createdAt: number;
}

export interface SmartAnalyzeJobResult {
  title: string;
  topicAngle: string;
  credibilityLabel: CredibilityBadge;
  fullTranscript: string;
  transcriptWords: SmartVideoWordTiming[];
  speechIssues: SpeechIssueCandidate[];
  scenes: SmartVideoScene[];
}

export interface SmartAnalyzeJobState {
  id: string;
  status: 'analyzing' | 'done' | 'error';
  progressPct: number;
  stageLabel: string;
  result?: SmartAnalyzeJobResult;
  error?: string;
  createdAt: number;
}

const smartExportJobs = new Map<string, SmartVideoExportJobState>();
const smartUploadJobs = new Map<string, SmartUploadJobState>();
const smartAnalyzeJobs = new Map<string, SmartAnalyzeJobState>();

function assertSafeId(raw: string, label = 'ID'): string {
  const clean = String(raw || '').trim();
  if (!/^[a-zA-Z0-9_-]{3,90}$/.test(clean)) {
    throw new Error(`Invalid ${label}`);
  }
  return clean;
}

export async function ensureSmartVideoDirs(): Promise<void> {
  await Promise.all([
    fs.mkdir(UPLOADS_DIR, { recursive: true }),
    fs.mkdir(THUMBS_DIR, { recursive: true }),
    fs.mkdir(AUDIO_DIR, { recursive: true }),
    fs.mkdir(EXPORTS_DIR, { recursive: true }),
  ]);
}

export function getVideoMediaPath(videoId: string): string {
  const safeId = assertSafeId(videoId, 'videoId');
  const p = path.resolve(UPLOADS_DIR, `${safeId}.mp4`);
  assertInsideDir(UPLOADS_DIR, p);
  return p;
}

export function getVideoMasterAudioWavPath(videoId: string): string {
  const safeId = assertSafeId(videoId, 'videoId');
  const p = path.resolve(UPLOADS_DIR, `${safeId}.master.wav`);
  assertInsideDir(UPLOADS_DIR, p);
  return p;
}

export function getVideoSpeechMp3Path(videoId: string): string {
  const safeId = assertSafeId(videoId, 'videoId');
  const p = path.resolve(UPLOADS_DIR, `${safeId}.speech.mp3`);
  assertInsideDir(UPLOADS_DIR, p);
  return p;
}

export function getEditedAudioPath(audioKey: string): string {
  const safeKey = assertSafeId(audioKey, 'audioKey');
  const p = path.resolve(AUDIO_DIR, `${safeKey}.wav`);
  assertInsideDir(AUDIO_DIR, p);
  return p;
}

interface FfprobeStream {
  codec_type?: string;
  codec_name?: string;
  width?: number;
  height?: number;
  r_frame_rate?: string;
  avg_frame_rate?: string;
  duration?: string;
}

interface FfprobeOutput {
  streams?: FfprobeStream[];
  format?: {
    duration?: string;
    size?: string;
  };
}

function parseFps(rateStr?: string): number {
  if (!rateStr || !rateStr.includes('/')) return 30;
  const [nStr, dStr] = rateStr.split('/');
  const n = Number(nStr);
  const d = Number(dStr);
  if (!Number.isFinite(n) || !Number.isFinite(d) || d <= 0) return 30;
  const val = n / d;
  return val >= 10 && val <= 120 ? Math.round(val) : 30;
}

export async function probeMediaFile(filePath: string): Promise<{
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  videoCodec: string;
}> {
  const { stdout } = await execFileAsync(
    'ffprobe',
    ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', filePath],
    { shell: false, timeout: 30000 }
  );
  const parsed = JSON.parse(stdout) as FfprobeOutput;
  const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
  const videoStream = streams.find((s) => s.codec_type === 'video');
  const audioStream = streams.find((s) => s.codec_type === 'audio');

  if (!videoStream || !videoStream.width || !videoStream.height) {
    throw new Error('فایل بارگذاری‌شده جریان ویدیویی معتبری ندارد.');
  }

  const rawDur = Number(parsed.format?.duration || videoStream.duration || 0);
  const durationSec = Number.isFinite(rawDur) && rawDur > 0.3 ? Number(rawDur.toFixed(3)) : 0;
  if (durationSec <= 0.3) {
    throw new Error('مدت زمان ویدیو بسیار کوتاه یا نامعتبر است.');
  }

  return {
    durationSec,
    width: Number(videoStream.width),
    height: Number(videoStream.height),
    fps: parseFps(videoStream.avg_frame_rate || videoStream.r_frame_rate),
    hasAudio: Boolean(audioStream),
    videoCodec: String(videoStream.codec_name || ''),
  };
}

async function normalizeUploadedRawVideoToMetadata(params: {
  videoId: string;
  rawUploadPath: string;
  cleanName: string;
  onProgress?: (pct: number, stageLabel: string) => void;
}): Promise<SmartVideoMetadata> {
  const { videoId, rawUploadPath, cleanName, onProgress } = params;
  const normalizedMp4Path = getVideoMediaPath(videoId);
  const masterWavPath = getVideoMasterAudioWavPath(videoId);
  const speechMp3Path = getVideoSpeechMp3Path(videoId);

  try {
    onProgress?.(88, 'بررسی مشخصات فایل ویدیو...');
    const probe = await probeMediaFile(rawUploadPath);

    onProgress?.(91, 'نرمال‌سازی فریم‌ریت و آماده‌سازی برای پیش‌نمایش روان...');
    const scaleFilter =
      probe.width > 1080
        ? 'scale=1080:-2:flags=lanczos,fps=30,format=yuv420p'
        : 'scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=30,format=yuv420p';

    const ffmpegNormArgs = [
      '-y',
      '-i',
      rawUploadPath,
      '-vf',
      scaleFilter,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '20',
      '-g',
      '30',
      '-keyint_min',
      '15',
      '-pix_fmt',
      'yuv420p',
    ];

    if (probe.hasAudio) {
      ffmpegNormArgs.push('-c:a', 'aac', '-b:a', '160k', '-ar', '44100');
    } else {
      ffmpegNormArgs.push('-an');
    }

    ffmpegNormArgs.push('-movflags', '+faststart', normalizedMp4Path);

    await execFileAsync('ffmpeg', ffmpegNormArgs, {
      shell: false,
      timeout: 300_000,
    });

    const normProbe = await probeMediaFile(normalizedMp4Path);
    onProgress?.(96, 'استخراج صدای اصلی با کیفیت استودیو...');

    // Extract 44.1kHz stereo WAV for crisp audio mastering + 16kHz mono MP3 for fast Gemini speech analysis
    if (normProbe.hasAudio) {
      await execFileAsync(
        'ffmpeg',
        ['-y', '-i', normalizedMp4Path, '-vn', '-ac', '2', '-ar', '44100', '-c:a', 'pcm_s16le', masterWavPath],
        { shell: false, timeout: 120_000 }
      );
      await execFileAsync(
        'ffmpeg',
        ['-y', '-i', masterWavPath, '-vn', '-ac', '1', '-ar', '16000', '-b:a', '64k', speechMp3Path],
        { shell: false, timeout: 120_000 }
      );
    } else {
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-f',
          'lavfi',
          '-i',
          'anullsrc=channel_layout=stereo:sample_rate=44100',
          '-t',
          String(normProbe.durationSec),
          '-c:a',
          'pcm_s16le',
          masterWavPath,
        ],
        { shell: false, timeout: 60_000 }
      );
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-f',
          'lavfi',
          '-i',
          'anullsrc=channel_layout=mono:sample_rate=16000',
          '-t',
          String(normProbe.durationSec),
          '-b:a',
          '48k',
          speechMp3Path,
        ],
        { shell: false, timeout: 60_000 }
      );
    }

    const stat = await fs.stat(normalizedMp4Path);

    return {
      videoId,
      originalFilename: cleanName,
      mediaUrl: `/api/smart-video/media/${videoId}`,
      durationSec: normProbe.durationSec,
      width: normProbe.width,
      height: normProbe.height,
      fps: normProbe.fps,
      hasAudio: normProbe.hasAudio,
      fileSizeBytes: stat.size,
    };
  } finally {
    await fs.unlink(rawUploadPath).catch(() => {});
  }
}

export async function initChunkedVideoUpload(
  filename: string,
  sizeBytes?: number
): Promise<{ uploadId: string; maxChunkBytes: number }> {
  await ensureSmartVideoDirs();
  await pruneOldSmartVideoScratchFiles();
  await assertAvailableDiskSpace(typeof sizeBytes === 'number' ? sizeBytes : 0);

  // Cleanup stale upload jobs older than 30 minutes
  const cutoff = Date.now() - 30 * 60 * 1000;
  for (const [oldId, oldJob] of smartUploadJobs.entries()) {
    if (oldJob.createdAt < cutoff && oldJob.status !== 'processing') {
      void fs.unlink(oldJob.rawPath).catch(() => {});
      smartUploadJobs.delete(oldId);
    }
  }

  const cleanName = path.basename(String(filename || 'recorded-video.mp4')).slice(0, 120) || 'recorded-video.mp4';
  const extRaw = path.extname(cleanName).toLowerCase();
  const ext = ALLOWED_VIDEO_EXTS.has(extRaw) ? extRaw : '.mp4';

  const uploadId = `sv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const rawPath = path.resolve(UPLOADS_DIR, `${uploadId}.raw${ext}`);
  assertInsideDir(UPLOADS_DIR, rawPath);

  await fs.writeFile(rawPath, Buffer.alloc(0));

  smartUploadJobs.set(uploadId, {
    id: uploadId,
    rawPath,
    cleanName,
    ext,
    receivedBytes: 0,
    status: 'uploading',
    progressPct: 1,
    stageLabel: 'در حال دریافت تکه‌های ویدیو...',
    createdAt: Date.now(),
  });

  return {
    uploadId,
    // Keep chunks at 12MB (safely below Cloud Run 32MB request ceiling while minimizing proxy calls)
    maxChunkBytes: 12 * 1024 * 1024,
  };
}

export async function appendChunkToVideoUpload(
  uploadId: string,
  req: Request
): Promise<{ receivedBytes: number }> {
  const safeId = assertSafeId(uploadId, 'uploadId');
  const job = smartUploadJobs.get(safeId);
  if (!job) {
    throw new Error('شناسه بارگذاری یافت نشد یا منقضی شده است.');
  }
  if (job.status !== 'uploading') {
    throw new Error('این بارگذاری در حال حاضر قابل ادامه نیست.');
  }
  assertInsideDir(UPLOADS_DIR, job.rawPath);

  await new Promise<void>((resolve, reject) => {
    const outStream = createWriteStream(job.rawPath, { flags: 'a' });
    let aborted = false;

    req.on('data', (chunk: Buffer) => {
      if (aborted) return;
      job.receivedBytes += chunk.length;
    });

    req.on('error', (err) => {
      if (!aborted) {
        aborted = true;
        outStream.destroy();
        reject(err);
      }
    });

    outStream.on('error', (err) => {
      if (!aborted) {
        aborted = true;
        reject(err);
      }
    });

    outStream.on('finish', () => {
      if (!aborted) resolve();
    });

    req.pipe(outStream);
  });

  return { receivedBytes: job.receivedBytes };
}

export async function finishChunkedVideoUpload(
  uploadId: string
): Promise<{ jobId: string; status: string; progressPct: number; stageLabel: string }> {
  const safeId = assertSafeId(uploadId, 'uploadId');
  const job = smartUploadJobs.get(safeId);
  if (!job) {
    throw new Error('شناسه بارگذاری یافت نشد یا منقضی شده است.');
  }
  if (job.receivedBytes < 1024) {
    await fs.unlink(job.rawPath).catch(() => {});
    smartUploadJobs.delete(safeId);
    throw new Error('فایل ویدیویی خالی یا ناقص دریافت شد.');
  }
  if (job.status === 'processing' || job.status === 'done') {
    return {
      jobId: job.id,
      status: job.status,
      progressPct: job.progressPct,
      stageLabel: job.stageLabel,
    };
  }

  job.status = 'processing';
  job.progressPct = 86;
  job.stageLabel = 'نرمال‌سازی ویدیو و استخراج صدای اصلی...';

  void (async () => {
    try {
      const video = await normalizeUploadedRawVideoToMetadata({
        videoId: job.id,
        rawUploadPath: job.rawPath,
        cleanName: job.cleanName,
        onProgress: (pct, label) => {
          job.progressPct = Math.max(job.progressPct, pct);
          job.stageLabel = label;
        },
      });
      job.video = video;
      job.status = 'done';
      job.progressPct = 100;
      job.stageLabel = 'ویدیو آماده تحلیل است';
    } catch (err) {
      job.status = 'error';
      job.error =
        err instanceof Error ? err.message : 'خطا در نرمال‌سازی یا خواندن فایل ویدیویی.';
    }
  })();

  return {
    jobId: job.id,
    status: job.status,
    progressPct: job.progressPct,
    stageLabel: job.stageLabel,
  };
}

export function getChunkedVideoUploadStatus(uploadId: string): SmartUploadJobState | undefined {
  try {
    const safeId = assertSafeId(uploadId, 'uploadId');
    return smartUploadJobs.get(safeId);
  } catch {
    return undefined;
  }
}

export async function waitForChunkedVideoUploadUpdate(
  uploadId: string,
  lastPct: number | undefined,
  maxWaitMs = 0
): Promise<SmartUploadJobState | undefined> {
  const job = getChunkedVideoUploadStatus(uploadId);
  if (!job) return undefined;
  const clampedWait = Math.max(0, Math.min(15000, maxWaitMs));
  if (clampedWait <= 0 || job.status === 'done' || job.status === 'error') {
    return job;
  }

  const deadline = Date.now() + clampedWait;
  while (Date.now() < deadline) {
    const latest = getChunkedVideoUploadStatus(uploadId);
    if (!latest) return undefined;
    if (latest.status === 'done' || latest.status === 'error') return latest;
    if (typeof lastPct === 'number' && latest.progressPct > lastPct) return latest;
    await new Promise((r) => setTimeout(r, 250));
  }
  return getChunkedVideoUploadStatus(uploadId);
}

/**
 * Streams uploaded video request directly to disk (no large in-RAM base64 buffers),
 * validates container via ffprobe, normalizes to seekable CFR 30fps H.264 MP4,
 * and extracts both 44.1kHz master WAV and compact 16kHz mono speech MP3.
 */
export async function handleRawVideoUpload(req: Request): Promise<SmartVideoMetadata> {
  await ensureSmartVideoDirs();

  const rawNameHeader = String(req.headers['x-file-name'] || 'recorded-video.mp4');
  const decodedName = (() => {
    try {
      return decodeURIComponent(rawNameHeader);
    } catch {
      return rawNameHeader;
    }
  })();
  const cleanName = path.basename(decodedName).slice(0, 120) || 'recorded-video.mp4';
  const extRaw = path.extname(cleanName).toLowerCase();
  const ext = ALLOWED_VIDEO_EXTS.has(extRaw) ? extRaw : '.mp4';

  const videoId = `sv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const rawUploadPath = path.resolve(UPLOADS_DIR, `${videoId}.raw${ext}`);
  assertInsideDir(UPLOADS_DIR, rawUploadPath);

  let receivedBytes = 0;
  await new Promise<void>((resolve, reject) => {
    const outStream = createWriteStream(rawUploadPath);
    let aborted = false;

    req.on('data', (chunk: Buffer) => {
      if (aborted) return;
      receivedBytes += chunk.length;
    });

    req.on('error', (err) => {
      if (!aborted) {
        aborted = true;
        outStream.destroy();
        reject(err);
      }
    });

    outStream.on('error', (err) => {
      if (!aborted) {
        aborted = true;
        reject(err);
      }
    });

    outStream.on('finish', () => {
      if (!aborted) resolve();
    });

    req.pipe(outStream);
  });

  if (receivedBytes < 1024) {
    await fs.unlink(rawUploadPath).catch(() => {});
    throw new Error('فایل ویدیویی خالی یا ناقص دریافت شد.');
  }

  return normalizeUploadedRawVideoToMetadata({
    videoId,
    rawUploadPath,
    cleanName,
  });
}

export async function serveFileWithHttpRange(
  req: Request,
  res: Response,
  filePath: string,
  contentType: string
): Promise<void> {
  const stat = await fs.stat(filePath);
  const total = stat.size;
  const range = req.headers.range;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'public, max-age=3600');

  if (req.method === 'HEAD') {
    res.setHeader('Content-Length', total);
    res.status(200).end();
    return;
  }

  if (!range) {
    res.setHeader('Content-Length', total);
    const stream = createReadStream(filePath);
    res.on('close', () => stream.destroy());
    stream.pipe(res);
    return;
  }

  const match = /bytes=(\d*)-(\d*)/.exec(range);
  if (!match) {
    res.status(416).end();
    return;
  }

  const start = match[1] ? Math.min(total - 1, Number(match[1])) : 0;
  const end = match[2] ? Math.min(total - 1, Number(match[2])) : total - 1;
  if (start > end || start < 0) {
    res.status(416).end();
    return;
  }

  const chunkSize = end - start + 1;
  res.status(206);
  res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
  res.setHeader('Content-Length', chunkSize);
  const stream = createReadStream(filePath, { start, end });
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}

export async function getOrExtractThumbnail(videoId: string, rawSec: number): Promise<string> {
  await ensureSmartVideoDirs();
  const safeId = assertSafeId(videoId, 'videoId');
  const mediaPath = getVideoMediaPath(safeId);
  await fs.access(mediaPath);

  const quantized = Math.max(0, Math.round(rawSec * 4) / 4);
  const thumbFile = path.resolve(THUMBS_DIR, `${safeId}_t${Math.round(quantized * 100)}.jpg`);
  assertInsideDir(THUMBS_DIR, thumbFile);

  try {
    await fs.access(thumbFile);
    return thumbFile;
  } catch {
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-ss',
        String(quantized),
        '-i',
        mediaPath,
        '-frames:v',
        '1',
        '-vf',
        'scale=360:-2',
        '-q:v',
        '4',
        thumbFile,
      ],
      { shell: false, timeout: 25000 }
    );
    return thumbFile;
  }
}

function getPreferredVisualArchetype(raw: string, index: number): VisualStoryArchetype {
  const allowed: VisualStoryArchetype[] = [
    'chaos_requests',
    'ai_collector',
    'connected_network',
    'workflow_automation',
    'infographic_bars',
    'growth_curve',
    'isometric_stack',
    'split_contrast',
    'spotlight_statement',
  ];
  if (allowed.includes(raw as VisualStoryArchetype)) {
    return raw as VisualStoryArchetype;
  }
  return allowed[index % allowed.length];
}

function getPreferredVisualMode(
  raw: string,
  index: number,
  total: number
): SmartVideoVisualMode {
  const allowed: SmartVideoVisualMode[] = [
    'user_full',
    'pip_corner',
    'split_focus',
    'motion_full',
    'user_with_overlay',
  ];
  if (allowed.includes(raw as SmartVideoVisualMode)) {
    // Keep opening & closing scenes speaker-prominent, and keep motion_full rare (~20%)
    if ((index === 0 || index === total - 1) && raw === 'motion_full') {
      return 'user_with_overlay';
    }
    return raw as SmartVideoVisualMode;
  }
  if (index === 0) return 'user_full';
  if (index === total - 1) return 'user_with_overlay';
  return index % 5 === 1
    ? 'user_with_overlay'
    : index % 5 === 2
    ? 'pip_corner'
    : index % 5 === 3
    ? 'split_focus'
    : index % 5 === 4
    ? 'user_with_overlay'
    : 'motion_full';
}

function getPreferredIconId(raw: string): SemanticIconId {
  const allowed: SemanticIconId[] = [
    'ai_agent',
    'automation',
    'integration',
    'analytics',
    'intelligence',
    'growth',
    'workflow',
    'idea',
    'business',
    'speed',
    'pos',
    'cloud',
    'shield',
    'layers',
  ];
  return allowed.includes(raw as SemanticIconId) ? (raw as SemanticIconId) : 'ai_agent';
}

interface AudioSilenceRange {
  startSec: number;
  endSec: number;
  durationSec: number;
}

// Only cut pure non-word hesitation sounds — never cut real Persian conversational words
const PERSIAN_FILLER_WORDS = new Set([
  'ام',
  'امم',
  'اممم',
  'ا',
  'اا',
  'ااا',
  'آآ',
  'آآآ',
  'اه',
  'اوه',
]);

function normalizeWordForCompare(word: string): string {
  return String(word || '')
    .replace(/[\u200c\u200f\u200e،؛.؟!«»()\[\]{}:"'\-…\s]/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[ًٌٍَُِّْٰ]/g, '')
    .trim()
    .toLowerCase();
}

function wordsMostlyEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a))) {
    return true;
  }
  return false;
}

export async function detectSilencesFFmpeg(
  masterWavPath: string
): Promise<AudioSilenceRange[]> {
  try {
    const { stderr } = await execFileAsync(
      'ffmpeg',
      [
        '-hide_banner',
        '-nostats',
        '-i',
        masterWavPath,
        '-af',
        // Only detect genuine dead air (>= 850ms under -36dB), preserving natural breathing
        'silencedetect=noise=-36dB:d=0.85',
        '-f',
        'null',
        '-',
      ],
      { shell: false, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 }
    );

    const ranges: AudioSilenceRange[] = [];
    let pendingStart: number | null = null;
    for (const line of String(stderr || '').split('\n')) {
      const startMatch = /silence_start:\s*([0-9.]+)/.exec(line);
      if (startMatch) {
        pendingStart = Number(startMatch[1]);
        continue;
      }
      const endMatch = /silence_end:\s*([0-9.]+)\s*\|\s*silence_duration:\s*([0-9.]+)/.exec(line);
      if (endMatch) {
        const endSec = Number(endMatch[1]);
        const durationSec = Number(endMatch[2]);
        const startSec =
          pendingStart !== null ? pendingStart : Math.max(0, endSec - durationSec);
        if (Number.isFinite(startSec) && Number.isFinite(endSec) && endSec > startSec) {
          ranges.push({ startSec, endSec, durationSec });
        }
        pendingStart = null;
      }
    }
    return ranges;
  } catch {
    return [];
  }
}

function findRepeatedClauseCut(words: SmartVideoScene['words']): {
  cutFromWordIdx: number;
  restartWordIdx: number;
} | null {
  const L = words.length;
  if (L < 4) return null;
  const norms = words.map((w) => normalizeWordForCompare(w.text));

  const maxK = Math.min(10, Math.floor(L / 2));
  for (let k = maxK; k >= 2; k--) {
    for (let i = 0; i <= L - 2 * k; i++) {
      // Search restart point j shortly after i + k (either immediate j=i+k or with <= 3 stray false-start words)
      const maxJ = Math.min(L - k, i + k + 3);
      for (let j = i + k; j <= maxJ; j++) {
        let matches = 0;
        let charSum = 0;
        for (let m = 0; m < k; m++) {
          charSum += norms[j + m].length;
          if (wordsMostlyEqual(norms[i + m], norms[j + m])) {
            matches++;
          }
        }
        const firstMatches = wordsMostlyEqual(norms[i], norms[j]);
        const pauseBeforeRestart = words[j].startSec - words[j - 1].endSec;

        if (k >= 3) {
          if (firstMatches && matches >= Math.ceil(k * 0.8)) {
            return { cutFromWordIdx: i, restartWordIdx: j };
          }
        } else {
          // k === 2: exact 2-word restart
          if (
            matches === 2 &&
            norms[i].length > 0 &&
            norms[i + 1].length > 0 &&
            (i === 0 || pauseBeforeRestart >= 0.2 || charSum >= 7)
          ) {
            return { cutFromWordIdx: i, restartWordIdx: j };
          }
        }
      }
    }
  }
  return null;
}

function splitSceneWithWordSlice(
  base: SmartVideoScene,
  idSuffix: string,
  startSec: number,
  endSec: number,
  wordSlice: SmartVideoScene['words'],
  excluded: boolean,
  cutReason?: string
): SmartVideoScene {
  const safeStart = Number(Math.max(0, startSec).toFixed(3));
  const safeEnd = Number(Math.max(safeStart + 0.4, endSec).toFixed(3));
  const text = wordSlice.length
    ? normalizeAndRepairPersianText(wordSlice.map((w) => w.text).join(' '))
    : excluded
    ? cutReason || 'مکث و سکوت'
    : base.spokenText;

  return {
    ...base,
    id: `${base.id}-${idSuffix}`,
    sourceStartSec: safeStart,
    sourceEndSec: safeEnd,
    excluded,
    cutReason: excluded ? cutReason : undefined,
    spokenText: text,
    words: wordSlice.length
      ? reconcileSceneWordTimings(text, wordSlice, safeStart, safeEnd, base.keywords)
      : [],
  };
}

const ISSUE_TYPE_LABELS: Record<SpeechIssueType, string> = {
  stumble: 'تپق و تلفظ اشتباه',
  sentence_restart: 'شروع مجدد جمله',
  unwanted_repeat: 'تکرار ناخواسته کلام',
  long_silence: 'مکث و سکوت طولانی',
  incomplete_retake: 'جمله ناقص و برداشت مجدد',
};

function normalizeSpeechIssueType(raw: unknown): SpeechIssueType {
  const val = String(raw || '').trim();
  if (
    val === 'stumble' ||
    val === 'sentence_restart' ||
    val === 'unwanted_repeat' ||
    val === 'long_silence' ||
    val === 'incomplete_retake'
  ) {
    return val;
  }
  if (val.includes('سكوت') || val.includes('سکوت') || val.includes('مکث')) return 'long_silence';
  if (val.includes('شروع')) return 'sentence_restart';
  if (val.includes('تکرار')) return 'unwanted_repeat';
  if (val.includes('ناقص')) return 'incomplete_retake';
  return 'stumble';
}

function normalizeImportance(raw: unknown): SubtitleWordImportance | undefined {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'critical' || s === 'key' || s === 'normal') return s;
  return undefined;
}

function getNextActiveSpokenText(scenes: SmartVideoScene[], fromIdx: number): string | undefined {
  for (let i = fromIdx + 1; i < scenes.length; i++) {
    if (!scenes[i].excluded && scenes[i].spokenText.trim()) {
      return scenes[i].spokenText.trim();
    }
  }
  return undefined;
}

/**
 * Deterministically removes ONLY high-confidence dead-air silences, clear stumbles,
 * and immediate false restarts non-destructively (excluded: true + cutReason),
 * while collecting all medium/low/intentional-risk items into speechIssues for user review.
 */
export async function autoCleanSmartVideoScenes(params: {
  videoId: string;
  scenes: SmartVideoScene[];
  existingIssues?: SpeechIssueCandidate[];
  includeSuggestedPending?: boolean;
}): Promise<{
  scenes: SmartVideoScene[];
  speechIssues: SpeechIssueCandidate[];
  removedSec: number;
  cutCount: number;
}> {
  const safeVideoId = assertSafeId(params.videoId, 'videoId');
  const masterWavPath = getVideoMasterAudioWavPath(safeVideoId);
  const silences = await detectSilencesFFmpeg(masterWavPath);

  const hasSilenceOverlapping = (a: number, b: number, minOverlapSec = 0.35): boolean =>
    silences.some((sil) => {
      const ov = Math.min(b, sil.endSec) - Math.max(a, sil.startSec);
      return ov >= minOverlapSec;
    });

  const collectedIssues: SpeechIssueCandidate[] = [];
  let pass1: SmartVideoScene[] = [];

  for (let origIdx = 0; origIdx < params.scenes.length; origIdx++) {
    const origScene = params.scenes[origIdx];
    if (origScene.excluded) {
      pass1.push(origScene);
      continue;
    }

    let queue: SmartVideoScene[] = [origScene];
    let guard = 0;

    while (guard < 4) {
      guard++;
      const nextQueue: SmartVideoScene[] = [];
      let changed = false;

      for (let qIdx = 0; qIdx < queue.length; qIdx++) {
        const sc = queue[qIdx];
        if (sc.excluded) {
          nextQueue.push(sc);
          continue;
        }

        const words = sc.words ?? [];
        const span = sc.sourceEndSec - sc.sourceStartSec;

        // 1a. Pure silence or non-word hesitation sounds (high confidence when confirmed silent or pure hesitation)
        const meaningfulWords = words.filter((w) => {
          const n = normalizeWordForCompare(w.text);
          return n.length > 0 && !PERSIAN_FILLER_WORDS.has(n);
        });
        if (
          meaningfulWords.length === 0 &&
          span >= 0.85 &&
          (words.length === 0 ? hasSilenceOverlapping(sc.sourceStartSec, sc.sourceEndSec, 0.75) : true)
        ) {
          const issueType: SpeechIssueType = words.length === 0 ? 'long_silence' : 'stumble';
          const reason = words.length === 0 ? 'سکوت طولانی بدون کلام' : 'تلفظ نامفهوم یا مکث آوایی';
          const cutScene: SmartVideoScene = {
            ...sc,
            excluded: true,
            cutReason: reason,
          };
          collectedIssues.push({
            id: `iss-${cutScene.id}`,
            sceneId: cutScene.id,
            type: issueType,
            labelFa: ISSUE_TYPE_LABELS[issueType],
            sourceStartSec: cutScene.sourceStartSec,
            sourceEndSec: cutScene.sourceEndSec,
            spokenText: cutScene.spokenText || '(سکوت محیط)',
            reason,
            confidence: 'high',
            intentionalRepeatRisk: false,
            status: 'auto_cut',
          });
          nextQueue.push(cutScene);
          changed = true;
          continue;
        }

        // 1b. Leading dead-air silence trim (preserve 0.22s natural breath safety margin)
        if (words.length > 0) {
          const firstStart = words[0].startSec;
          const leadGap = firstStart - sc.sourceStartSec;
          const trimTo = Number(Math.max(sc.sourceStartSec + 0.45, firstStart - 0.22).toFixed(3));
          if (
            leadGap >= 0.95 &&
            trimTo - sc.sourceStartSec >= 0.5 &&
            sc.sourceEndSec - trimTo >= 0.55 &&
            hasSilenceOverlapping(sc.sourceStartSec, firstStart - 0.15, 0.75)
          ) {
            const cutPart = splitSceneWithWordSlice(
              sc,
              `leadcut-${guard}-${qIdx}`,
              sc.sourceStartSec,
              trimTo,
              [],
              true,
              'سکوت و مکث ابتدایی'
            );
            const keepPart = splitSceneWithWordSlice(
              sc,
              `leadkeep-${guard}-${qIdx}`,
              trimTo,
              sc.sourceEndSec,
              words,
              false
            );
            collectedIssues.push({
              id: `iss-${cutPart.id}`,
              sceneId: cutPart.id,
              type: 'long_silence',
              labelFa: ISSUE_TYPE_LABELS.long_silence,
              sourceStartSec: cutPart.sourceStartSec,
              sourceEndSec: cutPart.sourceEndSec,
              spokenText: '(سکوت ابتدای جمله)',
              keptAlternativeText: keepPart.spokenText,
              reason: 'مکث و سکوت بیش از حد در ابتدای صحنه (حاشیه تنفس طبیعی حفظ شده)',
              confidence: 'high',
              intentionalRepeatRisk: false,
              status: 'auto_cut',
            });
            nextQueue.push(cutPart, keepPart);
            changed = true;
            continue;
          }
        }

        // 1c. Trailing dead-air silence trim (preserve 0.24s natural breath safety margin)
        if (words.length > 0) {
          const lastEnd = words[words.length - 1].endSec;
          const trailGap = sc.sourceEndSec - lastEnd;
          const trimFrom = Number(Math.min(sc.sourceEndSec - 0.45, lastEnd + 0.24).toFixed(3));
          if (
            trailGap >= 1.05 &&
            sc.sourceEndSec - trimFrom >= 0.5 &&
            trimFrom - sc.sourceStartSec >= 0.55 &&
            hasSilenceOverlapping(lastEnd + 0.15, sc.sourceEndSec, 0.8)
          ) {
            const keepPart = splitSceneWithWordSlice(
              sc,
              `trailkeep-${guard}-${qIdx}`,
              sc.sourceStartSec,
              trimFrom,
              words,
              false
            );
            const cutPart = splitSceneWithWordSlice(
              sc,
              `trailcut-${guard}-${qIdx}`,
              trimFrom,
              sc.sourceEndSec,
              [],
              true,
              'سکوت و مکث پایانی'
            );
            collectedIssues.push({
              id: `iss-${cutPart.id}`,
              sceneId: cutPart.id,
              type: 'long_silence',
              labelFa: ISSUE_TYPE_LABELS.long_silence,
              sourceStartSec: cutPart.sourceStartSec,
              sourceEndSec: cutPart.sourceEndSec,
              spokenText: '(سکوت انتهای جمله)',
              keptAlternativeText: keepPart.spokenText,
              reason: 'سکوت اضافی در انتهای صحنه پس از پایان کلام',
              confidence: 'high',
              intentionalRepeatRisk: false,
              status: 'auto_cut',
            });
            nextQueue.push(keepPart, cutPart);
            changed = true;
            continue;
          }
        }

        // 1d. Intra-scene stumble / repeated retake detection
        const repeatCut = findRepeatedClauseCut(words);
        if (repeatCut) {
          const { cutFromWordIdx, restartWordIdx } = repeatCut;
          const splitSec = Number(
            Math.max(
              words[restartWordIdx - 1].endSec + 0.02,
              (words[restartWordIdx - 1].endSec + words[restartWordIdx].startSec) / 2 - 0.04
            ).toFixed(3)
          );
          const repeatedSliceWords = words.slice(cutFromWordIdx, restartWordIdx);
          const isShortRhetoricalWord = repeatedSliceWords.length <= 2 && repeatedSliceWords.every((w) => w.text.length <= 4);

          if (cutFromWordIdx === 0) {
            if (splitSec - sc.sourceStartSec >= 0.45 && sc.sourceEndSec - splitSec >= 0.5) {
              const highConfidence = !isShortRhetoricalWord;
              const cutPart = splitSceneWithWordSlice(
                sc,
                `retakecut-${guard}-${qIdx}`,
                sc.sourceStartSec,
                splitSec,
                words.slice(0, restartWordIdx),
                highConfidence,
                highConfidence ? 'شروع مجدد جمله و تکرار برداشت' : undefined
              );
              const keepPart = splitSceneWithWordSlice(
                sc,
                `retakekeep-${guard}-${qIdx}`,
                splitSec,
                sc.sourceEndSec,
                words.slice(restartWordIdx),
                false
              );
              collectedIssues.push({
                id: `iss-${cutPart.id}`,
                sceneId: cutPart.id,
                type: 'sentence_restart',
                labelFa: ISSUE_TYPE_LABELS.sentence_restart,
                sourceStartSec: cutPart.sourceStartSec,
                sourceEndSec: cutPart.sourceEndSec,
                spokenText: cutPart.spokenText,
                keptAlternativeText: keepPart.spokenText,
                reason: highConfidence
                  ? 'گوینده ابتدای جمله را متوقف کرد و دوباره از نو گفت.'
                  : 'تکرار عبارت کوتاه؛ ممکن است برای تاکید عمدی باشد.',
                confidence: highConfidence ? 'high' : 'medium',
                intentionalRepeatRisk: isShortRhetoricalWord,
                status: highConfidence ? 'auto_cut' : 'pending_review',
              });
              nextQueue.push(cutPart, keepPart);
              changed = true;
              continue;
            }
          } else {
            const preSplitSec = Number(
              ((words[cutFromWordIdx - 1].endSec + words[cutFromWordIdx].startSec) / 2).toFixed(3)
            );
            if (
              preSplitSec - sc.sourceStartSec >= 0.45 &&
              splitSec - preSplitSec >= 0.45 &&
              sc.sourceEndSec - splitSec >= 0.5
            ) {
              const highConfidence = !isShortRhetoricalWord;
              const prePart = splitSceneWithWordSlice(
                sc,
                `prekeep-${guard}-${qIdx}`,
                sc.sourceStartSec,
                preSplitSec,
                words.slice(0, cutFromWordIdx),
                false
              );
              const cutPart = splitSceneWithWordSlice(
                sc,
                `midcut-${guard}-${qIdx}`,
                preSplitSec,
                splitSec,
                words.slice(cutFromWordIdx, restartWordIdx),
                highConfidence,
                highConfidence ? 'تپق و تکرار میان جمله' : undefined
              );
              const postPart = splitSceneWithWordSlice(
                sc,
                `postkeep-${guard}-${qIdx}`,
                splitSec,
                sc.sourceEndSec,
                words.slice(restartWordIdx),
                false
              );
              collectedIssues.push({
                id: `iss-${cutPart.id}`,
                sceneId: cutPart.id,
                type: 'unwanted_repeat',
                labelFa: ISSUE_TYPE_LABELS.unwanted_repeat,
                sourceStartSec: cutPart.sourceStartSec,
                sourceEndSec: cutPart.sourceEndSec,
                spokenText: cutPart.spokenText,
                keptAlternativeText: postPart.spokenText,
                reason: highConfidence
                  ? 'تکرار ناخواسته بخشی از جمله بلافاصله قبل از ادامه صحیح.'
                  : 'تکرار میان جمله که ممکن است تاکید گوینده باشد.',
                confidence: highConfidence ? 'high' : 'medium',
                intentionalRepeatRisk: isShortRhetoricalWord,
                status: highConfidence ? 'auto_cut' : 'pending_review',
              });
              nextQueue.push(prePart, cutPart, postPart);
              changed = true;
              continue;
            }
          }
        }

        // 1e. Internal long pause (>= 1.05s confirmed silent)
        let internalSplitDone = false;
        for (let w = 0; w < words.length - 1; w++) {
          const gapStart = words[w].endSec + 0.22;
          const gapEnd = words[w + 1].startSec - 0.22;
          if (
            gapEnd - gapStart >= 0.65 &&
            gapStart - sc.sourceStartSec >= 0.55 &&
            sc.sourceEndSec - gapEnd >= 0.55 &&
            hasSilenceOverlapping(words[w].endSec + 0.1, words[w + 1].startSec - 0.1, 0.9)
          ) {
            const p1 = splitSceneWithWordSlice(
              sc,
              `pkeep1-${guard}-${qIdx}`,
              sc.sourceStartSec,
              gapStart,
              words.slice(0, w + 1),
              false
            );
            const pCut = splitSceneWithWordSlice(
              sc,
              `pcut-${guard}-${qIdx}`,
              gapStart,
              gapEnd,
              [],
              true,
              'مکث طولانی میانی'
            );
            const p2 = splitSceneWithWordSlice(
              sc,
              `pkeep2-${guard}-${qIdx}`,
              gapEnd,
              sc.sourceEndSec,
              words.slice(w + 1),
              false
            );
            collectedIssues.push({
              id: `iss-${pCut.id}`,
              sceneId: pCut.id,
              type: 'long_silence',
              labelFa: ISSUE_TYPE_LABELS.long_silence,
              sourceStartSec: pCut.sourceStartSec,
              sourceEndSec: pCut.sourceEndSec,
              spokenText: '(مکث طولانی بین دو عبارت)',
              reason: 'مکث بیش از حد میان گفتار (توقف بدون کلام)',
              confidence: 'high',
              intentionalRepeatRisk: false,
              status: 'auto_cut',
            });
            nextQueue.push(p1, pCut, p2);
            changed = true;
            internalSplitDone = true;
            break;
          }
        }
        if (!internalSplitDone) {
          nextQueue.push(sc);
        }
      }

      queue = nextQueue;
      if (!changed) break;
    }

    pass1.push(...queue);
  }

  // Pass 2: Consecutive inter-scene false starts (short scene repeating next scene's beginning)
  const activeIndices = pass1
    .map((sc, idx) => (!sc.excluded ? idx : -1))
    .filter((idx) => idx >= 0);

  for (let a = 0; a < activeIndices.length - 1; a++) {
    const cur = pass1[activeIndices[a]];
    const next = pass1[activeIndices[a + 1]];
    const curWords = (cur.words ?? []).map((w) => normalizeWordForCompare(w.text)).filter(Boolean);
    const nextWords = (next.words ?? []).map((w) => normalizeWordForCompare(w.text)).filter(Boolean);

    if (curWords.length >= 2 && curWords.length <= 10 && nextWords.length >= curWords.length) {
      let prefixMatch = 0;
      for (let m = 0; m < curWords.length; m++) {
        if (wordsMostlyEqual(curWords[m], nextWords[m])) prefixMatch++;
        else break;
      }
      if (prefixMatch >= 2 && prefixMatch >= Math.ceil(curWords.length * 0.75)) {
        const highConf = curWords.length >= 3;
        const shouldCut = highConf || Boolean(params.includeSuggestedPending);
        pass1[activeIndices[a]] = {
          ...cur,
          excluded: shouldCut,
          cutReason: shouldCut ? 'شروع مجدد جمله (نسخه کامل‌تر در صحنه بعد آمده)' : undefined,
          suggestedCutReason: !shouldCut ? 'شباهت با ابتدای صحنه بعدی (نیازمند بررسی)' : cur.suggestedCutReason,
        };
        collectedIssues.push({
          id: `iss-inter-${cur.id}`,
          sceneId: cur.id,
          type: 'incomplete_retake',
          labelFa: ISSUE_TYPE_LABELS.incomplete_retake,
          sourceStartSec: cur.sourceStartSec,
          sourceEndSec: cur.sourceEndSec,
          spokenText: cur.spokenText,
          keptAlternativeText: next.spokenText,
          reason: highConf
            ? 'جمله ناقص بوده و گوینده بلافاصله نسخه کامل آن را در بخش بعدی بیان کرده است.'
            : 'تکرار ۲ کلمه‌ای با جمله بعدی؛ لطفاً بررسی کنید تاکید عمدی نباشد.',
          confidence: highConf ? 'high' : 'medium',
          intentionalRepeatRisk: !highConf,
          status: shouldCut ? 'auto_cut' : 'pending_review',
        });
      }
    }
  }

  // Pass 3: Flag scenes already marked by Gemini's deeper semantic issue detection if not already in collectedIssues
  const seenIssueScenes = new Set(collectedIssues.map((iss) => iss.sceneId));
  pass1.forEach((sc, idx) => {
    if (seenIssueScenes.has(sc.id)) return;
    const matchedExisting = (params.existingIssues ?? []).find((ex) => ex.sceneId === sc.id);
    if (matchedExisting) {
      const nextStatus: SpeechIssueCandidate['status'] = sc.excluded
        ? matchedExisting.status === 'auto_cut'
          ? 'auto_cut'
          : 'approved_cut'
        : matchedExisting.status === 'kept'
        ? 'kept'
        : 'pending_review';
      collectedIssues.push({ ...matchedExisting, status: nextStatus });
      return;
    }
    if (!sc.excluded && sc.suggestedCutReason) {
      collectedIssues.push({
        id: `iss-ai-${sc.id}`,
        sceneId: sc.id,
        type: normalizeSpeechIssueType(sc.suggestedCutReason),
        labelFa: ISSUE_TYPE_LABELS[normalizeSpeechIssueType(sc.suggestedCutReason)],
        sourceStartSec: sc.sourceStartSec,
        sourceEndSec: sc.sourceEndSec,
        spokenText: sc.spokenText || '(بخش مشکوک)',
        keptAlternativeText: getNextActiveSpokenText(pass1, idx),
        reason: sc.suggestedCutReason,
        confidence: 'medium',
        intentionalRepeatRisk: true,
        status: 'pending_review',
      });
    }
  });

  // Safety: never exclude ALL scenes
  if (!pass1.some((s) => !s.excluded) && pass1.length > 0) {
    pass1[0] = { ...pass1[0], excluded: false, cutReason: undefined };
  }

  const reindexed = pass1.map((sc, idx) => ({
    ...sc,
    index: idx + 1,
  }));

  const rawTotal = reindexed.reduce(
    (sum, s) => sum + Math.max(0, s.sourceEndSec - s.sourceStartSec),
    0
  );
  const activeTotal = reindexed
    .filter((s) => !s.excluded)
    .reduce((sum, s) => sum + Math.max(0, s.sourceEndSec - s.sourceStartSec) / (s.speed || 1), 0);

  return {
    scenes: reindexed,
    speechIssues: collectedIssues.sort((a, b) => a.sourceStartSec - b.sourceStartSec),
    removedSec: Number(Math.max(0, rawTotal - activeTotal).toFixed(2)),
    cutCount: reindexed.filter((s) => s.excluded).length,
  };
}

export async function analyzeSmartVideoWithGemini(params: {
  ai: GoogleGenAI;
  videoMeta: SmartVideoMetadata;
  scriptContext?: string;
}): Promise<{
  title: string;
  topicAngle: string;
  credibilityLabel: CredibilityBadge;
  fullTranscript: string;
  transcriptWords: SmartVideoWordTiming[];
  speechIssues: SpeechIssueCandidate[];
  scenes: SmartVideoScene[];
}> {
  const { ai, videoMeta, scriptContext } = params;
  const speechMp3Path = getVideoSpeechMp3Path(videoMeta.videoId);
  const mp3Buffer = await fs.readFile(speechMp3Path);
  const durationSec = Math.max(1, videoMeta.durationSec);

  const recommendedSceneCount = Math.max(3, Math.min(16, Math.round(durationSec / 4.2)));

  const analysisPrompt = `
این فایل صوتی استخراج‌شده از ویدیوی واقعی کاربر به طول دقیق ${durationSec.toFixed(2)} ثانیه است.
${scriptContext ? `متن مرجع احتمالی کاربر (صرفاً برای شناخت اصطلاحات فنی مثل لاوین گالری، AI Agent، POS، Workflow — هرگز متن مرجع را جایگزین صحبت واقعی نکن!):\n${scriptContext.slice(0, 1200)}\n` : ''}

مأموریت تو در تحلیل دقیق ویدیو:
۱) پیاده‌سازی دقیق (Verbatim Persian Transcription):
- فقط و فقط جملات و کلماتی را بنویس که گوینده واقعاً در فایل صوتی به زبان می‌آورد.
- هرگز جمله، ادعا یا عدد جدیدی از خودت اختراع یا اضافه نکن.
- تایم‌استمپ کلمه‌به‌کلمه (words) و صحنه‌ها را دقیقاً منطبق بر زمان واقعی صدای گوینده بین 0 تا ${durationSec.toFixed(2)} ثانیه تنظیم کن.
- برای هر کلمه، importance را بر اساس معنای جمله تعیین کن:
  * critical (قرمز): هشدار، ریسک، خطا، مشکل، فاجعه، اشتباه، ضرر، توقف یا نکات بحرانی
  * key (طلایی): مفاهیم کلیدی، راه‌حل، هوش مصنوعی، ایجنت، اتوماسیون، نتیجه، اعداد و اصطلاحات تخصصی
  * normal (سفید): کلمات عادی و پیوندی جمله

۲) تشخیص حرفه‌ای تپق‌ها، شروع مجدد و تکرارهای ناخواسته (بدون حذف اشتباه تاکید عمدی!):
- اگر گوینده تپق زد، تلفظ اشتباه داشت، جمله‌ای را نیمه‌کاره شروع کرد و دوباره از نو گفت، یا تکرار ناخواسته/مکث طولانی داشت، آن بخش را در یک صحنه مجزا قرار بده:
  * isCut: true
  * issueType: یکی از stumble | sentence_restart | unwanted_repeat | long_silence | incomplete_retake
  * confidence: فقط در صورت اطمینان بالا (high) که اشتباه یا سکوت واضح است؛ اگر تردید وجود دارد medium یا low بگذار.
  * intentionalRepeatRisk: اگر ممکن است تکرار یا مکث برای تاکید عمدی و بلاغی گوینده باشد true بگذار (تاکید عمدی هرگز نباید خودکار حذف شود!).
  * keptAlternativeText: نسخه صحیح یا کامل جمله که گوینده در ادامه گفته است.
  * cutReason: توضیح دقیق فارسی دلیل پیشنهاد حذف.

۳) بخش‌بندی هوشمند و طراحی تدوین آموزشی (حدود ${recommendedSceneCount} سکانس پیوسته از ثانیه ۰ تا ${durationSec.toFixed(2)}):
- هر صحنه باید یک فکر یا مفهوم کامل از صحبت گوینده باشد (معمولاً ۲.۵ تا ۶ ثانیه).
- **قانون مهم حفظ چهره گوینده**: تصویر واقعی گوینده باید حداقل در ۸۰٪ ویدیو دیده شود و هرگز کشیده یا دائماً پنهان نشود!
  * user_full: نمایش کامل و طبیعی چهره گوینده
  * user_with_overlay: تصویر کامل گوینده همراه با کارت مفهومی/وکتور بدون پوشاندن چهره
  * pip_corner: تصویر واقعی گوینده در قاب کوچک گوشه صفحه (PiP) + اینفوگرافیک اصلی در فضای مرکزی
  * split_focus: نمای ترکیبی دوگانه (چهره گوینده در نیمه کادر + اینفوگرافیک و نمودار در نیمه دیگر)
  * motion_full: موشن‌گرافیک تمام‌صفحه همراه با صدای بدون قطع گوینده (حداکثر در ۱ یا ۲ صحنه کلیدی و هرگز دو صحنه پشت‌سرهم motion_full نباشد)
- اولین صحنه حتماً user_full یا user_with_overlay باشد.
- برای هر صحنه visualArchetype متناسب انتخاب کن:
  chaos_requests, ai_collector, connected_network, workflow_automation, infographic_bars, growth_curve, isometric_stack, split_contrast, spotlight_statement.
- تمام متن‌های گرافیکی (headline، subline، kicker، diagramNodes) به فارسی خودمونی و کوتاه با فعل‌های چسبیده («میشه»، «میکنه»، «میتونه»، «میسازه»، بدون فاصله بین «می/نمی» و فعل) و اعداد فارسی نوشته شوند.`.trim();

  const analysisSchema = {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING },
      topicAngle: { type: Type.STRING },
      credibilityLabel: { type: Type.STRING },
      fullTranscript: { type: Type.STRING },
      scenes: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            index: { type: Type.INTEGER },
            sourceStartSec: { type: Type.NUMBER },
            sourceEndSec: { type: Type.NUMBER },
            isCut: { type: Type.BOOLEAN },
            issueType: {
              type: Type.STRING,
              description: 'stumble | sentence_restart | unwanted_repeat | long_silence | incomplete_retake',
            },
            confidence: {
              type: Type.STRING,
              description: 'high | medium | low',
            },
            intentionalRepeatRisk: { type: Type.BOOLEAN },
            keptAlternativeText: { type: Type.STRING },
            cutReason: { type: Type.STRING },
            spokenText: { type: Type.STRING },
            keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
            words: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  text: { type: Type.STRING },
                  startSec: { type: Type.NUMBER },
                  endSec: { type: Type.NUMBER },
                  emphasis: { type: Type.BOOLEAN },
                  importance: {
                    type: Type.STRING,
                    description: 'critical | key | normal',
                  },
                },
                required: ['text', 'startSec', 'endSec'],
              },
            },
            conceptNote: { type: Type.STRING },
            visualMode: {
              type: Type.STRING,
              description: 'user_full | pip_corner | split_focus | motion_full | user_with_overlay',
            },
            visualArchetype: {
              type: Type.STRING,
              description:
                'chaos_requests | ai_collector | connected_network | workflow_automation | infographic_bars | growth_curve | isometric_stack | split_contrast | spotlight_statement',
            },
            cameraMovement: { type: Type.STRING },
            graphicPosition: {
              type: Type.STRING,
              description: 'top | middle | bottom | floating',
            },
            kicker: { type: Type.STRING },
            headline: { type: Type.STRING },
            subline: { type: Type.STRING },
            diagramNodes: { type: Type.ARRAY, items: { type: Type.STRING } },
            accentMetricLabel: { type: Type.STRING },
            svgIconId: { type: Type.STRING },
            emojis: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  emoji: { type: Type.STRING },
                  svgIconId: { type: Type.STRING },
                  label: { type: Type.STRING },
                  motionBehavior: { type: Type.STRING },
                },
                required: ['emoji', 'svgIconId', 'label', 'motionBehavior'],
              },
            },
            soundEvent: {
              type: Type.STRING,
              description: 'auto | whoosh | chime | pop | connection | thock | signature',
            },
          },
          required: [
            'index',
            'sourceStartSec',
            'sourceEndSec',
            'spokenText',
            'keywords',
            'conceptNote',
            'visualMode',
            'visualArchetype',
            'graphicPosition',
            'kicker',
            'headline',
            'subline',
            'diagramNodes',
            'svgIconId',
            'soundEvent',
          ],
        },
      },
    },
    required: ['title', 'topicAngle', 'fullTranscript', 'scenes'],
  };

  let uploadedFileName: string | null = null;
  try {
    let audioPart:
      | { inlineData: { mimeType: string; data: string } }
      | { fileData: { fileUri: string; mimeType: string } };

    if (mp3Buffer.length <= 12 * 1024 * 1024) {
      audioPart = {
        inlineData: {
          mimeType: 'audio/mp3',
          data: mp3Buffer.toString('base64'),
        },
      };
    } else {
      const uploaded = await ai.files.upload({
        file: speechMp3Path,
        config: { mimeType: 'audio/mp3' },
      });
      uploadedFileName = uploaded.name || null;
      audioPart = {
        fileData: {
          fileUri: uploaded.uri!,
          mimeType: uploaded.mimeType || 'audio/mp3',
        },
      };
    }

    const callAnalyze = async (model: string) =>
      ai.models.generateContent({
        model,
        contents: {
          parts: [audioPart, { text: analysisPrompt }],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: analysisSchema,
        },
      });

    let response;
    try {
      response = await callAnalyze('gemini-4-hydrogen');
    } catch {
      response = await callAnalyze('gemini-3.1-flash-lite');
    }

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
    const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
    const totalCount = Math.max(1, rawScenes.length);

    const geminiIssues: SpeechIssueCandidate[] = [];

    // Ensure continuous non-overlapping scenes covering exact [0, durationSec]
    const builtScenes: SmartVideoScene[] = rawScenes.map((raw, idx) => {
      const s = raw as Record<string, unknown>;
      const fallbackStart = (durationSec / totalCount) * idx;
      const fallbackEnd =
        idx === totalCount - 1 ? durationSec : (durationSec / totalCount) * (idx + 1);

      const rawStart =
        typeof s.sourceStartSec === 'number' && Number.isFinite(s.sourceStartSec)
          ? Math.max(0, Math.min(durationSec - 0.5, s.sourceStartSec))
          : fallbackStart;
      const rawEnd =
        typeof s.sourceEndSec === 'number' && Number.isFinite(s.sourceEndSec)
          ? Math.max(rawStart + 0.5, Math.min(durationSec, s.sourceEndSec))
          : fallbackEnd;

      const spokenText = normalizeAndRepairPersianText(String(s.spokenText || ''));
      const keywords = Array.isArray(s.keywords)
        ? s.keywords.map((k) => normalizeAndRepairPersianText(String(k))).filter(Boolean)
        : [];
      const rawWords = Array.isArray(s.words)
        ? (s.words as Array<{
            text?: string;
            startSec?: number;
            endSec?: number;
            emphasis?: boolean;
            importance?: string;
          }>).map((w) => ({
            ...w,
            importance: normalizeImportance(w.importance),
          }))
        : undefined;

      const emojis: SceneEmojiElement[] = Array.isArray(s.emojis)
        ? s.emojis.slice(0, 2).map((eRaw, eIdx) => {
            const e = eRaw as Record<string, unknown>;
            return {
              id: `sv-emo-${idx}-${eIdx}`,
              emoji: String(e.emoji || '⚡'),
              svgIconId: getPreferredIconId(String(e.svgIconId || '')),
              label: normalizeAndRepairPersianText(String(e.label || '')),
              motionBehavior: (['float', 'orbit', 'pulse', 'path_flow', 'interact'].includes(
                String(e.motionBehavior || '')
              )
                ? String(e.motionBehavior)
                : 'float') as SceneEmojiElement['motionBehavior'],
            };
          })
        : [];

      const graphicPosRaw = String(s.graphicPosition || 'bottom');
      const graphicPosition: SceneVisualPosition = ['top', 'middle', 'bottom', 'floating'].includes(
        graphicPosRaw
      )
        ? (graphicPosRaw as SceneVisualPosition)
        : 'bottom';

      const soundRaw = String(s.soundEvent || 'auto');
      const soundEvent: SceneSoundEvent = [
        'auto',
        'whoosh',
        'chime',
        'pop',
        'connection',
        'thock',
        'signature',
        'none',
      ].includes(soundRaw)
        ? (soundRaw as SceneSoundEvent)
        : 'auto';

      const sceneId = `sv-scene-${Date.now()}-${idx + 1}`;
      const isCut = Boolean(s.isCut);
      const confRaw = String(s.confidence || 'medium').toLowerCase();
      const confidence: SpeechIssueCandidate['confidence'] =
        confRaw === 'high' || confRaw === 'medium' || confRaw === 'low' ? confRaw : 'medium';
      const intentionalRepeatRisk = Boolean(s.intentionalRepeatRisk);
      const issueType = normalizeSpeechIssueType(s.issueType || s.cutReason);
      const reasonText = normalizeAndRepairPersianText(
        String(s.cutReason || ISSUE_TYPE_LABELS[issueType])
      );
      const highConfidenceAutoCut = isCut && confidence === 'high' && !intentionalRepeatRisk;

      if (isCut) {
        geminiIssues.push({
          id: `iss-gemini-${sceneId}`,
          sceneId,
          type: issueType,
          labelFa: ISSUE_TYPE_LABELS[issueType],
          sourceStartSec: Number(rawStart.toFixed(3)),
          sourceEndSec: Number(rawEnd.toFixed(3)),
          spokenText: spokenText || '(مکث یا کلام نامشخص)',
          keptAlternativeText: s.keptAlternativeText
            ? normalizeAndRepairPersianText(String(s.keptAlternativeText))
            : undefined,
          reason: reasonText,
          confidence,
          intentionalRepeatRisk,
          status: highConfidenceAutoCut ? 'auto_cut' : 'pending_review',
        });
      }

      return {
        id: sceneId,
        index: idx + 1,
        sourceStartSec: Number(rawStart.toFixed(3)),
        sourceEndSec: Number(rawEnd.toFixed(3)),
        speed: 1,
        excluded: highConfidenceAutoCut,
        cutReason: highConfidenceAutoCut ? reasonText : undefined,
        suggestedCutReason: isCut && !highConfidenceAutoCut ? reasonText : undefined,
        showPipInMotionFull: true,
        pipCorner: idx % 2 === 0 ? 'top_left' : 'top_right',
        speakerScale: 1,
        speakerPosX: 50,
        speakerPosY: 22,
        visualMode: getPreferredVisualMode(String(s.visualMode || ''), idx, totalCount),
        spokenText,
        words: reconcileSceneWordTimings(spokenText, rawWords, rawStart, rawEnd, keywords),
        keywords,
        conceptNote: normalizeAndRepairPersianText(String(s.conceptNote || '')),
        visualArchetype: getPreferredVisualArchetype(String(s.visualArchetype || ''), idx),
        cameraMovement: (String(s.cameraMovement || 'smooth_zoom_in') as CameraMovementType),
        graphicPosition,
        animationStartOffsetSec: 0.2,
        kicker: normalizeAndRepairPersianText(String(s.kicker || 'نکته کلیدی')),
        headline: normalizeAndRepairPersianText(String(s.headline || '')),
        subline: normalizeAndRepairPersianText(String(s.subline || '')),
        diagramNodes: Array.isArray(s.diagramNodes)
          ? s.diagramNodes.slice(0, 4).map((n) => normalizeAndRepairPersianText(String(n)))
          : [],
        accentMetricLabel: normalizeAndRepairPersianText(String(s.accentMetricLabel || '')),
        svgIconId: getPreferredIconId(String(s.svgIconId || '')),
        emojis,
        soundEvent,
        sfxGain: 0.6,
      };
    });

    // Enforce speaker presence balance: never allow consecutive motion_full and cap motion_full to <= 20% of scenes
    let motionFullCount = 0;
    const maxMotionFull = builtScenes.length >= 5 ? Math.floor(builtScenes.length * 0.2) : 0;
    for (let i = 0; i < builtScenes.length; i++) {
      if (builtScenes[i].visualMode === 'motion_full') {
        const prevWasMotion = i > 0 && builtScenes[i - 1].visualMode === 'motion_full';
        if (prevWasMotion || motionFullCount >= maxMotionFull || i === 0 || i === builtScenes.length - 1) {
          builtScenes[i].visualMode = i % 2 === 0 ? 'pip_corner' : 'split_focus';
        } else {
          motionFullCount++;
        }
      }
    }

    // Stitch boundaries cleanly so there are zero missing gaps or truncations vs video durationSec
    if (builtScenes.length > 0) {
      builtScenes[0].sourceStartSec = 0;
      for (let i = 0; i < builtScenes.length - 1; i++) {
        const cur = builtScenes[i];
        const next = builtScenes[i + 1];
        if (next.sourceStartSec <= cur.sourceStartSec + 0.5) {
          next.sourceStartSec = Number(
            Math.min(durationSec - 0.5 * (builtScenes.length - i - 1), cur.sourceStartSec + 1.2).toFixed(3)
          );
        }
        cur.sourceEndSec = next.sourceStartSec;
        cur.words = reconcileSceneWordTimings(
          cur.spokenText,
          cur.words,
          cur.sourceStartSec,
          cur.sourceEndSec,
          cur.keywords
        );
      }
      const last = builtScenes[builtScenes.length - 1];
      last.sourceEndSec = Number(Math.max(last.sourceStartSec + 0.5, durationSec).toFixed(3));
      last.words = reconcileSceneWordTimings(
        last.spokenText,
        last.words,
        last.sourceStartSec,
        last.sourceEndSec,
        last.keywords
      );
    } else {
      builtScenes.push({
        id: `sv-scene-${Date.now()}-1`,
        index: 1,
        sourceStartSec: 0,
        sourceEndSec: durationSec,
        speed: 1,
        excluded: false,
        showPipInMotionFull: true,
        pipCorner: 'top_left',
        speakerScale: 1,
        speakerPosX: 50,
        speakerPosY: 22,
        visualMode: 'user_with_overlay',
        spokenText: '',
        words: [],
        keywords: [],
        conceptNote: 'معرفی بصری موضوع',
        visualArchetype: 'connected_network',
        graphicPosition: 'bottom',
        animationStartOffsetSec: 0.3,
        kicker: 'تحلیل هوشمند',
        headline: 'یکپارچه‌سازی فرآیندهای کسب‌وکار',
        subline: 'اتصال واقعی ابزارها برای تصمیم‌گیری سریع‌تر',
        diagramNodes: ['ورودی داده', 'پردازش هوشمند', 'خروجی'],
        accentMetricLabel: 'معماری یکپارچه',
        svgIconId: 'ai_agent',
        emojis: [],
        soundEvent: 'auto',
        sfxGain: 0.6,
      });
    }

    // Run deterministic silence + stumble + restart pass (auto-cuts ONLY high confidence; keeps uncertain as pending_review)
    const cleaned = await autoCleanSmartVideoScenes({
      videoId: videoMeta.videoId,
      scenes: builtScenes,
      existingIssues: geminiIssues,
    });

    // Update geminiIssues timestamps after stitching
    const sceneById = new Map(cleaned.scenes.map((sc) => [sc.id, sc]));
    const syncedIssuesMap = new Map<string, SpeechIssueCandidate>();
    for (const iss of cleaned.speechIssues) {
      const targetSc = sceneById.get(iss.sceneId);
      syncedIssuesMap.set(
        iss.sceneId,
        targetSc
          ? {
              ...iss,
              sourceStartSec: targetSc.sourceStartSec,
              sourceEndSec: targetSc.sourceEndSec,
              spokenText: targetSc.spokenText || iss.spokenText,
            }
          : iss
      );
    }
    const speechIssues = Array.from(syncedIssuesMap.values()).sort(
      (a, b) => a.sourceStartSec - b.sourceStartSec
    );

    const transcriptWords: SmartVideoWordTiming[] = cleaned.scenes.flatMap((sc) => sc.words ?? []);

    const fullTranscript = normalizeAndRepairPersianText(
      String(
        parsed.fullTranscript ||
          cleaned.scenes.map((s) => s.spokenText).filter(Boolean).join(' ')
      )
    );

    const credRaw = normalizeAndRepairPersianText(String(parsed.credibilityLabel || 'تحلیل فنی'));
    const allowedCred: CredibilityBadge[] = [
      'اجرا و راستی‌آزمایی شده',
      'در حال توسعه',
      'تحلیل فنی',
      'مثال فرضی',
    ];
    const credibilityLabel: CredibilityBadge = allowedCred.includes(credRaw as CredibilityBadge)
      ? (credRaw as CredibilityBadge)
      : 'تحلیل فنی';

    return {
      title: normalizeAndRepairPersianText(String(parsed.title || 'ویدیوی آموزشی هوشمند')),
      topicAngle: normalizeAndRepairPersianText(String(parsed.topicAngle || parsed.title || '')),
      credibilityLabel,
      fullTranscript,
      transcriptWords,
      speechIssues,
      scenes: cleaned.scenes,
    };
  } finally {
    if (uploadedFileName) {
      await ai.files.delete({ name: uploadedFileName }).catch(() => {});
    }
  }
}

export function startSmartVideoAnalyzeJob(params: {
  ai: GoogleGenAI;
  videoMeta: SmartVideoMetadata;
  scriptContext?: string;
  onComplete?: (result: SmartAnalyzeJobResult) => Promise<void> | void;
  formatError?: (err: unknown) => string;
}): SmartAnalyzeJobState {
  const cutoff = Date.now() - 30 * 60 * 1000;
  for (const [oldId, oldJob] of smartAnalyzeJobs.entries()) {
    if (oldJob.createdAt < cutoff && oldJob.status !== 'analyzing') {
      smartAnalyzeJobs.delete(oldId);
    }
  }

  const jobId = `svan_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const job: SmartAnalyzeJobState = {
    id: jobId,
    status: 'analyzing',
    progressPct: 12,
    stageLabel: 'در حال ارسال صدای ویدیو برای پیاده‌سازی گفتار و تحلیل صحنه‌ها...',
    createdAt: Date.now(),
  };
  smartAnalyzeJobs.set(jobId, job);

  void (async () => {
    try {
      const result = await analyzeSmartVideoWithGemini({
        ai: params.ai,
        videoMeta: params.videoMeta,
        scriptContext: params.scriptContext,
      });
      job.progressPct = 92;
      job.stageLabel = 'ثبت استوری‌بورد و کلمات همگام‌شده...';
      if (params.onComplete) {
        await Promise.resolve(params.onComplete(result)).catch(() => {});
      }
      job.result = result;
      job.status = 'done';
      job.progressPct = 100;
      job.stageLabel = 'تحلیل هوشمند ویدیو تکمیل شد';
    } catch (err) {
      job.status = 'error';
      job.error = params.formatError
        ? params.formatError(err)
        : err instanceof Error
        ? err.message
        : 'خطا در تحلیل ویدیوی کاربر.';
    }
  })();

  return job;
}

export function getSmartAnalyzeJob(jobId: string): SmartAnalyzeJobState | undefined {
  try {
    const safeId = assertSafeId(jobId, 'analyzeJobId');
    return smartAnalyzeJobs.get(safeId);
  } catch {
    return undefined;
  }
}

export async function waitForSmartAnalyzeUpdate(
  jobId: string,
  lastPct: number | undefined,
  maxWaitMs = 0
): Promise<SmartAnalyzeJobState | undefined> {
  const job = getSmartAnalyzeJob(jobId);
  if (!job) return undefined;
  const clampedWait = Math.max(0, Math.min(15000, maxWaitMs));
  if (clampedWait <= 0 || job.status === 'done' || job.status === 'error') {
    return job;
  }

  const deadline = Date.now() + clampedWait;
  while (Date.now() < deadline) {
    const latest = getSmartAnalyzeJob(jobId);
    if (!latest) return undefined;
    if (latest.status === 'done' || latest.status === 'error') return latest;
    if (typeof lastPct === 'number' && latest.progressPct > lastPct) return latest;
    await new Promise((r) => setTimeout(r, 250));
  }
  return getSmartAnalyzeJob(jobId);
}

/**
 * Builds an edited continuous WAV audio track directly from the untouched original masterWavPath
 * (never stacking filters twice!), supporting natural Non-Local Means denoising without room echo,
 * and returning both the processed track and an untouched raw A/B comparison track.
 */
export async function buildEditedSmartVideoAudio(params: {
  videoId: string;
  scenes: SmartVideoScene[];
  audioSettings: SmartVideoAudioSettings;
}): Promise<{
  audioKey: string;
  audioUrl: string;
  rawAudioUrl: string;
  totalDurationSec: number;
}> {
  await ensureSmartVideoDirs();
  const safeVideoId = assertSafeId(params.videoId, 'videoId');
  const masterWavPath = getVideoMasterAudioWavPath(safeVideoId);
  await fs.access(masterWavPath);

  const { slots, totalEditedDurationSec } = computeSmartVideoTimelineSlots(params.scenes, 30);
  if (slots.length === 0) {
    throw new Error('حداقل یک صحنه فعال برای ساخت صدا لازم است.');
  }

  const audioKey = `sva_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const rawAudioKey = `sva_raw_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const voiceTmpPath = path.resolve(AUDIO_DIR, `${audioKey}.voice.wav`);
  const sfxTmpPath = path.resolve(AUDIO_DIR, `${audioKey}.sfx.wav`);
  const finalAudioPath = getEditedAudioPath(audioKey);
  const rawFinalAudioPath = getEditedAudioPath(rawAudioKey);
  assertInsideDir(AUDIO_DIR, voiceTmpPath);
  assertInsideDir(AUDIO_DIR, sfxTmpPath);

  const bypass = Boolean(params.audioSettings.bypassFilters);

  try {
    // 1. Always slice from the untouched original masterWavPath (zero filter stacking)
    const rawFilterParts: string[] = [];
    const concatLabels: string[] = [];

    slots.forEach((slot, idx) => {
      const start = slot.scene.sourceStartSec.toFixed(3);
      const end = slot.scene.sourceEndSec.toFixed(3);
      const speed = slot.scene.speed;
      const chain: string[] = [
        `atrim=start=${start}:end=${end}`,
        'asetpts=PTS-STARTPTS',
      ];
      if (Math.abs(speed - 1) > 0.01) {
        chain.push(`atempo=${speed.toFixed(2)}`);
      }
      rawFilterParts.push(`[0:a]${chain.join(',')}[v${idx}]`);
      concatLabels.push(`[v${idx}]`);
    });

    // Build untouched raw comparison WAV (100% original natural mic voice, zero DSP filters)
    const rawConcatExpr = `${concatLabels.join('')}concat=n=${slots.length}:v=0:a=1[vraw]`;
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-i',
        masterWavPath,
        '-filter_complex',
        [...rawFilterParts, rawConcatExpr].join(';'),
        '-map',
        '[vraw]',
        '-ac',
        '2',
        '-ar',
        '44100',
        '-c:a',
        'pcm_s16le',
        rawFinalAudioPath,
      ],
      { shell: false, timeout: 120_000 }
    );

    // 2. Apply gentle, non-echo, non-metallic voice conditioning ONLY if enabled and not bypassed
    const voiceFilters: string[] = [];
    if (!bypass && params.audioSettings.noiseReduction) {
      // Non-Local Means denoiser (anlmdn) eliminates room hiss cleanly WITHOUT afftdn/agate metallic echo!
      const strength =
        params.audioSettings.noiseReductionLevel === 'moderate' ? '0.00045' : '0.0002';
      voiceFilters.push(
        'highpass=f=68',
        `anlmdn=s=${strength}:p=0.002:r=0.005:m=11`
      );
    }
    if (!bypass && params.audioSettings.voiceClarity) {
      // Gentle natural speech normalization (no harsh 2.6kHz peak or echo-pumping compressor)
      voiceFilters.push('speechnorm=e=3:r=0.0001:l=1');
    }

    if (voiceFilters.length === 0) {
      await fs.copyFile(rawFinalAudioPath, voiceTmpPath);
    } else {
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-i',
          rawFinalAudioPath,
          '-af',
          voiceFilters.join(','),
          '-ac',
          '2',
          '-ar',
          '44100',
          '-c:a',
          'pcm_s16le',
          voiceTmpPath,
        ],
        { shell: false, timeout: 120_000 }
      );
    }

    const useSfxOrMusic =
      !bypass &&
      ((params.audioSettings.sfxEnabled && params.audioSettings.sfxVolume > 0.005) ||
        (params.audioSettings.musicEnabled && params.audioSettings.musicVolume > 0.004));

    if (!useSfxOrMusic) {
      await fs.copyFile(voiceTmpPath, finalAudioPath);
    } else {
      // 3. Mix speaker voice (dominant 1.0) + ultra-subtle SFX/ambient bed without reverberation
      const sfxWav = synthesizeSmartVideoSfxWav({
        totalDurationSec: totalEditedDurationSec,
        slots: slots.map((sl) => ({
          sceneId: sl.scene.id,
          editedStartSec: sl.editedStartSec,
          editedEndSec: sl.editedEndSec,
          editedDurationSec: sl.editedDurationSec,
          animationStartOffsetSec: sl.scene.animationStartOffsetSec,
          soundEvent: sl.scene.soundEvent,
          sfxGain: sl.scene.sfxGain,
          visualMode: sl.scene.visualMode,
        })),
        sfxEnabled: params.audioSettings.sfxEnabled,
        sfxVolume: params.audioSettings.sfxVolume,
        musicEnabled: params.audioSettings.musicEnabled,
        musicVolume: params.audioSettings.musicVolume,
      });
      await fs.writeFile(sfxTmpPath, sfxWav);

      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-i',
          voiceTmpPath,
          '-i',
          sfxTmpPath,
          '-filter_complex',
          '[0:a]volume=1.0[va];[1:a]aresample=44100,pan=stereo|c0=c0|c1=c0,volume=0.72[sa];[va][sa]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[aout]',
          '-map',
          '[aout]',
          '-ac',
          '2',
          '-ar',
          '44100',
          '-c:a',
          'pcm_s16le',
          finalAudioPath,
        ],
        { shell: false, timeout: 120_000 }
      );
    }

    return {
      audioKey,
      audioUrl: `/api/smart-video/audio/${audioKey}`,
      rawAudioUrl: `/api/smart-video/audio/${rawAudioKey}`,
      totalDurationSec: totalEditedDurationSec,
    };
  } finally {
    await fs.unlink(voiceTmpPath).catch(() => {});
    await fs.unlink(sfxTmpPath).catch(() => {});
  }
}

export function getSmartExportJob(jobId: string): SmartVideoExportJobState | undefined {
  return smartExportJobs.get(jobId);
}

export async function waitForSmartExportUpdate(
  jobId: string,
  lastPct: number | undefined,
  maxWaitMs = 0
): Promise<SmartVideoExportJobState | undefined> {
  const job = smartExportJobs.get(jobId);
  if (!job) return undefined;
  const clampedWait = Math.max(0, Math.min(15000, maxWaitMs));
  if (clampedWait <= 0 || job.status === 'done' || job.status === 'error') {
    return job;
  }

  const deadline = Date.now() + clampedWait;
  while (Date.now() < deadline) {
    const latest = smartExportJobs.get(jobId);
    if (!latest) return undefined;
    if (latest.status === 'done' || latest.status === 'error') return latest;
    if (typeof lastPct === 'number' && latest.progressPct > lastPct) return latest;
    await new Promise((r) => setTimeout(r, 250));
  }
  return smartExportJobs.get(jobId);
}

export async function cleanupSmartExportJob(jobId: string): Promise<void> {
  const job = smartExportJobs.get(jobId);
  if (job?.outputPath) {
    await fs.unlink(job.outputPath).catch(() => {});
  }
  smartExportJobs.delete(jobId);
}

export async function startSmartVideoMp4RenderJob(
  rawProject: SmartVideoProject,
  port: number
): Promise<SmartVideoExportJobState> {
  await ensureSmartVideoDirs();

  if (!rawProject.video?.videoId) {
    throw new Error('فایل ویدیویی پروژه مشخص نشده است.');
  }

  const normalized = normalizeSmartVideoProject(rawProject);
  const jobId = `sve_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const outputPath = path.resolve(EXPORTS_DIR, `${jobId}.mp4`);
  assertInsideDir(EXPORTS_DIR, outputPath);

  const job: SmartVideoExportJobState = {
    id: jobId,
    status: 'audio',
    progressPct: 5,
    stageLabel: 'میکس صدای اصلی گوینده، حذف نویز و افکت‌های ظریف...',
    outputPath,
    createdAt: Date.now(),
  };
  smartExportJobs.set(jobId, job);

  // Cleanup stale jobs > 20 minutes old
  const cutoff = Date.now() - 20 * 60 * 1000;
  for (const [oldId, oldJob] of smartExportJobs.entries()) {
    if (oldJob.createdAt < cutoff && oldJob.status !== 'rendering') {
      void cleanupSmartExportJob(oldId);
    }
  }

  void (async () => {
    const jobJsonPath = path.resolve(EXPORTS_DIR, `${jobId}.job.json`);
    assertInsideDir(EXPORTS_DIR, jobJsonPath);
    try {
      const audioRes = await buildEditedSmartVideoAudio({
        videoId: normalized.video!.videoId,
        scenes: normalized.scenes,
        audioSettings: normalized.audioSettings ?? DEFAULT_SMART_AUDIO_SETTINGS,
      });
      const generatedAudioKey = audioRes.audioKey;
      job.audioKey = generatedAudioKey;
      const audioWavPath = getEditedAudioPath(generatedAudioKey);

      job.status = 'bundling';
      job.progressPct = 14;
      job.stageLabel = 'آماده‌سازی موتور موشن‌گرافیک و تایپوگرافی فارسی...';

      const videoSrc = `http://127.0.0.1:${port}/api/smart-video/media/${normalized.video!.videoId}`;
      const workerProject: SmartVideoProject = {
        ...normalized,
        subtitleSettings: normalized.subtitleSettings ?? DEFAULT_SUBTITLE_SETTINGS,
      };

      await fs.writeFile(
        jobJsonPath,
        JSON.stringify({
          jobId,
          project: workerProject,
          videoSrc,
          audioWavPath,
          outputPath,
        }),
        'utf8'
      );

      const tsxCliPath = path.resolve(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');
      const workerScriptPath = path.resolve(process.cwd(), 'src', 'server', 'smartVideoExportWorker.ts');

      await new Promise<void>((resolve, reject) => {
        const child = spawn(
          process.execPath,
          [tsxCliPath, workerScriptPath, jobJsonPath],
          {
            cwd: process.cwd(),
            shell: false,
            stdio: ['ignore', 'pipe', 'pipe'],
          }
        );

        let stdoutBuf = '';
        let stderrTail = '';

        child.stdout.on('data', (chunk: Buffer) => {
          stdoutBuf += chunk.toString('utf8');
          let nlIdx = stdoutBuf.indexOf('\n');
          while (nlIdx >= 0) {
            const line = stdoutBuf.slice(0, nlIdx).trim();
            stdoutBuf = stdoutBuf.slice(nlIdx + 1);
            if (line.startsWith('PROGRESS:')) {
              try {
                const payload = JSON.parse(line.slice('PROGRESS:'.length)) as {
                  status?: SmartVideoExportJobState['status'];
                  pct?: number;
                  stageLabel?: string;
                };
                if (payload.status) job.status = payload.status;
                if (typeof payload.pct === 'number') {
                  job.progressPct = Math.max(job.progressPct, Math.min(99, payload.pct));
                }
                if (payload.stageLabel) job.stageLabel = payload.stageLabel;
              } catch {
                // ignore malformed progress line
              }
            }
            nlIdx = stdoutBuf.indexOf('\n');
          }
        });

        child.stderr.on('data', (chunk: Buffer) => {
          stderrTail = (stderrTail + chunk.toString('utf8')).slice(-2500);
        });

        child.on('error', (err) => reject(err));
        child.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(stderrTail.trim() || `Export worker exited with code ${code}`));
        });
      });

      job.status = 'done';
      job.progressPct = 100;
      job.stageLabel = 'ویدیوی نهایی ۱۰۸۰×۱۹۲۰ آماده دانلود است';
    } catch (err) {
      console.error('SmartVideo render worker error:', err);
      job.status = 'error';
      job.error =
        err instanceof Error ? err.message : 'خطا در رندر ویدیوی تدوین هوشمند.';
    } finally {
      await fs.unlink(jobJsonPath).catch(() => {});
    }
  })();

  return job;
}
