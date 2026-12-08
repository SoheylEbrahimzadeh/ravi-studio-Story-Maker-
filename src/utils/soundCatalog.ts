import type {
  AnimatedBeat,
  AnimatedStoryProject,
  AnimationAdvancedSettings,
  AudioTimelineData,
  ModernAnimationStyleId,
  SoundCategoryId,
  SoundCueItem,
} from '../types/studio.ts';

export interface SoundAssetMeta {
  id: string;
  category: SoundCategoryId;
  categoryFa: string;
  titleFa: string;
  descriptionFa: string;
  durationSec: number;
  bpm?: number;
  defaultVolumeDb: number;
  fadeInFrames: number;
  fadeOutFrames: number;
  source: 'In-House Procedural Studio Synthesis';
  license: 'CC0 / Royalty-Free Commercial Safe';
  attributionRequired: false;
  tags: string[];
}

export const SOUND_CATEGORY_LABELS: Record<SoundCategoryId, string> = {
  cinematic: 'سینمایی و تنش',
  digital_tech: 'فناوری دیجیتال',
  business: 'کسب‌وکار و تایید',
  ui_interface: 'رابط کاربری و کلیک',
  mechanical: 'مکانیکی و قفل',
  transitions: 'ترنزیشن و عبور',
  impacts: 'ضربه و کوبش (Impact)',
  ambient: 'فضاسازی و محیط',
  success_notifications: 'موفقیت و اعلان',
  background_music: 'موسیقی متن پیوسته',
};

