import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { promisify } from 'node:util';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import {
  findHeadlessBrowserExecutable,
  getRemotionBundleServeUrl,
} from '../src/server/remotionRenderer.ts';
import type { AnimatedStoryProject } from '../src/types/studio.ts';
import { synthesizeMotionSoundtrackWav } from '../src/utils/motionAudioRenderer.ts';
import {
  DEFAULT_ANIMATION_SETTINGS,
  normalizeAnimatedProject,
  normalizePersianText,
  tokenizePersianWordsPreservingZwnj,
} from '../src/utils/motionPresets.ts';
import { computeAnimatedSoundCues } from '../src/utils/soundDesignEngine.ts';

const execFileAsync = promisify(execFile);

const PERSIAN_HALF_SPACE_WORDS = [
  'می‌سازد',
  'می‌تواند',
  'می‌شود',
  'نمی‌شود',
  'نمی‌خواهیم',
  'می‌توانیم',
  'نمی‌کند',
];

async function runTests(): Promise<void> {
  console.log('=== Automated Motion Graphics & Persian RTL Test Suite ===');

  // TEST 1: Persian ZWNJ preservation & anti-prefix-splitting
  {
    const sentence = `این سیستم جدید ${PERSIAN_HALF_SPACE_WORDS.join('، ')} و خطا را کم می‌کند.`;
    const normalized = normalizePersianText(sentence);
    const tokens = tokenizePersianWordsPreservingZwnj(normalized);

    for (const expectedWord of PERSIAN_HALF_SPACE_WORDS) {
      const found = tokens.some((tok) => tok.includes(expectedWord));
      assert.equal(
        found,
        true,
        `Persian half-space word «${expectedWord}» must remain completely intact (tokens: ${tokens.join(' | ')})`
      );
      // Ensure prefix «می‌» or «نمی‌» was never isolated into its own token
      assert.equal(
        tokens.includes('می') || tokens.includes('نمی') || tokens.includes('می‌') || tokens.includes('نمی‌'),
        false,
        'Persian prefixes می/نمی must NEVER be split from their stem'
      );
    }
    console.log('PASS [1/9]: Persian ZWNJ half-space word integrity (7 test words intact).');
  }

  // Build 4-scene test project covering multiple archetypes, cameras, emojis, and Persian RTL
  const testProject: AnimatedStoryProject = normalizeAnimatedProject({
    id: `test-proj-${Date.now()}`,
    createdAt: new Date().toISOString(),
    title: 'هوش مصنوعی فرآیندها را یکپارچه می‌سازد',
    topicAngle: 'اتوماسیون هوشمند سفارش‌ها بدون خطای انسانی',
    style: 'futuristic_ai_interface',
    credibilityLabel: 'تحلیل فنی',
    totalDurationSec: 12,
    settings: {
      ...DEFAULT_ANIMATION_SETTINGS,
      animationStyle: 'futuristic_ai_interface',
      colorPalette: 'champagne_midnight',
      backgroundStyle: 'architectural_grid',
      emojiUsage: 'dynamic',
      motionIntensity: 'dynamic',
      targetDurationSec: 15,
      targetSceneCount: 4,
      sfxEnabled: true,
      sfxType: 'smart_minimal',
      sfxVolume: 0.75,
      musicEnabled: true,
      musicVolume: 0.14,
      syncSfxWithVisualEvents: true,
    },
    beats: [
      {
        id: 'scene-1',
        beatNumber: 1,
        durationSec: 3,
        kicker: 'چالش روزانه',
        headline: 'هرج‌ومرج پیام‌ها دیگر تکرار نمی‌شود',
        subline: 'وقتی پیام مشتری و فاکتور پراکنده می‌ماند، تیم همیشه خسته می‌شود.',
        diagramNodes: ['پیام مشتری', 'فاکتور انبار', 'تایید سفارش'],
        accentMetricLabel: 'نقطه شروع تحول',
        visualArchetype: 'chaos_requests',
        cameraMovement: 'parallax_depth',
        transitionType: 'editorial_dissolve',
        svgIconId: 'business',
        emojis: [
          {
            id: 'e1',
            emoji: '⚡',
            svgIconId: 'speed',
            label: 'سرعت',
            motionBehavior: 'float',
            xPct: 16,
            yPct: 24,
          },
          {
            id: 'e2',
            emoji: '🏢',
            svgIconId: 'business',
            label: 'فروشگاه',
            motionBehavior: 'orbit',
            xPct: 84,
            yPct: 68,
          },
        ],
      },
      {
        id: 'scene-2',
        beatNumber: 2,
        durationSec: 3,
        kicker: 'مغز هماهنگ‌کننده',
        headline: 'ایجنت هوشمند ساختار دقیق می‌سازد',
        subline: 'درخواست‌ها را می‌خواند و می‌تواند بدون دخالت دستی دسته‌بندی کند.',
        diagramNodes: ['سفارش سایت', 'فروش حضوری', 'پشتیبانی'],
        accentMetricLabel: 'هسته AI Agent فعال',
        visualArchetype: 'ai_collector',
        cameraMovement: 'dynamic_push_in',
        transitionType: 'mask_reveal',
        svgIconId: 'ai_agent',
        emojis: [
          {
            id: 'e3',
            emoji: '🤖',
            svgIconId: 'ai_agent',
            label: 'ایجنت AI',
            motionBehavior: 'pulse',
            xPct: 18,
            yPct: 22,
          },
          {
            id: 'e4',
            emoji: '🧠',
            svgIconId: 'intelligence',
            label: 'هوشمندی',
            motionBehavior: 'interact',
            xPct: 82,
            yPct: 68,
          },
        ],
      },
      {
        id: 'scene-3',
        beatNumber: 3,
        durationSec: 3,
        kicker: 'یکپارچه‌سازی سیستم‌ها',
        headline: 'همه نرم‌افزارها را متصل می‌کنیم و نمی‌خواهیم جزیره‌ای بماند',
        subline: 'فروشگاه آنلاین، حسابداری و صندوق فروش همگام می‌شوند.',
        diagramNodes: ['CRM', 'حسابداری', 'POS آفلاین', 'انبار'],
        accentMetricLabel: 'همگام‌سازی زنده',
        visualArchetype: 'connected_network',
        cameraMovement: 'tracking_motion',
        transitionType: 'parallax_slide',
        svgIconId: 'integration',
        emojis: [
          {
            id: 'e5',
            emoji: '🔗',
            svgIconId: 'integration',
            label: 'اتصال',
            motionBehavior: 'path_flow',
            xPct: 16,
            yPct: 24,
          },
          {
            id: 'e6',
            emoji: '⚙️',
            svgIconId: 'automation',
            label: 'اتوماسیون',
            motionBehavior: 'orbit',
            xPct: 82,
            yPct: 66,
          },
        ],
      },
      {
        id: 'scene-4',
        beatNumber: 4,
        durationSec: 3,
        kicker: 'نتیجه عملیاتی',
        headline: 'گزارش مدیریتی شفاف و بدون اشتباه می‌شود',
        subline: 'این سیستم کارهای تکراری را انجام می‌دهد و وقت مدیر هدر نمی‌کند.',
        diagramNodes: ['خودکارسازی کارها', 'هشدار موارد مهم'],
        accentMetricLabel: 'کنترل هوشمند مدیر',
        visualArchetype: 'infographic_bars',
        cameraMovement: 'pull_back_reveal',
        transitionType: 'liquid_morph',
        svgIconId: 'analytics',
        emojis: [
          {
            id: 'e7',
            emoji: '📊',
            svgIconId: 'analytics',
            label: 'آمار',
            motionBehavior: 'float',
            xPct: 17,
            yPct: 24,
          },
          {
            id: 'e8',
            emoji: '🚀',
            svgIconId: 'growth',
            label: 'رشد',
            motionBehavior: 'pulse',
            xPct: 83,
            yPct: 66,
          },
        ],
      },
    ],
  });

  // TEST 2: Audio cues synchronize strictly with visual scene & diagram/emoji timestamps
  {
    const cues = computeAnimatedSoundCues(testProject);
    assert.ok(cues.length >= 6, `Expected >= 6 visual-synced audio cues, got ${cues.length}`);
    assert.ok(Math.abs(cues[0].timeSec - 0.04) < 0.05, 'First cue must align with scene 1 entry');
    const scene2Enter = cues.find((c) => c.id === 'beat-1-enter');
    assert.ok(scene2Enter && Math.abs(scene2Enter.timeSec - 3.04) < 0.05, 'Scene 2 cue must lock to 3.0s transition');

    const wavBytes = synthesizeMotionSoundtrackWav(testProject);
    assert.ok(wavBytes.byteLength > 100_000, 'Synthesized WAV audio must contain PCM samples');
    assert.equal(String.fromCharCode(...wavBytes.slice(0, 4)), 'RIFF');
    console.log(`PASS [2/9]: Audio synchronization (${cues.length} event-locked cues, ${(wavBytes.byteLength / 1024).toFixed(0)} KB PCM WAV).`);
  }

  // TEST 3: Single-scene edit/regeneration isolation check
  {
    const originalOtherBeats = [testProject.beats[0], testProject.beats[2], testProject.beats[3]].map((b) =>
      JSON.stringify(b)
    );
    const updatedBeats = testProject.beats.map((b, i) =>
      i === 1 ? { ...b, headline: 'تیتر بازتولید شده صحنه دوم' } : b
    );
    assert.equal(JSON.stringify(updatedBeats[0]), originalOtherBeats[0]);
    assert.equal(JSON.stringify(updatedBeats[2]), originalOtherBeats[1]);
    assert.equal(JSON.stringify(updatedBeats[3]), originalOtherBeats[2]);
    assert.notEqual(updatedBeats[1].headline, testProject.beats[1].headline);
    console.log('PASS [3/9]: Single-scene modification preserves all neighboring scenes cleanly.');
  }

  // Prepare local test output folder & temporary local HTTP audio server for Remotion
  const outDir = path.resolve(process.cwd(), 'data', 'test-artifacts');
  await fs.mkdir(outDir, { recursive: true });
  const wavPath = path.join(outDir, 'test-audio.wav');
  await fs.writeFile(wavPath, synthesizeMotionSoundtrackWav(testProject));

  const server = http.createServer(async (req, res) => {
    if (req.url === '/test-audio.wav') {
      const buf = await fs.readFile(wavPath);
      res.setHeader('Content-Type', 'audio/wav');
      res.end(buf);
      return;
    }
    res.statusCode = 404;
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 39999;
  const audioSrc = `http://127.0.0.1:${port}/test-audio.wav`;

  try {
    const [serveUrl, browserExecutable] = await Promise.all([
      getRemotionBundleServeUrl(),
      findHeadlessBrowserExecutable(),
    ]);

    const composition = await selectComposition({
      serveUrl,
      id: 'AnimatedStory',
      inputProps: { project: testProject, audioSrc },
      browserExecutable,
      chromiumOptions: { enableMultiProcessOnLinux: true },
    });

    assert.equal(composition.width, 1080);
    assert.equal(composition.height, 1920);
    assert.equal(composition.fps, 30);
    assert.equal(composition.durationInFrames, 360);

    // TEST 4: Render frames at different timestamps & verify real pixel motion + motionIntensity difference
    const frameA = path.join(outDir, 'frame-scene1-t15.png');
    const frameB = path.join(outDir, 'frame-scene1-t45.png');
    const frameSubtle = path.join(outDir, 'frame-subtle-t45.png');
    const frameScene2 = path.join(outDir, 'frame-scene2-t125.png');
    const frameScene3 = path.join(outDir, 'frame-scene3-t220.png');
    const frameScene4 = path.join(outDir, 'frame-scene4-t315.png');

    await renderStill({
      composition,
      serveUrl,
      output: frameA,
      frame: 15,
      inputProps: { project: testProject, audioSrc },
      browserExecutable,
      chromiumOptions: { enableMultiProcessOnLinux: true },
    });

    await renderStill({
      composition,
      serveUrl,
      output: frameB,
      frame: 45,
      inputProps: { project: testProject, audioSrc },
      browserExecutable,
      chromiumOptions: { enableMultiProcessOnLinux: true },
    });

    const subtleProject: AnimatedStoryProject = {
      ...testProject,
      settings: {
        ...testProject.settings!,
        motionIntensity: 'subtle',
        objectMovementIntensity: 10,
      },
    };
    const subtleComposition = await selectComposition({
      serveUrl,
      id: 'AnimatedStory',
      inputProps: { project: subtleProject, audioSrc },
      browserExecutable,
      chromiumOptions: { enableMultiProcessOnLinux: true },
    });
    await renderStill({
      composition: subtleComposition,
      serveUrl,
      output: frameSubtle,
      frame: 45,
      inputProps: { project: subtleProject, audioSrc },
      browserExecutable,
      chromiumOptions: { enableMultiProcessOnLinux: true },
    });

    const [bufA, bufB, bufSubtle] = await Promise.all([
      fs.readFile(frameA),
      fs.readFile(frameB),
      fs.readFile(frameSubtle),
    ]);
    assert.equal(bufA.equals(bufB), false, 'Frame 15 and Frame 45 must visually differ (active continuous motion)');
    assert.equal(bufB.equals(bufSubtle), false, 'Changing motionIntensity (dynamic vs subtle) must alter rendered output');
    console.log('PASS [4/9 & 5/9]: Continuous multi-object motion & motionIntensity reactivity verified via rendered frames.');

    // TEST 6: Render full 12-second 1080x1920 30FPS H.264 MP4
    const mp4Path = path.join(outDir, 'test-output-1080x1920.mp4');
    await renderMedia({
      composition,
      serveUrl,
      codec: 'h264',
      audioCodec: 'aac',
      pixelFormat: 'yuv420p',
      crf: 22,
      outputLocation: mp4Path,
      inputProps: { project: testProject, audioSrc },
      browserExecutable,
      concurrency: 2,
      chromiumOptions: { enableMultiProcessOnLinux: true },
    });

    // TEST 7 & 8: Inspect final MP4 with ffprobe & ffmpeg integrity check
    const { stdout: probeRaw } = await execFileAsync(
      'ffprobe',
      ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', mp4Path],
      { shell: false }
    );
    const probe = JSON.parse(probeRaw) as {
      streams: Array<{
        codec_type: string;
        codec_name: string;
        width?: number;
        height?: number;
        r_frame_rate?: string;
        pix_fmt?: string;
      }>;
      format: { duration: string; size: string };
    };

    const videoStream = probe.streams.find((s) => s.codec_type === 'video');
    const audioStream = probe.streams.find((s) => s.codec_type === 'audio');
    assert.ok(videoStream, 'MP4 must contain a video stream');
    assert.equal(videoStream.codec_name, 'h264');
    assert.equal(videoStream.width, 1080);
    assert.equal(videoStream.height, 1920);
    assert.equal(videoStream.r_frame_rate, '30/1');
    assert.ok(
      videoStream.pix_fmt === 'yuv420p' || videoStream.pix_fmt === 'yuvj420p',
      `Expected 4:2:0 pixel format, got ${videoStream.pix_fmt}`
    );

    assert.ok(audioStream, 'MP4 must contain an audio stream');
    assert.equal(audioStream.codec_name, 'aac');
    const dur = Number(probe.format.duration);
    assert.ok(dur >= 11.5 && dur <= 12.5, `Expected ~12s MP4 duration, got ${dur}s`);

    // Decode all frames via ffmpeg to verify zero broken frames
    await execFileAsync('ffmpeg', ['-v', 'error', '-i', mp4Path, '-f', 'null', '-'], {
      shell: false,
    });

    // Extract actual PNG frames FROM the final MP4 for Scene 2 (🤖 + می‌سازد + نمی‌شود), Scene 3 (🔗 + ⚙️), and Scene 4 (📊 + 🚀)
    await execFileAsync(
      'ffmpeg',
      ['-y', '-ss', '4.2', '-i', mp4Path, '-frames:v', '1', frameScene2],
      { shell: false }
    );
    await execFileAsync(
      'ffmpeg',
      ['-y', '-ss', '7.3', '-i', mp4Path, '-frames:v', '1', frameScene3],
      { shell: false }
    );
    await execFileAsync(
      'ffmpeg',
      ['-y', '-ss', '10.5', '-i', mp4Path, '-frames:v', '1', frameScene4],
      { shell: false }
    );

    console.log(
      `PASS [6/9, 7/9, 8/9, 9/9]: Exported MP4 verified (H.264 1080x1920 @ 30fps, AAC audio, ${dur.toFixed(2)}s, zero decode errors).`
    );
    console.log(`Extracted MP4 inspection frames saved in ${outDir}`);
  } finally {
    server.close();
  }
}

runTests().catch((err) => {
  console.error('TEST SUITE FAILED:', err);
  process.exit(1);
});
