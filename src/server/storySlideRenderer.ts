import fs from 'node:fs/promises';
import path from 'node:path';
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer';
import type { StoryImageSlide } from '../types/studio.ts';
import {
  normalizeAndRepairPersianText,
  validatePersianTypography,
} from '../utils/persianTypography.ts';
import {
  findHeadlessBrowserExecutable,
  getRemotionBundleServeUrl,
} from './remotionRenderer.ts';

const STORY_IMAGES_DIR = path.resolve(process.cwd(), 'data', 'story-images');

function assertInsideDir(baseDir: string, targetPath: string): void {
  if (!targetPath.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid file path boundary.');
  }
}

export function validateAndRepairStorySlide(slide: StoryImageSlide): {
  slide: StoryImageSlide;
  warnings: string[];
} {
  const warnings: string[] = [];

  const headlineCheck = validatePersianTypography(slide.headline || '', {
    maxChars: 130,
    maxLines: 4,
    estimatedCharsPerLine: 26,
  });
  const bodyCheck = validatePersianTypography(slide.body || '', {
    maxChars: 280,
    maxLines: 7,
    estimatedCharsPerLine: 40,
  });
  const kickerCheck = validatePersianTypography(slide.kicker || '', { maxChars: 60 });
  const highlightCheck = validatePersianTypography(slide.highlightNote || '', { maxChars: 180 });
  const ctaCheck = validatePersianTypography(slide.cta || '', { maxChars: 140 });

  for (const check of [headlineCheck, bodyCheck, kickerCheck, highlightCheck, ctaCheck]) {
    for (const issue of check.issues) {
      if (
        issue.code === 'TEXT_OVERFLOW' ||
        issue.code === 'BROKEN_RTL_PUNCTUATION' ||
        issue.code === 'SPLIT_PREFIX_ON_WRAP'
      ) {
        warnings.push(issue.message);
      }
    }
  }

  const repairedSlide: StoryImageSlide = {
    ...slide,
    kicker: kickerCheck.repairedText,
    headline: headlineCheck.repairedText,
    body: bodyCheck.repairedText,
    highlightNote: highlightCheck.repairedText,
    cta: ctaCheck.repairedText,
    credibilityLabel: normalizeAndRepairPersianText(
      slide.credibilityLabel || 'تحلیل فنی'
    ) as StoryImageSlide['credibilityLabel'],
    diagramNodes: (Array.isArray(slide.diagramNodes) ? slide.diagramNodes : []).map((n) =>
      normalizeAndRepairPersianText(n)
    ),
    typographyWarnings: warnings.length > 0 ? warnings : undefined,
  };

  return { slide: repairedSlide, warnings };
}

export async function getStoryImageFilePath(filename: string): Promise<string | null> {
  if (!/^[a-zA-Z0-9_-]+\.png$/.test(filename)) return null;
  const fullPath = path.resolve(STORY_IMAGES_DIR, filename);
  assertInsideDir(STORY_IMAGES_DIR, fullPath);
  try {
    await fs.access(fullPath);
    return fullPath;
  } catch {
    return null;
  }
}

export async function renderStorySlidePngToFile(
  rawSlide: StoryImageSlide,
  filePrefix = 'story'
): Promise<{
  slide: StoryImageSlide;
  filename: string;
  imageUrl: string;
  outputPath: string;
}> {
  const { slide: validatedSlide } = validateAndRepairStorySlide(rawSlide);

  await fs.mkdir(STORY_IMAGES_DIR, { recursive: true });
  const safePrefix = filePrefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'story';
  const filename = `${safePrefix}-s${validatedSlide.slideNumber}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 6)}.png`;
  const outputPath = path.resolve(STORY_IMAGES_DIR, filename);
  assertInsideDir(STORY_IMAGES_DIR, outputPath);

  const [serveUrl, browserExecutable] = await Promise.all([
    getRemotionBundleServeUrl(),
    findHeadlessBrowserExecutable(),
  ]);

  const browser = await openBrowser('chrome', {
    browserExecutable,
    chromiumOptions: { enableMultiProcessOnLinux: true },
  });

  try {
    const composition = await selectComposition({
      serveUrl,
      id: 'StorySlide',
      inputProps: { slide: validatedSlide },
      puppeteerInstance: browser,
    });

    await renderStill({
      composition,
      serveUrl,
      output: outputPath,
      frame: 0,
      imageFormat: 'png',
      inputProps: { slide: validatedSlide },
      puppeteerInstance: browser,
    });
  } finally {
    await browser.close({ silent: true });
  }

  const imageUrl = `/api/studio/story-images/${filename}`;
  return {
    slide: {
      ...validatedSlide,
      renderedImageUrl: imageUrl,
    },
    filename,
    imageUrl,
    outputPath,
  };
}

export async function renderFiveStorySlidesPngs(
  rawSlides: StoryImageSlide[],
  packPrefix = `pack-${Date.now()}`
): Promise<StoryImageSlide[]> {
  await fs.mkdir(STORY_IMAGES_DIR, { recursive: true });

  const [serveUrl, browserExecutable] = await Promise.all([
    getRemotionBundleServeUrl(),
    findHeadlessBrowserExecutable(),
  ]);

  const browser = await openBrowser('chrome', {
    browserExecutable,
    chromiumOptions: { enableMultiProcessOnLinux: true },
  });

  const safePrefix = packPrefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'pack';

  try {
    const renderedSlides: StoryImageSlide[] = [];
    for (const rawSlide of rawSlides) {
      const { slide: validatedSlide } = validateAndRepairStorySlide(rawSlide);
      const filename = `${safePrefix}-s${validatedSlide.slideNumber}-${Math.random()
        .toString(36)
        .slice(2, 6)}.png`;
      const outputPath = path.resolve(STORY_IMAGES_DIR, filename);
      assertInsideDir(STORY_IMAGES_DIR, outputPath);

      const composition = await selectComposition({
        serveUrl,
        id: 'StorySlide',
        inputProps: { slide: validatedSlide },
        puppeteerInstance: browser,
      });

      await renderStill({
        composition,
        serveUrl,
        output: outputPath,
        frame: 0,
        imageFormat: 'png',
        inputProps: { slide: validatedSlide },
        puppeteerInstance: browser,
      });

      renderedSlides.push({
        ...validatedSlide,
        renderedImageUrl: `/api/studio/story-images/${filename}`,
      });
    }

    return renderedSlides;
  } finally {
    await browser.close({ silent: true });
  }
}
