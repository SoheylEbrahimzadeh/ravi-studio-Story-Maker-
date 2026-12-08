import type {
  SmartVideoAudioSettings,
  SmartVideoProject,
  SmartVideoScene,
  SmartVideoVisualMode,
  SmartVideoWordTiming,
  SubtitleFontFamily,
  SubtitleSettings,
  SubtitleStyleMode,
  SubtitleWordImportance,
  VisualStoryArchetype,
} from '../types/studio.ts';
import {
  normalizeAndRepairPersianText,
  tokenizePersianWordsPreservingZwnj,
} from './persianTypography.ts';

export const DEFAULT_SUBTITLE_SETTINGS: SubtitleSettings = {
  mode: 'word_by_word',
  wordsPerChunk: 2,
  fontFamily: 'Vazirmatn',
  fontSizePx: 48,
  primaryColor: '#FFFFFF',
  highlightColor: '#D4AF37',
  criticalColor: '#EF4444',
  backdropStyle: 'dark_glass',
  position: 'bottom',
  animationStyle: 'rise',
};

export const DEFAULT_SMART_AUDIO_SETTINGS: SmartVideoAudioSettings = {
  noiseReduction: false,
  noiseReductionLevel: 'gentle',
  voiceClarity: false,
  bypassFilters: false,
  sfxEnabled: true,
  sfxVolume: 0.25,
  musicEnabled: false,
  musicVolume: 0.08,
};

export const VISUAL_MODE_LABELS: Record<SmartVideoVisualMode, string> = {
  user_full: 'تصویر من تمام‌صفحه',
  pip_corner: 'تصویر من در گوشه + اینفوگرافیک اصلی',
  split_focus: 'تصویر من در نیمه کادر + گرافیک در نیمه دیگر',
  motion_full: 'موشن‌گرافیک تمام‌صفحه با صدای من',
  user_with_overlay: 'تصویر من + وکتورها و کارت مفهومی روی تصویر',
};

export const SUBTITLE_STYLE_LABELS: Record<SubtitleStyleMode, string> = {
  auto: 'انتخاب هوشمند خودکار',
  word_by_word: '۱ تا ۲ کلمه پویا (پیش‌فرض حرفه‌ای)',
  keyword_highlight: 'عبارت کوتاه با رنگ‌بندی مفهومی',
  full_synced: 'کامل هماهنگ با کلمه فعال',
};

export const SUBTITLE_FONT_LABELS: Record<SubtitleFontFamily, string> = {
  Vazirmatn: 'وزیرمتن (مدرن و خوانا)',
  Lalezar: 'لاله‌زار (کوبنده و تیتری)',
  'Readex Pro': 'ریدکس پرو (هندسی و دقیق)',
  'Noto Naskh Arabic': 'نوتو نسخ (ادیتوریال رسمی)',
};

export const ARCHETYPE_LABELS_FA: Record<VisualStoryArchetype, string> = {
  chaos_requests: 'پراکندگی پیام‌ها و کارها',
  ai_collector: 'جمع‌آوری و نظم‌دهی با ایجنت هوشمند',
  connected_network: 'اتصال سیستم‌ها و جریان داده',
  workflow_automation: 'اجرای خودکار فرآیندها (Workflow)',
  infographic_bars: 'نمودار مقایسه‌ای متحرک',
  growth_curve: 'منحنی رشد و پایش عملیات',
  isometric_stack: 'معماری چندلایه سیستم',
  split_contrast: 'مقایسه قبل و بعد',
  spotlight_statement: 'تاکید روی پیام کلیدی',
};

const CRITICAL_PERSIAN_TERMS = [
  'خطر',
  'فاجعه',
  'خطا',
  'اشتباه',
  'ضرر',
  'زیان',
  'توقف',
  'هشدار',
  'مشکل',
  'بحران',
  'نابود',
  'ریسک',
  'افت',
  'کاهش',
  'قطع',
  'گلوگاه',
  'کندی',
  'هرگز',
  'اصلا',
  'نمیشه',
  'نمیکنه',
  'overselling',
  'bug',
  'error',
  'crash',
  'fail',
];

