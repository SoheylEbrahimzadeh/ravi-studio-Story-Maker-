import type {
  AnimatedBeat,
  AnimatedStoryProject,
  AnimationAdvancedSettings,
  AnimationStyleId,
  BackgroundStyleId,
  CameraMovementType,
  ColorPaletteId,
  EmojiUsageLevel,
  IconStyleType,
  ModernAnimationStyleId,
  MotionIntensityLevel,
  SceneEmojiElement,
  SceneTransitionType,
  SemanticIconId,
  SpeedLevel,
  StyleSelectionMode,
  VisualDensityLevel,
  VisualEffectType,
  VisualStoryArchetype,
} from '../types/studio.ts';
import {
  normalizeAndRepairPersianText,
  tokenizePersianWordsPreservingZwnj as tokenizePersianWordsSafe,
  toPersianDigitsSafe,
} from './persianTypography.ts';
import { buildDefaultAudioTimeline } from './soundCatalog.ts';

export interface AnimationStyleMeta {
  id: ModernAnimationStyleId;
  labelFa: string;
  shortDescFa: string;
  recommendedPalette: ColorPaletteId;
  recommendedBackground: BackgroundStyleId;
  defaultEffects: VisualEffectType[];
}

export const ANIMATION_STYLES: AnimationStyleMeta[] = [
  {
    id: 'luxury_kinetic_typography',
    labelFa: 'تایپوگرافی سینتیک لوکس',
    shortDescFa: 'حرکت دقیق کلمات، قاب طلایی و کنتراست ادیتوریال',
    recommendedPalette: 'champagne_midnight',
    recommendedBackground: 'midnight_luxury',
    defaultEffects: ['kinetic_typography', 'light_sweep', 'depth_of_field'],
  },
  {
    id: 'cinematic_technology',
    labelFa: 'فناوری سینمایی',
    shortDescFa: 'نورهای عمیق، حرکت دوربین دالی و لایه‌های ۲.۵ بعدی',
    recommendedPalette: 'electric_cobalt',
    recommendedBackground: 'photographic_depth',
    defaultEffects: ['layered_25d_depth', 'cinematic_glow', 'soft_lens_flare'],
  },
  {
    id: 'geometric_3d_motion',
    labelFa: 'موشن هندسی سه‌بعدی',
    shortDescFa: 'احجام هندسی چرخان، عمق پرسپکتیو و تغییر شکل نرم',
    recommendedPalette: 'champagne_midnight',
    recommendedBackground: 'architectural_grid',
    defaultEffects: ['shape_morphing', 'layered_25d_depth', 'light_trails'],
  },
  {
    id: 'minimalist_editorial',
    labelFa: 'ادیتوریال مینیمال',
    shortDescFa: 'فضای تنفس وسیع، خط‌کشی ظریف و تمرکز کامل روی پیام',
    recommendedPalette: 'ivory_editorial',
    recommendedBackground: 'gradient_mesh',
    defaultEffects: ['mask_reveal', 'kinetic_typography'],
  },
  {
    id: 'futuristic_ai_interface',
    labelFa: 'رابط هوش مصنوعی آینده‌نگر',
    shortDescFa: 'هسته عصبی AI، گره‌های پردازشی و اسکن زنده سیستم',
    recommendedPalette: 'emerald_obsidian',
    recommendedBackground: 'cyber_matrix',
    defaultEffects: ['animated_grid_network', 'cinematic_glow', 'light_sweep'],
  },
  {
    id: 'animated_infographics',
    labelFa: 'اینفوگرافیک و نمودار متحرک',
    shortDescFa: 'نمودارها، میله‌های رشد و داده‌نمایی تعاملی در لحظه',
    recommendedPalette: 'champagne_midnight',
    recommendedBackground: 'architectural_grid',
    defaultEffects: ['kinetic_typography', 'animated_grid_network', 'mask_reveal'],
  },
  {
    id: 'isometric_business',
    labelFa: 'تصویرسازی ایزومتریک کسب‌وکار',
    shortDescFa: 'لایه‌های ایزومتریک فروشگاه، POS و داشبورد مدیریت',
    recommendedPalette: 'electric_cobalt',
    recommendedBackground: 'gradient_mesh',
    defaultEffects: ['layered_25d_depth', 'particle_motion', 'light_trails'],
  },
  {
    id: 'neon_digital_architecture',
    labelFa: 'معماری دیجیتال نئونی',
    shortDescFa: 'شبکه پرتوهای دیجیتال، مسیرهای نوری و اتصال سریع',
    recommendedPalette: 'neon_violet',
    recommendedBackground: 'cyber_matrix',
    defaultEffects: ['light_trails', 'cinematic_glow', 'animated_grid_network'],
  },
  {
    id: 'premium_corporate_motion',
    labelFa: 'موشن شرکتی پرمیوم',
    shortDescFa: 'ساختار منظم B2B، کارت‌های تراز شده و ریتم مطمئن',
    recommendedPalette: 'champagne_midnight',
    recommendedBackground: 'midnight_luxury',
    defaultEffects: ['mask_reveal', 'light_sweep', 'layered_25d_depth'],
  },
  {
    id: 'hand_drawn_motion',
    labelFa: 'موشن‌گرافیک دست‌کشیده',
    shortDescFa: 'خطوط طراحی زنده، اسکچ‌های پویا و تاکیدهای خودمانی',
    recommendedPalette: 'crimson_amber',
    recommendedBackground: 'gradient_mesh',
    defaultEffects: ['shape_morphing', 'particle_motion', 'kinetic_typography'],
  },
  {
    id: 'glassmorphism_motion',
    labelFa: 'موشن گلس‌مورفیسم',
    shortDescFa: 'کارت‌های شیشه‌ای مات، نور پس‌زمینه شناور و عمق لایه‌لایه',
    recommendedPalette: 'electric_cobalt',
    recommendedBackground: 'glass_studio',
    defaultEffects: ['gradient_flow', 'depth_of_field', 'soft_lens_flare'],
  },
  {
    id: 'dynamic_emoji_storytelling',
    labelFa: 'قصه‌گویی پویا با ایموجی',
    shortDescFa: 'روایت بصری با حرکت هوشمند ایموجی‌ها و تعامل اشیاء',
    recommendedPalette: 'crimson_amber',
    recommendedBackground: 'gradient_mesh',
    defaultEffects: ['particle_motion', 'liquid_fluid_transition', 'kinetic_typography'],
  },
];

