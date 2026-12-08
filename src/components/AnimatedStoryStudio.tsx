import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import {
  AlertCircle,
  Download,
  ExternalLink,
  Film,
  Info,
  Loader2,
  Pause,
  Play,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimatedStoryComposition } from '../remotion/AnimatedStoryComposition.tsx';
import type {
  AnimatedBeat,
  AnimatedStoryProject,
  AnimationAdvancedSettings,
  AnimationStyleId,
  CredibilityBadge,
  ModernAnimationStyleId,
  StyleSelectionMode,
} from '../types/studio.ts';
import { triggerBlobDownload } from '../utils/galleryStorage.ts';
import { synthesizeMotionSoundtrackWav } from '../utils/motionAudioRenderer.ts';
import {
  ANIMATION_STYLES,
  DEFAULT_ANIMATION_SETTINGS,
  getStyleLabel,
  normalizeAnimatedProject,
  resolveStyleSelection,
  STYLE_MODE_LABELS,
  toPersianDigits,
} from '../utils/motionPresets.ts';
import { parseJsonSafely } from '../utils/safeFetchJson.ts';
import {
  createMasterSoundBus,
  playUiSoundCue,
  scheduleMotionSoundCue,
} from '../utils/soundDesignEngine.ts';
import { exportAnimatedStoryMp4ViaRemotion } from '../utils/videoExportEngine.ts';
import {
  createOversellingShowcaseProject,
  getStyleSoundIdentity,
} from '../utils/soundCatalog.ts';
import { MotionAdvancedSettingsPanel } from './MotionAdvancedSettingsPanel.tsx';
import { MotionSceneEditor } from './MotionSceneEditor.tsx';
import { StoryMotionTimeline } from './StoryMotionTimeline.tsx';
import type { AudioTimelineData, TransitionSfxType } from '../types/studio.ts';

export const SFX_OPTIONS: Array<{ value: TransitionSfxType; label: string }> = [
  { value: 'smart_minimal', label: 'هوشمند و مینیمال (پیشنهادی راوی)' },
  { value: 'cinematic_whoosh', label: 'ترنزیشن نرم و جریان هوا (Whoosh)' },
  { value: 'digital_precision', label: 'اتصال دیجیتال و تاکید دقیق (Chime)' },
  { value: 'tactile_ui', label: 'لمسی و مدرن مینیمال (Soft Thock)' },
  { value: 'none', label: 'بدون افکت صوتی' },
];

interface AnimatedStoryStudioProps {
  activeProject: AnimatedStoryProject | null;
  recentTopics: string[];
  recentStyles: AnimationStyleId[];
  isActiveTab: boolean;
  onSaveProject: (project: AnimatedStoryProject) => void;
  onUpdateProject: (project: AnimatedStoryProject) => void;
  onBusyChange?: (busy: boolean) => void;
  onBankChanged?: () => void;
}

