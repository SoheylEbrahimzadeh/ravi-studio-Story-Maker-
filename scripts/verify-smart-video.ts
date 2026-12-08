import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import type { SmartVideoProject, SmartVideoScene } from '../src/types/studio.ts';
import {
  DEFAULT_SMART_AUDIO_SETTINGS,
  DEFAULT_SUBTITLE_SETTINGS,
  reconcileSceneWordTimings,
} from '../src/utils/smartVideoPresets.ts';

const execFileAsync = promisify(execFile);
const BASE_URL = 'http://127.0.0.1:3000';
const ARTIFACT_DIR = path.resolve(process.cwd(), 'data', 'smart-video-test-artifacts');

async function generateSynthetic18sVideo(outPath: string): Promise<void> {
  // Generate a 18.5-second 720x1280 30fps H.264 MP4 with distinct visual bars/timecode + dual-tone modulated audio
  await execFileAsync(
    'ffmpeg',
    [
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=720x1280:rate=30:duration=18.5',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=220:sample_rate=44100:duration=18.5,tremolo=f=2.5:d=0.6',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-shortest',
      outPath,
    ],
    { shell: false, timeout: 60_000 }
  );
}

async function runVerification() {
  console.log('=== Smart Video Editing (>15s E2E) Verification ===');
  await fs.mkdir(ARTIFACT_DIR, { recursive: true });
  const rawVideoPath = path.resolve(ARTIFACT_DIR, 'sample-18s-speaker.mp4');
  const exportedMp4Path = path.resolve(ARTIFACT_DIR, 'exported-smart-video.mp4');

  // 1. Create a real 18.5s (>15s) video file and stream-upload to /api/smart-video/upload
  await generateSynthetic18sVideo(rawVideoPath);
  const rawBytes = await fs.readFile(rawVideoPath);

  const uploadRes = await fetch(`${BASE_URL}/api/smart-video/upload`, {
    method: 'POST',
    headers: {
      'Content-Type': 'video/mp4',
      'X-File-Name': encodeURIComponent('persian-speech-18s.mp4'),
    },
    body: rawBytes,
  });
  const uploadJson = (await uploadRes.json()) as {
    video?: {
      videoId: string;
      originalFilename: string;
      mediaUrl: string;
      durationSec: number;
      width: number;
      height: number;
      fps: number;
      hasAudio: boolean;
      fileSizeBytes: number;
    };
    error?: string;
  };
  assert.equal(uploadRes.status, 200, `Upload failed: ${uploadJson.error}`);
  assert.ok(uploadJson.video, 'Upload must return video metadata');
  const video = uploadJson.video;
  assert.ok(video.durationSec >= 18.0, `Expected duration >= 18s without 15s limit, got ${video.durationSec}`);
  console.log(`PASS [1/6]: Stream-uploaded ${video.durationSec.toFixed(2)}s video (${video.width}x${video.height} @ ${video.fps}fps) -> ${video.videoId}`);

  // 2. Verify HTTP byte-range streaming (206 Partial Content) & FFmpeg frame thumbnail extraction
  const rangeRes = await fetch(`${BASE_URL}${video.mediaUrl}`, {
    headers: { Range: 'bytes=0-32767' },
  });
  assert.equal(rangeRes.status, 206, 'Media endpoint must support HTTP 206 byte-range seeking');
  const thumbRes = await fetch(`${BASE_URL}/api/smart-video/thumb/${encodeURIComponent(video.videoId)}?t=9.2`);
  assert.equal(thumbRes.status, 200, 'Thumbnail endpoint must succeed');
  const thumbBuf = Buffer.from(await thumbRes.arrayBuffer());
  assert.ok(thumbBuf.length > 2000, 'Extracted frame JPEG should be valid and non-empty');
  console.log(`PASS [2/6]: HTTP Range streaming (206) & JPEG thumbnail extraction (${thumbBuf.length} bytes) verified.`);

  // 3. Build multi-scene Persian project >15s testing all 4 visual modes + ZWNJ + joined می/نمی + timeline trim & speed
  const sceneDefs: Array<Omit<SmartVideoScene, 'words'>> = [
    {
      id: 'sv-test-1',
      index: 1,
      sourceStartSec: 0.3, // Trimmed start from 0.0 -> 0.3
      sourceEndSec: 4.5,
      speed: 1.0,
      excluded: false,
      visualMode: 'user_full',
      spokenText: 'اگه هنوز برای برنامه‌ریزی فروش و انبارداری وقت زیادی میذاری این ویدیو رو ببین.',
      keywords: ['برنامه‌ریزی', 'فروش', 'انبارداری'],
      conceptNote: 'قلاب شروع مستقیم با گوینده',
      visualArchetype: 'spotlight_statement',
      graphicPosition: 'bottom',
      animationStartOffsetSec: 0.2,
      kicker: 'شروع گفتگو',
      headline: 'مدیریت یکپارچه فروش',
      subline: 'همه سفارش‌ها در یک نگاه',
      diagramNodes: ['سفارش آنلاین', 'انبار', 'فاکتور'],
      accentMetricLabel: 'داده واقعی',
      svgIconId: 'ai_agent',
      emojis: [],
      soundEvent: 'whoosh',
      sfxGain: 0.65,
    },
    {
      id: 'sv-test-2',
      index: 2,
      sourceStartSec: 4.5,
      sourceEndSec: 9.8,
      speed: 1.25, // Speed edit applied! (5.3s / 1.25 = 4.24s)
      excluded: false,
      visualMode: 'user_with_overlay',
      spokenText: 'ایجنت هوشمند میتونه درخواست‌ها رو سریع دسته بندی کنه و خطای انسانی نمیکنه.',
      keywords: ['ایجنت', 'هوشمند', 'درخواست‌ها'],
      conceptNote: 'دیاگرام اتصال روی تصویر گوینده',
      visualArchetype: 'connected_network',
      graphicPosition: 'top',
      animationStartOffsetSec: 0.15,
      kicker: 'اتصال سیستم‌ها',
      headline: 'معماری ایجنت و فروش',
      subline: 'هماهنگی لحظه‌ای بین سایت و صندوق حضوری',
      diagramNodes: ['وب‌سایت', 'ایجنت هوشمند', 'صندوق POS'],
      accentMetricLabel: 'همگام‌سازی',
      svgIconId: 'integration',
      emojis: [
        {
          id: 'e1',
          emoji: '⚡',
          svgIconId: 'speed',
          label: 'سرعت',
          motionBehavior: 'float',
        },
      ],
      soundEvent: 'connection',
      sfxGain: 0.7,
    },
    {
      id: 'sv-test-3',
      index: 3,
      sourceStartSec: 9.8,
      sourceEndSec: 14.3,
      speed: 1.0,
      excluded: false,
      visualMode: 'split_focus',
      spokenText: 'توی تجربه لاوین گالری دیدیم که گزارش‌های لحظه‌ای چطور تصمیم‌گیری رو راحت‌تر میکنه.',
      keywords: ['لاوین', 'گزارش‌های', 'تصمیم‌گیری'],
      conceptNote: 'نمای ترکیبی تصویر کاربر و نمودار',
      visualArchetype: 'growth_curve',
      graphicPosition: 'top',
      animationStartOffsetSec: 0.15,
      kicker: 'تحلیل عملکرد',
      headline: 'تصمیم‌گیری بر پایه داده',
      subline: 'شفافیت کامل در لحظه برای مدیران',
      diagramNodes: ['ثبت رویداد', 'تحلیل', 'داشبورد'],
      accentMetricLabel: 'تجربه واقعی',
      svgIconId: 'analytics',
      emojis: [],
      soundEvent: 'chime',
      sfxGain: 0.65,
    },
    {
      id: 'sv-test-4',
      index: 4,
      sourceStartSec: 14.3,
      sourceEndSec: 18.4,
      speed: 1.0,
      excluded: false,
      visualMode: 'motion_full',
      spokenText: 'با اتوماسیون اصولی سیستم‌ها به هم وصل میشن و کارها بدون دوباره کاری جلو میره.',
      keywords: ['اتوماسیون', 'سیستم‌ها'],
      conceptNote: 'موشن‌گرافیک تمام‌صفحه همراه با ادامه صدای گوینده',
      visualArchetype: 'workflow_automation',
      graphicPosition: 'middle',
      animationStartOffsetSec: 0.1,
      kicker: 'جمع‌بندی معماری',
      headline: 'اتوماسیون واقعی کسب‌وکار',
      subline: 'از ثبت سفارش تا گزارش‌گیری خودکار',
      diagramNodes: ['ورودی', 'پردازش AI', 'گزارش'],
      accentMetricLabel: '۲۴/۷ پایدار',
      svgIconId: 'workflow',
      emojis: [],
      soundEvent: 'signature',
      sfxGain: 0.7,
    },
  ];

  const scenes: SmartVideoScene[] = sceneDefs.map((s) => ({
    ...s,
    words: reconcileSceneWordTimings(
      s.spokenText,
      undefined,
      s.sourceStartSec,
      s.sourceEndSec,
      s.keywords
    ),
  }));

  // Assert Persian typography integrity inside words
  const allTokens = scenes.flatMap((s) => s.words.map((w) => w.text));
  assert.ok(allTokens.includes('برنامه‌ریزی'), 'Compound ZWNJ word «برنامه‌ریزی» must stay intact');
  assert.ok(allTokens.includes('درخواست‌ها'), 'Plural ZWNJ word «درخواست‌ها» must stay intact');
  assert.ok(allTokens.includes('میتونه'), 'Verb «میتونه» must stay joined');
  assert.ok(!allTokens.includes('می') && !allTokens.includes('نمی'), 'No split می/نمی prefix tokens allowed');
  console.log('PASS [3/6]: Persian RTL/ZWNJ + joined می/نمی word integrity verified across scenes.');

  // 4. Build edited audio WAV with trim + 1.25x speed + noise reduction + clarity + SFX
  const buildAudioRes = await fetch(`${BASE_URL}/api/smart-video/build-audio`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      videoId: video.videoId,
      scenes,
      audioSettings: {
        ...DEFAULT_SMART_AUDIO_SETTINGS,
        noiseReduction: true,
        voiceClarity: true,
        sfxEnabled: true,
        sfxVolume: 0.4,
      },
    }),
  });
  const audioJson = (await buildAudioRes.json()) as {
    audioUrl?: string;
    totalDurationSec?: number;
    error?: string;
  };
  assert.equal(buildAudioRes.status, 200, `build-audio failed: ${audioJson.error}`);
  assert.ok(audioJson.audioUrl, 'build-audio must return audioUrl');
  // Expected duration: (4.2) + (5.3 / 1.25 = 4.24) + (4.5) + (4.1) = ~17.04s
  assert.ok(
    (audioJson.totalDurationSec ?? 0) > 16.0 && (audioJson.totalDurationSec ?? 0) < 18.0,
    `Expected edited audio ~17.04s, got ${audioJson.totalDurationSec}`
  );
  console.log(`PASS [4/6]: FFmpeg edited audio built cleanly (${audioJson.totalDurationSec?.toFixed(2)}s > 15s, with trim+speed+SFX).`);

  // 5. Render full 1080x1920 30fps H.264 MP4 via Remotion + FFmpeg
  const project: SmartVideoProject = {
    id: `svp-e2e-${Date.now()}`,
    createdAt: new Date().toISOString(),
    title: 'تدوین هوشمند تست ۱۸ ثانیه‌ای',
    topicAngle: 'اتوماسیون فروش و انبار',
    credibilityLabel: 'اجرا و راستی‌آزمایی شده',
    video,
    fullTranscript: scenes.map((s) => s.spokenText).join(' '),
    style: 'luxury_kinetic_typography',
    colorPalette: 'champagne_midnight',
    subtitleSettings: {
      ...DEFAULT_SUBTITLE_SETTINGS,
      mode: 'keyword_highlight',
    },
    audioSettings: {
      ...DEFAULT_SMART_AUDIO_SETTINGS,
      noiseReduction: true,
      voiceClarity: true,
      sfxEnabled: true,
    },
    scenes,
    editedAudioUrl: audioJson.audioUrl,
    totalEditedDurationSec: audioJson.totalDurationSec,
    stepCompleted: 7,
  };

  const exportStartRes = await fetch(`${BASE_URL}/api/smart-video/export-mp4`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project }),
  });
  const exportStartJson = (await exportStartRes.json()) as { jobId?: string; error?: string };
  assert.equal(exportStartRes.status, 200, `export-mp4 start failed: ${exportStartJson.error}`);
  const jobId = exportStartJson.jobId!;

  let done = false;
  let lastStage = '';
  let transientPollErrors = 0;
  for (let i = 0; i < 240; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    let poll: {
      status: string;
      progressPct: number;
      stageLabel: string;
      error?: string;
    };
    try {
      const pollRes = await fetch(`${BASE_URL}/api/smart-video/export-mp4/${encodeURIComponent(jobId)}`);
      if (!pollRes.ok) {
        transientPollErrors++;
        if (transientPollErrors > 6) {
          throw new Error(`Poll failed with HTTP ${pollRes.status}`);
        }
        continue;
      }
      poll = (await pollRes.json()) as {
        status: string;
        progressPct: number;
        stageLabel: string;
        error?: string;
      };
      transientPollErrors = 0;
    } catch (pollErr) {
      transientPollErrors++;
      if (transientPollErrors > 6) throw pollErr;
      continue;
    }
    if (poll.stageLabel !== lastStage) {
      lastStage = poll.stageLabel;
      console.log(`   Render progress: ${poll.progressPct}% — ${poll.status}`);
    }
    if (poll.status === 'done') {
      done = true;
      break;
    }
    if (poll.status === 'error') {
      throw new Error(`Render failed: ${poll.error}`);
    }
  }
  assert.ok(done, 'MP4 render did not complete within timeout');

  const dlRes = await fetch(`${BASE_URL}/api/smart-video/export-mp4/${encodeURIComponent(jobId)}/download`);
  assert.equal(dlRes.status, 200, 'Download MP4 must succeed');
  const mp4Buf = Buffer.from(await dlRes.arrayBuffer());
  assert.ok(mp4Buf.length > 100_000, 'Exported MP4 should be substantial');
  await fs.writeFile(exportedMp4Path, mp4Buf);

  // 6. Verify output MP4 streams via ffprobe & extract visual inspection frames
  const { stdout: probeOut } = await execFileAsync(
    'ffprobe',
    ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', exportedMp4Path],
    { shell: false, timeout: 30_000 }
  );
  const probe = JSON.parse(probeOut) as {
    streams: Array<{ codec_type: string; codec_name: string; width?: number; height?: number; r_frame_rate?: string }>;
    format: { duration?: string };
  };
  const vStream = probe.streams.find((s) => s.codec_type === 'video');
  const aStream = probe.streams.find((s) => s.codec_type === 'audio');
  const outDuration = Number(probe.format.duration || 0);

  assert.ok(vStream, 'Output MP4 missing video stream');
  assert.ok(aStream, 'Output MP4 missing audio stream');
  assert.equal(vStream.width, 1080, `Expected width 1080, got ${vStream.width}`);
  assert.equal(vStream.height, 1920, `Expected height 1920, got ${vStream.height}`);
  assert.equal(vStream.codec_name, 'h264', `Expected H.264, got ${vStream.codec_name}`);
  assert.equal(aStream.codec_name, 'aac', `Expected AAC, got ${aStream.codec_name}`);
  assert.ok(outDuration > 16.0, `Expected final MP4 duration > 16s, got ${outDuration}`);

  // Extract 4 inspection frames matching all 4 visual modes
  const timestamps = [
    { name: 'frame_1_user_full.png', t: '1.8' },
    { name: 'frame_2_user_overlay.png', t: '6.2' },
    { name: 'frame_3_split_focus.png', t: '10.6' },
    { name: 'frame_4_motion_full.png', t: '15.2' },
  ];
  for (const ts of timestamps) {
    await execFileAsync(
      'ffmpeg',
      ['-y', '-ss', ts.t, '-i', exportedMp4Path, '-frames:v', '1', path.resolve(ARTIFACT_DIR, ts.name)],
      { shell: false, timeout: 30_000 }
    );
  }

  console.log(
    `PASS [5/6]: Exported 1080x1920 H.264+AAC MP4 verified (${outDuration.toFixed(2)}s, ${(mp4Buf.length / 1024 / 1024).toFixed(2)} MB).`
  );
  console.log(`PASS [6/6]: Inspection PNG frames saved to ${ARTIFACT_DIR}`);
}

runVerification().catch((err) => {
  console.error('SMART VIDEO VERIFICATION FAILED:', err);
  process.exit(1);
});