export const STYLE_MODE_LABELS: Record<StyleSelectionMode, string> = {
  auto: 'انتخاب خودکار و چرخشی (Auto)',
  random: 'تصادفی هوشمند (Random)',
  brand: 'سبک برند شخصی راوی (Brand)',
  specific: 'انتخاب سبک مشخص',
};

export interface PaletteTokens {
  id: ColorPaletteId;
  labelFa: string;
  isLight: boolean;
  bgPrimary: string;
  bgSecondary: string;
  surface: string;
  surfaceBorder: string;
  textPrimary: string;
  textSecondary: string;
  accent: string;
  accentSecondary: string;
  glow: string;
}

export const COLOR_PALETTES: Record<ColorPaletteId, PaletteTokens> = {
  champagne_midnight: {
    id: 'champagne_midnight',
    labelFa: 'شبانه و طلایی شامپاین (برند شخصی)',
    isLight: false,
    bgPrimary: '#070B14',
    bgSecondary: '#0E1729',
    surface: 'rgba(13, 21, 38, 0.84)',
    surfaceBorder: 'rgba(201, 169, 110, 0.34)',
    textPrimary: '#F4EFE6',
    textSecondary: '#B6C2D4',
    accent: '#C9A96E',
    accentSecondary: '#3B747E',
    glow: 'rgba(201, 169, 110, 0.25)',
  },
  emerald_obsidian: {
    id: 'emerald_obsidian',
    labelFa: 'ابسیدین و زمردی هوش مصنوعی',
    isLight: false,
    bgPrimary: '#06110F',
    bgSecondary: '#0C211D',
    surface: 'rgba(12, 29, 26, 0.86)',
    surfaceBorder: 'rgba(52, 211, 153, 0.32)',
    textPrimary: '#ECFDF5',
    textSecondary: '#A7C7BE',
    accent: '#34D399',
    accentSecondary: '#C9A96E',
    glow: 'rgba(52, 211, 153, 0.24)',
  },
  electric_cobalt: {
    id: 'electric_cobalt',
    labelFa: 'کبالت الکتریک و نقره‌ای',
    isLight: false,
    bgPrimary: '#060D1E',
    bgSecondary: '#0E1D3D',
    surface: 'rgba(15, 29, 61, 0.82)',
    surfaceBorder: 'rgba(96, 165, 250, 0.35)',
    textPrimary: '#F1F5F9',
    textSecondary: '#B4C6DF',
    accent: '#60A5FA',
    accentSecondary: '#38BDF8',
    glow: 'rgba(96, 165, 250, 0.26)',
  },
  ivory_editorial: {
    id: 'ivory_editorial',
    labelFa: 'عاجی روشن ادیتوریال',
    isLight: true,
    bgPrimary: '#F5F1EA',
    bgSecondary: '#EAE2D6',
    surface: 'rgba(255, 252, 247, 0.92)',
    surfaceBorder: 'rgba(120, 96, 58, 0.24)',
    textPrimary: '#141821',
    textSecondary: '#475569',
    accent: '#9A6F32',
    accentSecondary: '#1F5E68',
    glow: 'rgba(154, 111, 50, 0.16)',
  },
  crimson_amber: {
    id: 'crimson_amber',
    labelFa: 'آنتراسیت و کهربایی گرم',
    isLight: false,
    bgPrimary: '#110B0E',
    bgSecondary: '#221419',
    surface: 'rgba(34, 20, 25, 0.85)',
    surfaceBorder: 'rgba(245, 158, 11, 0.35)',
    textPrimary: '#FDF6EC',
    textSecondary: '#D1C0B8',
    accent: '#F59E0B',
    accentSecondary: '#FB7185',
    glow: 'rgba(245, 158, 11, 0.24)',
  },
  neon_violet: {
    id: 'neon_violet',
    labelFa: 'معماری دیجیتال بنفش و فیروزه‌ای',
    isLight: false,
    bgPrimary: '#0A0716',
    bgSecondary: '#171033',
    surface: 'rgba(23, 16, 51, 0.84)',
    surfaceBorder: 'rgba(167, 139, 250, 0.38)',
    textPrimary: '#F5F3FF',
    textSecondary: '#C4B5FD',
    accent: '#A78BFA',
    accentSecondary: '#2DD4BF',
    glow: 'rgba(167, 139, 250, 0.28)',
  },
};