export const AnimatedStoryStudio: React.FC<AnimatedStoryStudioProps> = ({
  activeProject,
  recentTopics,
  recentStyles,
  isActiveTab,
  onSaveProject,
  onUpdateProject,
  onBusyChange,
  onBankChanged,
}) => {
  const [topicHint, setTopicHint] = useState('');
  const [draftSettings, setDraftSettings] = useState<AnimationAdvancedSettings>(
    DEFAULT_ANIMATION_SETTINGS
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [regeneratingIdx, setRegeneratingIdx] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPreviewMuted, setIsPreviewMuted] = useState(false);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [audioBlobUrl, setAudioBlobUrl] = useState<string | undefined>(undefined);
  const [masterPeaks, setMasterPeaks] = useState<number[]>([]);
  const [exportProgress, setExportProgress] = useState<{
    active: boolean;
    pct: number;
    label: string;
  }>({ active: false, pct: 0, label: '' });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const playerRef = useRef<PlayerRef | null>(null);
  const testAudioCtxRef = useRef<AudioContext | null>(null);

  const normalizedProject = useMemo(
    () => (activeProject ? normalizeAnimatedProject(activeProject) : null),
    [activeProject]
  );

  const effectiveSettings = normalizedProject?.settings ?? draftSettings;

  useEffect(() => {
    onBusyChange?.(isGenerating || regeneratingIdx !== null || exportProgress.active);
  }, [isGenerating, regeneratingIdx, exportProgress.active, onBusyChange]);

  // Keep synchronized 4-track Stereo WAV URL updated (matches server Remotion MP4 mix bit-for-bit)
  const audioSignature = useMemo(() => {
    if (!normalizedProject) return '';
    return JSON.stringify({
      id: normalizedProject.id,
      total: normalizedProject.totalDurationSec,
      style: normalizedProject.style,
      sfxEnabled: normalizedProject.settings?.sfxEnabled,
      sfxType: normalizedProject.settings?.sfxType,
      sfxVolume: normalizedProject.settings?.sfxVolume,
      musicEnabled: normalizedProject.settings?.musicEnabled,
      musicVolume: normalizedProject.settings?.musicVolume,
      sync: normalizedProject.settings?.syncSfxWithVisualEvents,
      speed: normalizedProject.settings?.animationSpeed,
      timeline: normalizedProject.audioTimeline,
      beats: normalizedProject.beats.map((b) => ({
        d: b.durationSec,
        s: b.soundEvent,
        a: b.visualArchetype,
        sv: b.stageVariant,
        n: b.diagramNodes.length,
        e: b.emojis?.length ?? 0,
      })),
    });
  }, [normalizedProject]);

  useEffect(() => {
    if (!normalizedProject) {
      setAudioBlobUrl(undefined);
      setMasterPeaks([]);
      return;
    }

    let cancelled = false;
    let createdUrl: string | undefined;
    const controller = new AbortController();

    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/studio/animated-mix-audio', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ project: normalizedProject }),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('Mix failed');
        const peaksHeader = res.headers.get('X-Master-Peaks');
        if (peaksHeader) {
          try {
            const parsedPeaks = JSON.parse(peaksHeader) as number[];
            if (!cancelled && Array.isArray(parsedPeaks)) {
              setMasterPeaks(parsedPeaks);
            }
          } catch {
            // ignore
          }
        }
        const wavBuf = await res.arrayBuffer();
        if (cancelled) return;
        const blob = new Blob([wavBuf], { type: 'audio/wav' });
        createdUrl = URL.createObjectURL(blob);
        setAudioBlobUrl(createdUrl);
      } catch {
        if (cancelled) return;
        const wavBytes = synthesizeMotionSoundtrackWav(normalizedProject);
        const blob = new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
        createdUrl = URL.createObjectURL(blob);
        setAudioBlobUrl(createdUrl);
      }
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [audioSignature]);

  // Pause Remotion player cleanly if user switches tab
  useEffect(() => {
    if (!isActiveTab && isPlaying) {
      playerRef.current?.pause();
      setIsPlaying(false);
    }
  }, [isActiveTab, isPlaying]);

  // Attach frame & playback listeners to Remotion Player
  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;

    const onFrame = (e: { detail: { frame: number } }) => {
      setCurrentFrame(e.detail.frame);
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentFrame(0);
    };

    player.addEventListener('frameupdate', onFrame);
    player.addEventListener('play', onPlay);
    player.addEventListener('pause', onPause);
    player.addEventListener('ended', onEnded);

    return () => {
      player.removeEventListener('frameupdate', onFrame);
      player.removeEventListener('play', onPlay);
      player.removeEventListener('pause', onPause);
      player.removeEventListener('ended', onEnded);
    };
  }, [normalizedProject?.id]);

  useEffect(() => {
    return () => {
      if (testAudioCtxRef.current && testAudioCtxRef.current.state !== 'closed') {
        void testAudioCtxRef.current.close();
      }
    };
  }, []);

  const handleSettingsChange = (patch: Partial<AnimationAdvancedSettings>) => {
    const nextSettings: AnimationAdvancedSettings = {
      ...effectiveSettings,
      ...patch,
    };
    setDraftSettings(nextSettings);

    if (!normalizedProject) return;

    let updatedBeats = normalizedProject.beats;
    // If targetDurationSec changed, scale scene durations proportionally so preview & export match immediately
    if (
      typeof patch.targetDurationSec === 'number' &&
      patch.targetDurationSec !== normalizedProject.settings?.targetDurationSec &&
      updatedBeats.length > 0
    ) {
      const currentSum = updatedBeats.reduce((s, b) => s + b.durationSec, 0) || 1;
      const ratio = patch.targetDurationSec / currentSum;
      updatedBeats = updatedBeats.map((b) => ({
        ...b,
        durationSec: Number(Math.max(1.5, b.durationSec * ratio).toFixed(1)),
      }));
    }

    const totalDurationSec = Number(
      updatedBeats.reduce((s, b) => s + Math.max(1.5, b.durationSec), 0).toFixed(1)
    );

    const styleIdentity = getStyleSoundIdentity(nextSettings.animationStyle);
    const prevTimeline = normalizedProject.audioTimeline;
    const styleChanged = nextSettings.animationStyle !== normalizedProject.style;
    const volToDb = (v: number) =>
      v <= 0.005 ? -48 : Math.round(20 * Math.log10(Math.max(0.02, v)) * 10) / 10;

    const syncedTimeline: AudioTimelineData | undefined = prevTimeline
      ? {
          ...prevTimeline,
          tracks: {
            ...prevTimeline.tracks,
            music: {
              ...prevTimeline.tracks.music,
              muted: !nextSettings.musicEnabled || nextSettings.musicVolume <= 0.005,
              volumeDb:
                typeof patch.musicVolume === 'number'
                  ? Math.max(-24, Math.min(-4, volToDb(nextSettings.musicVolume) - 4))
                  : prevTimeline.tracks.music.volumeDb,
              assetId: styleChanged
                ? styleIdentity.musicAssetId
                : prevTimeline.tracks.music.assetId,
            },
            ambient: {
              ...prevTimeline.tracks.ambient,
              assetId: styleChanged
                ? styleIdentity.ambientAssetId
                : prevTimeline.tracks.ambient.assetId,
            },
            sfx: {
              ...prevTimeline.tracks.sfx,
              muted: !nextSettings.sfxEnabled,
              volumeDb:
                typeof patch.sfxVolume === 'number'
                  ? volToDb(nextSettings.sfxVolume)
                  : prevTimeline.tracks.sfx.volumeDb,
            },
          },
        }
      : undefined;

    onUpdateProject({
      ...normalizedProject,
      style: nextSettings.animationStyle,
      styleMode: nextSettings.styleMode,
      sfxEnabled: nextSettings.sfxEnabled,
      sfxType: nextSettings.sfxType,
      sfxVolume: nextSettings.sfxVolume,
      musicVolume: nextSettings.musicEnabled ? nextSettings.musicVolume : 0,
      totalDurationSec,
      settings: nextSettings,
      beats: updatedBeats,
      audioTimeline: syncedTimeline,
    });
  };

  const handleLoadOversellingShowcase = () => {
    playUiSoundCue('success');
    setErrorMsg(null);
    const showcase = normalizeAnimatedProject(createOversellingShowcaseProject());
    onSaveProject(showcase);
    setDraftSettings(showcase.settings ?? draftSettings);
    setCurrentFrame(0);
    setIsPlaying(false);
    playerRef.current?.seekTo(0);
  };

  const handleGenerateAnimated = async () => {
    playUiSoundCue('ui_click');
    setIsGenerating(true);
    setErrorMsg(null);

    const resolved = resolveStyleSelection(effectiveSettings, recentStyles);
    const generationSettings: AnimationAdvancedSettings = {
      ...effectiveSettings,
      animationStyle: resolved.style,
      colorPalette: resolved.palette,
      backgroundStyle: resolved.background,
    };

    try {
      const res = await fetch('/api/studio/generate-animated-story', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          style: resolved.style,
          topicHint: topicHint.trim(),
          recentTopics,
          targetDurationSec: generationSettings.targetDurationSec,
          targetSceneCount: generationSettings.targetSceneCount,
          emojiUsage: generationSettings.emojiUsage,
        }),
      });
      const data = await parseJsonSafely<{
        title?: string;
        topicAngle?: string;
        credibilityLabel?: CredibilityBadge;
        beats: Array<Partial<AnimatedBeat>>;
        audioTimeline?: AudioTimelineData;
        soundDirectionFa?: string;
        dedupNotice?: unknown;
        freshSources?: unknown;
        error?: string;
      }>(res, 'خطا در تولید استوری انیمیشنی.');
      if (!res.ok) {
        throw new Error(data.error || 'خطا در تولید استوری انیمیشنی');
      }

      const rawBeats = Array.isArray(data.beats) ? data.beats : [];
      const beats: AnimatedBeat[] = rawBeats.map(
        (b: Partial<AnimatedBeat>, idx: number) => ({
          id: `beat-${Date.now()}-${idx + 1}`,
          beatNumber: typeof b.beatNumber === 'number' ? b.beatNumber : idx + 1,
          durationSec:
            typeof b.durationSec === 'number' && b.durationSec >= 1.5
              ? b.durationSec
              : Number(
                  (
                    generationSettings.targetDurationSec /
                    Math.max(1, rawBeats.length || generationSettings.targetSceneCount)
                  ).toFixed(1)
                ),
          kicker: b.kicker || 'تحلیل فناوری',
          headline: b.headline || '',
          subline: b.subline || '',
          highlightKeywords: Array.isArray(b.highlightKeywords) ? b.highlightKeywords : undefined,
          diagramNodes: Array.isArray(b.diagramNodes) ? b.diagramNodes : [],
          accentMetricLabel: b.accentMetricLabel || '',
          visualArchetype: b.visualArchetype,
          cameraMovement: b.cameraMovement,
          transitionType: b.transitionType,
          svgIconId: b.svgIconId,
          soundCues: Array.isArray(b.soundCues) ? b.soundCues : undefined,
          emojis: Array.isArray(b.emojis) ? b.emojis : undefined,
          visualPosition: 'middle',
          soundEvent: 'auto',
        })
      );

      const totalDuration = Number(
        beats.reduce((s, b) => s + b.durationSec, 0).toFixed(1)
      ) || generationSettings.targetDurationSec;

      const project = normalizeAnimatedProject({
        id: `anim-${Date.now()}`,
        createdAt: new Date().toISOString(),
        title: data.title || 'استوری موشن گرافیک تحول دیجیتال',
        topicAngle: data.topicAngle || data.title || '',
        style: resolved.style,
        styleMode: generationSettings.styleMode,
        credibilityLabel: data.credibilityLabel || 'تحلیل فنی',
        totalDurationSec: totalDuration,
        sfxType: generationSettings.sfxType,
        sfxEnabled: generationSettings.sfxEnabled,
        sfxVolume: generationSettings.sfxVolume,
        musicVolume: generationSettings.musicEnabled ? generationSettings.musicVolume : 0,
        settings: generationSettings,
        audioTimeline: data.audioTimeline,
        soundDirectionFa: data.soundDirectionFa,
        beats,
        dedupNotice: typeof data.dedupNotice === 'string' ? data.dedupNotice : undefined,
        freshSources: Array.isArray(data.freshSources) ? data.freshSources : undefined,
      });

      onSaveProject(project);
      onBankChanged?.();
      setCurrentFrame(0);
      setIsPlaying(false);
      playerRef.current?.seekTo(0);
      playUiSoundCue('success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در تولید انیمیشن');
      playUiSoundCue('error');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUpdateBeat = (beatIndex: number, patch: Partial<AnimatedBeat>) => {
    if (!normalizedProject) return;
    const updatedBeats = normalizedProject.beats.map((b, i) =>
      i === beatIndex ? { ...b, ...patch } : b
    );
    const totalDurationSec = Number(
      updatedBeats.reduce((sum, b) => sum + Math.max(1.5, b.durationSec), 0).toFixed(1)
    );
    onUpdateProject({
      ...normalizedProject,
      beats: updatedBeats,
      totalDurationSec,
    });
  };

  const handleAddScene = () => {
    if (!normalizedProject || normalizedProject.beats.length >= 8) return;
    playUiSoundCue('ui_click');
    const nextNum = normalizedProject.beats.length + 1;
    const newBeat: AnimatedBeat = {
      id: `beat-${Date.now()}-${nextNum}`,
      beatNumber: nextNum,
      durationSec: 3.5,
      kicker: 'نکته تکمیلی',
      headline: 'مسیر کاری خودکار و هوشمند میشه',
      subline: 'کارهای تکراری خودشون توی پس‌زمینه هماهنگ میمونن و تیم روی رشد تمرکز میکنه.',
      diagramNodes: ['فروشگاه آنلاین', 'هسته AI', 'داشبورد'],
      accentMetricLabel: 'هماهنگی خودکار',
      visualArchetype: 'workflow_automation',
      cameraMovement: 'smooth_zoom_in',
      transitionType: 'mask_reveal',
      visualPosition: 'middle',
      soundEvent: 'auto',
    };
    const updatedBeats = [...normalizedProject.beats, newBeat];
    const totalDurationSec = Number(
      updatedBeats.reduce((sum, b) => sum + b.durationSec, 0).toFixed(1)
    );
    onUpdateProject({
      ...normalizedProject,
      beats: updatedBeats,
      totalDurationSec,
    });
  };

  const handleRemoveScene = (index: number) => {
    if (!normalizedProject || normalizedProject.beats.length <= 2) return;
    playUiSoundCue('ui_click');
    const updatedBeats = normalizedProject.beats
      .filter((_, i) => i !== index)
      .map((b, idx) => ({ ...b, beatNumber: idx + 1 }));
    const totalDurationSec = Number(
      updatedBeats.reduce((sum, b) => sum + b.durationSec, 0).toFixed(1)
    );
    onUpdateProject({
      ...normalizedProject,
      beats: updatedBeats,
      totalDurationSec,
    });
  };

  const handleRegenerateSingleScene = async (index: number) => {
    if (!normalizedProject) return;
    const targetBeat = normalizedProject.beats[index];
    if (!targetBeat) return;

    playUiSoundCue('ui_click');
    setRegeneratingIdx(index);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/studio/regenerate-animated-scene', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: normalizedProject.title,
          style: normalizedProject.style,
          targetBeatNumber: targetBeat.beatNumber,
          currentBeats: normalizedProject.beats.map((b) => ({
            beatNumber: b.beatNumber,
            kicker: b.kicker,
            headline: b.headline,
            subline: b.subline,
            visualArchetype: b.visualArchetype,
          })),
        }),
      });
      const data = await parseJsonSafely<Partial<AnimatedBeat> & { error?: string }>(
        res,
        'خطا در بازتولید صحنه.'
      );
      if (!res.ok) {
        throw new Error(data.error || 'خطا در بازتولید صحنه');
      }

      handleUpdateBeat(index, {
        kicker: data.kicker || targetBeat.kicker,
        headline: data.headline || targetBeat.headline,
        subline: data.subline || targetBeat.subline,
        diagramNodes: Array.isArray(data.diagramNodes)
          ? data.diagramNodes
          : targetBeat.diagramNodes,
        accentMetricLabel: data.accentMetricLabel ?? targetBeat.accentMetricLabel,
        visualArchetype: data.visualArchetype || targetBeat.visualArchetype,
        cameraMovement: data.cameraMovement || targetBeat.cameraMovement,
        transitionType: data.transitionType || targetBeat.transitionType,
        svgIconId: data.svgIconId || targetBeat.svgIconId,
        emojis: Array.isArray(data.emojis) ? data.emojis : targetBeat.emojis,
      });
      playUiSoundCue('success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در بازتولید صحنه');
      playUiSoundCue('error');
    } finally {
      setRegeneratingIdx(null);
    }
  };

  const handleTestSfx = () => {
    if (!effectiveSettings.sfxEnabled || effectiveSettings.sfxType === 'none') return;
    if (!testAudioCtxRef.current || testAudioCtxRef.current.state === 'closed') {
      testAudioCtxRef.current = new AudioContext();
    }
    const ctx = testAudioCtxRef.current;
    if (ctx.state === 'suspended') void ctx.resume();
    const bus = createMasterSoundBus(ctx, ctx.destination, effectiveSettings.sfxVolume);
    scheduleMotionSoundCue(ctx, bus, 'scene_transition', ctx.currentTime + 0.02, 1);
    window.setTimeout(() => {
      scheduleMotionSoundCue(ctx, bus, 'text_highlight', ctx.currentTime + 0.02, 1);
    }, 300);
  };

  const handleTogglePlay = () => {
    const player = playerRef.current;
    if (!player) return;
    if (isPlaying) {
      player.pause();
    } else {
      player.play();
    }
  };

  const handleExportMp4 = async () => {
    if (!normalizedProject) return;
    playUiSoundCue('ui_click');
    playerRef.current?.pause();
    setIsPlaying(false);
    setErrorMsg(null);
    setExportProgress({ active: true, pct: 2, label: 'آماده‌سازی رندر موشن‌گرافیک...' });

    try {
      const mp4Blob = await exportAnimatedStoryMp4ViaRemotion(
        normalizedProject,
        (pct, label) => setExportProgress({ active: true, pct, label })
      );
      triggerBlobDownload(mp4Blob, `ravi-motion-${Date.now()}.mp4`);
      onBankChanged?.();
      playUiSoundCue('success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در خروجی MP4');
      playUiSoundCue('error');
    } finally {
      setTimeout(() => {
        setExportProgress({ active: false, pct: 0, label: '' });
      }, 1200);
    }
  };

  const totalFrames = normalizedProject
    ? Math.max(60, Math.round(normalizedProject.totalDurationSec * 30))
    : 450;
  const currentSec = currentFrame / 30;

  return (
    <div className="space-y-6">
      {/* Generation Bar + 12+3 Style Selector + Collapsible Advanced Settings */}
      <div className="rounded-2xl border border-white/10 bg-[#0C1322] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex-1 space-y-2">
            <label className="block text-xs font-medium text-[#C9A96E]">
              موضوع یا سناریوی استوری موشن‌گرافیک (اختیاری — برای موضوع تازه و غیرتکراری خالی بگذارید)
            </label>
            <textarea
              rows={2}
              placeholder="ایده، چالش کسب‌وکار یا موضوع خودتان را بنویسید (یا خالی بگذارید تا استودیو موضوع به‌روز انتخاب کند)..."
              value={topicHint}
              onChange={(e) => setTopicHint(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#070B14] px-4 py-2.5 text-sm leading-relaxed text-[#F4EFE6] placeholder:text-slate-500 focus:border-[#C9A96E] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 lg:pt-6">
            <button
              type="button"
              onClick={handleLoadOversellingShowcase}
              disabled={isGenerating || exportProgress.active}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#C9A96E]/45 bg-[#C9A96E]/10 px-4 py-3 text-xs font-semibold text-[#F4EFE6] transition-colors hover:bg-[#C9A96E]/20 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#C9A96E]" />
              <span>پروژه نمونه Overselling (۱۵ث)</span>
            </button>

            <button
              type="button"
              onClick={handleGenerateAnimated}
              disabled={isGenerating || exportProgress.active}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#C9A96E] px-6 py-3 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#D8BA82] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>در حال کارگردانی صحنه‌ها...</span>
                </>
              ) : (
                <>
                  <Film className="h-4 w-4" />
                  <span>ساخت استوری انیمیشنی</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 3 Mode Switch + 12 Style Selector */}
        <div className="space-y-3 border-t border-white/10 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <Sparkles className="h-3.5 w-3.5 text-[#C9A96E]" />
              <span>حالت انتخاب سبک موشن‌گرافیک (۱۲ سبک حرفه‌ای + انتخاب هوشمند):</span>
            </span>

            <div className="flex flex-wrap gap-1.5 rounded-xl bg-[#070B14] p-1">
              {(['auto', 'random', 'brand', 'specific'] as StyleSelectionMode[]).map(
                (mode) => {
                  const active = effectiveSettings.styleMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        playUiSoundCue('ui_click');
                        if (mode === 'brand') {
                          handleSettingsChange({
                            styleMode: 'brand',
                            animationStyle: 'luxury_kinetic_typography',
                            colorPalette: 'champagne_midnight',
                            backgroundStyle: 'midnight_luxury',
                          });
                        } else {
                          handleSettingsChange({ styleMode: mode });
                        }
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#C9A96E] text-[#070B14] font-bold'
                          : 'text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      {STYLE_MODE_LABELS[mode]}
                    </button>
                  );
                }
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {ANIMATION_STYLES.map((styleMeta) => {
              const isSelected = effectiveSettings.animationStyle === styleMeta.id;
              return (
                <button
                  key={styleMeta.id}
                  type="button"
                  onClick={() => {
                    playUiSoundCue('ui_click');
                    handleSettingsChange({
                      styleMode: 'specific',
                      animationStyle: styleMeta.id as ModernAnimationStyleId,
                      colorPalette: styleMeta.recommendedPalette,
                      backgroundStyle: styleMeta.recommendedBackground,
                    });
                  }}
                  className={`rounded-xl border px-3 py-2 text-right transition-colors ${
                    isSelected
                      ? 'border-[#C9A96E] bg-[#C9A96E]/15 text-[#F4EFE6]'
                      : 'border-white/10 bg-[#070B14]/60 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <p className="truncate text-xs font-semibold">{styleMeta.labelFa}</p>
                  <p className="mt-0.5 truncate text-[10px] text-slate-400">
                    {styleMeta.shortDescFa}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Collapsible Advanced Settings Panel */}
        <MotionAdvancedSettingsPanel
          settings={effectiveSettings}
          onChange={handleSettingsChange}
          onTestSfx={handleTestSfx}
        />

        {errorMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-950/40 px-4 py-3 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Preview & Scene Editor Stage */}
      {!normalizedProject ? (
        <div className="flex min-h-[320px] flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#0C1322] p-8 text-center">
          <p className="font-editorial-latin text-3xl text-[#C9A96E]">
            Remotion · 1080 × 1920 · 30 FPS
          </p>
          <h3 className="mt-3 text-lg font-semibold text-[#F4EFE6]">
            استودیوی موشن‌گرافیک چندلایه با حرکت سینمایی دوربین، ایموجی و تایپوگرافی دقیق فارسی
          </h3>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400">
            موضوعات قبلی به‌صورت خودکار کنار گذاشته می‌شوند و هر صحنه با لایه‌های مستقل، نمودارهای متحرک، حرکت‌های متنوع دوربین و صدای هماهنگ ساخته می‌شود.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {normalizedProject.dedupNotice && (
            <div className="flex items-center gap-2 rounded-xl border border-[#C9A96E]/35 bg-[#C9A96E]/10 px-4 py-3 text-xs text-[#F4EFE6]">
              <Info className="h-4 w-4 shrink-0 text-[#C9A96E]" />
              <span>{toPersianDigits(normalizedProject.dedupNotice)}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Vertical 9:16 Live Remotion Player Preview */}
            <div className="flex flex-col items-center rounded-2xl border border-white/10 bg-[#0C1322] p-6 lg:col-span-5">
              <div
                dir="ltr"
                className="relative w-full max-w-[320px] overflow-hidden rounded-xl border border-[#C9A96E]/25 bg-[#070B14]"
              >
                <Player
                  ref={playerRef}
                  component={
                    AnimatedStoryComposition as unknown as React.FC<Record<string, unknown>>
                  }
                  inputProps={{
                    project: normalizedProject,
                    audioSrc: isPreviewMuted ? undefined : audioBlobUrl,
                  }}
                  durationInFrames={totalFrames}
                  fps={30}
                  compositionWidth={1080}
                  compositionHeight={1920}
                  style={{ width: '100%', aspectRatio: '9 / 16' }}
                  controls={false}
                  loop
                  autoPlay={false}
                  acknowledgeRemotionLicense
                />

                {!isPlaying && (
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors hover:bg-black/30"
                    aria-label="پخش پیش‌نمایش با صدا"
                  >
                    <span className="inline-flex items-center gap-2 rounded-2xl border border-[#C9A96E]/60 bg-[#070B14]/90 px-4 py-2.5 text-xs font-semibold text-[#F4EFE6]">
                      <Play className="h-4 w-4 text-[#C9A96E]" />
                      <span>پخش پیش‌نمایش دقیق</span>
                    </span>
                  </button>
                )}
              </div>

              {/* Playback, Mute & Timeline Scrub Bar */}
              <div className="mt-4 flex w-full max-w-[320px] items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="rounded-lg border border-white/15 bg-white/5 p-2 text-[#F4EFE6] hover:bg-white/10"
                  aria-label={isPlaying ? 'توقف' : 'پخش'}
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playUiSoundCue('ui_toggle');
                    setIsPreviewMuted((m) => !m);
                  }}
                  className="rounded-lg border border-white/15 bg-white/5 p-2 text-[#C9A96E] hover:bg-white/10"
                  title={isPreviewMuted ? 'وصل صدای پیش‌نمایش' : 'قطع صدای پیش‌نمایش'}
                  aria-label="تغییر وضعیت صدای پیش‌نمایش"
                >
                  {isPreviewMuted ? (
                    <VolumeX className="h-4 w-4 text-slate-500" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>

                <input
                  type="range"
                  min={0}
                  max={Math.max(1, totalFrames - 1)}
                  step={1}
                  value={currentFrame}
                  onChange={(e) => {
                    const f = Number(e.target.value);
                    playerRef.current?.pause();
                    playerRef.current?.seekTo(f);
                    setCurrentFrame(f);
                  }}
                  className="flex-1 accent-[#C9A96E]"
                />

                <span className="text-xs text-slate-400 tabular-nums">
                  {toPersianDigits(currentSec.toFixed(1))} /{' '}
                  {toPersianDigits(normalizedProject.totalDurationSec.toFixed(0))} ث
                </span>
              </div>

              {normalizedProject.freshSources &&
                normalizedProject.freshSources.length > 0 && (
                  <div className="mt-4 w-full max-w-[320px] space-y-1 border-t border-white/10 pt-3 text-[11px] text-slate-400">
                    <span className="block text-[#C9A96E]">منابع الهام:</span>
                    {normalizedProject.freshSources.map((src, idx) => (
                      <a
                        key={idx}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 truncate hover:text-[#F4EFE6]"
                      >
                        <ExternalLink className="h-3 w-3 shrink-0" />
                        <span className="truncate">{src.title}</span>
                      </a>
                    ))}
                  </div>
                )}
            </div>

            {/* Professional Scene Editor & MP4 Export */}
            <div className="flex flex-col justify-between space-y-5 rounded-2xl border border-white/10 bg-[#0C1322] p-6 lg:col-span-7">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-[#C9A96E]">
                      <span>{getStyleLabel(normalizedProject.style)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{normalizedProject.credibilityLabel}</span>
                    </div>
                    <input
                      type="text"
                      value={normalizedProject.title}
                      onChange={(e) =>
                        onUpdateProject({ ...normalizedProject, title: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-base font-bold text-[#F4EFE6] transition-colors hover:border-white/10 focus:border-[#C9A96E] focus:bg-[#070B14] focus:outline-none"
                      aria-label="عنوان انیمیشن"
                    />
                  </div>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {toPersianDigits(normalizedProject.beats.length)} صحنه ·{' '}
                    {toPersianDigits(normalizedProject.totalDurationSec.toFixed(1))} ثانیه
                  </span>
                </div>

                <MotionSceneEditor
                  beats={normalizedProject.beats}
                  projectStyle={effectiveSettings.animationStyle}
                  regeneratingIndex={regeneratingIdx}
                  onUpdateBeat={handleUpdateBeat}
                  onAddScene={handleAddScene}
                  onRemoveScene={handleRemoveScene}
                  onRegenerateScene={handleRegenerateSingleScene}
                />
              </div>

              <div className="space-y-4 border-t border-white/10 pt-5">
                {exportProgress.active && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-[#C9A96E]">
                      <span>{exportProgress.label}</span>
                      <span className="font-mono-tabular">
                        {toPersianDigits(exportProgress.pct)}٪
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full bg-[#C9A96E] transition-all"
                        style={{ width: `${exportProgress.pct}%` }}
                      />
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleExportMp4}
                  disabled={exportProgress.active || regeneratingIdx !== null}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C9A96E] px-6 py-3 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#D8BA82] disabled:opacity-60"
                >
                  {exportProgress.active ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>در حال رندر و ساخت فایل MP4...</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      <span>خروجی ویدیوی موشن‌گرافیک MP4 (۱۰۸۰×۱۹۲۰ · ۳۰ FPS)</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* 5-Track NLE Timeline Editor & Sound Library */}
          <StoryMotionTimeline
            project={normalizedProject}
            currentFrame={currentFrame}
            totalFrames={totalFrames}
            masterPeaks={masterPeaks}
            onSeekFrame={(f) => {
              playerRef.current?.pause();
              playerRef.current?.seekTo(f);
              setCurrentFrame(f);
            }}
            onUpdateTimeline={(nextTimeline) => {
              onUpdateProject({
                ...normalizedProject,
                audioTimeline: nextTimeline,
              });
            }}
          />
        </div>
      )}
    </div>
  );
};
