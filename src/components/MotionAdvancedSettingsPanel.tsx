import React, { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Film,
  Palette,
  Sliders,
  Type as TypeIcon,
  Volume2,
} from 'lucide-react';
import type {
  AnimationAdvancedSettings,
  BackgroundStyleId,
  CameraMovementType,
  ColorPaletteId,
  EmojiUsageLevel,
  HeadlineSizeLevel,
  IconStyleType,
  ModernAnimationStyleId,
  MotionIntensityLevel,
  SceneTransitionType,
  SpeedLevel,
  SupportingTextSizeLevel,
  TextAlignmentType,
  TextAnimationStyleType,
  TextPositionType,
  TransitionSfxType,
  VisualDensityLevel,
} from '../types/studio.ts';
import {
  ANIMATION_STYLES,
  BACKGROUND_STYLE_LABELS,
  CAMERA_MOVEMENT_LABELS,
  COLOR_PALETTES,
  toPersianDigits,
  TRANSITION_LABELS,
} from '../utils/motionPresets.ts';

interface MotionAdvancedSettingsPanelProps {
  settings: AnimationAdvancedSettings;
  onChange: (patch: Partial<AnimationAdvancedSettings>) => void;
  onTestSfx?: () => void;
}

type SettingsTab = 'visual' | 'motion' | 'typography' | 'video' | 'sound';

const SFX_OPTIONS: Array<{ value: TransitionSfxType; label: string }> = [
  { value: 'smart_minimal', label: 'هوشمند و مینیمال (پیشنهادی راوی)' },
  { value: 'cinematic_whoosh', label: 'ترنزیشن نرم و جریان هوا (Whoosh)' },
  { value: 'digital_precision', label: 'اتصال دیجیتال و تاکید دقیق (Chime)' },
  { value: 'tactile_ui', label: 'لمسی و مدرن مینیمال (Soft Thock)' },
  { value: 'none', label: 'بدون افکت صوتی' },
];

