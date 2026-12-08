import type {
  AnimatedBeat,
  AnimatedStoryProject,
  StoryImageSlide,
  StoryLayoutVariant,
  VoiceScriptSegment,
  VoiceStoryProject,
} from '../types/studio.ts';
import {
  normalizeAndRepairPersianText,
  toPersianDigitsSafe,
  wrapPersianLinesIntact,
} from './persianTypography.ts';

export const STORY_W = 1080;
export const STORY_H = 1920;

export const LUXURY_BACKDROP_URLS: Record<StoryLayoutVariant, string> = {
  editorial_monolith: '/src/assets/images/luxury_tech_server_1796415166620.jpg',
  split_blueprint: '/src/assets/images/luxury_ai_abstract_1796415166386.jpg',
  spotlight_insight: '/src/assets/images/luxury_architect_studio_1796415166590.jpg',
  case_study_frame: '/src/assets/images/luxury_retail_pos_1796415166323.jpg',
  executive_cta: '/src/assets/images/luxury_editorial_light_1796415166530.jpg',
};

export const ALL_BACKDROP_LIST = [
  { id: 'luxury_tech_server', label: 'فضای کاری مینیمال شبانه', url: LUXURY_BACKDROP_URLS.editorial_monolith },
  { id: 'luxury_ai_abstract', label: 'معماری شیشه‌ای و داده', url: LUXURY_BACKDROP_URLS.split_blueprint },
  { id: 'luxury_architect_studio', label: 'میز استودیو و نور معماری', url: LUXURY_BACKDROP_URLS.spotlight_insight },
  { id: 'luxury_retail_pos', label: 'پیشخوان مدرن فروش و POS', url: LUXURY_BACKDROP_URLS.case_study_frame },
  { id: 'luxury_editorial_light', label: 'نورپردازی ادیتوریال مینیمال', url: LUXURY_BACKDROP_URLS.executive_cta },
];

const PALETTE = {
  midnight: '#070B14',
  navy: '#0C1322',
  ivory: '#F4EFE6',
  softIvory: '#E4DDD0',
  silver: '#A3B0C2',
  gold: '#C9A96E',
  goldSoft: 'rgba(201, 169, 110, 0.34)',
  goldHairline: 'rgba(201, 169, 110, 0.2)',
  teal: '#3B747E',
};

export function toPersianDigits(input: string | number): string {
  return toPersianDigitsSafe(input);
}

const imageCache = new Map<string, HTMLImageElement>();

