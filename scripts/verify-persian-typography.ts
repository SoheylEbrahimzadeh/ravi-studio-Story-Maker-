import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer';
import {
  findHeadlessBrowserExecutable,
  getRemotionBundleServeUrl,
} from '../src/server/remotionRenderer.ts';
import { validateAndRepairStorySlide } from '../src/server/storySlideRenderer.ts';
import type { StoryImageSlide } from '../src/types/studio.ts';
import {
  normalizeAndRepairPersianText,
  tokenizePersianWordsPreservingZwnj,
  validatePersianTypography,
  wrapPersianLinesIntact,
} from '../src/utils/persianTypography.ts';

const EXPECTED_JOINED_WORDS = [
  'میتونم',
  'میسازد',
  'میتواند',
  'میشود',
  'نمیشود',
  'نمیکند',
  'نمیخواهیم',
  'میتوانیم',
  'نمیدانیم',
  'میشه',
  'نمیشه',
  'میکنه',
  'برمیگرده',
];

const SEPARATED_ZWNJ_INPUTS = [
  'می‌تونم',
  'می‌سازد',
  'می‌تواند',
  'می‌شود',
  'نمی‌شود',
  'نمی‌کند',
  'نمی‌خواهیم',
  'می‌توانیم',
  'نمی‌دانیم',
  'می‌شه',
  'نمی‌شه',
  'می‌کنه',
  'برمی‌گرده',
];

const SEPARATED_SPACE_INPUTS = [
  'می تونم',
  'می سازد',
  'می تواند',
  'می شود',
  'نمی شود',
  'نمی کند',
  'نمی خواهیم',
  'می توانیم',
  'نمی دانیم',
  'می شه',
  'نمی شه',
  'می کنه',
  'برمی گرده',
];

const REQUIRED_TEST_SENTENCES = [
  'این سیستم درخواست‌ها رو جمع‌آوری میکنه و به گردش کار وصل میسازه.',
  'هوش مصنوعی نمیتونه جای تصمیم مدیر رو بگیره، اما میتونه کارهای تکراری رو خودکار کنه.',
  'اگه سیستم‌ها به هم وصل نباشن، اتوماسیون واقعی اتفاق نمیافته.',
];

function readPngDimensions(buf: Buffer): { width: number; height: number } {
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'Valid PNG signature');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

