import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Combine,
  Eye,
  EyeOff,
  Film,
  Layers,
  Loader2,
  Music,
  Redo2,
  RefreshCw,
  RotateCcw,
  Scissors,
  Sparkles,
  Subtitles,
  Undo2,
  Volume2,
  Waves,
} from 'lucide-react';
import type {
  ModernAnimationStyleId,
  SceneSoundEvent,
  SceneVisualPosition,
  SmartVideoAudioSettings,
  SmartVideoProject,
  SmartVideoScene,
  SmartVideoVisualMode,
  SubtitleFontFamily,
  SubtitleSettings,
  SubtitleStyleMode,
  SubtitleWordImportance,
  VisualStoryArchetype,
} from '../types/studio.ts';
import {
  ANIMATION_STYLES,
  COLOR_PALETTES,
  toPersianDigits,
  VISUAL_ARCHETYPE_LABELS,
} from '../utils/motionPresets.ts';
import {
  ARCHETYPE_LABELS_FA,
  computeSmartVideoTimelineSlots,
  reconcileSceneWordTimings,
  SUBTITLE_FONT_LABELS,
  SUBTITLE_STYLE_LABELS,
  syncSceneContentToSourceRange,
  VISUAL_MODE_LABELS,
} from '../utils/smartVideoPresets.ts';

interface SmartVideoTimelineEditorProps {
  project: SmartVideoProject;
  initialFrame: number;
  subscribePlayhead?: (listener: (frame: number) => void) => () => void;
  selectedSceneId: string | null;
  regeneratingSceneId: string | null;
  isRebuildingAudio: boolean;
  isAutoCleaning?: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSelectScene: (sceneId: string) => void;
  onSeekToFrame: (frame: number) => void;
  onUpdateProject: (patch: Partial<SmartVideoProject>, recordHistory?: boolean) => void;
  onUpdateScene: (
    sceneId: string,
    patch: Partial<SmartVideoScene>,
    recordHistory?: boolean
  ) => void;
  onReorderScene: (sceneId: string, direction: 'up' | 'down') => void;
  onSplitScene: (sceneId: string) => void;
  onMergeSceneNext: (sceneId: string) => void;
  onToggleExcludeScene: (sceneId: string) => void;
  onRegenerateSceneVisual: (sceneId: string) => void;
  onRebuildAudioNow: () => void;
  onAutoCleanNow?: () => void;
}

const SPEED_CHOICES = [0.75, 0.9, 1.0, 1.15, 1.25, 1.5];

const SOUND_LABELS: Record<SceneSoundEvent, string> = {
  auto: 'خودکار متناسب با گرافیک',
  whoosh: 'جریان هوا (Whoosh)',
  chime: 'هایلایت نکته (Soft Chime)',
  pop: 'پاپ ظریف (Soft Pop)',
  connection: 'اتصال سیستم‌ها (Signal)',
  thock: 'نشستن کارت (Soft Thock)',
  signature: 'امضای پایانی',
  none: 'بدون افکت در این صحنه',
};

const POS_LABELS: Record<SceneVisualPosition, string> = {
  top: 'بالای کادر',
  middle: 'وسط کادر',
  bottom: 'پایین کادر',
  floating: 'شناور لایه‌لایه',
};

const PIP_CORNER_LABELS: Record<NonNullable<SmartVideoScene['pipCorner']>, string> = {
  top_left: 'گوشه بالا چپ',
  top_right: 'گوشه بالا راست',
  bottom_left: 'گوشه پایین چپ',
  bottom_right: 'گوشه پایین راست',
};

function formatSec(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = (safe % 60).toFixed(1);
  return mins > 0
    ? `${toPersianDigits(mins)}:${toPersianDigits(rem.padStart(4, '0'))}`
    : `${toPersianDigits(rem)} ثانیه`;
}

const PlayheadNeedle: React.FC<{
  totalDurationInFrames: number;
  initialFrame: number;
  subscribePlayhead?: (listener: (frame: number) => void) => () => void;
}> = ({ totalDurationInFrames, initialFrame, subscribePlayhead }) => {
  const needleRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const updatePos = (frame: number) => {
      if (!needleRef.current) return;
      const pct =
        totalDurationInFrames > 0
          ? Math.max(0, Math.min(100, (frame / totalDurationInFrames) * 100))
          : 0;
      needleRef.current.style.right = `${pct}%`;
    };
    updatePos(initialFrame);
    if (!subscribePlayhead) return;
    return subscribePlayhead(updatePos);
  }, [initialFrame, totalDurationInFrames, subscribePlayhead]);

  return (
    <div
      ref={needleRef}
      className="pointer-events-none absolute top-0 bottom-0 z-20 w-0.5 bg-[#C9A96E] shadow-[0_0_8px_#C9A96E]"
      style={{ right: '0%' }}
    />
  );
};