export const SOUND_LIBRARY_CATALOG: SoundAssetMeta[] = [
  // 1. Cinematic
  {
    id: 'cinematic-riser-01',
    category: 'cinematic',
    categoryFa: SOUND_CATEGORY_LABELS.cinematic,
    titleFa: 'رایزر تنش سینمایی',
    descriptionFa: 'افزایش تدریجی تنش و اوج پیش از نقطه عطف',
    durationSec: 1.6,
    defaultVolumeDb: -6,
    fadeInFrames: 2,
    fadeOutFrames: 6,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['riser', 'tension', 'cinematic', 'build'],
  },
  {
    id: 'cinematic-riser-deep',
    category: 'cinematic',
    categoryFa: SOUND_CATEGORY_LABELS.cinematic,
    titleFa: 'رایزر بیس عمیق',
    descriptionFa: 'اوج‌گیری گرم و عمیق برای ورود صحنه کلیدی',
    durationSec: 1.8,
    defaultVolumeDb: -7,
    fadeInFrames: 2,
    fadeOutFrames: 8,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['deep', 'sub', 'riser'],
  },
  {
    id: 'cinematic-braam-01',
    category: 'cinematic',
    categoryFa: SOUND_CATEGORY_LABELS.cinematic,
    titleFa: 'برام سینمایی سنگین',
    descriptionFa: 'آکورد هارمونیک قدرتمند برای صحنه هشدار یا شوک',
    durationSec: 1.4,
    defaultVolumeDb: -6,
    fadeInFrames: 1,
    fadeOutFrames: 10,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['braam', 'warning', 'dramatic'],
  },
  {
    id: 'cinematic-swell-01',
    category: 'cinematic',
    categoryFa: SOUND_CATEGORY_LABELS.cinematic,
    titleFa: 'سول هارمونیک نرم',
    descriptionFa: 'موج نرم سینمایی برای باز شدن تیترها',
    durationSec: 1.25,
    defaultVolumeDb: -8,
    fadeInFrames: 4,
    fadeOutFrames: 10,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['swell', 'luxury', 'warm'],
  },

  // 2. Digital Tech
  {
    id: 'digital-alert-01',
    category: 'digital_tech',
    categoryFa: SOUND_CATEGORY_LABELS.digital_tech,
    titleFa: 'هشدار دقیق دیجیتال',
    descriptionFa: 'دو پالس تیز برای هشدار تداخل یا موجودی بحرانی',
    durationSec: 0.45,
    defaultVolumeDb: -5,
    fadeInFrames: 0,
    fadeOutFrames: 3,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['alert', 'warning', 'overselling', 'pos'],
  },
  {
    id: 'digital-sync-pulse-01',
    category: 'digital_tech',
    categoryFa: SOUND_CATEGORY_LABELS.digital_tech,
    titleFa: 'پالس همگام‌سازی زنده',
    descriptionFa: 'جریان پالس‌های دقیق برای تبادل دیتا بین سیستم‌ها',
    durationSec: 0.85,
    defaultVolumeDb: -6,
    fadeInFrames: 1,
    fadeOutFrames: 5,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['sync', 'data', 'api', 'realtime'],
  },
  {
    id: 'digital-tick-cluster-01',
    category: 'digital_tech',
    categoryFa: SOUND_CATEGORY_LABELS.digital_tech,
    titleFa: 'تیک‌های پردازش و شمارش',
    descriptionFa: 'تیک‌های میکروسکوپی تمیز برای تغییر عدد و دیتاپکت',
    durationSec: 0.65,
    defaultVolumeDb: -7,
    fadeInFrames: 0,
    fadeOutFrames: 3,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['ticks', 'counter', 'processing'],
  },
  {
    id: 'digital-data-flow-01',
    category: 'digital_tech',
    categoryFa: SOUND_CATEGORY_LABELS.digital_tech,
    titleFa: 'جریان بسته‌های داده',
    descriptionFa: 'آرپژ سریع دیجیتال برای انتقال بین سرورها',
    durationSec: 0.9,
    defaultVolumeDb: -7,
    fadeInFrames: 1,
    fadeOutFrames: 6,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['packets', 'network', 'ai'],
  },
  {
    id: 'digital-scan-01',
    category: 'digital_tech',
    categoryFa: SOUND_CATEGORY_LABELS.digital_tech,
    titleFa: 'اسکن رادار و شبکه',
    descriptionFa: 'اسکن نرم فرکانسی برای تحلیل هوشمند',
    durationSec: 0.95,
    defaultVolumeDb: -7,
    fadeInFrames: 2,
    fadeOutFrames: 6,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['scan', 'radar', 'futuristic'],
  },

  // 3. Business
  {
    id: 'business-bell-warm',
    category: 'business',
    categoryFa: SOUND_CATEGORY_LABELS.business,
    titleFa: 'زنگ تایید ادیتوریال',
    descriptionFa: 'ضربه شیشه‌ای گرم و حرفه‌ای مناسب برندینگ B2B',
    durationSec: 0.75,
    defaultVolumeDb: -6,
    fadeInFrames: 0,
    fadeOutFrames: 6,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['business', 'corporate', 'bell'],
  },
  {
    id: 'business-cash-sync',
    category: 'business',
    categoryFa: SOUND_CATEGORY_LABELS.business,
    titleFa: 'ثبت سفارش و صندوق POS',
    descriptionFa: 'افکت تمیز ثبت تراکنش فروشگاهی و آنلاین',
    durationSec: 0.55,
    defaultVolumeDb: -6,
    fadeInFrames: 0,
    fadeOutFrames: 4,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['pos', 'checkout', 'order'],
  },
  {
    id: 'business-executive-tone',
    category: 'business',
    categoryFa: SOUND_CATEGORY_LABELS.business,
    titleFa: 'آکورد تایید مدیریتی',
    descriptionFa: 'صدای مطمئن و متوازن برای نتایج داشبورد',
    durationSec: 0.9,
    defaultVolumeDb: -7,
    fadeInFrames: 1,
    fadeOutFrames: 8,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['executive', 'dashboard', 'luxury'],
  },

  // 4. UI / Interface
  {
    id: 'ui-soft-tap-01',
    category: 'ui_interface',
    categoryFa: SOUND_CATEGORY_LABELS.ui_interface,
    titleFa: 'لمس نرم کارت UI',
    descriptionFa: 'کلیک مدرن و خفه بدون تیزی آزاردهنده',
    durationSec: 0.16,
    defaultVolumeDb: -6,
    fadeInFrames: 0,
    fadeOutFrames: 1,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['tap', 'ui', 'card'],
  },
  {
    id: 'ui-modal-open-01',
    category: 'ui_interface',
    categoryFa: SOUND_CATEGORY_LABELS.ui_interface,
    titleFa: 'باز شدن پنل نرم‌افزار',
    descriptionFa: 'ورود شفاف المان‌های شیشه‌ای و پنجره‌ها',
    durationSec: 0.28,
    defaultVolumeDb: -6,
    fadeInFrames: 0,
    fadeOutFrames: 2,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['modal', 'glass', 'ui'],
  },
  {
    id: 'ui-toggle-crisp-01',
    category: 'ui_interface',
    categoryFa: SOUND_CATEGORY_LABELS.ui_interface,
    titleFa: 'سوئیچ وضعیت دقیق',
    descriptionFa: 'تغییر حالت دوگانه تمیز برای تایید یا فعال‌سازی',
    durationSec: 0.22,
    defaultVolumeDb: -6,
    fadeInFrames: 0,
    fadeOutFrames: 1,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['toggle', 'switch', 'crisp'],
  },
  {
    id: 'ui-hover-tick-01',
    category: 'ui_interface',
    categoryFa: SOUND_CATEGORY_LABELS.ui_interface,
    titleFa: 'تیک شاخص و نمودار',
    descriptionFa: 'تیک چوبی-شیشه‌ای ظریف برای رشد ستون‌ها و کلمات',
    durationSec: 0.12,
    defaultVolumeDb: -8,
    fadeInFrames: 0,
    fadeOutFrames: 1,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['tick', 'chart', 'subtle'],
  },

  // 5. Mechanical
  {
    id: 'mechanical-lock-01',
    category: 'mechanical',
    categoryFa: SOUND_CATEGORY_LABELS.mechanical,
    titleFa: 'قفل مکانیکی و چفت انبار',
    descriptionFa: 'صدای کوبش فلزی-مکانیکی قفل شدن زبانه و چفت امنیت',
    durationSec: 0.48,
    defaultVolumeDb: -3,
    fadeInFrames: 0,
    fadeOutFrames: 3,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['lock', 'mechanical', 'security', 'latch'],
  },
  {
    id: 'mechanical-latch-02',
    category: 'mechanical',
    categoryFa: SOUND_CATEGORY_LABELS.mechanical,
    titleFa: 'بسته شدن چفت و ضامن',
    descriptionFa: 'کلیک دو مرحله‌ای محکم برای رزرو لحظه‌ای',
    durationSec: 0.34,
    defaultVolumeDb: -4,
    fadeInFrames: 0,
    fadeOutFrames: 2,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['latch', 'click', 'reserve'],
  },
  {
    id: 'mechanical-gear-turn-01',
    category: 'mechanical',
    categoryFa: SOUND_CATEGORY_LABELS.mechanical,
    titleFa: 'چرخش چرخ‌دنده اتوماسیون',
    descriptionFa: 'صدای دقیق درگیر شدن دنده‌های مکانیکی',
    durationSec: 0.65,
    defaultVolumeDb: -6,
    fadeInFrames: 1,
    fadeOutFrames: 4,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['gear', 'automation', 'mechanical'],
  },
  {
    id: 'mechanical-switch-01',
    category: 'mechanical',
    categoryFa: SOUND_CATEGORY_LABELS.mechanical,
    titleFa: 'کلید مکانیکی تاکتایل',
    descriptionFa: 'کلیک سنگین و فیزیکی با حس لمسی واقعی',
    durationSec: 0.22,
    defaultVolumeDb: -5,
    fadeInFrames: 0,
    fadeOutFrames: 2,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['switch', 'thock', 'tactile'],
  },

  // 6. Transitions
  {
    id: 'trans-sweep-air-01',
    category: 'transitions',
    categoryFa: SOUND_CATEGORY_LABELS.transitions,
    titleFa: 'جاروب استودیویی استریو',
    descriptionFa: 'عبور تمیز استریو با کنترل فرکانس بالا (بدون نویز زبر)',
    durationSec: 0.45,
    defaultVolumeDb: -7,
    fadeInFrames: 1,
    fadeOutFrames: 4,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['sweep', 'transition', 'clean'],
  },
  {
    id: 'trans-reverse-cymbal-01',
    category: 'transitions',
    categoryFa: SOUND_CATEGORY_LABELS.transitions,
    titleFa: 'ورود متالیک معکوس (Reverse)',
    descriptionFa: 'سول براق رو به نقطه برش صحنه',
    durationSec: 0.8,
    defaultVolumeDb: -7,
    fadeInFrames: 2,
    fadeOutFrames: 2,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['reverse', 'cymbal', 'luxury'],
  },
  {
    id: 'trans-glass-slide-01',
    category: 'transitions',
    categoryFa: SOUND_CATEGORY_LABELS.transitions,
    titleFa: 'لغزش شیشه و نور',
    descriptionFa: 'ترنزیشن هارمونیک شفاف مناسب گلس‌مورفیسم',
    durationSec: 0.55,
    defaultVolumeDb: -7,
    fadeInFrames: 1,
    fadeOutFrames: 4,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['glass', 'slide', 'shimmer'],
  },
  {
    id: 'trans-glitch-burst-01',
    category: 'transitions',
    categoryFa: SOUND_CATEGORY_LABELS.transitions,
    titleFa: 'کات سریع دیجیتال',
    descriptionFa: 'ترنزیشن برش تیز با پالس میکرو دیجیتال',
    durationSec: 0.3,
    defaultVolumeDb: -7,
    fadeInFrames: 0,
    fadeOutFrames: 2,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['glitch', 'cut', 'neon'],
  },

  // 7. Impacts
  {
    id: 'impact-sub-boom-01',
    category: 'impacts',
    categoryFa: SOUND_CATEGORY_LABELS.impacts,
    titleFa: 'کوبش عمیق سینمایی (Sub Impact)',
    descriptionFa: 'ضربه ساب-بیس کنترل‌شده برای ورود پیام یا تغییر بزرگ',
    durationSec: 0.72,
    defaultVolumeDb: -3,
    fadeInFrames: 0,
    fadeOutFrames: 6,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['impact', 'sub', 'cinematic'],
  },
  {
    id: 'impact-punch-tight-01',
    category: 'impacts',
    categoryFa: SOUND_CATEGORY_LABELS.impacts,
    titleFa: 'ضربه پانچ سریع و تمیز',
    descriptionFa: 'ضربه کوتاه و کوبنده برای تاکید تیتر یا برخورد دو کارت',
    durationSec: 0.36,
    defaultVolumeDb: -4,
    fadeInFrames: 0,
    fadeOutFrames: 3,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['punch', 'tight', 'emphasis'],
  },
  {
    id: 'impact-soft-thump-01',
    category: 'impacts',
    categoryFa: SOUND_CATEGORY_LABELS.impacts,
    titleFa: 'فرود نرم المان (Soft Thump)',
    descriptionFa: 'صدای نشستن گرم و ملایم کارت روی صحنه',
    durationSec: 0.25,
    defaultVolumeDb: -5,
    fadeInFrames: 0,
    fadeOutFrames: 2,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['thump', 'soft', 'card'],
  },
  {
    id: 'low-bass-drop-01',
    category: 'impacts',
    categoryFa: SOUND_CATEGORY_LABELS.impacts,
    titleFa: 'دراپ بیس گرم',
    descriptionFa: 'فرود فرکانس پایین از ۱۲۰ به ۴۲ هرتز برای نقطه عطف',
    durationSec: 0.95,
    defaultVolumeDb: -4,
    fadeInFrames: 0,
    fadeOutFrames: 8,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['bass', 'drop', 'low'],
  },

  // 8. Ambient
  {
    id: 'ambient-studio-hum',
    category: 'ambient',
    categoryFa: SOUND_CATEGORY_LABELS.ambient,
    titleFa: 'فضای آرام استودیو',
    descriptionFa: 'بستر محیطی گرم و بسیار ملایم برای حس عمق فضا',
    durationSec: 6.0,
    defaultVolumeDb: -18,
    fadeInFrames: 18,
    fadeOutFrames: 24,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['studio', 'warm', 'room'],
  },
  {
    id: 'ambient-server-room',
    category: 'ambient',
    categoryFa: SOUND_CATEGORY_LABELS.ambient,
    titleFa: 'اتمسفر شبکه و سرور',
    descriptionFa: 'هوای لطیف مرکز داده همراه پالس‌های دوردست بسیار نرم',
    durationSec: 6.0,
    defaultVolumeDb: -18,
    fadeInFrames: 18,
    fadeOutFrames: 24,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['server', 'tech', 'ai'],
  },
  {
    id: 'ambient-warm-air',
    category: 'ambient',
    categoryFa: SOUND_CATEGORY_LABELS.ambient,
    titleFa: 'هوای باز و مینیمال',
    descriptionFa: 'تکسچر ظریف ادیتوریال برای مکث‌های تنفس روایت',
    durationSec: 6.0,
    defaultVolumeDb: -19,
    fadeInFrames: 18,
    fadeOutFrames: 24,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['editorial', 'air', 'calm'],
  },
  {
    id: 'ambient-luxury-hall',
    category: 'ambient',
    categoryFa: SOUND_CATEGORY_LABELS.ambient,
    titleFa: 'فضای لوکس پرمیوم',
    descriptionFa: 'درخشش بسیار ملایم فرکانس بالا برای برندهای سطح بالا',
    durationSec: 6.0,
    defaultVolumeDb: -18,
    fadeInFrames: 18,
    fadeOutFrames: 24,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['luxury', 'shimmer', 'brand'],
  },

  // 9. Success / Notifications
  {
    id: 'success-chime-warm-01',
    category: 'success_notifications',
    categoryFa: SOUND_CATEGORY_LABELS.success_notifications,
    titleFa: 'چایم تایید نهایی گرم',
    descriptionFa: 'نوت‌های شفاف و مطمئن برای لحظه تایید نهایی سفارش',
    durationSec: 0.9,
    defaultVolumeDb: -5,
    fadeInFrames: 0,
    fadeOutFrames: 8,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['success', 'chime', 'confirm'],
  },
  {
    id: 'success-resolve-chord-01',
    category: 'success_notifications',
    categoryFa: SOUND_CATEGORY_LABELS.success_notifications,
    titleFa: 'آکورد جمع‌بندی موفقیت',
    descriptionFa: 'آکورد سه‌صدایی خوش‌طنین برای جمع‌بندی صحنه پایانی',
    durationSec: 1.35,
    defaultVolumeDb: -5,
    fadeInFrames: 1,
    fadeOutFrames: 12,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['resolve', 'chord', 'ending'],
  },
  {
    id: 'notify-subtle-ping-01',
    category: 'success_notifications',
    categoryFa: SOUND_CATEGORY_LABELS.success_notifications,
    titleFa: 'اعلان لطیف (Subtle Ping)',
    descriptionFa: 'تاکید ظریف و تمیز روی عدد یا کلیدواژه مهم',
    durationSec: 0.5,
    defaultVolumeDb: -7,
    fadeInFrames: 0,
    fadeOutFrames: 5,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['ping', 'keyword', 'highlight'],
  },

  // 10. Background Music (Continuous narrative stems, multi-bar harmonic tracks)
  {
    id: 'music-corporate-pulse-110bpm',
    category: 'background_music',
    categoryFa: SOUND_CATEGORY_LABELS.background_music,
    titleFa: 'موسیقی پالس مدرن کسب‌وکار (۱۱۰ BPM)',
    descriptionFa: 'ریتم مطمئن با بیس گرم، پلاک گیتار/سینث و پد پیوسته',
    durationSec: 16.0,
    bpm: 110,
    defaultVolumeDb: -12,
    fadeInFrames: 12,
    fadeOutFrames: 28,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['business', 'modern', 'pulse', 'corporate'],
  },
  {
    id: 'music-tech-momentum-118bpm',
    category: 'background_music',
    categoryFa: SOUND_CATEGORY_LABELS.background_music,
    titleFa: 'موسیقی مومنتوم فناوری و SaaS (۱۱۸ BPM)',
    descriptionFa: 'حرکت پرانرژی با آرپژ تمیز دیجیتال، کیک نرم و کوردهای مدرن',
    durationSec: 16.0,
    bpm: 118,
    defaultVolumeDb: -12,
    fadeInFrames: 10,
    fadeOutFrames: 26,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['tech', 'saas', 'overselling', 'momentum'],
  },
  {
    id: 'music-luxury-editorial-92bpm',
    category: 'background_music',
    categoryFa: SOUND_CATEGORY_LABELS.background_music,
    titleFa: 'موسیقی ادیتوریال لوکس (۹۲ BPM)',
    descriptionFa: 'ملودی پیانوی برقی گرم، بیس ملایم و هارمونی باوقار',
    durationSec: 16.0,
    bpm: 92,
    defaultVolumeDb: -13,
    fadeInFrames: 15,
    fadeOutFrames: 30,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['luxury', 'editorial', 'brand', 'piano'],
  },
  {
    id: 'music-minimal-focus-96bpm',
    category: 'background_music',
    categoryFa: SOUND_CATEGORY_LABELS.background_music,
    titleFa: 'موسیقی مینیمال تمرکز و داده (۹۶ BPM)',
    descriptionFa: 'پالس‌های ماریمبا و کلارینت دیجیتال برای اینفوگرافیک',
    durationSec: 16.0,
    bpm: 96,
    defaultVolumeDb: -13,
    fadeInFrames: 14,
    fadeOutFrames: 28,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['minimal', 'infographic', 'focus'],
  },
  {
    id: 'music-ai-cinematic-104bpm',
    category: 'background_music',
    categoryFa: SOUND_CATEGORY_LABELS.background_music,
    titleFa: 'موسیقی سینمایی هوش مصنوعی (۱۰۴ BPM)',
    descriptionFa: 'هارمونی فضایی و مدرن برای فناوری‌های AI و اتوماسیون',
    durationSec: 16.0,
    bpm: 104,
    defaultVolumeDb: -12,
    fadeInFrames: 12,
    fadeOutFrames: 30,
    source: 'In-House Procedural Studio Synthesis',
    license: 'CC0 / Royalty-Free Commercial Safe',
    attributionRequired: false,
    tags: ['ai', 'cinematic', 'cyber', 'futuristic'],
  },
];

