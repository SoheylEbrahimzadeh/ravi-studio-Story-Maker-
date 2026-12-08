import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { renderMedia, selectComposition } from '@remotion/renderer';
import type { SmartVideoProject } from '../types/studio.ts';
import { assertInsideDir, DATA_DIR } from './contentBank.ts';
import { findHeadlessBrowserExecutable, getRemotionBundleServeUrl } from './remotionRenderer.ts';

const execFileAsync = promisify(execFile);
const EXPORTS_DIR = path.resolve(DATA_DIR, 'smart-video', 'exports');
const CHUNK_FRAMES = 120;

interface WorkerJobConfig {
  jobId: string;
  project: SmartVideoProject;
  videoSrc: string;
  audioWavPath: string;
  outputPath: string;
}

function reportProgress(status: string, pct: number, stageLabel: string): void {
  process.stdout.write(
    `PROGRESS:${JSON.stringify({ status, pct: Math.round(pct), stageLabel })}\n`
  );
}

async function main(): Promise<void> {
  const jobJsonPathArg = process.argv[2];
  if (!jobJsonPathArg) {
    throw new Error('Missing worker job config path.');
  }
  const jobJsonPath = path.resolve(jobJsonPathArg);
  assertInsideDir(EXPORTS_DIR, jobJsonPath);

  const raw = await fs.readFile(jobJsonPath, 'utf8');
  const config = JSON.parse(raw) as WorkerJobConfig;
  assertInsideDir(EXPORTS_DIR, path.resolve(config.outputPath));

  const workDir = path.resolve(EXPORTS_DIR, `${config.jobId}_chunks`);
  assertInsideDir(EXPORTS_DIR, workDir);
  await fs.mkdir(workDir, { recursive: true });

  try {
    reportProgress('bundling', 14, 'آماده‌سازی موتور موشن‌گرافیک و تایپوگرافی فارسی...');
    const [serveUrl, browserExecutable] = await Promise.all([
      getRemotionBundleServeUrl(),
      findHeadlessBrowserExecutable(),
    ]);

    const inputProps = {
      project: config.project,
      videoSrc: config.videoSrc,
      // Audio is muxed cleanly in one final FFmpeg pass from the continuous denoised WAV
      audioSrc: undefined,
    };

    const composition = await selectComposition({
      serveUrl,
      id: 'SmartVideoEdit',
      inputProps,
      browserExecutable,
      chromiumOptions: {
        enableMultiProcessOnLinux: true,
      },
    });

    const totalFrames = Math.max(1, composition.durationInFrames);
    const ranges: Array<[number, number]> = [];
    for (let start = 0; start < totalFrames; start += CHUNK_FRAMES) {
      const end = Math.min(totalFrames - 1, start + CHUNK_FRAMES - 1);
      ranges.push([start, end]);
    }

    reportProgress('rendering', 20, 'رندر فریم‌های ترکیبی ۱۰۸۰×۱۹۲۰ (ویدیوی کاربر + موشن + زیرنویس)...');

    const chunkPaths: string[] = [];
    for (let idx = 0; idx < ranges.length; idx++) {
      const [startFrame, endFrame] = ranges[idx];
      const chunkPath = path.resolve(workDir, `chunk_${String(idx).padStart(4, '0')}.mp4`);
      assertInsideDir(workDir, chunkPath);

      await renderMedia({
        composition,
        serveUrl,
        codec: 'h264',
        muted: true,
        pixelFormat: 'yuv420p',
        x264Preset: 'veryfast',
        crf: 20,
        outputLocation: chunkPath,
        inputProps,
        browserExecutable,
        concurrency: 1,
        frameRange: [startFrame, endFrame],
        offthreadVideoCacheSizeInBytes: 32 * 1024 * 1024,
        offthreadVideoThreads: 1,
        chromiumOptions: {
          enableMultiProcessOnLinux: true,
        },
        onProgress: ({ progress }) => {
          const overall = (idx + progress) / ranges.length;
          const pct = Math.min(89, Math.max(20, 20 + Math.round(overall * 69)));
          reportProgress(
            'rendering',
            pct,
            `رندر لایه‌های ویدیویی، نمودارها و زیرنویس فارسی (${idx + 1}/${ranges.length})...`
          );
        },
      });

      chunkPaths.push(chunkPath);
    }

    reportProgress('encoding', 91, 'انکد نهایی MP4 H.264 + صدای تمیز AAC با FFmpeg...');

    const concatListPath = path.resolve(workDir, 'concat.txt');
    assertInsideDir(workDir, concatListPath);
    const concatContent = chunkPaths
      .map((p) => `file '${p.replace(/'/g, "'\\''")}'`)
      .join('\n');
    await fs.writeFile(concatListPath, concatContent, 'utf8');

    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        concatListPath,
        '-i',
        config.audioWavPath,
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-ar',
        '44100',
        '-shortest',
        '-movflags',
        '+faststart',
        config.outputPath,
      ],
      { shell: false, timeout: 180_000 }
    );

    reportProgress('done', 100, 'ویدیوی نهایی ۱۰۸۰×۱۹۲۰ آماده دانلود است');
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
    await fs.unlink(jobJsonPath).catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