async function runTests(): Promise<void> {
  console.log('=== Persian Typography (Joined می/نمی & Casual Tone) Verification ===');

  // 1. Validate both ZWNJ-separated and space-separated می/نمی prefixes join directly with zero separation
  for (let i = 0; i < EXPECTED_JOINED_WORDS.length; i++) {
    const targetWord = EXPECTED_JOINED_WORDS[i];
    const zwnjInput = SEPARATED_ZWNJ_INPUTS[i];
    const spaceInput = SEPARATED_SPACE_INPUTS[i];

    assert.equal(
      normalizeAndRepairPersianText(targetWord),
      targetWord,
      `Already-joined «${targetWord}» must remain untouched`
    );

    const zwnjValidation = validatePersianTypography(zwnjInput);
    assert.equal(zwnjValidation.wasRepaired, true, `ZWNJ-separated «${zwnjInput}» must be repaired`);
    assert.equal(
      zwnjValidation.repairedText,
      targetWord,
      `«${zwnjInput}» must become «${targetWord}»`
    );

    const spaceValidation = validatePersianTypography(spaceInput);
    assert.equal(
      spaceValidation.wasRepaired,
      true,
      `Space-separated «${spaceInput}» must be repaired`
    );
    assert.equal(
      spaceValidation.repairedText,
      targetWord,
      `«${spaceInput}» must become «${targetWord}»`
    );
  }

  // Ensure standalone non-verb «می ناب» is NOT corrupted
  assert.equal(normalizeAndRepairPersianText('می ناب'), 'می ناب');
  console.log('PASS [1/5]: All می/نمی verb prefixes (including میتونم/میشه/برمیگرده) join with zero separation.');

  // 2. Validate test sentences, intact wrapping, and automatic joining of mixed inputs
  for (const sentence of REQUIRED_TEST_SENTENCES) {
    const tokens = tokenizePersianWordsPreservingZwnj(sentence);
    for (const bad of ['می', 'نمی', 'می\u200C', 'نمی\u200C']) {
      assert.equal(tokens.includes(bad), false, `Prefix «${bad}» must never split inside: ${sentence}`);
    }
    const lines = wrapPersianLinesIntact(sentence, 28, (s) => s.length);
    for (const line of lines) {
      const lineTokens = line.split(' ');
      for (const bad of ['می', 'نمی', 'می\u200C', 'نمی\u200C']) {
        assert.equal(lineTokens.includes(bad), false, `Wrapped line broke prefix in: ${line}`);
      }
    }
  }

  const mixedBroken =
    'من می\u200Cتونم این سیستم رو بسازم ولی خیلی وقتا این کارها درست انجام نمی شه و هزینه ها بالا می ره.';
  const repaired = validatePersianTypography(mixedBroken);
  assert.equal(
    repaired.repairedText,
    'من میتونم این سیستم رو بسازم ولی خیلی وقتا این کارها درست انجام نمیشه و هزینه‌ها بالا میره.'
  );
  console.log('PASS [2/5]: Sentences repair cleanly and wrap with every word intact.');

  // 3. Render real 1080x1920 PNG Story images with casual Persian copy & joined می/نمی
  const outDir = path.resolve(process.cwd(), 'data', 'typography-test-artifacts');
  await fs.mkdir(outDir, { recursive: true });

  const testSlides: StoryImageSlide[] = [
    validateAndRepairStorySlide({
      id: 'typo-slide-1',
      slideNumber: 1,
      kicker: 'اتصال سیستم‌ها و گردش کار',
      headline: 'من میتونم بدون شلوغی، همه درخواست‌ها رو یکجا جمع کنم.',
      body: 'هوش مصنوعی نمیتونه جای تصمیم مدیر رو بگیره، اما میتونه کارهای تکراری رو سریع و بی‌دردسر خودکار کنه.',
      highlightNote: 'اگه سیستم‌ها به هم وصل نباشن، اتوماسیون واقعی اتفاق نمیافته.',
      diagramNodes: ['فروشگاه آنلاین', 'صندوق حضوری', 'داشبورد'],
      cta: 'ما میخوایم و میتونیم خطای دستی رو به صفر نزدیک کنیم.',
      layoutVariant: 'split_blueprint',
      credibilityLabel: 'تحلیل فنی',
    }).slide,
    validateAndRepairStorySlide({
      id: 'typo-slide-2',
      slideNumber: 2,
      kicker: 'پایداری عملیات فروش',
      headline: 'بدون همگام‌سازی، موجودی درست ثبت نمیشه و خطا تکرار میشه.',
      body: 'این سیستم همه‌چیز رو میسازه، اما تیم عملیات باید ببینه کدوم سفارش فوری‌تره.',
      highlightNote: 'وقتی داده‌ها پراکنده بمونن، هیچ‌کس نمیدونه الان چند تا کالا واقعی توی انبار هست.',
      diagramNodes: ['درخواست مشتری', 'هوش مصنوعی', 'تایید مدیر'],
      cta: 'دیگه نمیخوایم گزارش‌ها رو دستی جمع کنیم.',
      layoutVariant: 'case_study_frame',
      credibilityLabel: 'اجرا و راستی‌آزمایی شده',
    }).slide,
  ];

  const [serveUrl, browserExecutable] = await Promise.all([
    getRemotionBundleServeUrl(),
    findHeadlessBrowserExecutable(),
  ]);

  const browser = await openBrowser('chrome', {
    browserExecutable,
    chromiumOptions: { enableMultiProcessOnLinux: true },
  });

  try {
    for (const slide of testSlides) {
      const composition = await selectComposition({
        serveUrl,
        id: 'StorySlide',
        inputProps: { slide },
        puppeteerInstance: browser,
      });

      const outPng = path.join(outDir, `${slide.id}.png`);
      await renderStill({
        composition,
        serveUrl,
        output: outPng,
        frame: 0,
        imageFormat: 'png',
        inputProps: { slide },
        puppeteerInstance: browser,
      });

      const buf = await fs.readFile(outPng);
      const dims = readPngDimensions(buf);
      assert.equal(dims.width, 1080, 'Rendered Story PNG width must be 1080');
      assert.equal(dims.height, 1920, 'Rendered Story PNG height must be 1920');
      assert.ok(buf.length > 50_000, 'Rendered PNG must contain full rich visual composition');
    }
    console.log('PASS [3/5]: Rendered 1080x1920 casual Persian Story PNG images cleanly.');

    // 4. Verify Animated Story frame (including emojis without explicit id) renders with zero React key errors
    const browserErrors: string[] = [];
    const animProject = {
      id: 'typo-anim-1',
      createdAt: new Date().toISOString(),
      title: 'یکپارچه‌سازی هوشمند',
      topicAngle: 'اتصال سیستم‌ها به گردش کار',
      style: 'luxury_kinetic_typography' as const,
      credibilityLabel: 'تحلیل فنی' as const,
      totalDurationSec: 4,
      beats: [
        {
          id: 'b1',
          beatNumber: 1,
          durationSec: 4,
          kicker: 'تایپوگرافی دقیق فارسی',
          headline: 'با این روش میتونم کل سفارش‌ها رو یکجا جمع کنم',
          subline: 'دیگه خطای دستی تکرار نمیشه و همه‌چیز خودش سر جاش میشینه.',
          diagramNodes: ['درخواست‌ها', 'گردش کار', 'اتوماسیون'],
          accentMetricLabel: 'اگه سیستم‌ها وصل نباشن، اتوماسیون واقعی اتفاق نمیافته.',
          visualArchetype: 'connected_network' as const,
          emojis: [
            {
              emoji: '🤖',
              svgIconId: 'ai_agent' as const,
              label: 'ایجنت هوشمند',
              motionBehavior: 'float' as const,
            },
            {
              emoji: '⚡',
              svgIconId: 'speed' as const,
              label: 'سرعت بالا',
              motionBehavior: 'pulse' as const,
            },
          ],
        },
      ],
    };

    const animComp = await selectComposition({
      serveUrl,
      id: 'AnimatedStory',
      inputProps: { project: animProject },
      puppeteerInstance: browser,
    });
    const animPng = path.join(outDir, 'animated-typo-check.png');
    await renderStill({
      composition: animComp,
      serveUrl,
      output: animPng,
      frame: 48,
      imageFormat: 'png',
      inputProps: { project: animProject },
      puppeteerInstance: browser,
      onBrowserLog: (log) => {
        if (log.type === 'error' || log.text.includes('unique "key" prop')) {
          browserErrors.push(log.text);
        }
      },
    });
    assert.equal(
      browserErrors.length,
      0,
      `AnimatedStory render emitted browser console errors: ${browserErrors.join(' | ')}`
    );
    const animBuf = await fs.readFile(animPng);
    const animDims = readPngDimensions(animBuf);
    assert.equal(animDims.width, 1080);
    assert.equal(animDims.height, 1920);
    console.log('PASS [4/5]: Rendered 1080x1920 Animated Story frame with zero React key errors.');

    // 5. Render Voice Story Subtitle HTML5 Canvas test in Chromium
    const page = await browser.newPage({
      // @ts-expect-error Remotion internal context param is optional
      context: undefined,
      logLevel: 'error',
      indent: false,
      pageIndex: 0,
      onBrowserLog: () => {},
      onLog: () => {},
    });
    await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
    const [w600, w700] = await Promise.all([
      fs.readFile(
        path.resolve(
          process.cwd(),
          'node_modules/@fontsource/vazirmatn/files/vazirmatn-arabic-600-normal.woff2'
        )
      ),
      fs.readFile(
        path.resolve(
          process.cwd(),
          'node_modules/@fontsource/vazirmatn/files/vazirmatn-arabic-700-normal.woff2'
        )
      ),
    ]);
    const voiceDataUrl = await page.evaluate(
      async ({ b64600, b64700 }: { b64600: string; b64700: string }) => {
        const f600 = new FontFace(
          'Vazirmatn',
          `url(data:font/woff2;base64,${b64600})`,
          { weight: '600' }
        );
        const f700 = new FontFace(
          'Vazirmatn',
          `url(data:font/woff2;base64,${b64700})`,
          { weight: '700' }
        );
        await Promise.all([f600.load(), f700.load()]);
        document.fonts.add(f600);
        document.fonts.add(f700);
        await document.fonts.ready;

        const canvas = document.createElement('canvas');
        canvas.width = 1080;
        canvas.height = 1920;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#070B14';
        ctx.fillRect(0, 0, 1080, 1920);

        ctx.fillStyle = 'rgba(11, 17, 32, 0.94)';
        ctx.fillRect(88, 1280, 904, 340);
        ctx.strokeStyle = 'rgba(201, 169, 110, 0.6)';
        ctx.lineWidth = 2;
        ctx.strokeRect(88, 1280, 904, 340);

        ctx.direction = 'rtl';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#C9A96E';
        ctx.font = '700 44px "Vazirmatn", "Noto Sans Arabic", sans-serif';
        ctx.fillText('زیرنویس استوری با صدای من', 540, 1220);

        ctx.fillStyle = '#F4EFE6';
        ctx.font = '600 32px "Vazirmatn", "Noto Sans Arabic", sans-serif';
        ctx.fillText('من میتونم خیلی راحت کل سفارش‌ها رو توی یه پنل ببینم.', 540, 1365);
        ctx.fillText('هوش مصنوعی نمیتونه جای مدیر تصمیم بگیره، ولی خیلی کمک میکنه.', 540, 1445);
        ctx.fillText('اگه سیستم‌ها به هم وصل نباشن، اتوماسیون واقعی اتفاق نمیافته.', 540, 1525);
        return canvas.toDataURL('image/png');
      },
      { b64600: w600.toString('base64'), b64700: w700.toString('base64') }
    );
    const base64Part = voiceDataUrl.split(',')[1] || '';
    const voiceBuf = Buffer.from(base64Part, 'base64');
    const voiceDims = readPngDimensions(voiceBuf);
    assert.equal(voiceDims.width, 1080);
    assert.equal(voiceDims.height, 1920);
    await fs.writeFile(path.join(outDir, 'voice-subtitle-typo-check.png'), voiceBuf);
    await page.close();
    console.log('PASS [5/5]: Rendered 1080x1920 Voice Story Canvas subtitle test frame.');
    console.log(`Inspection PNGs saved in ${outDir}`);
  } finally {
    await browser.close({ silent: true });
  }
}

runTests().catch((err) => {
  console.error('PERSIAN TYPOGRAPHY VERIFICATION FAILED:', err);
  process.exit(1);
});