export const SOUND_ASSET_MAP: Record<string, SoundAssetMeta> = Object.fromEntries(
  SOUND_LIBRARY_CATALOG.map((item) => [item.id, item])
);

export function getSoundAssetMeta(assetId: string | undefined): SoundAssetMeta {
  if (assetId && SOUND_ASSET_MAP[assetId]) return SOUND_ASSET_MAP[assetId];
  return SOUND_ASSET_MAP['ui-soft-tap-01'];
}

export interface StyleSoundAndArtIdentity {
  styleId: ModernAnimationStyleId;
  artDirectionFa: string;
  soundIdentityFa: string;
  musicAssetId: string;
  ambientAssetId: string;
  impactPool: string[];
  transitionPool: string[];
  accentPool: string[];
  resolveAssetId: string;
  defaultDamping: number;
  defaultStiffness: number;
}

export const STYLE_SOUND_IDENTITIES: Record<ModernAnimationStyleId, StyleSoundAndArtIdentity> = {
  luxury_kinetic_typography: {
    styleId: 'luxury_kinetic_typography',
    artDirectionFa: 'قاب طلایی شامپاین، تایپوگرافی دقیق باوقار، نورهای جاروبی گرم',
    soundIdentityFa: 'پیانوی برقی باوقار، آکوردهای شیشه‌ای گرم و ترنزیشن نرم بدون نویز تیز',
    musicAssetId: 'music-luxury-editorial-92bpm',
    ambientAssetId: 'ambient-luxury-hall',
    impactPool: ['impact-soft-thump-01', 'cinematic-swell-01'],
    transitionPool: ['trans-reverse-cymbal-01', 'trans-sweep-air-01'],
    accentPool: ['business-bell-warm', 'notify-subtle-ping-01', 'ui-hover-tick-01'],
    resolveAssetId: 'success-resolve-chord-01',
    defaultDamping: 18,
    defaultStiffness: 115,
  },
  cinematic_technology: {
    styleId: 'cinematic_technology',
    artDirectionFa: 'نورهای عمیق کبالت، دالی سه‌بعدی دوربین، موشن بلور و لنز فلیر',
    soundIdentityFa: 'ساب-ایمپکت سینمایی، رایزر عمیق و موسیقی مومنتوم فناوری',
    musicAssetId: 'music-ai-cinematic-104bpm',
    ambientAssetId: 'ambient-server-room',
    impactPool: ['impact-sub-boom-01', 'low-bass-drop-01', 'cinematic-braam-01'],
    transitionPool: ['cinematic-riser-deep', 'trans-sweep-air-01'],
    accentPool: ['digital-sync-pulse-01', 'digital-scan-01', 'impact-punch-tight-01'],
    resolveAssetId: 'success-resolve-chord-01',
    defaultDamping: 16,
    defaultStiffness: 125,
  },
  geometric_3d_motion: {
    styleId: 'geometric_3d_motion',
    artDirectionFa: 'احجام هندسی چرخان، شبکه‌های دقیق پرسپکتیو و تغییر شکل منطقی',
    soundIdentityFa: 'کلیک‌های تاکتایل مکانیکی، چرخ‌دنده دقیق و ریتم مینیمال تمرکز',
    musicAssetId: 'music-minimal-focus-96bpm',
    ambientAssetId: 'ambient-studio-hum',
    impactPool: ['mechanical-switch-01', 'impact-soft-thump-01'],
    transitionPool: ['trans-glass-slide-01', 'trans-sweep-air-01'],
    accentPool: ['mechanical-latch-02', 'ui-toggle-crisp-01', 'mechanical-gear-turn-01'],
    resolveAssetId: 'business-executive-tone',
    defaultDamping: 15,
    defaultStiffness: 140,
  },
  minimalist_editorial: {
    styleId: 'minimalist_editorial',
    artDirectionFa: 'فضای تنفس وسیع، خط‌کشی ظریف تایپوگرافی و آرامش حرکتی کنترل‌شده',
    soundIdentityFa: 'هوای ملایم استودیویی، ضربات بسیار نرم و تیک‌های چوبی-شیشه‌ای ظریف',
    musicAssetId: 'music-luxury-editorial-92bpm',
    ambientAssetId: 'ambient-warm-air',
    impactPool: ['impact-soft-thump-01', 'ui-soft-tap-01'],
    transitionPool: ['trans-sweep-air-01', 'cinematic-swell-01'],
    accentPool: ['ui-hover-tick-01', 'notify-subtle-ping-01'],
    resolveAssetId: 'success-chime-warm-01',
    defaultDamping: 20,
    defaultStiffness: 100,
  },
  futuristic_ai_interface: {
    styleId: 'futuristic_ai_interface',
    artDirectionFa: 'هسته عصبی AI، اسکن زنده شبکه، ذرات داده و خطوط اتصال نورانی',
    soundIdentityFa: 'اسکن رادار دیجیتال، جریان بسته‌های داده و هارمونی سینمایی AI',
    musicAssetId: 'music-ai-cinematic-104bpm',
    ambientAssetId: 'ambient-server-room',
    impactPool: ['low-bass-drop-01', 'impact-punch-tight-01'],
    transitionPool: ['digital-scan-01', 'trans-glitch-burst-01'],
    accentPool: ['digital-data-flow-01', 'digital-sync-pulse-01', 'digital-tick-cluster-01'],
    resolveAssetId: 'success-chime-warm-01',
    defaultDamping: 14,
    defaultStiffness: 155,
  },
  animated_infographics: {
    styleId: 'animated_infographics',
    artDirectionFa: 'ستون‌ها و منحنی‌های رشد داده‌محور، شمارنده‌های زنده و گره‌های مقایسه',
    soundIdentityFa: 'تیک‌های دقیق شمارش، پالس داده‌نمایی و موسیقی مینیمال تمرکز',
    musicAssetId: 'music-minimal-focus-96bpm',
    ambientAssetId: 'ambient-studio-hum',
    impactPool: ['impact-soft-thump-01', 'ui-modal-open-01'],
    transitionPool: ['trans-sweep-air-01', 'trans-glass-slide-01'],
    accentPool: ['digital-tick-cluster-01', 'ui-hover-tick-01', 'business-cash-sync'],
    resolveAssetId: 'business-executive-tone',
    defaultDamping: 15,
    defaultStiffness: 135,
  },
  isometric_business: {
    styleId: 'isometric_business',
    artDirectionFa: 'معماری طبقه‌ای ۲.۵ بعدی فروشگاه آنلاین، صندوق POS و داشبورد انبار',
    soundIdentityFa: 'کلیک‌های تاکتایل مکانیکی و قفل، ثبت صندوق و ریتم مدرن کسب‌وکار',
    musicAssetId: 'music-tech-momentum-118bpm',
    ambientAssetId: 'ambient-studio-hum',
    impactPool: ['impact-punch-tight-01', 'mechanical-lock-01'],
    transitionPool: ['trans-glass-slide-01', 'trans-sweep-air-01'],
    accentPool: ['business-cash-sync', 'digital-sync-pulse-01', 'mechanical-latch-02'],
    resolveAssetId: 'success-chime-warm-01',
    defaultDamping: 14,
    defaultStiffness: 135,
  },
  neon_digital_architecture: {
    styleId: 'neon_digital_architecture',
    artDirectionFa: 'شبکه پرتوهای نئونی، کات‌های دیجیتال تیز و درخشش لبه‌ها',
    soundIdentityFa: 'برش‌های دیجیتال پرانرژی، ساب‌بیس کوبنده و پالس‌های سریع داده',
    musicAssetId: 'music-tech-momentum-118bpm',
    ambientAssetId: 'ambient-server-room',
    impactPool: ['impact-sub-boom-01', 'impact-punch-tight-01'],
    transitionPool: ['trans-glitch-burst-01', 'cinematic-riser-01'],
    accentPool: ['digital-alert-01', 'digital-data-flow-01', 'ui-toggle-crisp-01'],
    resolveAssetId: 'success-resolve-chord-01',
    defaultDamping: 12,
    defaultStiffness: 170,
  },
  premium_corporate_motion: {
    styleId: 'premium_corporate_motion',
    artDirectionFa: 'گرید سازمانی تراز شده، کارت‌های B2B باوقار و تایپوگرافی خوانا',
    soundIdentityFa: 'پالس حرفه‌ای کسب‌وکار، زنگ تایید ادیتوریال و فرودهای مطمئن',
    musicAssetId: 'music-corporate-pulse-110bpm',
    ambientAssetId: 'ambient-warm-air',
    impactPool: ['impact-soft-thump-01', 'cinematic-swell-01'],
    transitionPool: ['trans-sweep-air-01', 'trans-reverse-cymbal-01'],
    accentPool: ['business-bell-warm', 'business-executive-tone', 'ui-modal-open-01'],
    resolveAssetId: 'success-resolve-chord-01',
    defaultDamping: 18,
    defaultStiffness: 120,
  },
  hand_drawn_motion: {
    styleId: 'hand_drawn_motion',
    artDirectionFa: 'خطوط پویا و تاکیدهای گرم دست‌کشیده همراه رنگ‌های کهربایی صمیمی',
    soundIdentityFa: 'لمس‌های گرم ارگانیک، تیک‌های ملایم و آکورد صمیمی موفقیت',
    musicAssetId: 'music-corporate-pulse-110bpm',
    ambientAssetId: 'ambient-warm-air',
    impactPool: ['ui-soft-tap-01', 'impact-soft-thump-01'],
    transitionPool: ['trans-sweep-air-01', 'cinematic-swell-01'],
    accentPool: ['ui-hover-tick-01', 'notify-subtle-ping-01', 'mechanical-switch-01'],
    resolveAssetId: 'success-chime-warm-01',
    defaultDamping: 14,
    defaultStiffness: 130,
  },
  glassmorphism_motion: {
    styleId: 'glassmorphism_motion',
    artDirectionFa: 'پنل‌های شیشه‌ای مات، نور پس‌زمینه شناور و لنزهای شفاف لایه‌لایه',
    soundIdentityFa: 'لغزش‌های شیشه‌ای کریستالی، چایم‌های لطیف و باز شدن نرم پنل‌ها',
    musicAssetId: 'music-luxury-editorial-92bpm',
    ambientAssetId: 'ambient-luxury-hall',
    impactPool: ['ui-modal-open-01', 'cinematic-swell-01'],
    transitionPool: ['trans-glass-slide-01', 'trans-reverse-cymbal-01'],
    accentPool: ['notify-subtle-ping-01', 'ui-soft-tap-01', 'digital-sync-pulse-01'],
    resolveAssetId: 'success-chime-warm-01',
    defaultDamping: 17,
    defaultStiffness: 112,
  },
  dynamic_emoji_storytelling: {
    styleId: 'dynamic_emoji_storytelling',
    artDirectionFa: 'قصه‌گویی پرانرژی با ایموجی‌ها و تعامل اشیاء حرکتی در صحنه',
    soundIdentityFa: 'افکت‌های تاکتایل شفاف، پاپ‌های شیشه‌ای بدون حس حباب مصنوعی و ریتم شاداب',
    musicAssetId: 'music-corporate-pulse-110bpm',
    ambientAssetId: 'ambient-studio-hum',
    impactPool: ['impact-punch-tight-01', 'ui-modal-open-01'],
    transitionPool: ['trans-sweep-air-01', 'trans-glass-slide-01'],
    accentPool: ['ui-toggle-crisp-01', 'business-cash-sync', 'notify-subtle-ping-01'],
    resolveAssetId: 'success-chime-warm-01',
    defaultDamping: 11,
    defaultStiffness: 155,
  },
};