export const BACKGROUND_STYLE_LABELS: Record<BackgroundStyleId, string> = {
  midnight_luxury: 'شبانه لوکس با هاله نور',
  gradient_mesh: 'طیف گرادیانت متحرک',
  architectural_grid: 'شبکه هندسی و خطوط فنی',
  photographic_depth: 'عکاسی با عمق میدان تیره',
  glass_studio: 'نورهای نرم استودیویی شیشه‌ای',
  cyber_matrix: 'ماتریس دیجیتال و نودهای زنده',
};

export const CAMERA_MOVEMENT_LABELS: Record<CameraMovementType, string> = {
  auto: 'انتخاب هوشمند متناسب با معنی صحنه',
  smooth_zoom_in: 'زوم نرم به داخل (Smooth Zoom In)',
  smooth_zoom_out: 'زوم نرم به بیرون (Smooth Zoom Out)',
  dolly_in: 'دالی رو به جلو (Dolly In)',
  dolly_out: 'دالی رو به عقب (Dolly Out)',
  dynamic_push_in: 'ورود سینمایی پرقدرت (Push In)',
  pull_back_reveal: 'عقب‌نشینی برای نمایش کل تصویر (Pull Back)',
  pan_left: 'پن آرام به چپ (Pan Left)',
  pan_right: 'پن آرام به راست (Pan Right)',
  tilt_up: 'تیلت به بالا (Tilt Up)',
  tilt_down: 'تیلت به پایین (Tilt Down)',
  parallax_depth: 'عمق پارالاکس چندلایه (Parallax)',
  tracking_motion: 'تعقیب مسیر فرآیند (Tracking)',
  subtle_3d_rotation: 'چرخش سه‌بعدی ظریف دوربین',
  focus_pull: 'تغییر فوکوس سینمایی (Focus Pull)',
  perspective_shift: 'تغییر پرسپکتیو (Perspective Shift)',
  dynamic_reframing: 'کادربندی مجدد پویا (Reframing)',
};