export const MotionAdvancedSettingsPanel: React.FC<MotionAdvancedSettingsPanelProps> = ({
  settings,
  onChange,
  onTestSfx,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<SettingsTab>('visual');

  const tabs: Array<{ id: SettingsTab; label: string; icon: typeof Palette }> = [
    { id: 'visual', label: 'سبک بصری', icon: Palette },
    { id: 'motion', label: 'حرکت و دوربین', icon: Camera },
    { id: 'typography', label: 'تایپوگرافی', icon: TypeIcon },
    { id: 'video', label: 'مشخصات ویدیو', icon: Film },
    { id: 'sound', label: 'طراحی صدا', icon: Volume2 },
  ];

  return (
    <div className="rounded-xl border border-white/10 bg-[#070B14]/70">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-right transition-colors hover:bg-white/5"
      >
        <div className="flex items-center gap-2.5">
          <Sliders className="h-4 w-4 text-[#C9A96E]" />
          <span className="text-xs font-semibold text-[#F4EFE6]">
            تنظیمات پیشرفته موشن‌گرافیک، دوربین، تایپوگرافی و صدا
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span className="hidden sm:inline">
            {toPersianDigits(settings.targetDurationSec)} ثانیه ·{' '}
            {toPersianDigits(settings.targetSceneCount)} صحنه ·{' '}
            {toPersianDigits(settings.fps)} FPS
          </span>
          {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </div>
      </button>

      {isOpen && (
        <div className="border-t border-white/10 p-4 space-y-4">
          {/* Category Tabs */}
          <div className="flex flex-wrap gap-1.5 rounded-xl bg-[#0C1322] p-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#C9A96E] text-[#070B14] font-bold'
                      : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* 1. VISUAL STYLE TAB */}
          {activeTab === 'visual' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-[11px] text-slate-400">سبک انیمیشن</label>
                <select
                  value={settings.animationStyle}
                  onChange={(e) =>
                    onChange({
                      styleMode: 'specific',
                      animationStyle: e.target.value as ModernAnimationStyleId,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                >
                  {ANIMATION_STYLES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.labelFa}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400">سبک پس‌زمینه</label>
                <select
                  value={settings.backgroundStyle}
                  onChange={(e) =>
                    onChange({ backgroundStyle: e.target.value as BackgroundStyleId })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                >
                  {Object.entries(BACKGROUND_STYLE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400">پالت رنگ</label>
                <select
                  value={settings.colorPalette}
                  onChange={(e) =>
                    onChange({ colorPalette: e.target.value as ColorPaletteId })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                >
                  {Object.values(COLOR_PALETTES).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.labelFa}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400">استفاده از ایموجی</label>
                <select
                  value={settings.emojiUsage}
                  onChange={(e) =>
                    onChange({ emojiUsage: e.target.value as EmojiUsageLevel })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                >
                  <option value="off">خاموش (فقط گرافیک و SVG)</option>
                  <option value="minimal">حداقل (۱ ایموجی کلیدی)</option>
                  <option value="normal">متعادل (متناسب با معنا)</option>
                  <option value="dynamic">پویا (چندلایه و مسیر حرکتی)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400">سبک آیکون‌ها</label>
                <select
                  value={settings.iconStyle}
                  onChange={(e) => onChange({ iconStyle: e.target.value as IconStyleType })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                >
                  <option value="duotone_luxury">دوتایی لوکس (Duotone)</option>
                  <option value="minimal_line">خطی مینیمال (Minimal Line)</option>
                  <option value="isometric_3d">عمق ایزومتریک</option>
                  <option value="neon_glow">درخشش نئونی</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400">تراکم عناصر بصری</label>
                <select
                  value={settings.visualDensity}
                  onChange={(e) =>
                    onChange({ visualDensity: e.target.value as VisualDensityLevel })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                >
                  <option value="minimal">خلوت و ادیتوریال</option>
                  <option value="balanced">متعادل (پیشنهادی)</option>
                  <option value="rich">پرقدرت و چندلایه</option>
                </select>
              </div>
            </div>
          )}

          {/* 2. MOTION & CAMERA TAB */}
          {activeTab === 'motion' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-[11px] text-slate-400">شدت حرکت (Motion Intensity)</label>
                <select
                  value={settings.motionIntensity}
                  onChange={(e) =>
                    onChange({ motionIntensity: e.target.value as MotionIntensityLevel })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                >
                  <option value="subtle">ملایم و آرام (Subtle)</option>
                  <option value="balanced">متعادل (Balanced)</option>
                  <option value="dynamic">پویا و پرانرژی (Dynamic)</option>
                  <option value="cinematic">سینمایی (Cinematic)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400">سرعت انیمیشن</label>
                <select
                  value={settings.animationSpeed}
                  onChange={(e) => onChange({ animationSpeed: e.target.value as SpeedLevel })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                >
                  <option value="slow">آرام و باوقار (Slow)</option>
                  <option value="normal">طبیعی (Normal)</option>
                  <option value="fast">سریع و تیز (Fast)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400">ترنزیشن بین صحنه‌ها</label>
                <select
                  value={settings.transitionStyle}
                  onChange={(e) =>
                    onChange({ transitionStyle: e.target.value as SceneTransitionType })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                >
                  {Object.entries(TRANSITION_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400">حرکت دوربین (Camera)</label>
                <select
                  value={settings.cameraMovement}
                  onChange={(e) =>
                    onChange({ cameraMovement: e.target.value as CameraMovementType })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                >
                  {Object.entries(CAMERA_MOVEMENT_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>عمق و پارالاکس (Depth & Parallax)</span>
                  <span className="tabular-nums text-[#F4EFE6]">
                    {toPersianDigits(settings.depthParallax)}٪
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={settings.depthParallax}
                  onChange={(e) => onChange({ depthParallax: Number(e.target.value) })}
                  className="mt-2.5 w-full accent-[#C9A96E]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>شدت حرکت اشیاء و ایموجی‌ها</span>
                  <span className="tabular-nums text-[#F4EFE6]">
                    {toPersianDigits(settings.objectMovementIntensity)}٪
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={settings.objectMovementIntensity}
                  onChange={(e) =>
                    onChange({ objectMovementIntensity: Number(e.target.value) })
                  }
                  className="mt-2.5 w-full accent-[#C9A96E]"
                />
              </div>
            </div>
          )}

          {/* 3. TYPOGRAPHY TAB */}
          {activeTab === 'typography' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-[11px] text-slate-400">اندازه تیتر اصلی</label>
                <select
                  value={settings.headlineSize}
                  onChange={(e) =>
                    onChange({ headlineSize: e.target.value as HeadlineSizeLevel })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                >
                  <option value="sm">کوچک (۴۸px)</option>
                  <option value="md">متوسط (۵۶px)</option>
                  <option value="lg">بزرگ (۶۴px)</option>
                  <option value="xl">خیلی بزرگ (۷۴px)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400">اندازه متن توضیحی</label>
                <select
                  value={settings.supportingTextSize}
                  onChange={(e) =>
                    onChange({
                      supportingTextSize: e.target.value as SupportingTextSizeLevel,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                >
                  <option value="sm">ظریف (۲۸px)</option>
                  <option value="md">متعادل (۳۴px)</option>
                  <option value="lg">خوانا و درشت (۴۰px)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400">جایگاه متن در کادر</label>
                <select
                  value={settings.textPosition}
                  onChange={(e) =>
                    onChange({ textPosition: e.target.value as TextPositionType })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                >
                  <option value="split">ترکیبی با نمودار و گرافیک</option>
                  <option value="top">بالای کادر</option>
                  <option value="center">مرکز کادر (تمرکز روی متن)</option>
                  <option value="bottom">پایین کادر (زیر تصویرسازی)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400">مدل انیمیشن متن</label>
                <select
                  value={settings.textAnimationStyle}
                  onChange={(e) =>
                    onChange({
                      textAnimationStyle: e.target.value as TextAnimationStyleType,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                >
                  <option value="word_rise">بالا آمدن کلمه‌به‌کلمه (Word Rise)</option>
                  <option value="kinetic_pop">پرش سینتیک باوقار (Kinetic Pop)</option>
                  <option value="blur_focus">فوکوس نرم از تار به شفاف</option>
                  <option value="mask_wipe">پرده برش‌دار (Mask Reveal)</option>
                  <option value="editorial_fade">ورود افقی ادیتوریال</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400">سرعت ورود متن</label>
                <select
                  value={settings.textEntranceSpeed}
                  onChange={(e) =>
                    onChange({ textEntranceSpeed: e.target.value as SpeedLevel })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                >
                  <option value="slow">آرام</option>
                  <option value="normal">متعادل</option>
                  <option value="fast">سریع</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400">تراز متن فارسی (RTL)</label>
                <select
                  value={settings.textAlignment}
                  onChange={(e) =>
                    onChange({ textAlignment: e.target.value as TextAlignmentType })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                >
                  <option value="right">راست‌چین ادیتوریال</option>
                  <option value="center">وسط‌چین سینمایی</option>
                </select>
              </div>
            </div>
          )}

          {/* 4. VIDEO SPECS TAB */}
          {activeTab === 'video' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-[11px] text-slate-400">مدت ویدیو</label>
                <select
                  value={settings.targetDurationSec}
                  onChange={(e) =>
                    onChange({
                      targetDurationSec: Number(e.target.value) as 10 | 15 | 20 | 30,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] tabular-nums focus:border-[#C9A96E] focus:outline-none"
                >
                  <option value={10}>{toPersianDigits(10)} ثانیه</option>
                  <option value={15}>{toPersianDigits(15)} ثانیه</option>
                  <option value={20}>{toPersianDigits(20)} ثانیه</option>
                  <option value={30}>{toPersianDigits(30)} ثانیه</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400">تعداد صحنه‌های تولیدی</label>
                <select
                  value={settings.targetSceneCount}
                  onChange={(e) =>
                    onChange({
                      targetSceneCount: Number(e.target.value) as 3 | 4 | 5 | 6,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] tabular-nums focus:border-[#C9A96E] focus:outline-none"
                >
                  <option value={3}>{toPersianDigits(3)} صحنه</option>
                  <option value={4}>{toPersianDigits(4)} صحنه</option>
                  <option value={5}>{toPersianDigits(5)} صحنه</option>
                  <option value={6}>{toPersianDigits(6)} صحنه</option>
                </select>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#0C1322] px-3 py-2">
                <span className="block text-[11px] text-slate-400">نرخ فریم و ابعاد</span>
                <span className="mt-1 block text-xs font-semibold text-[#F4EFE6] tabular-nums">
                  {toPersianDigits(1080)} × {toPersianDigits(1920)} · {toPersianDigits(30)} FPS
                </span>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#0C1322] px-3 py-2">
                <span className="block text-[11px] text-slate-400">فرمت خروجی استاندارد</span>
                <span className="mt-1 block text-xs font-semibold text-[#C9A96E]">
                  MP4 H.264 + AAC
                </span>
              </div>
            </div>
          )}

          {/* 5. SOUND DESIGN TAB */}
          {activeTab === 'sound' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-[11px] text-slate-400">خانواده افکت صوتی</label>
                <select
                  value={settings.sfxType}
                  onChange={(e) =>
                    onChange({ sfxType: e.target.value as TransitionSfxType })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                >
                  {SFX_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>حجم صدای افکت‌ها</span>
                  <span className="tabular-nums text-[#F4EFE6]">
                    {toPersianDigits(Math.round(settings.sfxVolume * 100))}٪
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  disabled={!settings.sfxEnabled}
                  value={settings.sfxVolume}
                  onChange={(e) => onChange({ sfxVolume: Number(e.target.value) })}
                  className="mt-2.5 w-full accent-[#C9A96E] disabled:opacity-40"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>بستر موسیقی ظریف</span>
                  <span className="tabular-nums text-[#F4EFE6]">
                    {!settings.musicEnabled || settings.musicVolume <= 0.005
                      ? 'خاموش'
                      : `${toPersianDigits(Math.round(settings.musicVolume * 100))}٪`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.4}
                  step={0.02}
                  value={settings.musicEnabled ? settings.musicVolume : 0}
                  onChange={(e) => {
                    const vol = Number(e.target.value);
                    onChange({ musicVolume: vol, musicEnabled: vol > 0.005 });
                  }}
                  className="mt-2.5 w-full accent-[#C9A96E]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-3">
                <button
                  type="button"
                  onClick={() => onChange({ sfxEnabled: !settings.sfxEnabled })}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    settings.sfxEnabled
                      ? 'bg-[#C9A96E]/20 text-[#C9A96E]'
                      : 'bg-white/5 text-slate-400'
                  }`}
                >
                  {settings.sfxEnabled ? 'افکت صوتی روشن' : 'افکت صوتی خاموش'}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      syncSfxWithVisualEvents: !settings.syncSfxWithVisualEvents,
                    })
                  }
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    settings.syncSfxWithVisualEvents
                      ? 'bg-[#C9A96E]/20 text-[#C9A96E]'
                      : 'bg-white/5 text-slate-400'
                  }`}
                >
                  {settings.syncSfxWithVisualEvents
                    ? 'همگام‌سازی خودکار با رویدادهای بصری: فعال'
                    : 'فقط صدای ورود صحنه'}
                </button>

                {onTestSfx && (
                  <button
                    type="button"
                    onClick={onTestSfx}
                    disabled={!settings.sfxEnabled || settings.sfxType === 'none'}
                    className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/5 disabled:opacity-40"
                  >
                    تست صدا
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