export function getStyleSoundIdentity(styleId: ModernAnimationStyleId): StyleSoundAndArtIdentity {
  return STYLE_SOUND_IDENTITIES[styleId] ?? STYLE_SOUND_IDENTITIES.luxury_kinetic_typography;
}

/**
 * Generates an intelligent, frame-accurate, non-repeating 4-track Sound Plan for any project
 * based on its visual style, scene stages, and visual events.
 */
export function buildDefaultAudioTimeline(
  beats: AnimatedBeat[],
  styleId: ModernAnimationStyleId,
  options?: {
    sfxEnabled?: boolean;
    musicEnabled?: boolean;
    sfxVolume?: number;
    musicVolume?: number;
    existing?: AudioTimelineData;
  }
): AudioTimelineData {
  const identity = getStyleSoundIdentity(styleId);
  const fps = 30;
  const cues: SoundCueItem[] = [];

  let cursorFrame = 0;
  let lastSfxAsset = '';

  const pickNonRepeating = (pool: string[], seedIdx: number): string => {
    const filtered = pool.filter((id) => id !== lastSfxAsset);
    const chosen = (filtered.length > 0 ? filtered : pool)[seedIdx % Math.max(1, (filtered.length > 0 ? filtered : pool).length)];
    lastSfxAsset = chosen;
    return chosen;
  };

  beats.forEach((beat, idx) => {
    const durFrames = Math.max(45, Math.round((beat.durationSec || 3.5) * fps));

    // If user or AI already crafted explicit soundCues on this beat, keep them (shifted cleanly if needed)
    if (Array.isArray(beat.soundCues) && beat.soundCues.length > 0) {
      beat.soundCues.forEach((c) => {
        cues.push({
          ...c,
          beatIndex: idx,
        });
      });
      cursorFrame += durFrames;
      return;
    }

    const sv = beat.stageVariant ?? '';
    const arch = beat.visualArchetype ?? 'connected_network';

    // Phase 1: Scene Entrance Impact / Transition
    const enterAsset =
      idx === 0
        ? pickNonRepeating(identity.impactPool, idx)
        : sv === 'overselling_lock'
        ? 'impact-punch-tight-01'
        : pickNonRepeating(identity.transitionPool, idx);

    const enterMeta = getSoundAssetMeta(enterAsset);
    cues.push({
      id: `cue-${idx}-enter`,
      track: 'sfx',
      assetId: enterAsset,
      startFrame: cursorFrame + (idx === 0 ? 1 : 0),
      durationFrames: Math.max(8, Math.round(enterMeta.durationSec * fps)),
      volumeDb: enterMeta.defaultVolumeDb,
      fadeInFrames: enterMeta.fadeInFrames,
      fadeOutFrames: enterMeta.fadeOutFrames,
      trigger: idx === 0 ? 'scene_intro_impact' : 'scene_transition',
      labelFa: enterMeta.titleFa,
      beatIndex: idx,
    });

    // Phase 2: Mid-scene visual concept event (~38% into scene)
    const eventFrame = cursorFrame + Math.round(durFrames * 0.38);
    let midAsset = '';
    let midTrigger = 'visual_concept_action';

    if (sv === 'overselling_conflict') {
      midAsset = 'digital-alert-01';
      midTrigger = 'low_stock_alert';
    } else if (sv === 'overselling_lock') {
      midAsset = 'mechanical-lock-01';
      midTrigger = 'inventory_lock_engage';
    } else if (sv === 'overselling_sync') {
      midAsset = 'digital-sync-pulse-01';
      midTrigger = 'pos_web_sync';
    } else if (sv === 'overselling_confirm' || idx === beats.length - 1) {
      midAsset = identity.resolveAssetId;
      midTrigger = 'resolution_confirm';
    } else if (arch === 'infographic_bars' || arch === 'growth_curve') {
      midAsset = 'digital-tick-cluster-01';
      midTrigger = 'chart_progression';
    } else if (arch === 'workflow_automation') {
      midAsset = 'mechanical-gear-turn-01';
      midTrigger = 'automation_cycle';
    } else if (arch === 'chaos_requests') {
      midAsset = 'digital-alert-01';
      midTrigger = 'incoming_requests';
    } else {
      midAsset = pickNonRepeating(identity.accentPool, idx + 1);
      midTrigger = 'network_connection';
    }

    if (midAsset === lastSfxAsset) {
      midAsset = pickNonRepeating(identity.accentPool, idx + 2);
    }
    lastSfxAsset = midAsset;
    const midMeta = getSoundAssetMeta(midAsset);

    cues.push({
      id: `cue-${idx}-event`,
      track: 'sfx',
      assetId: midAsset,
      startFrame: eventFrame,
      durationFrames: Math.max(6, Math.round(midMeta.durationSec * fps)),
      volumeDb: midMeta.defaultVolumeDb,
      fadeInFrames: midMeta.fadeInFrames,
      fadeOutFrames: midMeta.fadeOutFrames,
      trigger: midTrigger,
      labelFa: midMeta.titleFa,
      beatIndex: idx,
    });

    // Phase 3: Keyword / metric emphasis near 68% (if scene >= 3s)
    if (durFrames >= 85) {
      const emFrame = cursorFrame + Math.round(durFrames * 0.68);
      let emAsset =
        sv === 'overselling_sync'
          ? 'digital-tick-cluster-01'
          : sv === 'overselling_confirm'
          ? 'success-chime-warm-01'
          : pickNonRepeating(identity.accentPool, idx + 3);
      if (emAsset === lastSfxAsset) {
        emAsset = 'ui-hover-tick-01';
      }
      lastSfxAsset = emAsset;
      const emMeta = getSoundAssetMeta(emAsset);
      cues.push({
        id: `cue-${idx}-emphasis`,
        track: 'sfx',
        assetId: emAsset,
        startFrame: emFrame,
        durationFrames: Math.max(5, Math.round(emMeta.durationSec * fps)),
        volumeDb: emMeta.defaultVolumeDb - 2,
        fadeInFrames: emMeta.fadeInFrames,
        fadeOutFrames: emMeta.fadeOutFrames,
        trigger: 'keyword_emphasis',
        labelFa: emMeta.titleFa,
        beatIndex: idx,
      });
    }

    cursorFrame += durFrames;
  });

  const sfxVol = options?.sfxVolume ?? 0.72;
  const musicVol = options?.musicVolume ?? 0.35;
  const volToDb = (v: number) =>
    v <= 0.005 ? -48 : Math.round((20 * Math.log10(Math.max(0.02, v))) * 10) / 10;

  return {
    tracks: {
      music: options?.existing?.tracks.music ?? {
        muted: options?.musicEnabled === false || musicVol <= 0.005,
        solo: false,
        volumeDb: options?.musicEnabled === false ? -12 : Math.max(-18, Math.min(-4, volToDb(musicVol) - 4)),
        fadeInFrames: 12,
        fadeOutFrames: 28,
        assetId: identity.musicAssetId,
        playbackRate: 1,
        duckUnderVoice: true,
        duckDb: -10,
      },
      sfx: options?.existing?.tracks.sfx ?? {
        muted: options?.sfxEnabled === false,
        solo: false,
        volumeDb: volToDb(sfxVol),
        fadeInFrames: 0,
        fadeOutFrames: 0,
        playbackRate: 1,
      },
      voice: options?.existing?.tracks.voice ?? {
        muted: false,
        solo: false,
        volumeDb: 0,
        fadeInFrames: 3,
        fadeOutFrames: 6,
        startOffsetFrame: 0,
        playbackRate: 1,
      },
      ambient: options?.existing?.tracks.ambient ?? {
        muted: false,
        solo: false,
        volumeDb: -18,
        fadeInFrames: 18,
        fadeOutFrames: 24,
        assetId: identity.ambientAssetId,
        playbackRate: 1,
        duckUnderVoice: true,
        duckDb: -8,
      },
    },
    cues: options?.existing?.cues && options.existing.cues.length > 0 ? options.existing.cues : cues,
    voiceOver: options?.existing?.voiceOver ?? null,
    autoDucking: options?.existing?.autoDucking ?? true,
    endingCadenceFrames: options?.existing?.endingCadenceFrames ?? 36,
  };
}

