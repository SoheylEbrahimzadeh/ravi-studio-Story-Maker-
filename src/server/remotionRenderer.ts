import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import type { AnimatedStoryProject } from '../types/studio.ts';
import { mixAnimatedStoryAudioWav } from './soundMixer.ts';
import { normalizeAnimatedProject } from '../utils/motionPresets.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const REMOTION_PUBLIC_DIR = path.resolve(DATA_DIR, 'remotion-public');
const TMP_VIDEO_DIR = path.resolve(DATA_DIR, 'tmp-video');

export interface RenderJobState {
  id: string;
  status: 'queued' | 'bundling' | 'rendering' | 'encoding' | 'done' | 'error';
  progressPct: number;
  stageLabel: string;
  outputPath?: string;
  wavPath?: string;
  error?: string;
  createdAt: number;
}

const renderJobs = new Map<string, RenderJobState>();
let cachedServeUrlPromise: Promise<string> | null = null;
let cachedBrowserPath: string | null | undefined = undefined;

function assertInsideDir(baseDir: string, targetPath: string): void {
  if (!targetPath.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid file path boundary.');
  }
}

export async function findHeadlessBrowserExecutable(): Promise<string | undefined> {
  if (cachedBrowserPath !== undefined) {
    return cachedBrowserPath || undefined;
  }

  const envPath = process.env.CHROME_EXECUTABLE_PATH;
  if (envPath) {
    try {
      await fs.access(envPath);
      cachedBrowserPath = envPath;
      return envPath;
    } catch {
      // fall through
    }
  }

  const knownPaths = [
    '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ];

  for (const p of knownPaths) {
    try {
      await fs.access(p);
      cachedBrowserPath = p;
      return p;
    } catch {
      // continue
    }
  }

  // Dynamic fallback inside /ms-playwright if version folder differs
  try {
    const entries = await fs.readdir('/ms-playwright');
    for (const dir of entries) {
      if (dir.startsWith('chromium_headless_shell')) {
        const candidate = path.join(
          '/ms-playwright',
          dir,
          'chrome-headless-shell-linux64',
          'chrome-headless-shell'
        );
        try {
          await fs.access(candidate);
          cachedBrowserPath = candidate;
          return candidate;
        } catch {
          // continue
        }
      }
    }
  } catch {
    // ignore
  }

  cachedBrowserPath = null;
  return undefined;
}

async function prepareRemotionPublicAssets(): Promise<string> {
  const srcImagesDir = path.resolve(process.cwd(), 'src', 'assets', 'images');
  const destImagesDir = path.resolve(REMOTION_PUBLIC_DIR, 'src', 'assets', 'images');
  await fs.mkdir(destImagesDir, { recursive: true });

  try {
    const files = await fs.readdir(srcImagesDir);
    for (const file of files) {
      if (file.endsWith('.jpg') || file.endsWith('.png') || file.endsWith('.webp')) {
        const srcFile = path.resolve(srcImagesDir, file);
        const destFile = path.resolve(destImagesDir, file);
        assertInsideDir(REMOTION_PUBLIC_DIR, destFile);
        try {
          await fs.access(destFile);
        } catch {
          await fs.copyFile(srcFile, destFile);
        }
      }
    }
  } catch {
    // ignore if no custom image directory
  }

  return REMOTION_PUBLIC_DIR;
}

export async function getRemotionBundleServeUrl(): Promise<string> {
  if (!cachedServeUrlPromise) {
    cachedServeUrlPromise = (async () => {
      const publicDir = await prepareRemotionPublicAssets();
      const entryPoint = path.resolve(process.cwd(), 'src', 'remotion', 'Root.tsx');

      const serveUrl = await bundle({
        entryPoint,
        publicDir,
        webpackOverride: (config) => ({
          ...config,
          resolve: {
            ...config.resolve,
            extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'],
          },
        }),
      });
      return serveUrl;
    })().catch((err) => {
      cachedServeUrlPromise = null;
      throw err;
    });
  }
  return cachedServeUrlPromise;
}

export function getRenderJob(jobId: string): RenderJobState | undefined {
  return renderJobs.get(jobId);
}

export async function getRenderJobWavPath(jobId: string): Promise<string | null> {
  if (!/^[a-zA-Z0-9_-]+$/.test(jobId)) return null;
  const wavPath = path.resolve(TMP_VIDEO_DIR, `${jobId}.wav`);
  assertInsideDir(TMP_VIDEO_DIR, wavPath);
  try {
    await fs.access(wavPath);
    return wavPath;
  } catch {
    return null;
  }
}

export async function cleanupRenderJob(jobId: string): Promise<void> {
  const job = renderJobs.get(jobId);
  if (job?.outputPath) {
    await fs.unlink(job.outputPath).catch(() => {});
  }
  if (job?.wavPath) {
    await fs.unlink(job.wavPath).catch(() => {});
  }
  renderJobs.delete(jobId);
}

export async function startAnimatedMp4RenderJob(
  rawProject: AnimatedStoryProject,
  port: number
): Promise<RenderJobState> {
  const jobId = `rm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const normalized = normalizeAnimatedProject(rawProject);

  await fs.mkdir(TMP_VIDEO_DIR, { recursive: true });
  const wavPath = path.resolve(TMP_VIDEO_DIR, `${jobId}.wav`);
  const outputPath = path.resolve(TMP_VIDEO_DIR, `${jobId}.mp4`);
  assertInsideDir(TMP_VIDEO_DIR, wavPath);
  assertInsideDir(TMP_VIDEO_DIR, outputPath);

  // Write synchronized 4-track Stereo WAV mix (Music + SFX + Voice Over + Ambient + Ducking)
  const { wavBuffer } = await mixAnimatedStoryAudioWav(normalized);
  await fs.writeFile(wavPath, wavBuffer);

  const job: RenderJobState = {
    id: jobId,
    status: 'bundling',
    progressPct: 4,
    stageLabel: 'آماده‌سازی موتور موشن گرافیک و باندل فونت‌های فارسی...',
    outputPath,
    wavPath,
    createdAt: Date.now(),
  };
  renderJobs.set(jobId, job);

  // Schedule periodic cleanup of old jobs (> 15 min)
  const cutoff = Date.now() - 15 * 60 * 1000;
  for (const [oldId, oldJob] of renderJobs.entries()) {
    if (oldJob.createdAt < cutoff && oldJob.status !== 'rendering') {
      void cleanupRenderJob(oldId);
    }
  }

  // Run async render in background so HTTP polling reports live progress without timeouts
  void (async () => {
    try {
      const [serveUrl, browserExecutable] = await Promise.all([
        getRemotionBundleServeUrl(),
        findHeadlessBrowserExecutable(),
      ]);

      job.status = 'rendering';
      job.progressPct = 14;
      job.stageLabel = 'محاسبه تایم‌لاین و لایه‌های حرکتی ۱۰۸۰×۱۹۲۰...';

      const audioSrc = `http://127.0.0.1:${port}/api/studio/render-audio/${jobId}.wav`;
      const inputProps = {
        project: normalized,
        audioSrc,
      };

      const composition = await selectComposition({
        serveUrl,
        id: 'AnimatedStory',
        inputProps,
        browserExecutable,
        chromiumOptions: {
          enableMultiProcessOnLinux: true,
        },
      });

      const concurrency = 1;

      await renderMedia({
        composition,
        serveUrl,
        codec: 'h264',
        audioCodec: 'aac',
        pixelFormat: 'yuv420p',
        x264Preset: 'veryfast',
        crf: 20,
        outputLocation: outputPath,
        inputProps,
        browserExecutable,
        concurrency,
        chromiumOptions: {
          enableMultiProcessOnLinux: true,
        },
        onProgress: ({ progress, stitchStage }) => {
          if (stitchStage === 'muxing') {
            job.status = 'encoding';
            job.progressPct = Math.max(job.progressPct, 90);
            job.stageLabel = 'میکس نهایی صدا و تصویر H.264 با FFmpeg...';
          } else {
            const pct = 15 + Math.round(progress * 74);
            job.progressPct = Math.max(job.progressPct, Math.min(89, pct));
            job.stageLabel = 'رندر فریم‌های چندلایه و تایپوگرافی فارسی...';
          }
        },
      });

      job.status = 'done';
      job.progressPct = 100;
      job.stageLabel = 'فایل MP4 آماده دانلود است';

      // Remove intermediate wav once muxed into MP4
      await fs.unlink(wavPath).catch(() => {});
    } catch (err) {
      console.error('Remotion renderMedia error:', err);
      job.status = 'error';
      job.error =
        err instanceof Error ? err.message : 'خطا در رندر ویدیوی MP4 با موتور موشن گرافیک.';
      await fs.unlink(wavPath).catch(() => {});
    }
  })();

  return job;
}