const KEY_CONCEPT_PERSIAN_TERMS = [
  'هوش',
  'مصنوعی',
  'ایجنت',
  'اتوماسیون',
  'یکپارچه',
  'یکپارچه‌سازی',
  'همگام',
  'سیستم',
  'داشبورد',
  'تحول',
  'دیجیتال',
  'فروش',
  'مشتری',
  'سفارش',
  'انبار',
  'موجودی',
  'سرعت',
  'دقیق',
  'خودکار',
  'داده',
  'فرآیند',
  'راهکار',
  'معماری',
  'تجربه',
  'مدیریت',
  'لاوین',
  'ai',
  'agent',
  'agents',
  'pos',
  'crm',
  'erp',
  'workflow',
  'api',
  'sync',
];

export function classifyWordSemanticImportance(
  wordText: string,
  sceneKeywords: string[] = [],
  explicitImportance?: SubtitleWordImportance,
  emphasis?: boolean
): SubtitleWordImportance {
  if (
    explicitImportance === 'critical' ||
    explicitImportance === 'key' ||
    explicitImportance === 'normal'
  ) {
    return explicitImportance;
  }

  const clean = normalizeAndRepairPersianText(wordText)
    .replace(/[،؛.؟!«»()\[\]{}:"'\-…]/g, '')
    .trim()
    .toLowerCase();

  if (!clean) return 'normal';

  if (CRITICAL_PERSIAN_TERMS.some((term) => clean === term || (clean.length >= 4 && clean.includes(term)))) {
    return 'critical';
  }

  const kwMatch = sceneKeywords.some((kw) => {
    const k = normalizeAndRepairPersianText(kw).toLowerCase();
    return k.length >= 2 && (clean === k || (clean.length >= 3 && k.includes(clean)) || clean.includes(k));
  });

  if (
    emphasis ||
    kwMatch ||
    KEY_CONCEPT_PERSIAN_TERMS.some((term) => clean === term || (clean.length >= 4 && clean.includes(term)))
  ) {
    return 'key';
  }

  return 'normal';
}

export interface ComputedSmartSceneSlot {
  scene: SmartVideoScene;
  activeIndex: number;
  sourceDurationSec: number;
  editedDurationSec: number;
  editedStartSec: number;
  editedEndSec: number;
  startFrame: number;
  durationInFrames: number;
  fps: number;
}

export function clampNumber(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

export function computeSmartVideoTimelineSlots(
  scenes: SmartVideoScene[],
  fps = 30
): {
  slots: ComputedSmartSceneSlot[];
  totalEditedDurationSec: number;
  totalDurationInFrames: number;
} {
  const activeScenes = (scenes ?? []).filter((s) => !s.excluded);
  const slots: ComputedSmartSceneSlot[] = [];
  let cursorSec = 0;

  activeScenes.forEach((scene, activeIndex) => {
    const srcStart = Math.max(0, Number(scene.sourceStartSec) || 0);
    const srcEnd = Math.max(srcStart + 0.4, Number(scene.sourceEndSec) || srcStart + 2);
    const sourceDurationSec = Math.max(0.4, srcEnd - srcStart);
    const speed = clampNumber(Number(scene.speed) || 1, 0.75, 1.5);
    const editedDurationSec = Math.max(0.4, sourceDurationSec / speed);
    const editedStartSec = cursorSec;
    const editedEndSec = editedStartSec + editedDurationSec;

    const startFrame = Math.round(editedStartSec * fps);
    const endFrame = Math.max(startFrame + 12, Math.round(editedEndSec * fps));
    const durationInFrames = Math.max(12, endFrame - startFrame);

    slots.push({
      scene: {
        ...scene,
        sourceStartSec: Number(srcStart.toFixed(3)),
        sourceEndSec: Number(srcEnd.toFixed(3)),
        speed: Number(speed.toFixed(2)),
      },
      activeIndex,
      sourceDurationSec,
      editedDurationSec,
      editedStartSec,
      editedEndSec,
      startFrame,
      durationInFrames,
      fps,
    });

    cursorSec = editedEndSec;
  });

  const totalEditedDurationSec = Math.max(1, Number(cursorSec.toFixed(3)));
  const totalDurationInFrames = Math.max(
    30,
    slots.length > 0 ? slots[slots.length - 1].startFrame + slots[slots.length - 1].durationInFrames : 150
  );

  return {
    slots,
    totalEditedDurationSec,
    totalDurationInFrames,
  };
}

/**
 * Reconciles word timestamps strictly within [sourceStartSec, sourceEndSec]
 * and attaches semantic importance (critical / key / normal) while keeping Persian ZWNJ & joined verbs intact.
 */
export function reconcileSceneWordTimings(
  spokenText: string,
  rawWords:
    | Array<{
        id?: string;
        text?: string;
        startSec?: number;
        endSec?: number;
        emphasis?: boolean;
        importance?: SubtitleWordImportance;
      }>
    | undefined,
  sourceStartSec: number,
  sourceEndSec: number,
  keywords: string[] = []
): SmartVideoWordTiming[] {
  const repairedText = normalizeAndRepairPersianText(spokenText);
  const tokens = tokenizePersianWordsPreservingZwnj(repairedText);
  if (tokens.length === 0) return [];

  const duration = Math.max(0.4, sourceEndSec - sourceStartSec);

  if (Array.isArray(rawWords) && rawWords.length >= Math.max(1, Math.floor(tokens.length * 0.7))) {
    const mapped: SmartVideoWordTiming[] = [];
    const totalWeight = tokens.reduce((sum, t) => sum + Math.max(2, t.length), 0);
    let fallbackCursor = sourceStartSec;

    tokens.forEach((tok, idx) => {
      const rw = rawWords[idx];
      const weightRatio = Math.max(2, tok.length) / Math.max(1, totalWeight);
      const fallbackDur = duration * weightRatio;

      let wStart =
        rw && typeof rw.startSec === 'number' && Number.isFinite(rw.startSec)
          ? clampNumber(rw.startSec, sourceStartSec, sourceEndSec - 0.08)
          : fallbackCursor;
      let wEnd =
        rw && typeof rw.endSec === 'number' && Number.isFinite(rw.endSec)
          ? clampNumber(rw.endSec, wStart + 0.08, sourceEndSec)
          : Math.min(sourceEndSec, wStart + fallbackDur);

      if (idx > 0 && wStart < mapped[idx - 1].startSec) {
        wStart = Math.min(sourceEndSec - 0.08, mapped[idx - 1].endSec);
        wEnd = Math.min(sourceEndSec, Math.max(wStart + 0.08, wStart + fallbackDur));
      }
      fallbackCursor = wEnd;

      const importance = classifyWordSemanticImportance(
        tok,
        keywords,
        rw?.importance,
        rw?.emphasis
      );

      mapped.push({
        id: rw?.id || `w-${idx}-${Math.round(wStart * 100)}`,
        text: tok,
        startSec: Number(wStart.toFixed(3)),
        endSec: Number(Math.max(wStart + 0.08, wEnd).toFixed(3)),
        emphasis: importance !== 'normal',
        importance,
      });
    });

    return mapped;
  }

  const totalWeight = tokens.reduce((sum, t) => sum + Math.max(2, t.length), 0);
  let cursor = sourceStartSec;
  return tokens.map((tok, idx) => {
    const share = (Math.max(2, tok.length) / Math.max(1, totalWeight)) * duration;
    const startSec = cursor;
    const endSec = idx === tokens.length - 1 ? sourceEndSec : Math.min(sourceEndSec, startSec + share);
    cursor = endSec;
    const importance = classifyWordSemanticImportance(tok, keywords);

    return {
      id: `w-${idx}-${Math.round(startSec * 100)}`,
      text: tok,
      startSec: Number(startSec.toFixed(3)),
      endSec: Number(Math.max(startSec + 0.08, endSec).toFixed(3)),
      emphasis: importance !== 'normal',
      importance,
    };
  });
}

/**
 * Automatically updates a scene's spokenText, word timings, and graphic offsets
 * when the user trims, extends, or replaces [newStartSec, newEndSec] from the source video.
 */
export function syncSceneContentToSourceRange(
  scene: SmartVideoScene,
  newStartSec: number,
  newEndSec: number,
  masterTranscriptWords?: SmartVideoWordTiming[]
): SmartVideoScene {
  const safeStart = Number(Math.max(0, newStartSec).toFixed(3));
  const safeEnd = Number(Math.max(safeStart + 0.4, newEndSec).toFixed(3));
  const newDur = safeEnd - safeStart;

  const pool =
    Array.isArray(masterTranscriptWords) && masterTranscriptWords.length > 0
      ? masterTranscriptWords
      : scene.words ?? [];

  const matchedWords = pool.filter((w) => {
    const mid = (w.startSec + w.endSec) / 2;
    return mid >= safeStart - 0.12 && mid <= safeEnd + 0.12;
  });

  const nextSpokenText =
    matchedWords.length > 0
      ? normalizeAndRepairPersianText(matchedWords.map((w) => w.text).join(' '))
      : masterTranscriptWords && masterTranscriptWords.length > 0
      ? ''
      : scene.spokenText;

  const nextWords = reconcileSceneWordTimings(
    nextSpokenText,
    matchedWords.length > 0 ? matchedWords : undefined,
    safeStart,
    safeEnd,
    scene.keywords
  );

  const clampedAnimOffset = Number(
    Math.min(Math.max(0, newDur - 0.4), scene.animationStartOffsetSec || 0).toFixed(2)
  );
  const clampedAnimDur =
    typeof scene.animationDurationSec === 'number'
      ? Number(Math.max(0.5, Math.min(newDur, scene.animationDurationSec)).toFixed(2))
      : undefined;

  return {
    ...scene,
    sourceStartSec: safeStart,
    sourceEndSec: safeEnd,
    spokenText: nextSpokenText,
    words: nextWords,
    animationStartOffsetSec: clampedAnimOffset,
    animationDurationSec: clampedAnimDur,
  };
}

export function resolveEffectiveSubtitleMode(
  projectSettings: SubtitleSettings,
  scene: SmartVideoScene,
  _sceneIndex: number
): Exclude<SubtitleStyleMode, 'auto'> {
  const chosen =
    scene.subtitleStyleOverride && scene.subtitleStyleOverride !== 'auto'
      ? scene.subtitleStyleOverride
      : projectSettings.mode;

  if (chosen !== 'auto') return chosen;
  // Auto defaults to 1-2 word synced dynamic pop captions so faces stay clean
  return 'word_by_word';
}

export function normalizeSmartVideoProject(project: SmartVideoProject): SmartVideoProject {
  const rawSub = (project.subtitleSettings ?? {}) as Partial<SubtitleSettings>;
  const wordsPerChunkRaw = Number(rawSub.wordsPerChunk);
  const wordsPerChunk: 1 | 2 | 3 | 4 | 5 =
    wordsPerChunkRaw === 1 ||
    wordsPerChunkRaw === 2 ||
    wordsPerChunkRaw === 3 ||
    wordsPerChunkRaw === 4 ||
    wordsPerChunkRaw === 5
      ? wordsPerChunkRaw
      : DEFAULT_SUBTITLE_SETTINGS.wordsPerChunk;

  const normalizedScenes = (project.scenes ?? []).map((scene, idx) => {
    const repairedSpoken = normalizeAndRepairPersianText(scene.spokenText || '');
    const srcStart = Math.max(0, Number(scene.sourceStartSec) || 0);
    const srcEnd = Math.max(srcStart + 0.4, Number(scene.sourceEndSec) || srcStart + 2);
    const keywords = Array.isArray(scene.keywords)
      ? scene.keywords.map((k) => normalizeAndRepairPersianText(String(k))).filter(Boolean)
      : [];
    const rawVm = String(scene.visualMode || '');
    const visualMode: SmartVideoVisualMode =
      rawVm === 'user_full' ||
      rawVm === 'pip_corner' ||
      rawVm === 'motion_full' ||
      rawVm === 'user_with_overlay' ||
      rawVm === 'split_focus'
        ? rawVm
        : rawVm === 'split_screen'
        ? 'split_focus'
        : 'user_with_overlay';

    return {
      ...scene,
      id: scene.id || `sv-scene-${idx + 1}`,
      index: idx + 1,
      sourceStartSec: Number(srcStart.toFixed(3)),
      sourceEndSec: Number(srcEnd.toFixed(3)),
      speed: clampNumber(Number(scene.speed) || 1, 0.75, 1.5),
      showPipInMotionFull: scene.showPipInMotionFull ?? true,
      pipCorner: scene.pipCorner ?? 'top_left',
      speakerScale:
        typeof scene.speakerScale === 'number'
          ? clampNumber(scene.speakerScale, 0.8, 1.35)
          : 1,
      speakerPosX:
        typeof scene.speakerPosX === 'number' ? clampNumber(scene.speakerPosX, 0, 100) : 50,
      speakerPosY:
        typeof scene.speakerPosY === 'number' ? clampNumber(scene.speakerPosY, 0, 100) : 22,
      visualMode,
      spokenText: repairedSpoken,
      keywords,
      words: reconcileSceneWordTimings(repairedSpoken, scene.words, srcStart, srcEnd, keywords),
      kicker: normalizeAndRepairPersianText(scene.kicker || ''),
      headline: normalizeAndRepairPersianText(scene.headline || ''),
      subline: normalizeAndRepairPersianText(scene.subline || ''),
      accentMetricLabel: normalizeAndRepairPersianText(scene.accentMetricLabel || ''),
      diagramNodes: Array.isArray(scene.diagramNodes)
        ? scene.diagramNodes.map((n) => normalizeAndRepairPersianText(String(n)))
        : [],
      graphicPosition: scene.graphicPosition || 'bottom',
      animationStartOffsetSec: Math.max(0, Number(scene.animationStartOffsetSec) || 0),
      soundEvent: scene.soundEvent || 'auto',
      sfxGain: typeof scene.sfxGain === 'number' ? clampNumber(scene.sfxGain, 0, 1) : 0.6,
    };
  });

  // Backfill master transcriptWords if not already present on legacy projects
  const masterWords =
    Array.isArray(project.transcriptWords) && project.transcriptWords.length > 0
      ? project.transcriptWords
      : normalizedScenes.flatMap((sc) => sc.words ?? []);

  return {
    ...project,
    title: normalizeAndRepairPersianText(project.title || 'پروژه تدوین هوشمند'),
    topicAngle: normalizeAndRepairPersianText(project.topicAngle || project.title || ''),
    previewQuality: project.previewQuality ?? 'balanced',
    transcriptWords: masterWords,
    speechIssues: Array.isArray(project.speechIssues) ? project.speechIssues : [],
    originalScenesSnapshot:
      Array.isArray(project.originalScenesSnapshot) && project.originalScenesSnapshot.length > 0
        ? project.originalScenesSnapshot
        : normalizedScenes,
    subtitleSettings: {
      ...DEFAULT_SUBTITLE_SETTINGS,
      ...rawSub,
      wordsPerChunk,
    },
    audioSettings: {
      ...DEFAULT_SMART_AUDIO_SETTINGS,
      ...(project.audioSettings ?? {}),
    },
    scenes: normalizedScenes,
  };
}