/**
 * Canonical 15-Second Overselling Showcase (4 scenes, 450 frames @ 30fps)
 * Demonstrating Website + POS concurrent orders -> Mechanical Inventory Lock ->
 * Live POS <-> Online Stock Sync (5 -> 4) -> Confirmed Unified Order Resolution.
 */
export function createOversellingShowcaseProject(): AnimatedStoryProject {
  const settings: AnimationAdvancedSettings = {
    styleMode: 'specific',
    animationStyle: 'isometric_business',
    backgroundStyle: 'midnight_luxury',
    colorPalette: 'electric_cobalt',
    emojiUsage: 'minimal',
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
    sfxType: 'digital_precision',
    musicEnabled: true,
    sfxVolume: 0.78,
    musicVolume: 0.34,
    syncSfxWithVisualEvents: true,
  };

  const beats: AnimatedBeat[] = [
    {
      id: 'oversell-beat-1',
      beatNumber: 1,
      durationSec: 3.8,
      kicker: 'تداخل فروش همزمان',
      headline: 'دو سفارش همزمان روی آخرین موجودی',
      subline: 'وقتی سایت و صندوق POS هم‌زمان از یه موجودی کم میکنن، فروش اضافه رخ میده.',
      highlightKeywords: ['همزمان', 'آخرین موجودی', 'فروش اضافه'],
      diagramNodes: ['سفارش آنلاین سایت', 'فروش صندوق POS', 'هشدار موجودی بحرانی'],
      accentMetricLabel: 'موجودی باقیمانده: ۵ عدد · فشار همزمان',
      stageVariant: 'overselling_conflict',
      visualArchetype: 'chaos_requests',
      cameraMovement: 'dynamic_push_in',
      transitionType: 'mask_reveal',
      svgIconId: 'pos',
      soundEvent: 'auto',
      soundCues: [
        {
          id: 'os-cue-1a',
          track: 'sfx',
          assetId: 'impact-sub-boom-01',
          startFrame: 1,
          durationFrames: 22,
          volumeDb: -4,
          fadeInFrames: 0,
          fadeOutFrames: 6,
          trigger: 'concurrent_orders_hit',
          labelFa: 'کوبش شروع تداخل',
          beatIndex: 0,
        },
        {
          id: 'os-cue-1b',
          track: 'sfx',
          assetId: 'digital-alert-01',
          startFrame: 46,
          durationFrames: 14,
          volumeDb: -5,
          fadeInFrames: 0,
          fadeOutFrames: 3,
          trigger: 'low_stock_warning',
          labelFa: 'هشدار دقیق دیجیتال',
          beatIndex: 0,
        },
        {
          id: 'os-cue-1c',
          track: 'sfx',
          assetId: 'cinematic-riser-01',
          startFrame: 72,
          durationFrames: 40,
          volumeDb: -8,
          fadeInFrames: 2,
          fadeOutFrames: 4,
          trigger: 'build_to_lock',
          labelFa: 'رایزر پیش از قفل',
          beatIndex: 0,
        },
      ],
    },
    {
      id: 'oversell-beat-2',
      beatNumber: 2,
      durationSec: 3.7,
      kicker: 'رزرو اتمیک در کسری از ثانیه',
      headline: 'قفل هوشمند موجودی بلافاصله فعال میشه',
      subline: 'سیستم قبل از ثبت نهایی، موجودی رو قفل میکنه تا هیچ سفارش تکراری عبور نکنه.',
      highlightKeywords: ['قفل هوشمند', 'بلافاصله', 'عبور نکنه'],
      diagramNodes: ['درخواست اول', 'قفل مکانیکی انبار', 'رد تداخل دوم'],
      accentMetricLabel: 'قفل اتمیک در ۱۲ میلی‌ثانیه',
      stageVariant: 'overselling_lock',
      visualArchetype: 'ai_collector',
      cameraMovement: 'focus_pull',
      transitionType: 'zoom_through',
      svgIconId: 'shield',
      soundEvent: 'auto',
      soundCues: [
        {
          id: 'os-cue-2a',
          track: 'sfx',
          assetId: 'impact-punch-tight-01',
          startFrame: 114,
          durationFrames: 12,
          volumeDb: -4,
          fadeInFrames: 0,
          fadeOutFrames: 3,
          trigger: 'lock_scene_enter',
          labelFa: 'ضربه ورود صحنه قفل',
          beatIndex: 1,
        },
        {
          id: 'os-cue-2b',
          track: 'sfx',
          assetId: 'mechanical-lock-01',
          startFrame: 152,
          durationFrames: 16,
          volumeDb: -2,
          fadeInFrames: 0,
          fadeOutFrames: 3,
          trigger: 'lock_engage',
          labelFa: 'قفل مکانیکی و چفت انبار',
          beatIndex: 1,
        },
        {
          id: 'os-cue-2c',
          track: 'sfx',
          assetId: 'mechanical-latch-02',
          startFrame: 186,
          durationFrames: 11,
          volumeDb: -5,
          fadeInFrames: 0,
          fadeOutFrames: 2,
          trigger: 'lock_verified',
          labelFa: 'تثبیت چفت امنیت',
          beatIndex: 1,
        },
      ],
    },
    {
      id: 'oversell-beat-3',
      beatNumber: 3,
      durationSec: 3.8,
      kicker: 'همگام‌سازی لحظه‌ای کانال‌ها',
      headline: 'صندوق POS و فروشگاه آنلاین یکی میشن',
      subline: 'به‌محض کسر از انبار، عدد موجودی روی کل سیستم از ۵ به ۴ تغییر میکنه.',
      highlightKeywords: ['صندوق POS', 'فروشگاه آنلاین', '۵ به ۴'],
      diagramNodes: ['صندوق حضوری POS', 'هسته سینک ابری', 'فروشگاه آنلاین'],
      accentMetricLabel: 'تغییر زنده موجودی: ۵ ← ۴',
      stageVariant: 'overselling_sync',
      visualArchetype: 'connected_network',
      cameraMovement: 'tracking_motion',
      transitionType: 'parallax_slide',
      svgIconId: 'integration',
      soundEvent: 'auto',
      soundCues: [
        {
          id: 'os-cue-3a',
          track: 'sfx',
          assetId: 'trans-glass-slide-01',
          startFrame: 225,
          durationFrames: 17,
          volumeDb: -6,
          fadeInFrames: 1,
          fadeOutFrames: 4,
          trigger: 'sync_transition',
          labelFa: 'ترنزیشن لغزش شیشه',
          beatIndex: 2,
        },
        {
          id: 'os-cue-3b',
          track: 'sfx',
          assetId: 'digital-sync-pulse-01',
          startFrame: 256,
          durationFrames: 26,
          volumeDb: -5,
          fadeInFrames: 1,
          fadeOutFrames: 5,
          trigger: 'data_packets_sync',
          labelFa: 'پالس همگام‌سازی زنده',
          beatIndex: 2,
        },
        {
          id: 'os-cue-3c',
          track: 'sfx',
          assetId: 'digital-tick-cluster-01',
          startFrame: 294,
          durationFrames: 20,
          volumeDb: -6,
          fadeInFrames: 0,
          fadeOutFrames: 3,
          trigger: 'stock_decrement_5_to_4',
          labelFa: 'تیک کاهش عدد ۵ به ۴',
          beatIndex: 2,
        },
      ],
    },
    {
      id: 'oversell-beat-4',
      beatNumber: 4,
      durationSec: 3.7,
      kicker: 'پایان خطای موجودی',
      headline: 'فروش مطمئن بدون لغو سفارش مشتری',
      subline: 'هر سفارش دقیق ثبت میشه، موجودی واقعی میمونه و اعتبار برندت حفظ میشه.',
      highlightKeywords: ['فروش مطمئن', 'بدون لغو', 'اعتبار برندت'],
      diagramNodes: ['انبار دقیق', 'سفارش تاییدشده', 'رضایت مشتری'],
      accentMetricLabel: 'صفر خطای Overselling در فروش چندکاناله',
      stageVariant: 'overselling_confirm',
      visualArchetype: 'spotlight_statement',
      cameraMovement: 'pull_back_reveal',
      transitionType: 'split_curtain',
      svgIconId: 'shield',
      soundEvent: 'auto',
      soundCues: [
        {
          id: 'os-cue-4a',
          track: 'sfx',
          assetId: 'business-cash-sync',
          startFrame: 342,
          durationFrames: 17,
          volumeDb: -6,
          fadeInFrames: 0,
          fadeOutFrames: 4,
          trigger: 'order_settled',
          labelFa: 'ثبت نهایی سفارش',
          beatIndex: 3,
        },
        {
          id: 'os-cue-4b',
          track: 'sfx',
          assetId: 'success-chime-warm-01',
          startFrame: 382,
          durationFrames: 28,
          volumeDb: -5,
          fadeInFrames: 0,
          fadeOutFrames: 8,
          trigger: 'success_confirmation',
          labelFa: 'چایم تایید نهایی',
          beatIndex: 3,
        },
        {
          id: 'os-cue-4c',
          track: 'sfx',
          assetId: 'success-resolve-chord-01',
          startFrame: 410,
          durationFrames: 38,
          volumeDb: -6,
          fadeInFrames: 1,
          fadeOutFrames: 12,
          trigger: 'narrative_resolve',
          labelFa: 'آکورد جمع‌بندی پایانی',
          beatIndex: 3,
        },
      ],
    },
  ];

  const audioTimeline = buildDefaultAudioTimeline(beats, settings.animationStyle, {
    sfxEnabled: true,
    musicEnabled: true,
    sfxVolume: 0.78,
    musicVolume: 0.36,
  });

  // Explicitly ensure continuous Tech Momentum music + subtle Studio Ambient bed
  audioTimeline.tracks.music = {
    ...audioTimeline.tracks.music,
    muted: false,
    assetId: 'music-tech-momentum-118bpm',
    volumeDb: -11,
    fadeInFrames: 10,
    fadeOutFrames: 30,
    duckUnderVoice: true,
    duckDb: -10,
  };
  audioTimeline.tracks.ambient = {
    ...audioTimeline.tracks.ambient,
    muted: false,
    assetId: 'ambient-server-room',
    volumeDb: -19,
    fadeInFrames: 15,
    fadeOutFrames: 24,
    duckUnderVoice: true,
    duckDb: -8,
  };

  return {
    id: `overselling-showcase-${Date.now()}`,
    createdAt: new Date().toISOString(),
    title: 'جلوگیری از Overselling بین فروشگاه آنلاین و صندوق POS',
    topicAngle: 'معماری قفل اتمیک و سینک لحظه‌ای موجودی بین فروش حضوری و آنلاین',
    style: 'isometric_business',
    styleMode: 'specific',
    credibilityLabel: 'اجرا و راستی‌آزمایی شده',
    totalDurationSec: 15,
    sfxType: 'digital_precision',
    sfxEnabled: true,
    sfxVolume: 0.78,
    musicVolume: 0.36,
    settings,
    soundDirectionFa:
      'شروع با ضربه تداخل و هشدار دیجیتال ← قفل مکانیکی دقیق ← پالس سینک و تیک تغییر عدد ۵ به ۴ ← چایم تایید و کادانس پایانی موسیقی',
    beats,
    audioTimeline,
  };
}