export const TRANSITION_LABELS: Record<SceneTransitionType, string> = {
  auto: 'تغییر هوشمند و بدون تکرار',
  mask_reveal: 'باز شدن با ماسک هندسی (Mask Reveal)',
  liquid_morph: 'ترنزیشن سیال و نرم (Liquid Morph)',
  split_curtain: 'پرده دوطرفه (Split Curtain)',
  zoom_through: 'عبور از دل کادر (Zoom Through)',
  parallax_slide: 'لغزش پارالاکس لایه‌ای',
  light_flash: 'جاروب نور (Light Sweep)',
  glitch_cut: 'کات دیجیتال (Glitch ظریف)',
  editorial_dissolve: 'محو ادیتوریال نرم',
};

export const VISUAL_EFFECT_LABELS: Record<VisualEffectType, string> = {
  motion_blur: 'موشن بلور حرکتی',
  light_sweep: 'جاروب نور روی سطح',
  cinematic_glow: 'درخشش سینمایی',
  soft_lens_flare: 'لنز فلیر نرم',
  depth_of_field: 'عمق میدان (Blur پس‌زمینه)',
  mask_reveal: 'نمایش با ماسک',
  shape_morphing: 'تغییر شکل هندسی',
  particle_motion: 'ذرات نوری شناور',
  gradient_flow: 'جریان گرادیانت زنده',
  glitch_transition: 'افکت گلیچ دیجیتال',
  light_trails: 'رد نور متحرک',
  split_screen: 'صفحه دوتکه مقایسه‌ای',
  kinetic_typography: 'تایپوگرافی سینتیک',
  liquid_fluid_transition: 'حرکت مایع و سیال',
  animated_grid_network: 'شبکه اتصالات متحرک',
  layered_25d_depth: 'عمق ۲.۵ بعدی لایه‌ها',
};

export const VISUAL_ARCHETYPE_LABELS: Record<VisualStoryArchetype, string> = {
  chaos_requests: 'هرج‌ومرج درخواست‌ها و نوتیفیکیشن‌ها',
  ai_collector: 'جمع‌آوری و نظم‌دهی توسط ایجنت AI',
  connected_network: 'شبکه سیستم‌های متصل (CRM، حسابداری، POS)',
  workflow_automation: 'گردش‌کار خودکار و نمایش استثناهای مهم',
  infographic_bars: 'نمودار میله‌ای پویا',
  growth_curve: 'منحنی رشد و پایش',
  isometric_stack: 'معماری چندلایه ایزومتریک (سایت + POS + داشبورد)',
  split_contrast: 'مقایسه دوتکه (قبل و بعد تحول)',
  spotlight_statement: 'تاکید تایپوگرافی مرکزی',
};