export async function preloadLuxuryBackdrop(url: string): Promise<HTMLImageElement | null> {
  if (!url) return null;
  const cached = imageCache.get(url);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return cached;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(url, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function preloadAllStudioBackdrops(): Promise<void> {
  await Promise.all(ALL_BACKDROP_LIST.map((b) => preloadLuxuryBackdrop(b.url)));
}

let fontsLoadPromise: Promise<void> | null = null;

export async function ensureFontsLoaded(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  if (!fontsLoadPromise) {
    fontsLoadPromise = Promise.all([
      document.fonts.load('400 38px "Vazirmatn"'),
      document.fonts.load('500 32px "Vazirmatn"'),
      document.fonts.load('600 30px "Vazirmatn"'),
      document.fonts.load('700 62px "Vazirmatn"'),
      document.fonts.load('800 64px "Vazirmatn"'),
    ])
      .then(() => document.fonts.ready)
      .then(() => undefined)
      .catch(() => undefined);
  }
  await fontsLoadPromise;
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function wrapRtlLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  return wrapPersianLinesIntact(text, maxWidth, (candidate) => ctx.measureText(candidate).width);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawImageCoverWithScrim(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  imageAlpha = 0.42,
  scrimTopAlpha = 0.82,
  scrimBottomAlpha = 0.88
): void {
  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    ctx.save();
    ctx.globalAlpha = imageAlpha;
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const canvasRatio = STORY_W / STORY_H;
    let drawW = STORY_W;
    let drawH = STORY_H;
    let offsetX = 0;
    let offsetY = 0;

    if (imgRatio > canvasRatio) {
      drawH = STORY_H;
      drawW = STORY_H * imgRatio;
      offsetX = (STORY_W - drawW) / 2;
    } else {
      drawW = STORY_W;
      drawH = STORY_W / imgRatio;
      offsetY = (STORY_H - drawH) / 2;
    }
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
    ctx.restore();
  }

  // Measured midnight luxury scrim for effortless Persian readability
  const scrim = ctx.createLinearGradient(0, 0, 0, STORY_H);
  scrim.addColorStop(0, `rgba(7, 11, 20, ${scrimTopAlpha})`);
  scrim.addColorStop(0.45, 'rgba(9, 14, 26, 0.72)');
  scrim.addColorStop(1, `rgba(7, 11, 20, ${scrimBottomAlpha})`);
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, STORY_W, STORY_H);
}

function drawArchitecturalGrid(ctx: CanvasRenderingContext2D, alpha = 0.045): void {
  ctx.save();
  ctx.strokeStyle = `rgba(244, 239, 230, ${alpha})`;
  ctx.lineWidth = 1;
  const step = 108;
  for (let x = step; x < STORY_W; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, STORY_H);
    ctx.stroke();
  }
  for (let y = step; y < STORY_H; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(STORY_W, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLuxuryFrameAndCorners(
  ctx: CanvasRenderingContext2D,
  inset = 58,
  alpha = 0.38
): void {
  ctx.save();
  ctx.strokeStyle = `rgba(201, 169, 110, ${alpha * 0.4})`;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(inset, inset, STORY_W - inset * 2, STORY_H - inset * 2);

  const len = 34;
  ctx.strokeStyle = `rgba(201, 169, 110, ${alpha})`;
  ctx.lineWidth = 3;

  ctx.beginPath();
  ctx.moveTo(inset, inset + len);
  ctx.lineTo(inset, inset);
  ctx.lineTo(inset + len, inset);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(STORY_W - inset - len, inset);
  ctx.lineTo(STORY_W - inset, inset);
  ctx.lineTo(STORY_W - inset, inset + len);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(inset, STORY_H - inset - len);
  ctx.lineTo(inset, STORY_H - inset);
  ctx.lineTo(inset + len, STORY_H - inset);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(STORY_W - inset - len, STORY_H - inset);
  ctx.lineTo(STORY_W - inset, STORY_H - inset);
  ctx.lineTo(STORY_W - inset, STORY_H - inset - len);
  ctx.stroke();

  ctx.restore();
}

function drawBrandFooter(ctx: CanvasRenderingContext2D, credibilityLabel: string): void {
  ctx.save();
  const y = STORY_H - 118;
  ctx.strokeStyle = PALETTE.goldHairline;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(96, y - 42);
  ctx.lineTo(STORY_W - 96, y - 42);
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.silver;
  ctx.font = '500 24px "Vazirmatn", "Noto Sans Arabic", sans-serif';
  ctx.fillText(
    normalizeAndRepairPersianText(`مشاور تحول دیجیتال و هوش مصنوعی  ·  ${credibilityLabel}`),
    STORY_W - 96,
    y
  );
  ctx.restore();
}

function drawCornerCircularProgress(
  ctx: CanvasRenderingContext2D,
  progress: number
): void {
  const clamped = Math.max(0, Math.min(1, progress));
  const cx = 116;
  const cy = 122;
  const radius = 22;

  ctx.save();
  // Subtle midnight backing disc
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(7, 11, 20, 0.72)';
  ctx.fill();

  // Track ring
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(244, 239, 230, 0.18)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Progress arc filling clockwise from 12 o'clock
  if (clamped > 0.002) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamped);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Center jewel dot
  ctx.beginPath();
  ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.gold;
  ctx.fill();
  ctx.restore();
}

function drawDiagramNodesBlock(
  ctx: CanvasRenderingContext2D,
  nodes: string[],
  startY: number,
  pulsePhase = 0
): number {
  const cleanNodes = nodes
    .map((n) => normalizeAndRepairPersianText(n))
    .filter(Boolean)
    .slice(0, 3);
  if (cleanNodes.length === 0) return startY;

  ctx.save();
  const marginX = 110;
  const totalW = STORY_W - marginX * 2;
  const boxH = 128;
  const gap = 34;

  if (cleanNodes.length === 1) {
    drawRoundedRect(ctx, marginX, startY, totalW, boxH, 14);
    ctx.fillStyle = 'rgba(13, 20, 36, 0.88)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.goldSoft;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.ivory;
    ctx.font = '600 30px "Vazirmatn", "Noto Sans Arabic", sans-serif';
    ctx.fillText(cleanNodes[0], STORY_W / 2, startY + 74);
    ctx.restore();
    return startY + boxH + 40;
  }

  const nodeW = (totalW - gap * (cleanNodes.length - 1)) / cleanNodes.length;
  cleanNodes.forEach((label, idx) => {
    const x = STORY_W - marginX - nodeW - idx * (nodeW + gap);
    const activeGlow =
      pulsePhase > 0
        ? Math.max(0, Math.sin(pulsePhase * Math.PI * 2 - idx * 1.1))
        : 0;

    drawRoundedRect(ctx, x, startY, nodeW, boxH, 14);
    ctx.fillStyle = activeGlow > 0.4 ? 'rgba(22, 39, 56, 0.92)' : 'rgba(13, 20, 36, 0.88)';
    ctx.fill();
    ctx.strokeStyle =
      activeGlow > 0.4 ? 'rgba(201, 169, 110, 0.85)' : 'rgba(201, 169, 110, 0.35)';
    ctx.lineWidth = activeGlow > 0.4 ? 2.5 : 1.5;
    ctx.stroke();

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.ivory;
    ctx.font = '600 26px "Vazirmatn", sans-serif';
    const lines = wrapRtlLines(ctx, label, nodeW - 28).slice(0, 2);
    const lineStartY = lines.length === 1 ? startY + 73 : startY + 55;
    lines.forEach((line, lIdx) => {
      ctx.fillText(line, x + nodeW / 2, lineStartY + lIdx * 36);
    });

    if (idx < cleanNodes.length - 1) {
      const lineRight = x - 4;
      const lineLeft = x - gap + 4;
      const midY = startY + boxH / 2;
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lineRight, midY);
      ctx.lineTo(lineLeft, midY);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(lineLeft + 8, midY - 6);
      ctx.lineTo(lineLeft, midY);
      ctx.lineTo(lineLeft + 8, midY + 6);
      ctx.stroke();
    }
  });

  ctx.restore();
  return startY + boxH + 44;
}

export async function renderStorySlideToCanvas(
  canvas: HTMLCanvasElement,
  slide: StoryImageSlide,
  customBackdropUrl?: string
): Promise<void> {
  canvas.width = STORY_W;
  canvas.height = STORY_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const backdropUrl = customBackdropUrl || LUXURY_BACKDROP_URLS[slide.layoutVariant];
  const backdropImg = await preloadLuxuryBackdrop(backdropUrl);

  // Base midnight background
  ctx.fillStyle = PALETTE.midnight;
  ctx.fillRect(0, 0, STORY_W, STORY_H);

  // Draw free local luxury photography with subtle dark scrim
  drawImageCoverWithScrim(ctx, backdropImg, 0.46, 0.78, 0.88);

  if (slide.layoutVariant === 'split_blueprint') {
    drawArchitecturalGrid(ctx, 0.05);
    drawLuxuryFrameAndCorners(ctx, 56, 0.34);
  } else if (slide.layoutVariant === 'case_study_frame') {
    drawRoundedRect(ctx, 76, 175, STORY_W - 152, STORY_H - 365, 22);
    ctx.fillStyle = 'rgba(10, 16, 30, 0.72)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.goldSoft;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else {
    drawLuxuryFrameAndCorners(ctx, 56, 0.44);
  }

  // Top Header Kicker (NO 1-5 slide numbers as requested!)
  const padX = slide.layoutVariant === 'case_study_frame' ? 124 : 108;
  const maxTextW = STORY_W - padX * 2;
  let cursorY = 236;

  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = '600 30px "Vazirmatn", "Noto Sans Arabic", sans-serif';
  ctx.fillText(normalizeAndRepairPersianText(slide.kicker), STORY_W - padX, cursorY);
  ctx.restore();

  cursorY += 46;
  ctx.save();
  ctx.strokeStyle = PALETTE.goldSoft;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(STORY_W - padX, cursorY);
  ctx.lineTo(STORY_W - padX - 150, cursorY);
  ctx.stroke();
  ctx.restore();

  // Headline
  cursorY += 105;
  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.ivory;
  ctx.font = '700 62px "Vazirmatn", sans-serif';
  const headlineLines = wrapRtlLines(ctx, slide.headline, maxTextW).slice(0, 4);
  for (const line of headlineLines) {
    ctx.fillText(line, STORY_W - padX, cursorY);
    cursorY += 96;
  }
  ctx.restore();

  cursorY += 28;

  // Body Text
  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.softIvory;
  ctx.font = '400 38px "Vazirmatn", sans-serif';
  const bodyLines = wrapRtlLines(ctx, slide.body, maxTextW).slice(0, 7);
  for (const line of bodyLines) {
    ctx.fillText(line, STORY_W - padX, cursorY);
    cursorY += 66;
  }
  ctx.restore();

  cursorY += 44;

  // Diagram Nodes
  if (
    slide.diagramNodes &&
    slide.diagramNodes.length > 0 &&
    (slide.layoutVariant === 'split_blueprint' ||
      slide.layoutVariant === 'case_study_frame' ||
      slide.layoutVariant === 'spotlight_insight')
  ) {
    cursorY = drawDiagramNodesBlock(ctx, slide.diagramNodes, cursorY, 0.35);
  }

  // Highlight Note Card
  if (slide.highlightNote) {
    const boxY = Math.min(cursorY + 12, STORY_H - 460);
    ctx.save();
    ctx.font = '500 32px "Vazirmatn", sans-serif';
    const noteLines = wrapRtlLines(ctx, slide.highlightNote, maxTextW - 64).slice(0, 3);
    const boxH = Math.max(124, noteLines.length * 54 + 56);

    drawRoundedRect(ctx, padX, boxY, maxTextW, boxH, 16);
    ctx.fillStyle = 'rgba(13, 20, 36, 0.88)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.goldSoft;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.gold;
    let ny = boxY + 60;
    for (const nLine of noteLines) {
      ctx.fillText(nLine, STORY_W - padX - 32, ny);
      ny += 54;
    }
    ctx.restore();
    cursorY = boxY + boxH + 34;
  }

  // CTA Box
  if (slide.cta && slide.cta.trim().length > 2) {
    const ctaY = Math.max(cursorY + 12, STORY_H - 350);
    if (ctaY < STORY_H - 210) {
      ctx.save();
      ctx.font = '600 30px "Vazirmatn", sans-serif';
      const ctaLines = wrapRtlLines(ctx, slide.cta, maxTextW - 72).slice(0, 2);
      const ctaH = ctaLines.length * 46 + 48;

      drawRoundedRect(ctx, padX, ctaY, maxTextW, ctaH, 14);
      ctx.fillStyle =
        slide.layoutVariant === 'executive_cta'
          ? 'rgba(201, 169, 110, 0.18)'
          : 'rgba(59, 116, 126, 0.2)';
      ctx.fill();
      ctx.strokeStyle =
        slide.layoutVariant === 'executive_cta' ? PALETTE.gold : PALETTE.teal;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.ivory;
      let cy = ctaY + 52;
      for (const cLine of ctaLines) {
        ctx.fillText(cLine, STORY_W / 2, cy);
        cy += 46;
      }
      ctx.restore();
    }
  }

  drawBrandFooter(ctx, slide.credibilityLabel);
}

// Section 2: Animated Story Frame Renderer (1080x1920)
export function renderAnimatedFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  project: AnimatedStoryProject,
  timeSec: number
): void {
  const beats = project.beats;
  if (beats.length === 0) return;

  let elapsed = 0;
  let activeBeat: AnimatedBeat = beats[0];
  let beatLocalTime = 0;

  for (const beat of beats) {
    if (timeSec <= elapsed + beat.durationSec || beat === beats[beats.length - 1]) {
      activeBeat = beat;
      beatLocalTime = Math.max(0, timeSec - elapsed);
      break;
    }
    elapsed += beat.durationSec;
  }

  const beatProgress = Math.min(1, beatLocalTime / Math.max(0.5, activeBeat.durationSec));
  const enterEase = easeOutCubic(Math.min(1, beatLocalTime / 0.75));
  const globalProgress = Math.min(1, timeSec / Math.max(1, project.totalDurationSec));

  ctx.fillStyle = PALETTE.midnight;
  ctx.fillRect(0, 0, STORY_W, STORY_H);

  // Use cached luxury backdrop softly underneath animation for cinematic depth
  const backdropEntry = ALL_BACKDROP_LIST[(activeBeat.beatNumber - 1) % ALL_BACKDROP_LIST.length];
  const cachedImg = imageCache.get(backdropEntry.url) ?? null;
  drawImageCoverWithScrim(ctx, cachedImg, 0.28, 0.82, 0.9);

  // Subtle camera light drift
  const driftX = 540 + Math.sin(timeSec * 0.6) * 220;
  const driftY = 640 + Math.cos(timeSec * 0.45) * 180;
  const glow = ctx.createRadialGradient(driftX, driftY, 40, driftX, driftY, 760);
  glow.addColorStop(0, 'rgba(201, 169, 110, 0.16)');
  glow.addColorStop(0.55, 'rgba(59, 116, 126, 0.1)');
  glow.addColorStop(1, 'rgba(7, 11, 20, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, STORY_W, STORY_H);

  if (project.style === 'geometric_architect' || project.style === 'minimal_motion_graphics') {
    drawArchitecturalGrid(ctx, 0.05);
    ctx.save();
    ctx.translate(STORY_W / 2, 540);
    ctx.rotate(timeSec * 0.14);
    ctx.strokeStyle = 'rgba(201, 169, 110, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 300, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(-timeSec * 0.28);
    ctx.strokeStyle = 'rgba(59, 116, 126, 0.35)';
    ctx.setLineDash([12, 18]);
    ctx.beginPath();
    ctx.arc(0, 0, 220, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (project.style === 'cinematic_tech') {
    ctx.save();
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < 10; i++) {
      pts.push({
        x: 160 + ((i * 197) % 760) + Math.sin(timeSec * 0.8 + i) * 32,
        y: 260 + ((i * 251) % 620) + Math.cos(timeSec * 0.7 + i) * 28,
      });
    }
    ctx.strokeStyle = 'rgba(59, 116, 126, 0.25)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dist = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
        if (dist < 320) {
          ctx.beginPath();
          ctx.moveTo(pts[i].x, pts[i].y);
          ctx.lineTo(pts[j].x, pts[j].y);
          ctx.stroke();
        }
      }
      ctx.fillStyle = i % 3 === 0 ? PALETTE.gold : PALETTE.teal;
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawLuxuryFrameAndCorners(ctx, 56, 0.42);
  drawCornerCircularProgress(ctx, globalProgress);

  const padX = 108;
  const maxTextW = STORY_W - padX * 2;
  const slideOffset = (1 - enterEase) * 48;

  ctx.save();
  ctx.globalAlpha = enterEase;

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = '600 30px "Vazirmatn", sans-serif';
  ctx.fillText(toPersianDigits(activeBeat.kicker), STORY_W - padX, 232 + slideOffset * 0.5);

  let y = 390 + slideOffset;
  ctx.fillStyle = PALETTE.ivory;
  ctx.font = '700 66px "Vazirmatn", sans-serif';
  const headLines = wrapRtlLines(ctx, activeBeat.headline, maxTextW).slice(0, 4);
  for (const line of headLines) {
    ctx.fillText(line, STORY_W - padX, y);
    y += 100;
  }

  y += 24;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(STORY_W - padX, y);
  ctx.lineTo(STORY_W - padX - 210 * enterEase, y);
  ctx.stroke();

  y += 72;
  ctx.fillStyle = PALETTE.softIvory;
  ctx.font = '400 40px "Vazirmatn", sans-serif';
  const subLines = wrapRtlLines(ctx, activeBeat.subline, maxTextW).slice(0, 4);
  for (const line of subLines) {
    ctx.fillText(line, STORY_W - padX, y);
    y += 66;
  }

  if (activeBeat.diagramNodes && activeBeat.diagramNodes.length > 0) {
    drawDiagramNodesBlock(ctx, activeBeat.diagramNodes, Math.max(y + 44, 1080), beatProgress);
  }

  if (activeBeat.accentMetricLabel) {
    const labelY = 1480;
    drawRoundedRect(ctx, padX, labelY, maxTextW, 110, 14);
    ctx.fillStyle = 'rgba(13, 20, 36, 0.9)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.goldSoft;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '600 32px "Vazirmatn", sans-serif';
    ctx.fillText(toPersianDigits(activeBeat.accentMetricLabel), STORY_W / 2, labelY + 66);
  }

  ctx.restore();

  drawBrandFooter(ctx, project.credibilityLabel);
}

// Section 3: My Voice Story Synced Visual & Animated Subtitles Renderer (1080x1920)
export function renderVoiceFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  project: VoiceStoryProject,
  currentTimeSec: number,
  totalDurationSec: number,
  voiceLevel = 0.25
): void {
  const segments = project.segments;
  if (segments.length === 0) return;

  let activeSeg: VoiceScriptSegment = segments[0];
  let segProgress = 0;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const start =
      typeof seg.startSec === 'number'
        ? seg.startSec
        : (i / segments.length) * totalDurationSec;
    const end =
      typeof seg.endSec === 'number'
        ? seg.endSec
        : ((i + 1) / segments.length) * totalDurationSec;

    if (currentTimeSec >= start && (currentTimeSec <= end || i === segments.length - 1)) {
      activeSeg = seg;
      segProgress = Math.max(0, Math.min(1, (currentTimeSec - start) / Math.max(0.4, end - start)));
      break;
    }
  }

  const enterEase = easeOutCubic(Math.min(1, segProgress * 4));

  ctx.fillStyle = PALETTE.midnight;
  ctx.fillRect(0, 0, STORY_W, STORY_H);

  const backdropEntry = ALL_BACKDROP_LIST[(activeSeg.index - 1) % ALL_BACKDROP_LIST.length];
  const cachedImg = imageCache.get(backdropEntry.url) ?? null;
  drawImageCoverWithScrim(ctx, cachedImg, 0.28, 0.82, 0.9);

  drawArchitecturalGrid(ctx, 0.045);

  const haloR = 380 + voiceLevel * 220;
  const glow = ctx.createRadialGradient(STORY_W / 2, 620, 30, STORY_W / 2, 620, haloR);
  glow.addColorStop(0, 'rgba(201, 169, 110, 0.18)');
  glow.addColorStop(0.6, 'rgba(59, 116, 126, 0.12)');
  glow.addColorStop(1, 'rgba(7, 11, 20, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, STORY_W, STORY_H);

  drawLuxuryFrameAndCorners(ctx, 56, 0.4);

  const globalProg = Math.min(1, currentTimeSec / Math.max(0.5, totalDurationSec));
  drawCornerCircularProgress(ctx, globalProg);

  const padX = 104;
  const maxTextW = STORY_W - padX * 2;

  ctx.save();
  ctx.globalAlpha = enterEase;

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = '600 30px "Vazirmatn", "Noto Sans Arabic", sans-serif';
  ctx.fillText(normalizeAndRepairPersianText(activeSeg.visualKeyword), STORY_W - padX, 236);

  let y = 370 + (1 - enterEase) * 32;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.ivory;
  ctx.font = '700 60px "Vazirmatn", "Noto Sans Arabic", sans-serif';
  const titleLines = wrapRtlLines(ctx, activeSeg.sceneTitle, maxTextW).slice(0, 3);
  for (const line of titleLines) {
    ctx.fillText(line, STORY_W - padX, y);
    y += 90;
  }

  if (activeSeg.diagramNodes && activeSeg.diagramNodes.length > 0) {
    drawDiagramNodesBlock(ctx, activeSeg.diagramNodes, Math.max(y + 40, 680), segProgress);
  }

  const waveY = 1220;
  const barCount = 28;
  const barGap = 14;
  const barW = 12;
  const totalWaveW = barCount * barW + (barCount - 1) * barGap;
  const waveStartX = (STORY_W - totalWaveW) / 2;
  for (let b = 0; b < barCount; b++) {
    const waveShape = Math.sin(currentTimeSec * 7 + b * 0.55) * 0.5 + 0.5;
    const h = 12 + waveShape * (18 + voiceLevel * 72);
    ctx.fillStyle =
      b % 3 === 0 ? 'rgba(201, 169, 110, 0.72)' : 'rgba(59, 116, 126, 0.65)';
    drawRoundedRect(ctx, waveStartX + b * (barW + barGap), waveY - h / 2, barW, h, 6);
    ctx.fill();
  }

  ctx.restore();

  // Animated Synchronized Persian Subtitles (ZWNJ-safe intact RTL lines)
  ctx.save();
  ctx.font = '600 38px "Vazirmatn", "Noto Sans Arabic", sans-serif';
  const subLines = wrapRtlLines(ctx, activeSeg.spokenText, maxTextW - 64).slice(0, 4);
  const subBoxH = Math.max(170, subLines.length * 60 + 68);
  const subBoxY = 1320;

  drawRoundedRect(ctx, padX - 12, subBoxY, maxTextW + 24, subBoxH, 18);
  ctx.fillStyle = 'rgba(11, 17, 32, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(201, 169, 110, 0.42)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const activeLinesCount = subLines.length;
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  subLines.forEach((line, lIdx) => {
    const lineThreshold = lIdx / Math.max(1, activeLinesCount);
    const isActiveLine = segProgress >= lineThreshold * 0.85;
    ctx.fillStyle = isActiveLine ? PALETTE.ivory : 'rgba(221, 213, 197, 0.55)';
    ctx.fillText(line, STORY_W / 2, subBoxY + 66 + lIdx * 60);
  });
  ctx.restore();

  drawBrandFooter(ctx, project.credibilityLabel);
}