export const SmartVideoTimelineEditor: React.FC<SmartVideoTimelineEditorProps> = ({
  project,
  initialFrame,
  subscribePlayhead,
  selectedSceneId,
  regeneratingSceneId,
  isRebuildingAudio,
  isAutoCleaning = false,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSelectScene,
  onSeekToFrame,
  onUpdateProject,
  onUpdateScene,
  onReorderScene,
  onSplitScene,
  onMergeSceneNext,
  onToggleExcludeScene,
  onRegenerateSceneVisual,
  onRebuildAudioNow,
  onAutoCleanNow,
}) => {
  const [inspectorTab, setInspectorTab] = useState<'video_cuts' | 'graphics' | 'subtitles' | 'audio'>(
    'video_cuts'
  );

  const fps = 30;
  const maxSourceSec = Math.max(
    2,
    project.video?.durationSec || project.totalEditedDurationSec || 20
  );

  const { slots, totalDurationInFrames, totalEditedDurationSec } = useMemo(
    () => computeSmartVideoTimelineSlots(project.scenes, fps),
    [project.scenes]
  );

  const activeSelectedScene = useMemo(() => {
    const match = project.scenes.find((s) => s.id === selectedSceneId);
    return match ?? project.scenes[0] ?? null;
  }, [project.scenes, selectedSceneId]);

  const excludedScenes = useMemo(
    () => project.scenes.filter((s) => s.excluded),
    [project.scenes]
  );

  const updateSubtitles = (patch: Partial<SubtitleSettings>) => {
    onUpdateProject(
      {
        subtitleSettings: {
          ...project.subtitleSettings,
          ...patch,
        },
      },
      true
    );
  };

  const updateAudio = (patch: Partial<SmartVideoAudioSettings>) => {
    onUpdateProject(
      {
        audioSettings: {
          ...project.audioSettings,
          ...patch,
        },
      },
      true
    );
  };

  const cycleWordImportance = (wordIdx: number) => {
    if (!activeSelectedScene) return;
    const order: SubtitleWordImportance[] = ['normal', 'key', 'critical'];
    const nextWords = activeSelectedScene.words.map((w, idx) => {
      if (idx !== wordIdx) return w;
      const cur: SubtitleWordImportance = w.importance ?? (w.emphasis ? 'key' : 'normal');
      const nextImp = order[(order.indexOf(cur) + 1) % order.length];
      return {
        ...w,
        importance: nextImp,
        emphasis: nextImp !== 'normal',
      };
    });
    onUpdateScene(activeSelectedScene.id, { words: nextWords }, true);
  };

  const updateWordText = (wordIdx: number, nextWordText: string) => {
    if (!activeSelectedScene) return;
    const nextWords = activeSelectedScene.words.map((w, idx) =>
      idx === wordIdx ? { ...w, text: nextWordText } : w
    );
    const nextSpoken = nextWords.map((w) => w.text.trim()).filter(Boolean).join(' ');
    onUpdateScene(
      activeSelectedScene.id,
      { words: nextWords, spokenText: nextSpoken },
      false
    );
  };

  const handleSelectTrackAndScene = (
    sceneId: string,
    startFrame: number,
    tab: typeof inspectorTab
  ) => {
    onSelectScene(sceneId);
    setInspectorTab(tab);
    onSeekToFrame(startFrame);
  };

  return (
    <div className="space-y-4 rounded-2xl border border-white/10 bg-[#0B1120] p-5">
      {/* NLE Top Bar + Undo / Redo + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#070B14] px-4 py-3">
        <div>
          <h4 className="text-sm font-bold text-[#F4EFE6]">
            استودیوی تایم‌لاین چندلایه (۷ ترک فعال)
          </h4>
          <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
            ویدیوی خام: {formatSec(maxSourceSec)} · مدت تدوین‌شده:{' '}
            <span className="font-semibold text-[#C9A96E]">
              {formatSec(totalEditedDurationSec)}
            </span>{' '}
            · {toPersianDigits(slots.length)} صحنه فعال
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-white/15 bg-[#0B1120] p-0.5">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="بازگشت به تغییر قبلی (Undo)"
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/5 disabled:opacity-30"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>بازگشت</span>
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="تکرار تغییر (Redo)"
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/5 disabled:opacity-30"
            >
              <Redo2 className="h-3.5 w-3.5" />
              <span>جلو</span>
            </button>
          </div>

          {onAutoCleanNow && (
            <button
              type="button"
              onClick={onAutoCleanNow}
              disabled={isAutoCleaning || isRebuildingAudio}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
            >
              {isAutoCleaning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Scissors className="h-3.5 w-3.5" />
              )}
              <span>بررسی تپق و مکث</span>
            </button>
          )}

          <button
            type="button"
            onClick={onRebuildAudioNow}
            disabled={isRebuildingAudio || isAutoCleaning}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C9A96E]/40 bg-[#C9A96E]/10 px-3 py-1.5 text-xs font-medium text-[#C9A96E] hover:bg-[#C9A96E]/20 disabled:opacity-50"
          >
            {isRebuildingAudio ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span>بازسازی صدای میکس‌شده</span>
          </button>
        </div>
      </div>

      {/* Interactive 7-Track NLE Strip */}
      <div className="relative overflow-hidden rounded-xl border border-white/10 bg-[#070B14] p-3">
        <div className="relative mr-36">
          <PlayheadNeedle
            totalDurationInFrames={totalDurationInFrames}
            initialFrame={initialFrame}
            subscribePlayhead={subscribePlayhead}
          />
        </div>

        <div className="space-y-1.5">
          {/* TRACK 1: Main Video */}
          <TrackRow label="۱. ویدیوی اصلی من" icon={<Film className="h-3 w-3 text-[#C9A96E]" />}>
            {slots.map((slot) => {
              const widthPct = Math.max(
                6,
                (slot.editedDurationSec / Math.max(0.5, totalEditedDurationSec)) * 100
              );
              const isSel = activeSelectedScene?.id === slot.scene.id;
              return (
                <button
                  key={`t1-${slot.scene.id}`}
                  type="button"
                  onClick={() =>
                    handleSelectTrackAndScene(slot.scene.id, slot.startFrame, 'video_cuts')
                  }
                  style={{ width: `${widthPct}%` }}
                  className={`flex h-10 flex-col justify-between overflow-hidden rounded-lg border px-2 py-1 text-right transition ${
                    isSel
                      ? 'border-[#C9A96E] bg-[#C9A96E]/20'
                      : 'border-white/15 bg-white/5 hover:border-white/30'
                  }`}
                >
                  <span className="truncate text-[10px] font-bold text-[#C9A96E] tabular-nums">
                    #{toPersianDigits(slot.activeIndex + 1)} · {toPersianDigits(slot.editedDurationSec.toFixed(1))}ث
                  </span>
                  <span className="truncate text-[10px] text-[#F4EFE6]">
                    {VISUAL_MODE_LABELS[slot.scene.visualMode]}
                  </span>
                </button>
              );
            })}
          </TrackRow>

          {/* TRACK 2: Cuts & Scenes */}
          <TrackRow label="۲. برش‌ها و صحنه‌ها" icon={<Scissors className="h-3 w-3 text-emerald-300" />}>
            {slots.map((slot) => {
              const widthPct = Math.max(
                6,
                (slot.editedDurationSec / Math.max(0.5, totalEditedDurationSec)) * 100
              );
              const isSel = activeSelectedScene?.id === slot.scene.id;
              return (
                <button
                  key={`t2-${slot.scene.id}`}
                  type="button"
                  onClick={() =>
                    handleSelectTrackAndScene(slot.scene.id, slot.startFrame, 'video_cuts')
                  }
                  style={{ width: `${widthPct}%` }}
                  className={`flex h-7 items-center justify-between overflow-hidden rounded border px-1.5 text-[10px] ${
                    isSel
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                      : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200'
                  }`}
                >
                  <span className="truncate">
                    {toPersianDigits(slot.scene.sourceStartSec.toFixed(1))}–{toPersianDigits(slot.scene.sourceEndSec.toFixed(1))}ث
                  </span>
                </button>
              );
            })}
          </TrackRow>

          {/* TRACK 3: Motion Graphics & Vectors */}
          <TrackRow label="۳. موشن‌گرافیک" icon={<Layers className="h-3 w-3 text-sky-300" />}>
            {slots.map((slot) => {
              const widthPct = Math.max(
                6,
                (slot.editedDurationSec / Math.max(0.5, totalEditedDurationSec)) * 100
              );
              const isUserOnly = slot.scene.visualMode === 'user_full';
              const entryRatio = Math.min(
                0.6,
                (slot.scene.animationStartOffsetSec || 0) / Math.max(0.5, slot.editedDurationSec)
              );
              return (
                <button
                  key={`t3-${slot.scene.id}`}
                  type="button"
                  onClick={() =>
                    handleSelectTrackAndScene(slot.scene.id, slot.startFrame, 'graphics')
                  }
                  style={{ width: `${widthPct}%` }}
                  className="relative flex h-7 items-center overflow-hidden rounded border border-sky-400/35 bg-slate-900/80 px-1 text-[10px]"
                  title={ARCHETYPE_LABELS_FA[slot.scene.visualArchetype]}
                >
                  {!isUserOnly && (
                    <span
                      className="absolute top-0 bottom-0 rounded bg-sky-500/25"
                      style={{
                        right: `${entryRatio * 100}%`,
                        left: '0%',
                      }}
                    />
                  )}
                  <span className="relative z-10 truncate text-sky-100">
                    {isUserOnly
                      ? 'بدون گرافیک'
                      : ARCHETYPE_LABELS_FA[slot.scene.visualArchetype] ?? 'گرافیک'}
                  </span>
                </button>
              );
            })}
          </TrackRow>

          {/* TRACK 4: Word-by-Word Subtitles */}
          <TrackRow label="۴. زیرنویس" icon={<Subtitles className="h-3 w-3 text-amber-300" />}>
            {slots.map((slot) => {
              const widthPct = Math.max(
                6,
                (slot.editedDurationSec / Math.max(0.5, totalEditedDurationSec)) * 100
              );
              return (
                <button
                  key={`t4-${slot.scene.id}`}
                  type="button"
                  onClick={() =>
                    handleSelectTrackAndScene(slot.scene.id, slot.startFrame, 'subtitles')
                  }
                  style={{ width: `${widthPct}%` }}
                  className="flex h-7 items-center overflow-hidden rounded border border-amber-400/35 bg-amber-500/10 px-1.5 text-[10px] text-amber-100 hover:border-amber-300"
                >
                  <span className="truncate">
                    {slot.scene.spokenText || `${toPersianDigits(slot.scene.words.length)} کلمه`}
                  </span>
                </button>
              );
            })}
          </TrackRow>

          {/* TRACK 5: Original Voice DSP */}
          <TrackRow label="۵. صدای اصلی" icon={<Volume2 className="h-3 w-3 text-slate-300" />}>
            <button
              type="button"
              onClick={() => setInspectorTab('audio')}
              className="flex h-6 w-full items-center justify-between rounded border border-white/15 bg-slate-800/70 px-3 text-[10px] text-slate-200 hover:border-[#C9A96E]"
            >
              <span>
                {project.audioSettings.bypassFilters
                  ? 'صدای کاملاً خام و طبیعی (Bypass)'
                  : project.audioSettings.noiseReduction
                  ? `صدای طبیعی + حذف نویز ${
                      project.audioSettings.noiseReductionLevel === 'moderate' ? 'متوسط' : 'ملایم'
                    }`
                  : 'صدای اصلی بدون تغییر'}
              </span>
              <span className="text-[#C9A96E]">تنظیم کیفیت صدا</span>
            </button>
          </TrackRow>

          {/* TRACK 6: SFX Events */}
          <TrackRow label="۶. افکت‌های صوتی" icon={<Waves className="h-3 w-3 text-purple-300" />}>
            {slots.map((slot) => {
              const widthPct = Math.max(
                6,
                (slot.editedDurationSec / Math.max(0.5, totalEditedDurationSec)) * 100
              );
              const activeSfx =
                project.audioSettings.sfxEnabled &&
                !project.audioSettings.bypassFilters &&
                slot.scene.soundEvent !== 'none';
              return (
                <button
                  key={`t6-${slot.scene.id}`}
                  type="button"
                  onClick={() =>
                    handleSelectTrackAndScene(slot.scene.id, slot.startFrame, 'audio')
                  }
                  style={{ width: `${widthPct}%` }}
                  className={`flex h-6 items-center overflow-hidden rounded border px-1.5 text-[10px] ${
                    activeSfx
                      ? 'border-purple-400/40 bg-purple-500/15 text-purple-100'
                      : 'border-white/10 bg-white/5 text-slate-500'
                  }`}
                >
                  <span className="truncate">
                    {activeSfx ? slot.scene.soundEvent : 'خاموش'}
                  </span>
                </button>
              );
            })}
          </TrackRow>

          {/* TRACK 7: Optional Background Music */}
          <TrackRow label="۷. موسیقی پس‌زمینه" icon={<Music className="h-3 w-3 text-rose-300" />}>
            <button
              type="button"
              onClick={() => setInspectorTab('audio')}
              className={`flex h-6 w-full items-center justify-between rounded border px-3 text-[10px] ${
                project.audioSettings.musicEnabled && !project.audioSettings.bypassFilters
                  ? 'border-rose-400/45 bg-rose-500/15 text-rose-100'
                  : 'border-white/10 bg-white/5 text-slate-400'
              }`}
            >
              <span>
                {project.audioSettings.musicEnabled && !project.audioSettings.bypassFilters
                  ? `موسیقی پس‌زمینه فعال (${toPersianDigits(
                      Math.round(project.audioSettings.musicVolume * 100)
                    )}٪)`
                  : 'موسیقی پس‌زمینه خاموش (اختیاری)'}
              </span>
              <span>مدیریت</span>
            </button>
          </TrackRow>
        </div>

        {/* Non-destructive cut restore strip */}
        {excludedScenes.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs">
            <span className="text-amber-200">
              {toPersianDigits(excludedScenes.length)} بخش برش‌خورده (غیرمخرب):
            </span>
            {excludedScenes.map((ex) => (
              <button
                key={`rest-${ex.id}`}
                type="button"
                onClick={() => onToggleExcludeScene(ex.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-[#070B14] px-2.5 py-1 text-[11px] text-[#F4EFE6] hover:border-[#C9A96E]"
              >
                <RotateCcw className="h-3 w-3 text-[#C9A96E]" />
                <span>
                  بازگرداندن «{ex.spokenText.slice(0, 24) || ex.headline || 'بخش برش‌خورده'}»
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Selected Scene Quick Selector Bar */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-[#070B14] p-2">
        <span className="px-2 text-[11px] font-semibold text-slate-400">صحنه فعال:</span>
        {project.scenes.map((sc, idx) => (
          <button
            key={`sel-${sc.id}`}
            type="button"
            onClick={() => {
              onSelectScene(sc.id);
              const sl = slots.find((x) => x.scene.id === sc.id);
              if (sl) onSeekToFrame(sl.startFrame);
            }}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium tabular-nums ${
              activeSelectedScene?.id === sc.id
                ? 'border-[#C9A96E] bg-[#C9A96E]/20 text-[#C9A96E]'
                : sc.excluded
                ? 'border-rose-500/25 bg-rose-500/10 text-rose-300 line-through opacity-70'
                : 'border-white/10 text-slate-300 hover:border-white/30'
            }`}
          >
            صحنه {toPersianDigits(idx + 1)}
          </button>
        ))}
      </div>

      {/* Inspector Tabs Matching All 7 Tracks */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#070B14] p-1 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => setInspectorTab('video_cuts')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold ${
            inspectorTab === 'video_cuts'
              ? 'bg-[#0C1322] text-[#C9A96E]'
              : 'text-slate-400 hover:text-[#F4EFE6]'
          }`}
        >
          <Film className="h-3.5 w-3.5" />
          <span>ویدیوی من و برش‌ها</span>
        </button>
        <button
          type="button"
          onClick={() => setInspectorTab('graphics')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold ${
            inspectorTab === 'graphics'
              ? 'bg-[#0C1322] text-[#C9A96E]'
              : 'text-slate-400 hover:text-[#F4EFE6]'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>موشن‌گرافیک و وکتور</span>
        </button>
        <button
          type="button"
          onClick={() => setInspectorTab('subtitles')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold ${
            inspectorTab === 'subtitles'
              ? 'bg-[#0C1322] text-[#C9A96E]'
              : 'text-slate-400 hover:text-[#F4EFE6]'
          }`}
        >
          <Subtitles className="h-3.5 w-3.5" />
          <span>زیرنویس و رنگ معنا</span>
        </button>
        <button
          type="button"
          onClick={() => setInspectorTab('audio')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold ${
            inspectorTab === 'audio'
              ? 'bg-[#0C1322] text-[#C9A96E]'
              : 'text-slate-400 hover:text-[#F4EFE6]'
          }`}
        >
          <Volume2 className="h-3.5 w-3.5" />
          <span>صدا، افکت و موسیقی</span>
        </button>
      </div>

      {/* INSPECTOR 1: Tracks 1 & 2 (Main Video + Face Positioning + Trim + Cuts) */}
      {inspectorTab === 'video_cuts' && activeSelectedScene && (
        <div className="space-y-4 rounded-xl border border-white/10 bg-[#070B14] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <span className="text-xs font-bold text-[#F4EFE6]">
              تنظیم ویدیوی اصلی و برش صحنه {toPersianDigits(activeSelectedScene.index)}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onReorderScene(activeSelectedScene.id, 'up')}
                className="rounded-lg border border-white/10 p-1.5 text-slate-300 hover:border-[#C9A96E]"
                title="جابجایی به جلو"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onReorderScene(activeSelectedScene.id, 'down')}
                className="rounded-lg border border-white/10 p-1.5 text-slate-300 hover:border-[#C9A96E]"
                title="جابجایی به عقب"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onSplitScene(activeSelectedScene.id)}
                disabled={activeSelectedScene.sourceEndSec - activeSelectedScene.sourceStartSec < 1.5}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-slate-200 hover:border-[#C9A96E] disabled:opacity-35"
              >
                <Scissors className="h-3 w-3" />
                <span>تقسیم صحنه</span>
              </button>
              <button
                type="button"
                onClick={() => onMergeSceneNext(activeSelectedScene.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-slate-200 hover:border-[#C9A96E]"
              >
                <Combine className="h-3 w-3" />
                <span>ادغام با بعدی</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleExcludeScene(activeSelectedScene.id)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                  activeSelectedScene.excluded
                    ? 'border-emerald-400/50 text-emerald-300'
                    : 'border-amber-400/40 text-amber-200'
                }`}
              >
                {activeSelectedScene.excluded ? (
                  <>
                    <Eye className="h-3 w-3" />
                    <span>بازگرداندن</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3 w-3" />
                    <span>حذف موقت</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400 tabular-nums">
                شروع از ویدیوی خام: {toPersianDigits(activeSelectedScene.sourceStartSec.toFixed(1))}ث
              </label>
              <input
                type="range"
                min={0}
                max={Math.max(0.5, activeSelectedScene.sourceEndSec - 0.6)}
                step={0.1}
                value={activeSelectedScene.sourceStartSec}
                onChange={(e) => {
                  const val = Math.min(
                    activeSelectedScene.sourceEndSec - 0.6,
                    Number(e.target.value)
                  );
                  const synced = syncSceneContentToSourceRange(
                    activeSelectedScene,
                    val,
                    activeSelectedScene.sourceEndSec,
                    project.transcriptWords
                  );
                  onUpdateScene(activeSelectedScene.id, synced, false);
                }}
                className="w-full accent-[#C9A96E]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-400 tabular-nums">
                پایان در ویدیوی خام: {toPersianDigits(activeSelectedScene.sourceEndSec.toFixed(1))}ث
              </label>
              <input
                type="range"
                min={Math.min(maxSourceSec, activeSelectedScene.sourceStartSec + 0.6)}
                max={maxSourceSec}
                step={0.1}
                value={activeSelectedScene.sourceEndSec}
                onChange={(e) => {
                  const val = Math.max(
                    activeSelectedScene.sourceStartSec + 0.6,
                    Number(e.target.value)
                  );
                  const synced = syncSceneContentToSourceRange(
                    activeSelectedScene,
                    activeSelectedScene.sourceStartSec,
                    val,
                    project.transcriptWords
                  );
                  onUpdateScene(activeSelectedScene.id, synced, false);
                }}
                className="w-full accent-[#C9A96E]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                سرعت پخش صحنه
              </label>
              <div className="grid grid-cols-3 gap-1">
                {SPEED_CHOICES.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => onUpdateScene(activeSelectedScene.id, { speed: sp }, true)}
                    className={`rounded-lg border py-1 text-[11px] font-medium tabular-nums ${
                      Math.abs((activeSelectedScene.speed || 1) - sp) < 0.02
                        ? 'border-[#C9A96E] bg-[#C9A96E]/20 text-[#C9A96E]'
                        : 'border-white/10 text-slate-400 hover:text-[#F4EFE6]'
                    }`}
                  >
                    {toPersianDigits(sp)}x
                  </button>
                ))}
              </div>
            </div>

            {/* Face framing & PiP corner controls */}
            <div>
              <label className="mb-1 block text-[11px] text-slate-400 tabular-nums">
                بزرگنمایی تصویر چهره: {toPersianDigits(Math.round((activeSelectedScene.speakerScale ?? 1) * 100))}٪
              </label>
              <input
                type="range"
                min={0.85}
                max={1.3}
                step={0.05}
                value={activeSelectedScene.speakerScale ?? 1}
                onChange={(e) =>
                  onUpdateScene(
                    activeSelectedScene.id,
                    { speakerScale: Number(e.target.value) },
                    false
                  )
                }
                className="w-full accent-[#C9A96E]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-400 tabular-nums">
                موقعیت عمودی کادر صورت: {toPersianDigits(activeSelectedScene.speakerPosY ?? 22)}٪
              </label>
              <input
                type="range"
                min={5}
                max={65}
                step={2}
                value={activeSelectedScene.speakerPosY ?? 22}
                onChange={(e) =>
                  onUpdateScene(
                    activeSelectedScene.id,
                    { speakerPosY: Number(e.target.value) },
                    false
                  )
                }
                className="w-full accent-[#C9A96E]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                گوشه قاب تصویر من (در حالت PiP)
              </label>
              <select
                value={activeSelectedScene.pipCorner ?? 'top_left'}
                onChange={(e) =>
                  onUpdateScene(
                    activeSelectedScene.id,
                    {
                      pipCorner: e.target.value as NonNullable<SmartVideoScene['pipCorner']>,
                    },
                    true
                  )
                }
                className="w-full rounded-xl border border-white/15 bg-[#0B1120] px-3 py-2 text-xs text-[#F4EFE6]"
              >
                {(Object.keys(PIP_CORNER_LABELS) as NonNullable<SmartVideoScene['pipCorner']>[]).map(
                  (c) => (
                    <option key={c} value={c}>
                      {PIP_CORNER_LABELS[c]}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* INSPECTOR 2: Track 3 (Motion Graphics & Vectors + Independent Scene Regen) */}
      {inspectorTab === 'graphics' && activeSelectedScene && (
        <div className="space-y-4 rounded-xl border border-white/10 bg-[#070B14] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <span className="text-xs font-bold text-[#F4EFE6]">
              طراحی موشن‌گرافیک و اینفوگرافیک صحنه {toPersianDigits(activeSelectedScene.index)}
            </span>
            <button
              type="button"
              onClick={() => onRegenerateSceneVisual(activeSelectedScene.id)}
              disabled={regeneratingSceneId === activeSelectedScene.id}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C9A96E]/50 bg-[#C9A96E]/15 px-3 py-1.5 text-xs font-semibold text-[#C9A96E] hover:bg-[#C9A96E]/25 disabled:opacity-50"
            >
              {regeneratingSceneId === activeSelectedScene.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>بازتولید هوشمند فقط همین صحنه</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                الگوی ترکیب چهره و گرافیک (۵ حالت)
              </label>
              <select
                value={activeSelectedScene.visualMode}
                onChange={(e) =>
                  onUpdateScene(
                    activeSelectedScene.id,
                    { visualMode: e.target.value as SmartVideoVisualMode },
                    true
                  )
                }
                className="w-full rounded-xl border border-white/15 bg-[#0B1120] px-3 py-2 text-xs text-[#F4EFE6]"
              >
                {(Object.keys(VISUAL_MODE_LABELS) as SmartVideoVisualMode[]).map((m) => (
                  <option key={m} value={m}>
                    {VISUAL_MODE_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                نوع اینفوگرافیک و دیاگرام
              </label>
              <select
                value={activeSelectedScene.visualArchetype}
                onChange={(e) =>
                  onUpdateScene(
                    activeSelectedScene.id,
                    { visualArchetype: e.target.value as VisualStoryArchetype },
                    true
                  )
                }
                className="w-full rounded-xl border border-white/15 bg-[#0B1120] px-3 py-2 text-xs text-[#F4EFE6]"
              >
                {(Object.keys(VISUAL_ARCHETYPE_LABELS) as VisualStoryArchetype[]).map((arch) => (
                  <option key={arch} value={arch}>
                    {ARCHETYPE_LABELS_FA[arch] ?? VISUAL_ARCHETYPE_LABELS[arch]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                موقعیت کارت روی کادر
              </label>
              <select
                value={activeSelectedScene.graphicPosition}
                onChange={(e) =>
                  onUpdateScene(
                    activeSelectedScene.id,
                    { graphicPosition: e.target.value as SceneVisualPosition },
                    true
                  )
                }
                className="w-full rounded-xl border border-white/15 bg-[#0B1120] px-3 py-2 text-xs text-[#F4EFE6]"
              >
                {(Object.keys(POS_LABELS) as SceneVisualPosition[]).map((pos) => (
                  <option key={pos} value={pos}>
                    {POS_LABELS[pos]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                سبک حرکت و نور
              </label>
              <select
                value={activeSelectedScene.styleOverride ?? project.style}
                onChange={(e) =>
                  onUpdateScene(
                    activeSelectedScene.id,
                    { styleOverride: e.target.value as ModernAnimationStyleId },
                    true
                  )
                }
                className="w-full rounded-xl border border-white/15 bg-[#0B1120] px-3 py-2 text-xs text-[#F4EFE6]"
              >
                {ANIMATION_STYLES.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.labelFa}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-400 tabular-nums">
                زمان ورود گرافیک: {toPersianDigits(activeSelectedScene.animationStartOffsetSec.toFixed(1))}ث
              </label>
              <input
                type="range"
                min={0}
                max={2.4}
                step={0.1}
                value={activeSelectedScene.animationStartOffsetSec}
                onChange={(e) =>
                  onUpdateScene(
                    activeSelectedScene.id,
                    { animationStartOffsetSec: Number(e.target.value) },
                    false
                  )
                }
                className="w-full accent-[#C9A96E]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-400 tabular-nums">
                مدت ماندگاری گرافیک:{' '}
                {activeSelectedScene.animationDurationSec
                  ? `${toPersianDigits(activeSelectedScene.animationDurationSec.toFixed(1))}ث`
                  : 'تا پایان صحنه'}
              </label>
              <input
                type="range"
                min={0.8}
                max={Math.max(
                  1,
                  Number(
                    (
                      activeSelectedScene.sourceEndSec - activeSelectedScene.sourceStartSec
                    ).toFixed(1)
                  )
                )}
                step={0.2}
                value={
                  activeSelectedScene.animationDurationSec ??
                  Math.max(
                    1,
                    activeSelectedScene.sourceEndSec - activeSelectedScene.sourceStartSec
                  )
                }
                onChange={(e) =>
                  onUpdateScene(
                    activeSelectedScene.id,
                    { animationDurationSec: Number(e.target.value) },
                    false
                  )
                }
                className="w-full accent-[#C9A96E]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] text-slate-400">
                گره‌های دیاگرام و جریان سیستم (با کاما جدا کنید)
              </label>
              <input
                type="text"
                value={activeSelectedScene.diagramNodes.join('، ')}
                onChange={(e) =>
                  onUpdateScene(
                    activeSelectedScene.id,
                    {
                      diagramNodes: e.target.value
                        .split(/[،,]+/)
                        .map((n) => n.trim())
                        .filter(Boolean)
                        .slice(0, 4),
                    },
                    false
                  )
                }
                className="w-full rounded-xl border border-white/15 bg-[#0B1120] px-3 py-2 text-xs text-[#F4EFE6]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">برچسب بالای کارت</label>
              <input
                type="text"
                value={activeSelectedScene.kicker}
                onChange={(e) =>
                  onUpdateScene(activeSelectedScene.id, { kicker: e.target.value }, false)
                }
                className="w-full rounded-xl border border-white/15 bg-[#0B1120] px-3 py-2 text-xs text-[#F4EFE6]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">تیتر گرافیکی</label>
              <input
                type="text"
                value={activeSelectedScene.headline}
                onChange={(e) =>
                  onUpdateScene(activeSelectedScene.id, { headline: e.target.value }, false)
                }
                className="w-full rounded-xl border border-white/15 bg-[#0B1120] px-3 py-2 text-xs text-[#F4EFE6]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">توضیح کوتاه زیرتیتر</label>
              <input
                type="text"
                value={activeSelectedScene.subline}
                onChange={(e) =>
                  onUpdateScene(activeSelectedScene.id, { subline: e.target.value }, false)
                }
                className="w-full rounded-xl border border-white/15 bg-[#0B1120] px-3 py-2 text-xs text-[#F4EFE6]"
              />
            </div>
          </div>
        </div>
      )}

      {/* INSPECTOR 3: Track 4 (Word-by-Word Subtitles + Semantic Color Switcher + Styling) */}
      {inspectorTab === 'subtitles' && (
        <div className="space-y-4 rounded-xl border border-white/10 bg-[#070B14] p-4">
          {activeSelectedScene && (
            <div className="space-y-2.5 border-b border-white/10 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#F4EFE6]">
                  ویرایش کلمه‌به‌کلمه و رنگ‌بندی معنایی صحنه {toPersianDigits(activeSelectedScene.index)}
                </span>
                <span className="text-[11px] text-slate-400">
                  روی دایره کنار هر کلمه کلیک کنید تا بین سفید (عادی) / طلایی (مفهوم کلیدی) / قرمز (هشدار) تغییر کنه
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {activeSelectedScene.words.map((w, wIdx) => {
                  const imp: SubtitleWordImportance =
                    w.importance ?? (w.emphasis ? 'key' : 'normal');
                  const dotColor =
                    imp === 'critical'
                      ? project.subtitleSettings.criticalColor || '#EF4444'
                      : imp === 'key'
                      ? project.subtitleSettings.highlightColor || '#D4AF37'
                      : project.subtitleSettings.primaryColor || '#FFFFFF';

                  return (
                    <div
                      key={`${w.id}-${wIdx}`}
                      className="flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#0B1120] px-2 py-1"
                    >
                      <button
                        type="button"
                        onClick={() => cycleWordImportance(wIdx)}
                        title="تغییر رنگ معنایی کلمه (عادی / کلیدی / هشدار)"
                        className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/30"
                        style={{ backgroundColor: dotColor }}
                      />
                      <input
                        type="text"
                        value={w.text}
                        onChange={(e) => updateWordText(wIdx, e.target.value)}
                        style={{
                          width: `${Math.max(3, w.text.length + 1)}ch`,
                          color: dotColor,
                        }}
                        className="bg-transparent text-xs font-bold focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
                  متن کامل زیرنویس صحنه (برای ویرایش یکجا):
                </label>
                <input
                  type="text"
                  value={activeSelectedScene.spokenText}
                  onChange={(e) => {
                    const txt = e.target.value;
                    onUpdateScene(
                      activeSelectedScene.id,
                      {
                        spokenText: txt,
                        words: reconcileSceneWordTimings(
                          txt,
                          undefined,
                          activeSelectedScene.sourceStartSec,
                          activeSelectedScene.sourceEndSec,
                          activeSelectedScene.keywords
                        ),
                      },
                      false
                    );
                  }}
                  className="w-full rounded-xl border border-white/15 bg-[#0B1120] px-3 py-2 text-xs text-[#F4EFE6]"
                />
              </div>
            </div>
          )}

          {/* Global Subtitle Styling */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-xs text-slate-300">سبک نمایش زیرنویس</label>
              <select
                value={project.subtitleSettings.mode}
                onChange={(e) =>
                  updateSubtitles({ mode: e.target.value as SubtitleStyleMode })
                }
                className="w-full rounded-xl border border-white/15 bg-[#0B1120] px-3 py-2 text-xs text-[#F4EFE6]"
              >
                {(Object.keys(SUBTITLE_STYLE_LABELS) as SubtitleStyleMode[]).map((m) => (
                  <option key={m} value={m}>
                    {SUBTITLE_STYLE_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-slate-300 tabular-nums">
                تعداد کلمه هم‌زمان: {toPersianDigits(project.subtitleSettings.wordsPerChunk ?? 2)} کلمه
              </label>
              <div className="grid grid-cols-5 gap-1">
                {([1, 2, 3, 4, 5] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => updateSubtitles({ wordsPerChunk: cnt })}
                    className={`rounded-lg border py-1.5 text-xs font-bold tabular-nums ${
                      (project.subtitleSettings.wordsPerChunk ?? 2) === cnt
                        ? 'border-[#C9A96E] bg-[#C9A96E]/20 text-[#C9A96E]'
                        : 'border-white/10 text-slate-300'
                    }`}
                  >
                    {toPersianDigits(cnt)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-slate-300">فونت فارسی زیرنویس</label>
              <select
                value={project.subtitleSettings.fontFamily ?? 'Vazirmatn'}
                onChange={(e) =>
                  updateSubtitles({ fontFamily: e.target.value as SubtitleFontFamily })
                }
                className="w-full rounded-xl border border-white/15 bg-[#0B1120] px-3 py-2 text-xs text-[#F4EFE6]"
              >
                {(Object.keys(SUBTITLE_FONT_LABELS) as SubtitleFontFamily[]).map((ff) => (
                  <option key={ff} value={ff}>
                    {SUBTITLE_FONT_LABELS[ff]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-slate-300 tabular-nums">
                اندازه فونت: {toPersianDigits(project.subtitleSettings.fontSizePx)} پیکسل
              </label>
              <input
                type="range"
                min={30}
                max={68}
                step={2}
                value={project.subtitleSettings.fontSizePx}
                onChange={(e) => updateSubtitles({ fontSizePx: Number(e.target.value) })}
                className="w-full accent-[#C9A96E]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-slate-300">موقعیت روی تصویر</label>
              <select
                value={project.subtitleSettings.position}
                onChange={(e) =>
                  updateSubtitles({ position: e.target.value as SubtitleSettings['position'] })
                }
                className="w-full rounded-xl border border-white/15 bg-[#0B1120] px-3 py-2 text-xs text-[#F4EFE6]"
              >
                <option value="bottom">پایین صفحه</option>
                <option value="middle">وسط صفحه</option>
                <option value="top">بالای صفحه</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-slate-300">پس‌زمینه زیرنویس</label>
              <select
                value={project.subtitleSettings.backdropStyle}
                onChange={(e) =>
                  updateSubtitles({
                    backdropStyle: e.target.value as SubtitleSettings['backdropStyle'],
                  })
                }
                className="w-full rounded-xl border border-white/15 bg-[#0B1120] px-3 py-2 text-xs text-[#F4EFE6]"
              >
                <option value="dark_glass">شیشه‌ای تیره مات</option>
                <option value="solid">باکس تیره یکدست</option>
                <option value="none">بدون باکس (سایه‌دار تمیز)</option>
              </select>
            </div>

            <div className="sm:col-span-2 grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-[11px] text-slate-300">عادی (سفید)</label>
                <input
                  type="color"
                  value={project.subtitleSettings.primaryColor}
                  onChange={(e) => updateSubtitles({ primaryColor: e.target.value })}
                  className="h-9 w-full cursor-pointer rounded border border-white/15 bg-transparent"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-300">مفهوم کلیدی (طلایی)</label>
                <input
                  type="color"
                  value={project.subtitleSettings.highlightColor}
                  onChange={(e) => updateSubtitles({ highlightColor: e.target.value })}
                  className="h-9 w-full cursor-pointer rounded border border-white/15 bg-transparent"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-300">هشدار / بحرانی (قرمز)</label>
                <input
                  type="color"
                  value={project.subtitleSettings.criticalColor || '#EF4444'}
                  onChange={(e) => updateSubtitles({ criticalColor: e.target.value })}
                  className="h-9 w-full cursor-pointer rounded border border-white/15 bg-transparent"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-white/10 pt-3">
            <label className="mb-2 block text-xs text-slate-300">
              پالت رنگی کلی موشن‌گرافیک و نمودارها
            </label>
            <div className="flex flex-wrap gap-2">
              {Object.values(COLOR_PALETTES).map((pal) => (
                <button
                  key={pal.id}
                  type="button"
                  onClick={() => onUpdateProject({ colorPalette: pal.id }, true)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs ${
                    project.colorPalette === pal.id
                      ? 'border-[#C9A96E] bg-[#C9A96E]/15 text-[#F4EFE6]'
                      : 'border-white/10 bg-[#0B1120] text-slate-400 hover:border-white/25'
                  }`}
                >
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: pal.accent }} />
                  <span>{pal.labelFa}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* INSPECTOR 4: Tracks 5, 6, 7 (Original Voice DSP, Per-Scene SFX, Optional Music) */}
      {inspectorTab === 'audio' && (
        <div className="space-y-4 rounded-xl border border-white/10 bg-[#070B14] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
            <span>
              صدای اصلی همیشه مستقیماً از فایل خام پردازش میشه تا هیچ اکو یا نویز مصنوعی روی صدا نیفته.
            </span>
            <button
              type="button"
              onClick={() =>
                updateAudio({
                  noiseReduction: false,
                  voiceClarity: false,
                  bypassFilters: true,
                  sfxEnabled: false,
                  musicEnabled: false,
                })
              }
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-[#070B14] px-3 py-1.5 text-[11px] font-semibold text-[#F4EFE6]"
            >
              <RotateCcw className="h-3 w-3 text-[#C9A96E]" />
              <span>بازگرداندن صدای کاملاً خام</span>
            </button>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#C9A96E]/35 bg-[#C9A96E]/10 p-3.5">
            <div>
              <p className="text-xs font-semibold text-[#F4EFE6]">
                پخش بدون فیلتر و افکت (Bypass برای مقایسه صدای طبیعی)
              </p>
              <p className="mt-0.5 text-[11px] text-slate-300">
                صدای کاملاً خام میکروفون بدون هیچ پردازش صوتی
              </p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(project.audioSettings.bypassFilters)}
              onChange={(e) => updateAudio({ bypassFilters: e.target.checked })}
              className="h-4 w-4 accent-[#C9A96E]"
            />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-3 rounded-xl border border-white/10 bg-[#0B1120] p-3.5">
              <label className="flex cursor-pointer items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#F4EFE6]">
                    حذف نویز محیط بدون اکو (Non-Local Means)
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    کاهش نرم هیس محیط بدون تغییر تن صدای شما
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={Boolean(project.audioSettings.bypassFilters)}
                  checked={project.audioSettings.noiseReduction}
                  onChange={(e) =>
                    updateAudio({
                      noiseReduction: e.target.checked,
                      bypassFilters: e.target.checked ? false : project.audioSettings.bypassFilters,
                    })
                  }
                  className="h-4 w-4 accent-[#C9A96E] disabled:opacity-40"
                />
              </label>

              {project.audioSettings.noiseReduction && !project.audioSettings.bypassFilters && (
                <div className="flex items-center justify-between border-t border-white/10 pt-2">
                  <span className="text-[11px] text-slate-300">شدت فیلتر:</span>
                  <div className="flex gap-1.5">
                    {(
                      [
                        { id: 'gentle', label: 'ملایم' },
                        { id: 'moderate', label: 'متوسط' },
                      ] as const
                    ).map((lvl) => (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => updateAudio({ noiseReductionLevel: lvl.id })}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] ${
                          (project.audioSettings.noiseReductionLevel ?? 'gentle') === lvl.id
                            ? 'border-[#C9A96E] bg-[#C9A96E]/20 text-[#C9A96E]'
                            : 'border-white/10 text-slate-400'
                        }`}
                      >
                        {lvl.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0B1120] p-3.5">
              <div>
                <p className="text-xs font-semibold text-[#F4EFE6]">
                  تراز ملایم حجم صدا (SpeechNorm)
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  یکنواخت‌سازی نرم بلندی کلام بدون فشار و اکو
                </p>
              </div>
              <input
                type="checkbox"
                disabled={Boolean(project.audioSettings.bypassFilters)}
                checked={project.audioSettings.voiceClarity}
                onChange={(e) =>
                  updateAudio({
                    voiceClarity: e.target.checked,
                    bypassFilters: e.target.checked ? false : project.audioSettings.bypassFilters,
                  })
                }
                className="h-4 w-4 accent-[#C9A96E] disabled:opacity-40"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#0B1120] p-3.5">
              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-xs font-semibold text-[#F4EFE6]">
                  افکت‌های صوتی ظریف (SFX)
                </span>
                <input
                  type="checkbox"
                  checked={project.audioSettings.sfxEnabled}
                  onChange={(e) => updateAudio({ sfxEnabled: e.target.checked })}
                  className="h-4 w-4 accent-[#C9A96E]"
                />
              </label>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                  <span>بلندی کلی افکت‌ها</span>
                  <span>{toPersianDigits(Math.round(project.audioSettings.sfxVolume * 100))}٪</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.85}
                  step={0.05}
                  disabled={!project.audioSettings.sfxEnabled}
                  value={project.audioSettings.sfxVolume}
                  onChange={(e) => updateAudio({ sfxVolume: Number(e.target.value) })}
                  className="w-full accent-[#C9A96E]"
                />
              </div>

              {activeSelectedScene && (
                <div className="border-t border-white/10 pt-2">
                  <label className="mb-1 block text-[11px] text-slate-400">
                    افکت صحنه {toPersianDigits(activeSelectedScene.index)}:
                  </label>
                  <select
                    value={activeSelectedScene.soundEvent}
                    onChange={(e) =>
                      onUpdateScene(
                        activeSelectedScene.id,
                        { soundEvent: e.target.value as SceneSoundEvent },
                        true
                      )
                    }
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-2.5 py-1.5 text-xs text-[#F4EFE6]"
                  >
                    {(Object.keys(SOUND_LABELS) as SceneSoundEvent[]).map((se) => (
                      <option key={se} value={se}>
                        {SOUND_LABELS[se]}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#0B1120] p-3.5">
              <label className="flex cursor-pointer items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F4EFE6]">
                  <Music className="h-3.5 w-3.5 text-[#C9A96E]" />
                  <span>موزیک پس‌زمینه اختیاری</span>
                </span>
                <input
                  type="checkbox"
                  checked={project.audioSettings.musicEnabled}
                  onChange={(e) => updateAudio({ musicEnabled: e.target.checked })}
                  className="h-4 w-4 accent-[#C9A96E]"
                />
              </label>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                  <span>شدت موزیک زیر صدا</span>
                  <span>{toPersianDigits(Math.round(project.audioSettings.musicVolume * 100))}٪</span>
                </div>
                <input
                  type="range"
                  min={0.02}
                  max={0.25}
                  step={0.01}
                  disabled={!project.audioSettings.musicEnabled}
                  value={project.audioSettings.musicVolume}
                  onChange={(e) => updateAudio({ musicVolume: Number(e.target.value) })}
                  className="w-full accent-[#C9A96E]"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const TrackRow: React.FC<{
  label: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}> = ({ label, icon, children }) => (
  <div className="flex items-center gap-2">
    <div className="flex w-36 shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-[#0B1120] px-2.5 py-1.5 text-[11px] font-medium text-slate-300">
      {icon}
      <span className="truncate">{label}</span>
    </div>
    <div className="flex min-w-0 flex-1 items-stretch gap-1">{children}</div>
  </div>
);