export const EMOJI_CONCEPT_CATALOG: Array<{
  emoji: string;
  svgIconId: SemanticIconId;
  label: string;
  keywords: string[];
}> = [
  {
    emoji: '🤖',
    svgIconId: 'ai_agent',
    label: 'ایجنت هوش مصنوعی',
    keywords: ['ایجنت', 'هوش مصنوعی', 'ai', 'agent', 'ربات', 'دستیار', 'مدل'],
  },
  {
    emoji: '⚙️',
    svgIconId: 'automation',
    label: 'اتوماسیون',
    keywords: ['اتوماسیون', 'خودکار', 'تنظیم', 'فرایند', 'فرآیند', 'مکانیزه'],
  },
  {
    emoji: '🔗',
    svgIconId: 'integration',
    label: 'یکپارچه‌سازی',
    keywords: ['یکپارچه', 'اتصال', 'همگام', 'sync', 'api', 'مرتبط', 'وصل'],
  },
  {
    emoji: '📊',
    svgIconId: 'analytics',
    label: 'تحلیل و گزارش',
    keywords: ['گزارش', 'آمار', 'تحلیل', 'داشبورد', 'نمودار', 'شاخص', 'داده'],
  },
  {
    emoji: '🧠',
    svgIconId: 'intelligence',
    label: 'تصمیم هوشمند',
    keywords: ['هوشمند', 'تحلیل', 'تصمیم', 'منطق', 'مغز', 'استنتاج', 'درک'],
  },
  {
    emoji: '🚀',
    svgIconId: 'growth',
    label: 'رشد و مقیاس',
    keywords: ['رشد', 'توسعه', 'جهش', 'آینده', 'پیشرفت', 'مقیاس'],
  },
  {
    emoji: '🔄',
    svgIconId: 'workflow',
    label: 'گردش کار و سینک',
    keywords: ['گردش', 'سیکل', 'موجودی', 'انبار', 'چرخه', 'سفارش', 'به‌روز'],
  },
  {
    emoji: '💡',
    svgIconId: 'idea',
    label: 'ایده و راه‌حل',
    keywords: ['ایده', 'راهکار', 'راه‌حل', 'نکته', 'تغییر', 'تجربه'],
  },
  {
    emoji: '🏢',
    svgIconId: 'business',
    label: 'کسب‌وکار و فروشگاه',
    keywords: ['کسب‌وکار', 'فروشگاه', 'سازمان', 'مدیر', 'شرکت', 'لاوین', 'حضوری', 'pos'],
  },
  {
    emoji: '⚡',
    svgIconId: 'speed',
    label: 'سرعت و لحظه‌ای',
    keywords: ['سرعت', 'سریع', 'لحظه‌ای', 'آنی', 'فوری', 'زمان واقعی'],
  },
];

export const DEFAULT_ANIMATION_SETTINGS: AnimationAdvancedSettings = {
  styleMode: 'auto',
  animationStyle: 'luxury_kinetic_typography',
  backgroundStyle: 'midnight_luxury',
  colorPalette: 'champagne_midnight',
  emojiUsage: 'normal',
  iconStyle: 'duotone_luxury',
  visualDensity: 'balanced',

  motionIntensity: 'dynamic',
  animationSpeed: 'normal',
  transitionStyle: 'auto',
  cameraMovement: 'auto',
  depthParallax: 70,
  objectMovementIntensity: 75,

  headlineSize: 'lg',
  supportingTextSize: 'md',
  textPosition: 'split',
  textAnimationStyle: 'word_rise',
  textEntranceSpeed: 'normal',
  textAlignment: 'right',

  targetDurationSec: 15,
  targetSceneCount: 4,
  fps: 30,
  width: 1080,
  height: 1920,
  format: 'mp4_h264',

  sfxEnabled: true,
  sfxType: 'smart_minimal',
  musicEnabled: true,
  sfxVolume: 0.72,
  musicVolume: 0.32,
  syncSfxWithVisualEvents: true,
};

export function mapLegacyStyle(style: AnimationStyleId | undefined): ModernAnimationStyleId {
  switch (style) {
    case 'kinetic_typography':
      return 'luxury_kinetic_typography';
    case 'minimal_motion_graphics':
      return 'minimalist_editorial';
    case 'cinematic_tech':
      return 'cinematic_technology';
    case 'geometric_architect':
      return 'geometric_3d_motion';
    case 'animated_diagram':
      return 'animated_infographics';
    case 'editorial_transitions':
      return 'premium_corporate_motion';
    default:
      if (style && ANIMATION_STYLES.some((s) => s.id === style)) {
        return style as ModernAnimationStyleId;
      }
      return 'luxury_kinetic_typography';
  }
}

export function getStyleMeta(style: AnimationStyleId | undefined): AnimationStyleMeta {
  const mapped = mapLegacyStyle(style);
  return ANIMATION_STYLES.find((s) => s.id === mapped) ?? ANIMATION_STYLES[0];
}

export function getStyleLabel(style: AnimationStyleId | undefined): string {
  return getStyleMeta(style).labelFa;
}

export function toPersianDigits(input: string | number): string {
  return toPersianDigitsSafe(input);
}

/**
 * Normalizes Persian text while keeping verb prefixes («می» / «نمی») attached
 * directly to the verb stem (e.g. «میتونم», «نمیشه», «میکنه»).
 */
export function normalizePersianText(input: string): string {
  return normalizeAndRepairPersianText(input);
}

/**
 * Splits a Persian sentence into intact words WITHOUT ever breaking on ZWNJ (U+200C).
 */
export function tokenizePersianWordsPreservingZwnj(input: string): string[] {
  return tokenizePersianWordsSafe(input);
}

export function inferSemanticElementsForText(
  text: string,
  maxCount = 2
): SceneEmojiElement[] {
  const lower = normalizePersianText(text).toLowerCase();
  const matched: SceneEmojiElement[] = [];

  const behaviors: SceneEmojiElement['motionBehavior'][] = [
    'float',
    'orbit',
    'pulse',
    'path_flow',
    'interact',
  ];

  for (const item of EMOJI_CONCEPT_CATALOG) {
    if (item.keywords.some((kw) => lower.includes(kw))) {
      const idx = matched.length;
      matched.push({
        id: `emo-${item.svgIconId}-${idx}`,
        emoji: item.emoji,
        svgIconId: item.svgIconId,
        label: item.label,
        motionBehavior: behaviors[idx % behaviors.length],
        xPct: idx === 0 ? 16 : 82,
        yPct: idx === 0 ? 44 : 72,
        scale: 1,
      });
      if (matched.length >= maxCount) break;
    }
  }

  if (matched.length === 0) {
    matched.push({
      id: 'emo-default-0',
      emoji: '💡',
      svgIconId: 'idea',
      label: 'نکته کلیدی',
      motionBehavior: 'float',
      xPct: 18,
      yPct: 46,
      scale: 1,
    });
  }

  return matched;
}

const CAMERA_POOL: CameraMovementType[] = [
  'smooth_zoom_in',
  'pull_back_reveal',
  'tracking_motion',
  'parallax_depth',
  'dolly_in',
  'pan_left',
  'pan_right',
  'subtle_3d_rotation',
  'focus_pull',
  'perspective_shift',
  'dynamic_reframing',
  'tilt_up',
];

const TRANSITION_POOL: SceneTransitionType[] = [
  'mask_reveal',
  'liquid_morph',
  'split_curtain',
  'parallax_slide',
  'zoom_through',
  'light_flash',
  'editorial_dissolve',
];

export function resolveStyleSelection(
  settings: AnimationAdvancedSettings,
  recentStyles: AnimationStyleId[]
): {
  style: ModernAnimationStyleId;
  palette: ColorPaletteId;
  background: BackgroundStyleId;
} {
  if (settings.styleMode === 'brand') {
    return {
      style: 'luxury_kinetic_typography',
      palette: 'champagne_midnight',
      background: 'midnight_luxury',
    };
  }

  if (settings.styleMode === 'specific') {
    return {
      style: settings.animationStyle,
      palette: settings.colorPalette,
      background: settings.backgroundStyle,
    };
  }

  const mappedRecent = recentStyles.map(mapLegacyStyle);
  const candidates = ANIMATION_STYLES.filter((s) => !mappedRecent.slice(0, 2).includes(s.id));
  const pool = candidates.length > 0 ? candidates : ANIMATION_STYLES;

  const pickedMeta =
    settings.styleMode === 'random'
      ? pool[Math.floor(Math.random() * pool.length)]
      : pool[mappedRecent.length % pool.length] ?? pool[0];

  return {
    style: pickedMeta.id,
    palette:
      settings.styleMode === 'random' ? pickedMeta.recommendedPalette : settings.colorPalette,
    background:
      settings.styleMode === 'random' ? pickedMeta.recommendedBackground : settings.backgroundStyle,
  };
}

export function selectSceneCameraAndEffects(
  beat: AnimatedBeat,
  idx: number,
  totalBeats: number,
  globalSettings: AnimationAdvancedSettings,
  previousCamera?: CameraMovementType,
  previousTransition?: SceneTransitionType
): {
  camera: CameraMovementType;
  transition: SceneTransitionType;
  effects: VisualEffectType[];
  archetype: VisualStoryArchetype;
} {
  const archetype: VisualStoryArchetype =
    beat.visualArchetype ??
    (idx === 0
      ? 'chaos_requests'
      : idx === 1
      ? 'ai_collector'
      : idx === totalBeats - 1
      ? 'workflow_automation'
      : 'connected_network');

  // Meaning-driven camera choice if set to 'auto'
  let camera: CameraMovementType | undefined =
    beat.cameraMovement && beat.cameraMovement !== 'auto'
      ? beat.cameraMovement
      : globalSettings.cameraMovement !== 'auto'
      ? globalSettings.cameraMovement
      : undefined;

  if (!camera) {
    const preferredByArchetype: Record<VisualStoryArchetype, CameraMovementType[]> = {
      chaos_requests: ['parallax_depth', 'dynamic_reframing', 'dolly_out'],
      ai_collector: ['dynamic_push_in', 'smooth_zoom_in', 'focus_pull'],
      connected_network: ['tracking_motion', 'pan_left', 'perspective_shift'],
      workflow_automation: ['pull_back_reveal', 'smooth_zoom_out', 'tilt_up'],
      infographic_bars: ['dolly_in', 'subtle_3d_rotation', 'pan_right'],
      growth_curve: ['tracking_motion', 'tilt_up', 'smooth_zoom_in'],
      isometric_stack: ['subtle_3d_rotation', 'perspective_shift', 'parallax_depth'],
      split_contrast: ['pan_right', 'focus_pull', 'pull_back_reveal'],
      spotlight_statement: ['dynamic_push_in', 'smooth_zoom_in', 'dolly_in'],
    };

    const options = preferredByArchetype[archetype] ?? CAMERA_POOL;
    camera =
      options.find((c) => c !== previousCamera) ??
      CAMERA_POOL[(idx * 3) % CAMERA_POOL.length];
  }

  let transition: SceneTransitionType | undefined =
    beat.transitionType && beat.transitionType !== 'auto'
      ? beat.transitionType
      : globalSettings.transitionStyle !== 'auto'
      ? globalSettings.transitionStyle
      : undefined;

  if (!transition) {
    const candidates = TRANSITION_POOL.filter((t) => t !== previousTransition);
    transition = candidates[(idx * 2) % candidates.length] ?? 'mask_reveal';
  }

  const styleMeta = getStyleMeta(beat.styleOverride ?? globalSettings.animationStyle);
  const effects: VisualEffectType[] =
    beat.visualEffects && beat.visualEffects.length > 0
      ? beat.visualEffects
      : styleMeta.defaultEffects;

  return { camera, transition, effects, archetype };
}

export function getMotionIntensityMultiplier(level: MotionIntensityLevel): number {
  switch (level) {
    case 'subtle':
      return 0.52;
    case 'balanced':
      return 0.85;
    case 'dynamic':
      return 1.15;
    case 'cinematic':
      return 1.4;
  }
}

export function getSpeedMultiplier(level: SpeedLevel): number {
  switch (level) {
    case 'slow':
      return 0.72;
    case 'normal':
      return 1;
    case 'fast':
      return 1.38;
  }
}

export function normalizeAnimatedProject(project: AnimatedStoryProject): AnimatedStoryProject {
  const mappedStyle = mapLegacyStyle(project.style);
  const settings: AnimationAdvancedSettings = {
    ...DEFAULT_ANIMATION_SETTINGS,
    ...(project.settings ?? {}),
    animationStyle: mappedStyle,
    sfxEnabled: project.sfxEnabled ?? project.settings?.sfxEnabled ?? true,
    sfxType: project.sfxType ?? project.settings?.sfxType ?? 'smart_minimal',
    sfxVolume: project.sfxVolume ?? project.settings?.sfxVolume ?? 0.65,
    musicVolume: project.musicVolume ?? project.settings?.musicVolume ?? 0,
    musicEnabled:
      project.settings?.musicEnabled ??
      ((project.musicVolume ?? project.settings?.musicVolume ?? 0) > 0.005),
  };

  let prevCam: CameraMovementType | undefined;
  let prevTrans: SceneTransitionType | undefined;
  const totalBeats = project.beats.length || 1;

  const beats: AnimatedBeat[] = project.beats.map((b, idx) => {
    const resolved = selectSceneCameraAndEffects(
      b,
      idx,
      totalBeats,
      settings,
      prevCam,
      prevTrans
    );
    prevCam = resolved.camera;
    prevTrans = resolved.transition;

    const beatId = b.id || `beat-${idx + 1}-${b.beatNumber}`;
    const rawEmojis =
      b.emojis && b.emojis.length > 0
        ? b.emojis
        : inferSemanticElementsForText(`${b.headline} ${b.subline} ${b.kicker}`, 2);

    const emojis: SceneEmojiElement[] = rawEmojis.map((emo, emoIdx) => ({
      ...emo,
      id: emo.id || `emo-${beatId}-${emoIdx}-${emo.svgIconId || 'icon'}`,
      xPct: emo.xPct ?? (emoIdx % 2 === 0 ? 16 : 82),
      yPct: emo.yPct ?? (emoIdx === 0 ? 39 : 77),
      scale: emo.scale ?? 1,
    }));

    return {
      ...b,
      id: beatId,
      beatNumber: idx + 1,
      visualArchetype: b.visualArchetype ?? resolved.archetype,
      cameraMovement: b.cameraMovement ?? resolved.camera,
      transitionType: b.transitionType ?? resolved.transition,
      visualEffects: b.visualEffects && b.visualEffects.length > 0 ? b.visualEffects : resolved.effects,
      visualPosition: b.visualPosition ?? 'middle',
      emojis,
      svgIconId: b.svgIconId ?? emojis[0]?.svgIconId ?? 'ai_agent',
      soundEvent: b.soundEvent ?? 'auto',
      diagramNodes: Array.isArray(b.diagramNodes) ? b.diagramNodes : [],
    };
  });

  const totalDurationSec = Number(
    beats.reduce((sum, b) => sum + Math.max(1.5, b.durationSec), 0).toFixed(1)
  );

  const audioTimeline = buildDefaultAudioTimeline(beats, mappedStyle, {
    sfxEnabled: settings.sfxEnabled,
    musicEnabled: settings.musicEnabled,
    sfxVolume: settings.sfxVolume,
    musicVolume: settings.musicVolume,
    existing: project.audioTimeline,
  });

  return {
    ...project,
    style: mappedStyle,
    totalDurationSec,
    settings,
    beats,
    audioTimeline,
  };
}
