import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  Eye,
  Film,
  Info,
  Layers,
  Loader2,
  Music,
  Pause,
  Play,
  RefreshCw,
  Scissors,
  ShieldCheck,
  Sliders,
  Sparkles,
  Square,
  Upload,
  Video,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { SmartVideoComposition } from '../remotion/SmartVideoComposition.tsx';
import type {
  SmartVideoAudioSettings,
  SmartVideoMetadata,
  SmartVideoProject,
  SmartVideoScene,
  SmartVideoScript,
  SmartVideoVisualMode,
  SmartVideoWordTiming,
  SpeechIssueCandidate,
  SubtitleSettings,
  VisualStoryArchetype,
} from '../types/studio.ts';
import { triggerBlobDownload } from '../utils/galleryStorage.ts';
import { toPersianDigits } from '../utils/motionPresets.ts';
import { parseJsonSafely } from '../utils/safeFetchJson.ts';
import { playUiSoundCue } from '../utils/soundDesignEngine.ts';
import {
  ARCHETYPE_LABELS_FA,
  computeSmartVideoTimelineSlots,
  DEFAULT_SMART_AUDIO_SETTINGS,
  DEFAULT_SUBTITLE_SETTINGS,
  normalizeSmartVideoProject,
  reconcileSceneWordTimings,
  SUBTITLE_FONT_LABELS,
  syncSceneContentToSourceRange,
  VISUAL_MODE_LABELS,
} from '../utils/smartVideoPresets.ts';
import { SmartVideoTimelineEditor } from './SmartVideoTimelineEditor.tsx';
import { StoryboardEditor } from './StoryboardEditor.tsx';

interface SmartVideoStudioProps {
  activeProject: SmartVideoProject | null;
  recentTopics: string[];
  isActiveTab: boolean;
  onSaveProject: (project: SmartVideoProject) => void;
  onUpdateProject: (project: SmartVideoProject) => void;
  onBusyChange?: (busy: boolean) => void;
  onBankChanged?: () => void;
}

type WorkflowStage = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

interface ProjectHistorySnapshot {
  scenes: SmartVideoScene[];
  subtitleSettings: SubtitleSettings;
  audioSettings: SmartVideoAudioSettings;
  colorPalette: SmartVideoProject['colorPalette'];
  style: SmartVideoProject['style'];
  speechIssues: SpeechIssueCandidate[];
}

const WORKFLOW_STEPS: Array<{ id: WorkflowStage; label: string }> = [
  { id: 1, label: '۱. متن گفتاری' },
  { id: 2, label: '۲. بارگذاری ویدیو' },
  { id: 3, label: '۳. تحلیل هوشمند' },
  { id: 4, label: '۴. استوری‌بورد' },
  { id: 5, label: '۵. تدوین خودکار' },
  { id: 6, label: '۶. پیش‌نمایش نهایی' },
  { id: 7, label: '۷. تایم‌لاین و ویرایش' },
  { id: 8, label: '۸. خروجی MP4' },
];

const PREVIEW_QUALITY_OPTIONS: Array<{
  id: NonNullable<SmartVideoProject['previewQuality']>;
  label: string;
  maxWidthClass: string;
}> = [
  { id: 'fast', label: 'روان ۵۴۰p', maxWidthClass: 'max-w-[260px]' },
  { id: 'balanced', label: 'متعادل ۷۲۰p', maxWidthClass: 'max-w-[330px]' },
  { id: 'high', label: 'واضح ۱۰۸۰p', maxWidthClass: 'max-w-[390px]' },
];

/**
 * Isolated TransportBar subscribes directly to the playhead event bus so 30fps
 * Remotion frame ticks NEVER re-render SmartVideoStudio or the Remotion Player.
 */
const TransportBar: React.FC<{
  totalDurationInFrames: number;
  totalEditedDurationSec: number;
  initialFrame: number;
  subscribePlayhead: (listener: (frame: number) => void) => () => void;
  isPlaying: boolean;
  isMuted: boolean;
  onTogglePlay: () => void;
  onSeekFrame: (frame: number) => void;
  onToggleMute: () => void;
}> = ({
  totalDurationInFrames,
  totalEditedDurationSec,
  initialFrame,
  subscribePlayhead,
  isPlaying,
  isMuted,
  onTogglePlay,
  onSeekFrame,
  onToggleMute,
}) => {
  const [frame, setFrame] = useState(initialFrame);

  useEffect(() => {
    setFrame(initialFrame);
    return subscribePlayhead((nextFrame) => {
      setFrame(nextFrame);
    });
  }, [initialFrame, subscribePlayhead]);

  return (
    <div className="space-y-2 pt-1">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'توقف پخش' : 'پخش'}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#C9A96E] text-[#070B14] hover:bg-[#D8BA82]"
        >
          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>

        <input
          type="range"
          min={0}
          max={Math.max(1, totalDurationInFrames - 1)}
          value={Math.min(Math.max(0, frame), Math.max(1, totalDurationInFrames - 1))}
          onChange={(e) => {
            const f = Number(e.target.value);
            setFrame(f);
            onSeekFrame(f);
          }}
          className="flex-1 accent-[#C9A96E]"
        />

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={isMuted ? 'وصل صدا' : 'بی‌صدا'}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 text-slate-300 hover:border-[#C9A96E]"
        >
          {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
        <span>زمان فعلی: {toPersianDigits((frame / 30).toFixed(1))} ثانیه</span>
        <span>کل زمان: {toPersianDigits(totalEditedDurationSec.toFixed(1))} ثانیه</span>
      </div>
    </div>
  );
};

export const SmartVideoStudio: React.FC<SmartVideoStudioProps> = ({
  activeProject,
  recentTopics,
  isActiveTab,
  onSaveProject,
  onUpdateProject,
  onBusyChange,
  onBankChanged,
}) => {
  // Stage 1: Script State
  const [topicHint, setTopicHint] = useState('');
  const [targetDurationSec, setTargetDurationSec] = useState(35);
  const [draftScript, setDraftScript] = useState<SmartVideoScript | null>(
    activeProject?.script ?? null
  );
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  // Stage 2: Upload / Recording State
  const [uploadedVideo, setUploadedVideo] = useState<SmartVideoMetadata | null>(
    activeProject?.video ?? null
  );
  const [uploadProgressPct, setUploadProgressPct] = useState<number | null>(null);
  const [uploadStageLabel, setUploadStageLabel] = useState<string>('در حال بارگذاری...');
  const [isUploading, setIsUploading] = useState(false);
  const [isCameraRecording, setIsCameraRecording] = useState(false);
  const [cameraRecordSec, setCameraRecordSec] = useState(0);
  const [dragActive, setDragActive] = useState(false);

  // Stage 3, 4, 5: Analyze & Independent Scene Redesign
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeStageLabel, setAnalyzeStageLabel] = useState(
    'در حال پیاده‌سازی گفتار و تحلیل صحنه‌ها...'
  );
  const [regeneratingSceneId, setRegeneratingSceneId] = useState<string | null>(null);

  // Stage 5, 6, 7: Auto-Edit Audio, Preview & Timeline
  const [currentStage, setCurrentStage] = useState<WorkflowStage>(
    activeProject?.scenes?.length ? 6 : 1
  );
  const [previewMode, setPreviewMode] = useState<'edited' | 'original'>('edited');
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(
    activeProject?.scenes?.[0]?.id ?? null
  );
  const [isRebuildingAudio, setIsRebuildingAudio] = useState(false);
  const [isAutoCleaning, setIsAutoCleaning] = useState(false);
  const [cleanNotice, setCleanNotice] = useState<string | null>(null);
  const [rawAudioUrl, setRawAudioUrl] = useState<string | undefined>(
    activeProject?.rawEditedAudioUrl
  );
  const [compareRawAudio, setCompareRawAudio] = useState(false);
  const [mediaChecked, setMediaChecked] = useState(false);
  const [missingSourceVideo, setMissingSourceVideo] = useState(false);
  const [missingEditedAudio, setMissingEditedAudio] = useState(false);
  const [pendingCleanReview, setPendingCleanReview] = useState<{
    scenes: SmartVideoScene[];
    speechIssues?: SpeechIssueCandidate[];
    proposedCuts: Array<{
      sceneId: string;
      index: number;
      sourceStartSec: number;
      sourceEndSec: number;
      spokenText: string;
      cutReason: string;
    }>;
    selectedCutIds: string[];
    removedSec: number;
  } | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  // Undo / Redo History for Timeline & Storyboard Edits
  const historyPastRef = useRef<ProjectHistorySnapshot[]>([]);
  const historyFutureRef = useRef<ProjectHistorySnapshot[]>([]);
  const [historyVersion, setHistoryVersion] = useState(0);

  // Isolated Playhead Event Bus (never causes parent re-renders on 30fps playback)
  const playheadFrameRef = useRef(0);
  const playheadListenersRef = useRef<Set<(frame: number) => void>>(new Set());
  const subscribePlayhead = useCallback((listener: (frame: number) => void) => {
    playheadListenersRef.current.add(listener);
    return () => {
      playheadListenersRef.current.delete(listener);
    };
  }, []);
  const notifyPlayhead = useCallback((frame: number) => {
    playheadFrameRef.current = frame;
    playheadListenersRef.current.forEach((fn) => fn(frame));
  }, []);

  // Stage 8: MP4 Export
  const [exportState, setExportState] = useState<{
    active: boolean;
    pct: number;
    label: string;
  }>({ active: false, pct: 0, label: '' });

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const playerRef = useRef<PlayerRef | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const liveCamVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const lastAudioSignatureRef = useRef<string>('');
  const audioRebuildTimerRef = useRef<number | null>(null);
  const audioAbortRef = useRef<AbortController | null>(null);
  const regenAbortMapRef = useRef<Map<string, AbortController>>(new Map());

  const normalizedProject = useMemo(
    () => (activeProject ? normalizeSmartVideoProject(activeProject) : null),
    [activeProject]
  );

  const timelineInfo = useMemo(() => {
    if (!normalizedProject) {
      return { slots: [], totalDurationInFrames: 90, totalEditedDurationSec: 3 };
    }
    return computeSmartVideoTimelineSlots(normalizedProject.scenes, 30);
  }, [normalizedProject]);

  // Speaker face presence metrics for Stages 5 & 8
  const facePresenceStats = useMemo(() => {
    if (!timelineInfo.slots.length) {
      return { totalSec: 0, faceVisibleSec: 0, pct: 100, activeCount: 0 };
    }
    let totalSec = 0;
    let faceVisibleSec = 0;
    timelineInfo.slots.forEach((slot) => {
      totalSec += slot.editedDurationSec;
      const vm = slot.scene.visualMode;
      const hasFace =
        vm !== 'motion_full' || slot.scene.showPipInMotionFull !== false;
      if (hasFace) faceVisibleSec += slot.editedDurationSec;
    });
    const pct = totalSec > 0 ? Math.round((faceVisibleSec / totalSec) * 100) : 100;
    return {
      totalSec,
      faceVisibleSec,
      pct,
      activeCount: timelineInfo.slots.length,
    };
  }, [timelineInfo.slots]);

  // Memoized Remotion inputProps guarded by non-404 disk verification so missing old media never triggers MediaPlaybackError
  const playerInputProps = useMemo(() => {
    if (!normalizedProject) return null;
    const canStreamVideo = mediaChecked && !missingSourceVideo;
    const desiredAudio = isMuted
      ? undefined
      : compareRawAudio
      ? rawAudioUrl || normalizedProject.editedAudioUrl
      : normalizedProject.editedAudioUrl;
    const canStreamAudio = canStreamVideo && !missingEditedAudio;
    return {
      project: normalizedProject,
      videoSrc: canStreamVideo ? normalizedProject.video?.mediaUrl || '' : '',
      audioSrc: canStreamAudio ? desiredAudio : undefined,
    };
  }, [
    normalizedProject,
    isMuted,
    compareRawAudio,
    rawAudioUrl,
    mediaChecked,
    missingSourceVideo,
    missingEditedAudio,
  ]);

  // Sync local script/video refs & reset history when switching active project
  useEffect(() => {
    if (!activeProject) return;
    if (activeProject.script) setDraftScript(activeProject.script);
    if (activeProject.video) setUploadedVideo(activeProject.video);
    if (activeProject.rawEditedAudioUrl) setRawAudioUrl(activeProject.rawEditedAudioUrl);
    historyPastRef.current = [];
    historyFutureRef.current = [];
    setHistoryVersion((v) => v + 1);
    notifyPlayhead(0);
    if (activeProject.scenes?.length > 0) {
      setSelectedSceneId((prev) =>
        prev && activeProject.scenes.some((s) => s.id === prev)
          ? prev
          : activeProject.scenes[0].id
      );
      setCurrentStage((prev) => (prev < 4 ? 6 : prev));
    }
  }, [activeProject?.id, notifyPlayhead]);

  // Verify source video & edited audio exist on disk via clean 200-OK status probe (zero 404 console spam)
  useEffect(() => {
    const videoId = normalizedProject?.video?.videoId;
    const audioUrl = compareRawAudio
      ? rawAudioUrl || normalizedProject?.editedAudioUrl
      : normalizedProject?.editedAudioUrl;
    if (!videoId) {
      setMediaChecked(true);
      setMissingSourceVideo(false);
      setMissingEditedAudio(false);
      return;
    }
    let cancelled = false;
    setMediaChecked(false);
    const checkMedia = async () => {
      try {
        const qs = new URLSearchParams({ videoId });
        if (audioUrl) qs.set('audioUrl', audioUrl);
        const res = await fetch(`/api/smart-video/media-status?${qs.toString()}`);
        if (cancelled) return;
        if (res.ok) {
          const data = (await res.json()) as { videoExists?: boolean; audioExists?: boolean };
          if (cancelled) return;
          setMissingSourceVideo(!data.videoExists);
          setMissingEditedAudio(Boolean(audioUrl) && !data.audioExists);
          setMediaChecked(true);
          return;
        }
      } catch {
        // Fallback: avoid breaking playback on transient status error
      }
      if (!cancelled) {
        setMissingSourceVideo(false);
        setMissingEditedAudio(false);
        setMediaChecked(true);
      }
    };
    void checkMedia();
    return () => {
      cancelled = true;
    };
  }, [
    normalizedProject?.video?.videoId,
    normalizedProject?.editedAudioUrl,
    rawAudioUrl,
    compareRawAudio,
  ]);

  // Report background busy state to keep header badge spinning on tab switch
  useEffect(() => {
    onBusyChange?.(
      isGeneratingScript ||
        isUploading ||
        isCameraRecording ||
        isAnalyzing ||
        regeneratingSceneId !== null ||
        isRebuildingAudio ||
        isAutoCleaning ||
        exportState.active
    );
  }, [
    isGeneratingScript,
    isUploading,
    isCameraRecording,
    isAnalyzing,
    regeneratingSceneId,
    isRebuildingAudio,
    isAutoCleaning,
    exportState.active,
    onBusyChange,
  ]);

  // Pause Remotion Player on tab switch or when moving back to Stages 1-5
  useEffect(() => {
    if ((!isActiveTab || currentStage < 6) && isPlaying) {
      playerRef.current?.pause();
      setIsPlaying(false);
    }
  }, [isActiveTab, currentStage, isPlaying]);

  // Attach frame/play listeners on Remotion Player without triggering React state loops
  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;

    if (playheadFrameRef.current > 0) {
      const clamped = Math.min(
        playheadFrameRef.current,
        Math.max(0, timelineInfo.totalDurationInFrames - 1)
      );
      player.seekTo(clamped);
    }

    const onFrame = (e: { detail: { frame: number } }) => {
      notifyPlayhead(e.detail.frame);
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => setIsPlaying(false);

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
  }, [
    normalizedProject?.id,
    previewMode,
    currentStage,
    notifyPlayhead,
    timelineInfo.totalDurationInFrames,
  ]);

  // ---------------------------------------------------------------------------
  // Undo / Redo Snapshot Helpers
  // ---------------------------------------------------------------------------
  const makeSnapshot = useCallback((proj: SmartVideoProject): ProjectHistorySnapshot => ({
    scenes: proj.scenes.map((s) => ({
      ...s,
      words: (s.words ?? []).map((w) => ({ ...w })),
      keywords: [...(s.keywords ?? [])],
      diagramNodes: [...(s.diagramNodes ?? [])],
    })),
    subtitleSettings: { ...proj.subtitleSettings },
    audioSettings: { ...proj.audioSettings },
    colorPalette: proj.colorPalette,
    style: proj.style,
    speechIssues: (proj.speechIssues ?? []).map((iss) => ({ ...iss })),
  }), []);

  const pushUndoSnapshot = useCallback(
    (proj: SmartVideoProject) => {
      historyPastRef.current = [
        ...historyPastRef.current.slice(-29),
        makeSnapshot(proj),
      ];
      historyFutureRef.current = [];
      setHistoryVersion((v) => v + 1);
    },
    [makeSnapshot]
  );

  const handleUndo = useCallback(() => {
    if (!normalizedProject || historyPastRef.current.length === 0) return;
    const prevSnap = historyPastRef.current[historyPastRef.current.length - 1];
    historyPastRef.current = historyPastRef.current.slice(0, -1);
    historyFutureRef.current = [
      ...historyFutureRef.current.slice(-29),
      makeSnapshot(normalizedProject),
    ];
    setHistoryVersion((v) => v + 1);
    const { totalEditedDurationSec } = computeSmartVideoTimelineSlots(prevSnap.scenes, 30);
    onUpdateProject({
      ...normalizedProject,
      scenes: prevSnap.scenes,
      subtitleSettings: prevSnap.subtitleSettings,
      audioSettings: prevSnap.audioSettings,
      colorPalette: prevSnap.colorPalette,
      style: prevSnap.style,
      speechIssues: prevSnap.speechIssues,
      totalEditedDurationSec,
    });
    playUiSoundCue('ui_click');
  }, [normalizedProject, makeSnapshot, onUpdateProject]);

  const handleRedo = useCallback(() => {
    if (!normalizedProject || historyFutureRef.current.length === 0) return;
    const nextSnap = historyFutureRef.current[historyFutureRef.current.length - 1];
    historyFutureRef.current = historyFutureRef.current.slice(0, -1);
    historyPastRef.current = [
      ...historyPastRef.current.slice(-29),
      makeSnapshot(normalizedProject),
    ];
    setHistoryVersion((v) => v + 1);
    const { totalEditedDurationSec } = computeSmartVideoTimelineSlots(nextSnap.scenes, 30);
    onUpdateProject({
      ...normalizedProject,
      scenes: nextSnap.scenes,
      subtitleSettings: nextSnap.subtitleSettings,
      audioSettings: nextSnap.audioSettings,
      colorPalette: nextSnap.colorPalette,
      style: nextSnap.style,
      speechIssues: nextSnap.speechIssues,
      totalEditedDurationSec,
    });
    playUiSoundCue('ui_click');
  }, [normalizedProject, makeSnapshot, onUpdateProject]);

  // Keyboard shortcuts Ctrl+Z / Ctrl+Y inside Stage 7 Timeline
  useEffect(() => {
    if (!isActiveTab || currentStage !== 7) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      const mod = ev.ctrlKey || ev.metaKey;
      if (!mod) return;
      if (ev.key.toLowerCase() === 'z' && !ev.shiftKey) {
        ev.preventDefault();
        handleUndo();
      } else if (ev.key.toLowerCase() === 'y' || (ev.key.toLowerCase() === 'z' && ev.shiftKey)) {
        ev.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActiveTab, currentStage, handleUndo, handleRedo]);

  const canUndo = historyVersion >= 0 && historyPastRef.current.length > 0;
  const canRedo = historyVersion >= 0 && historyFutureRef.current.length > 0;

  // ---------------------------------------------------------------------------
  // Decoupled Backend Audio Builder with AbortController
  // ---------------------------------------------------------------------------
  const buildAudioSignature = (proj: SmartVideoProject): string => {
    if (!proj.video?.videoId) return '';
    return JSON.stringify({
      videoId: proj.video.videoId,
      audio: proj.audioSettings,
      scenes: proj.scenes.map((s) => ({
        id: s.id,
        st: s.sourceStartSec,
        en: s.sourceEndSec,
        sp: s.speed,
        ex: Boolean(s.excluded),
        ev: s.soundEvent,
        sg: s.sfxGain,
      })),
    });
  };

  const requestBuildEditedAudio = useCallback(
    async (proj: SmartVideoProject): Promise<string | undefined> => {
      if (!proj.video?.videoId || !proj.scenes?.length) return undefined;
      audioAbortRef.current?.abort();
      const controller = new AbortController();
      audioAbortRef.current = controller;

      setIsRebuildingAudio(true);
      try {
        const res = await fetch('/api/smart-video/build-audio', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            videoId: proj.video.videoId,
            scenes: proj.scenes,
            audioSettings: proj.audioSettings ?? DEFAULT_SMART_AUDIO_SETTINGS,
          }),
        });
        const data = await parseJsonSafely<{
          audioKey?: string;
          audioUrl?: string;
          rawAudioUrl?: string;
          totalDurationSec?: number;
          error?: string;
        }>(res, 'خطا در ساخت فایل صوتی تدوین‌شده.');
        if (!res.ok) {
          throw new Error(data.error || 'خطا در ساخت فایل صوتی تدوین‌شده.');
        }
        if (data.rawAudioUrl) {
          setRawAudioUrl(data.rawAudioUrl);
        }
        onUpdateProject({
          ...proj,
          editedAudioUrl: data.audioUrl,
          rawEditedAudioUrl: data.rawAudioUrl ?? proj.rawEditedAudioUrl,
          totalEditedDurationSec: data.totalDurationSec ?? proj.totalEditedDurationSec,
        });
        return data.audioUrl;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return undefined;
        }
        setErrorMsg(
          err instanceof Error ? err.message : 'خطا در همگام‌سازی صدای گوینده.'
        );
        return undefined;
      } finally {
        if (audioAbortRef.current === controller) {
          setIsRebuildingAudio(false);
        }
      }
    },
    [onUpdateProject]
  );

  // Audio-only dependency hash (visual changes NEVER trigger FFmpeg audio rebuilds)
  const audioSignature = useMemo(() => {
    if (!normalizedProject) return '';
    return buildAudioSignature(normalizedProject);
  }, [normalizedProject]);

  useEffect(() => {
    if (!normalizedProject || !audioSignature) return;
    if (normalizedProject.editedAudioUrl && lastAudioSignatureRef.current === '') {
      lastAudioSignatureRef.current = audioSignature;
      return;
    }
    if (audioSignature === lastAudioSignatureRef.current) return;

    if (audioRebuildTimerRef.current) {
      window.clearTimeout(audioRebuildTimerRef.current);
    }
    audioRebuildTimerRef.current = window.setTimeout(() => {
      lastAudioSignatureRef.current = audioSignature;
      void requestBuildEditedAudio(normalizedProject);
    }, 650);

    return () => {
      if (audioRebuildTimerRef.current) {
        window.clearTimeout(audioRebuildTimerRef.current);
      }
    };
  }, [audioSignature, normalizedProject, requestBuildEditedAudio]);

  // Preview-first cut detection: proposes uncertain stumble/silence cuts for user confirmation
  const handleAutoCleanProject = useCallback(async () => {
    if (!normalizedProject?.video?.videoId || !normalizedProject.scenes.length) return;
    playUiSoundCue('ui_click');
    setErrorMsg(null);
    setCleanNotice(null);
    setPendingCleanReview(null);
    setIsAutoCleaning(true);
    try {
      const res = await fetch('/api/smart-video/auto-clean', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoId: normalizedProject.video.videoId,
          scenes: normalizedProject.scenes,
          existingIssues: normalizedProject.speechIssues ?? [],
          audioSettings: normalizedProject.audioSettings ?? DEFAULT_SMART_AUDIO_SETTINGS,
          mode: 'preview',
        }),
      });
      const data = await parseJsonSafely<{
        scenes?: SmartVideoScene[];
        speechIssues?: SpeechIssueCandidate[];
        proposedCuts?: Array<{
          sceneId: string;
          index: number;
          sourceStartSec: number;
          sourceEndSec: number;
          spokenText: string;
          cutReason: string;
        }>;
        removedSec?: number;
        cutCount?: number;
        error?: string;
      }>(res, 'خطا در تحلیل تپق‌ها و سکوت‌های اضافه.');
      if (!res.ok || !Array.isArray(data.scenes)) {
        throw new Error(data.error || 'خطا در تحلیل تپق‌ها و سکوت‌های اضافه.');
      }

      const proposedCuts = data.proposedCuts ?? [];
      if (proposedCuts.length === 0) {
        if (Array.isArray(data.speechIssues)) {
          onUpdateProject({
            ...normalizedProject,
            speechIssues: data.speechIssues,
          });
        }
        setCleanNotice(
          'تپق یا مکث طولانی جدیدی برای حذف پیدا نشد؛ صحبت طبیعی و تاکیدهای شما دست‌نخورده مونده.'
        );
        playUiSoundCue('success');
        return;
      }

      setPendingCleanReview({
        scenes: data.scenes,
        speechIssues: data.speechIssues,
        proposedCuts,
        selectedCutIds: proposedCuts.map((c) => c.sceneId),
        removedSec: data.removedSec ?? 0,
      });
      playUiSoundCue('ui_toggle');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'خطا در تحلیل تپق‌ها و مکث‌ها.'
      );
    } finally {
      setIsAutoCleaning(false);
    }
  }, [normalizedProject, onUpdateProject]);

  const handleApplyPendingCleanCuts = useCallback(async () => {
    if (!normalizedProject || !pendingCleanReview) return;
    playUiSoundCue('ui_click');
    setErrorMsg(null);
    pushUndoSnapshot(normalizedProject);

    const selectedSet = new Set(pendingCleanReview.selectedCutIds);
    const proposedIdSet = new Set(pendingCleanReview.proposedCuts.map((c) => c.sceneId));

    const reviewedScenes = pendingCleanReview.scenes.map((sc) => {
      if (!proposedIdSet.has(sc.id)) return sc;
      if (selectedSet.has(sc.id)) {
        return { ...sc, excluded: true };
      }
      return { ...sc, excluded: false, cutReason: undefined };
    });

    const nextIssues = (pendingCleanReview.speechIssues ?? normalizedProject.speechIssues ?? []).map(
      (iss) => {
        if (!proposedIdSet.has(iss.sceneId)) return iss;
        return {
          ...iss,
          status: selectedSet.has(iss.sceneId)
            ? ('approved_cut' as const)
            : ('kept' as const),
        };
      }
    );

    const updated = normalizeSmartVideoProject({
      ...normalizedProject,
      scenes: reviewedScenes,
      speechIssues: nextIssues,
    });

    const nextUrl = await requestBuildEditedAudio(updated);
    if (nextUrl) {
      lastAudioSignatureRef.current = buildAudioSignature(updated);
    }

    setPendingCleanReview(null);
    notifyPlayhead(0);
    playerRef.current?.seekTo(0);
    setCleanNotice(
      `${toPersianDigits(selectedSet.size)} برش تاییدشده به صورت غیرمخرب اعمال شد (هر زمان قابل بازگشت هست).`
    );
    playUiSoundCue('success');
  }, [
    normalizedProject,
    pendingCleanReview,
    pushUndoSnapshot,
    requestBuildEditedAudio,
    notifyPlayhead,
  ]);

  // ---------------------------------------------------------------------------
  // Stage 1: Generate Spoken Script
  // ---------------------------------------------------------------------------
  const handleGenerateScript = async (e: React.FormEvent) => {
    e.preventDefault();
    playUiSoundCue('ui_click');
    setErrorMsg(null);
    setIsGeneratingScript(true);

    try {
      const res = await fetch('/api/smart-video/generate-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicHint: topicHint.trim() || undefined,
          targetDurationSec,
          recentTopics,
        }),
      });
      const data = await parseJsonSafely<SmartVideoScript & { error?: string }>(
        res,
        'خطا در تولید متن گفتاری.'
      );
      if (!res.ok) {
        throw new Error(data.error || 'خطا در تولید متن گفتاری.');
      }
      setDraftScript({
        title: data.title,
        topicAngle: data.topicAngle,
        hook: data.hook,
        problem: data.problem,
        solution: data.solution,
        closing: data.closing,
        fullScript: data.fullScript,
        estimatedDurationSec: data.estimatedDurationSec,
        freshSources: data.freshSources,
        dedupNotice: data.dedupNotice,
      });
      playUiSoundCue('success');
      onBankChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در تولید متن گفتاری.');
    } finally {
      setIsGeneratingScript(false);
    }
  };

  const handleCopyScript = async () => {
    if (!draftScript) return;
    try {
      await navigator.clipboard.writeText(draftScript.fullScript);
      setCopiedScript(true);
      playUiSoundCue('ui_toggle');
      setTimeout(() => setCopiedScript(false), 1800);
    } catch {
      // ignore
    }
  };

  // ---------------------------------------------------------------------------
  // Stage 2: Unlimited-Size Chunked Video Upload + Long-Poll 429-Resilient Status
  // ---------------------------------------------------------------------------
  const uploadVideoBlobOrFile = async (file: Blob, filename: string) => {
    setErrorMsg(null);

    setIsUploading(true);
    setUploadProgressPct(1);
    setUploadStageLabel('آماده‌سازی ارسال فایل...');

    const safeParseJson = <T,>(rawText: string): T | null => {
      try {
        return JSON.parse(rawText) as T;
      } catch {
        return null;
      }
    };

    const uploadSingleChunk = (
      uploadId: string,
      chunkBlob: Blob,
      byteStart: number,
      totalBytes: number
    ) =>
      new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `/api/smart-video/upload-chunk/${encodeURIComponent(uploadId)}`, true);
        xhr.setRequestHeader('Content-Type', 'application/octet-stream');

        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && totalBytes > 0) {
            const uploadedSoFar = byteStart + ev.loaded;
            const pct = Math.max(1, Math.min(84, Math.round((uploadedSoFar / totalBytes) * 84)));
            setUploadProgressPct(pct);
          }
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve();
          } else {
            const parsed = safeParseJson<{ error?: string }>(xhr.responseText || '');
            const err = new Error(
              parsed?.error || `خطا در ارسال تکه فایل (کد ${xhr.status}).`
            ) as Error & { status?: number };
            err.status = xhr.status;
            reject(err);
          }
        };

        xhr.onerror = () => reject(new Error('اختلال شبکه هنگام ارسال فایل به سرور.'));
        xhr.send(chunkBlob);
      });

    try {
      const initRes = await fetch('/api/smart-video/upload-init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename, sizeBytes: file.size }),
      });
      const initText = await initRes.text();
      const initData = safeParseJson<{ uploadId?: string; maxChunkBytes?: number; error?: string }>(
        initText
      );
      if (!initRes.ok || !initData?.uploadId) {
        throw new Error(
          initData?.error || `خطا در شروع بارگذاری ویدیو (کد ${initRes.status}).`
        );
      }

      const uploadId = initData.uploadId;
      const chunkSize = Math.max(
        1024 * 1024,
        Math.min(16 * 1024 * 1024, initData.maxChunkBytes || 12 * 1024 * 1024)
      );
      const totalBytes = Math.max(1, file.size);
      const totalChunks = Math.max(1, Math.ceil(totalBytes / chunkSize));

      for (let chunkIdx = 0; chunkIdx < totalChunks; chunkIdx++) {
        const start = chunkIdx * chunkSize;
        const end = Math.min(totalBytes, start + chunkSize);
        const chunkBlob = file.slice(start, end);
        setUploadStageLabel(
          `ارسال بخش ${toPersianDigits(chunkIdx + 1)} از ${toPersianDigits(totalChunks)}...`
        );

        let sent = false;
        let lastErr: unknown;
        for (let attempt = 0; attempt < 6; attempt++) {
          try {
            await uploadSingleChunk(uploadId, chunkBlob, start, totalBytes);
            sent = true;
            break;
          } catch (err) {
            lastErr = err;
            const st = (err as { status?: number } | null)?.status;
            const isRateOrProxy = st === 429 || st === 502 || st === 503 || st === 504;
            const waitMs = isRateOrProxy
              ? Math.min(20000, 3500 * (attempt + 1))
              : 900 * (attempt + 1);
            await new Promise((r) => setTimeout(r, waitMs));
          }
        }
        if (!sent) {
          throw lastErr instanceof Error
            ? lastErr
            : new Error('ارسال بخشی از فایل ویدیو ناموفق بود.');
        }
      }

      setUploadProgressPct(86);
      setUploadStageLabel('شروع پردازش و نرمال‌سازی ویدیو روی سرور...');
      const finishRes = await fetch(
        `/api/smart-video/upload-finish/${encodeURIComponent(uploadId)}`,
        { method: 'POST' }
      );
      const finishText = await finishRes.text();
      const finishData = safeParseJson<{ status?: string; error?: string }>(finishText);
      if (!finishRes.ok) {
        throw new Error(
          finishData?.error || `خطا در شروع پردازش ویدیو (کد ${finishRes.status}).`
        );
      }

      // Long-poll status (~12s server wait per request) with 429-resilient exponential backoff
      let transientErrors = 0;
      let rateLimitHits = 0;
      let lastKnownPct = 86;
      const pollDeadline = Date.now() + 15 * 60 * 1000;

      while (Date.now() < pollDeadline) {
        let pollRes: Response;
        try {
          pollRes = await fetch(
            `/api/smart-video/upload-status/${encodeURIComponent(
              uploadId
            )}?wait=12000&lastPct=${lastKnownPct}`
          );
        } catch {
          transientErrors++;
          if (transientErrors > 10) {
            throw new Error('ارتباط با سرور هنگام پردازش ویدیو قطع شد.');
          }
          await new Promise((r) => setTimeout(r, 2500));
          continue;
        }

        if (pollRes.status === 429 || pollRes.status === 502 || pollRes.status === 503 || pollRes.status === 504) {
          rateLimitHits++;
          const retryHdr = Number(pollRes.headers.get('Retry-After'));
          const backoffMs =
            Number.isFinite(retryHdr) && retryHdr > 0
              ? Math.min(30000, retryHdr * 1000)
              : Math.min(20000, 4000 * Math.min(5, rateLimitHits));
          setUploadStageLabel('در حال پردازش ویدیو روی سرور...');
          await new Promise((r) => setTimeout(r, backoffMs));
          continue;
        }

        const pollText = await pollRes.text();
        const pollData = safeParseJson<{
          status?: string;
          progressPct?: number;
          stageLabel?: string;
          video?: SmartVideoMetadata;
          error?: string;
        }>(pollText);

        if (!pollRes.ok || !pollData) {
          transientErrors++;
          if (transientErrors > 10) {
            throw new Error(
              pollData?.error || `خطا در دریافت وضعیت پردازش ویدیو (کد ${pollRes.status}).`
            );
          }
          await new Promise((r) => setTimeout(r, 2500));
          continue;
        }
        transientErrors = 0;
        rateLimitHits = 0;

        if (typeof pollData.progressPct === 'number') {
          lastKnownPct = pollData.progressPct;
          setUploadProgressPct(pollData.progressPct);
        }
        if (pollData.stageLabel) {
          setUploadStageLabel(pollData.stageLabel);
        }

        if (pollData.status === 'done' && pollData.video) {
          setUploadedVideo(pollData.video);
          setMissingSourceVideo(false);
          setCurrentStage(3);
          playUiSoundCue('success');
          return;
        }
        if (pollData.status === 'error') {
          throw new Error(pollData.error || 'خطا در نرمال‌سازی یا پردازش فایل ویدیویی.');
        }

        await new Promise((r) => setTimeout(r, 1500));
      }

      throw new Error('زمان پردازش ویدیو بیش از حد طولانی شد. لطفاً دوباره امتحان کنید.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در بارگذاری یا پردازش ویدیو.');
    } finally {
      setIsUploading(false);
      setUploadProgressPct(null);
    }
  };

  const startCameraCapture = async () => {
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1080 }, height: { ideal: 1920 } },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      mediaStreamRef.current = stream;
      if (liveCamVideoRef.current) {
        liveCamVideoRef.current.srcObject = stream;
        void liveCamVideoRef.current.play();
      }

      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      recordChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        const blob = new Blob(recordChunksRef.current, { type: mime });
        void uploadVideoBlobOrFile(blob, `camera-${Date.now()}.webm`);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(350);
      setIsCameraRecording(true);
      setCameraRecordSec(0);
      recordTimerRef.current = window.setInterval(() => {
        setCameraRecordSec((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMsg('دسترسی به دوربین یا میکروفون داده نشد.');
    }
  };

  const stopCameraCapture = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    mediaRecorderRef.current?.stop();
    setIsCameraRecording(false);
  };

  // ---------------------------------------------------------------------------
  // Stage 3: Analyze Video/Audio with Gemini (Word Timestamps + Stumble Detection)
  // ---------------------------------------------------------------------------
  const handleAnalyzeVideo = async () => {
    const targetVideo = uploadedVideo ?? normalizedProject?.video;
    if (!targetVideo) {
      setErrorMsg('ابتدا ویدیو را بارگذاری یا ضبط کنید.');
      return;
    }

    playUiSoundCue('ui_click');
    setErrorMsg(null);
    setCleanNotice(null);
    setIsAnalyzing(true);
    setAnalyzeStageLabel('شروع تحلیل گفتار و طراحی صحنه‌ها...');

    try {
      const startRes = await fetch('/api/smart-video/analyze-start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          video: targetVideo,
          scriptContext: draftScript?.fullScript,
        }),
      });
      const startData = await parseJsonSafely<{
        jobId?: string;
        progressPct?: number;
        stageLabel?: string;
        error?: string;
      }>(startRes, 'خطا در شروع تحلیل ویدیو.');

      if (!startRes.ok || !startData.jobId) {
        throw new Error(startData.error || 'خطا در شروع تحلیل گفتار و ویدیو.');
      }
      if (startData.stageLabel) {
        setAnalyzeStageLabel(startData.stageLabel);
      }

      const jobId = startData.jobId;
      let transientErrors = 0;
      let rateLimitHits = 0;
      let lastKnownPct =
        typeof startData.progressPct === 'number' ? startData.progressPct : 4;
      const pollDeadline = Date.now() + 15 * 60 * 1000;

      type AnalyzePayload = {
        title?: string;
        topicAngle?: string;
        credibilityLabel?: SmartVideoProject['credibilityLabel'];
        fullTranscript?: string;
        transcriptWords?: SmartVideoWordTiming[];
        speechIssues?: SpeechIssueCandidate[];
        scenes?: SmartVideoScene[];
      };
      let data: AnalyzePayload | null = null;

      while (Date.now() < pollDeadline) {
        let pollRes: Response;
        let pollData: {
          status?: string;
          progressPct?: number;
          stageLabel?: string;
          result?: AnalyzePayload;
          error?: string;
        };
        try {
          pollRes = await fetch(
            `/api/smart-video/analyze-status/${encodeURIComponent(
              jobId
            )}?wait=12000&lastPct=${lastKnownPct}`
          );
          if (
            pollRes.status === 429 ||
            pollRes.status === 502 ||
            pollRes.status === 503 ||
            pollRes.status === 504
          ) {
            rateLimitHits++;
            const retryHdr = Number(pollRes.headers.get('Retry-After'));
            const backoffMs =
              Number.isFinite(retryHdr) && retryHdr > 0
                ? Math.min(30000, retryHdr * 1000)
                : Math.min(20000, 4000 * Math.min(5, rateLimitHits));
            await new Promise((r) => setTimeout(r, backoffMs));
            continue;
          }
          pollData = await parseJsonSafely<{
            status?: string;
            progressPct?: number;
            stageLabel?: string;
            result?: AnalyzePayload;
            error?: string;
          }>(pollRes, 'خطا در دریافت وضعیت تحلیل ویدیو.');
          if (!pollRes.ok) {
            throw new Error(
              pollData.error || `خطا در دریافت وضعیت تحلیل (کد ${pollRes.status}).`
            );
          }
          transientErrors = 0;
          rateLimitHits = 0;
        } catch (pollErr) {
          transientErrors++;
          if (transientErrors > 10) {
            throw pollErr instanceof Error
              ? pollErr
              : new Error('ارتباط با سرور هنگام تحلیل ویدیو قطع شد.');
          }
          await new Promise((r) => setTimeout(r, 2500));
          continue;
        }

        if (typeof pollData.progressPct === 'number') {
          lastKnownPct = pollData.progressPct;
        }
        if (pollData.stageLabel) {
          setAnalyzeStageLabel(pollData.stageLabel);
        }

        if (pollData.status === 'done' && pollData.result) {
          data = pollData.result;
          break;
        }
        if (pollData.status === 'error') {
          throw new Error(pollData.error || 'خطا در تحلیل گفتار و ویدیو.');
        }

        await new Promise((r) => setTimeout(r, 1200));
      }

      if (!data || !Array.isArray(data.scenes)) {
        throw new Error('تحلیل گفتار و ویدیو به نتیجه نرسید؛ لطفاً دوباره امتحان کنید.');
      }

      const newProject = normalizeSmartVideoProject({
        id: `svp-${Date.now()}`,
        createdAt: new Date().toISOString(),
        title: data.title || draftScript?.title || 'تدوین هوشمند ویدیو',
        topicAngle: data.topicAngle || draftScript?.topicAngle || data.title || '',
        credibilityLabel: data.credibilityLabel ?? 'تحلیل فنی',
        style: 'luxury_kinetic_typography',
        colorPalette: 'champagne_midnight',
        previewQuality: 'balanced',
        script: draftScript ?? undefined,
        video: targetVideo,
        fullTranscript: data.fullTranscript || '',
        transcriptWords: data.transcriptWords,
        speechIssues: data.speechIssues ?? [],
        originalScenesSnapshot: data.scenes,
        scenes: data.scenes,
        subtitleSettings: { ...DEFAULT_SUBTITLE_SETTINGS },
        audioSettings: { ...DEFAULT_SMART_AUDIO_SETTINGS },
        totalEditedDurationSec: targetVideo.durationSec,
        stepCompleted: 4,
      });

      lastAudioSignatureRef.current = '';
      onSaveProject(newProject);
      setSelectedSceneId(newProject.scenes[0]?.id ?? null);
      setCurrentStage(4);
      playUiSoundCue('success');
      onBankChanged?.();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'خطا در تحلیل ویدیوی کاربر.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Stage 5: Execute Auto-Edit & Advance to Clean Stage 6 Screening Room
  // ---------------------------------------------------------------------------
  const handleStartAutoEdit = async () => {
    if (!normalizedProject) return;
    playUiSoundCue('ui_click');
    setErrorMsg(null);
    const url = await requestBuildEditedAudio(normalizedProject);
    if (url) {
      lastAudioSignatureRef.current = buildAudioSignature(normalizedProject);
      setPreviewMode('edited');
      notifyPlayhead(0);
      setCurrentStage(6);
      playUiSoundCue('success');
    }
  };

  // ---------------------------------------------------------------------------
  // Unified Scene & Project Mutation Handlers (with Optional Undo History)
  // ---------------------------------------------------------------------------
  const handleUpdateProjectPatch = useCallback(
    (patch: Partial<SmartVideoProject>, recordHistory = false) => {
      if (!normalizedProject) return;
      if (recordHistory) pushUndoSnapshot(normalizedProject);
      onUpdateProject({ ...normalizedProject, ...patch });
    },
    [normalizedProject, pushUndoSnapshot, onUpdateProject]
  );

  const handleUpdateScene = useCallback(
    (sceneId: string, patch: Partial<SmartVideoScene>, recordHistory = false) => {
      if (!normalizedProject) return;
      if (recordHistory) pushUndoSnapshot(normalizedProject);
      const nextScenes = normalizedProject.scenes.map((sc) =>
        sc.id === sceneId ? { ...sc, ...patch } : sc
      );
      const { totalEditedDurationSec } = computeSmartVideoTimelineSlots(nextScenes, 30);
      onUpdateProject({
        ...normalizedProject,
        scenes: nextScenes,
        totalEditedDurationSec,
      });
    },
    [normalizedProject, pushUndoSnapshot, onUpdateProject]
  );

  const handleReplaceAllScenes = useCallback(
    (nextScenes: SmartVideoScene[], nextIssues?: SpeechIssueCandidate[]) => {
      if (!normalizedProject) return;
      pushUndoSnapshot(normalizedProject);
      const reindexed = nextScenes.map((s, i) => ({ ...s, index: i + 1 }));
      const { totalEditedDurationSec } = computeSmartVideoTimelineSlots(reindexed, 30);
      onUpdateProject({
        ...normalizedProject,
        scenes: reindexed,
        speechIssues: nextIssues ?? normalizedProject.speechIssues,
        totalEditedDurationSec,
      });
    },
    [normalizedProject, pushUndoSnapshot, onUpdateProject]
  );

  const handleRestoreOriginalSnapshot = useCallback(() => {
    if (!normalizedProject?.originalScenesSnapshot?.length) return;
    pushUndoSnapshot(normalizedProject);
    const restored = normalizedProject.originalScenesSnapshot.map((sc, idx) => ({
      ...sc,
      index: idx + 1,
      excluded: false,
      cutReason: undefined,
    }));
    const resetIssues = (normalizedProject.speechIssues ?? []).map((iss) => ({
      ...iss,
      status: 'pending_review' as const,
    }));
    const { totalEditedDurationSec } = computeSmartVideoTimelineSlots(restored, 30);
    onUpdateProject({
      ...normalizedProject,
      scenes: restored,
      speechIssues: resetIssues,
      totalEditedDurationSec,
    });
    setCleanNotice('نسخه اولیه استوری‌بورد و برش‌ها با موفقیت بازیابی شد.');
    playUiSoundCue('success');
  }, [normalizedProject, pushUndoSnapshot, onUpdateProject]);

  const handleReorderScene = useCallback(
    (sceneId: string, direction: 'up' | 'down') => {
      if (!normalizedProject) return;
      const idx = normalizedProject.scenes.findIndex((s) => s.id === sceneId);
      if (idx < 0) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= normalizedProject.scenes.length) return;

      pushUndoSnapshot(normalizedProject);
      const copy = [...normalizedProject.scenes];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      const reindexed = copy.map((s, i) => ({ ...s, index: i + 1 }));
      onUpdateProject({ ...normalizedProject, scenes: reindexed });
      playUiSoundCue('ui_click');
    },
    [normalizedProject, pushUndoSnapshot, onUpdateProject]
  );

  const handleSplitScene = useCallback(
    (sceneId: string) => {
      if (!normalizedProject) return;
      const idx = normalizedProject.scenes.findIndex((s) => s.id === sceneId);
      if (idx < 0) return;
      const orig = normalizedProject.scenes[idx];
      const span = orig.sourceEndSec - orig.sourceStartSec;
      if (span < 1.6) {
        setErrorMsg('طول این صحنه برای تقسیم حداقل باید ۱.۶ ثانیه باشه.');
        return;
      }

      pushUndoSnapshot(normalizedProject);
      const mid = Number(((orig.sourceStartSec + orig.sourceEndSec) / 2).toFixed(2));
      const words = orig.words ?? [];
      const firstHalfWords = words.filter((w) => (w.startSec + w.endSec) / 2 <= mid);
      const secondHalfWords = words.filter((w) => (w.startSec + w.endSec) / 2 > mid);

      const firstText = firstHalfWords.map((w) => w.text).join(' ').trim();
      const secondText = secondHalfWords.map((w) => w.text).join(' ').trim();

      const firstScene: SmartVideoScene = {
        ...orig,
        sourceEndSec: mid,
        spokenText: firstText,
        words: reconcileSceneWordTimings(
          firstText,
          firstHalfWords,
          orig.sourceStartSec,
          mid,
          orig.keywords
        ),
      };

      const secondScene: SmartVideoScene = {
        ...orig,
        id: `sv-scene-${Date.now()}-split`,
        sourceStartSec: mid,
        visualMode:
          orig.visualMode === 'user_full'
            ? 'pip_corner'
            : orig.visualMode === 'motion_full'
            ? 'split_focus'
            : 'user_with_overlay',
        spokenText: secondText,
        words: reconcileSceneWordTimings(
          secondText,
          secondHalfWords,
          mid,
          orig.sourceEndSec,
          orig.keywords
        ),
      };

      const nextScenes = [
        ...normalizedProject.scenes.slice(0, idx),
        firstScene,
        secondScene,
        ...normalizedProject.scenes.slice(idx + 1),
      ].map((s, i) => ({ ...s, index: i + 1 }));

      const { totalEditedDurationSec } = computeSmartVideoTimelineSlots(nextScenes, 30);
      onUpdateProject({
        ...normalizedProject,
        scenes: nextScenes,
        totalEditedDurationSec,
      });
      playUiSoundCue('ui_toggle');
    },
    [normalizedProject, pushUndoSnapshot, onUpdateProject]
  );

  const handleMergeSceneNext = useCallback(
    (sceneId: string) => {
      if (!normalizedProject) return;
      const idx = normalizedProject.scenes.findIndex((s) => s.id === sceneId);
      if (idx < 0 || idx >= normalizedProject.scenes.length - 1) return;

      pushUndoSnapshot(normalizedProject);
      const a = normalizedProject.scenes[idx];
      const b = normalizedProject.scenes[idx + 1];
      const combinedStart = Math.min(a.sourceStartSec, b.sourceStartSec);
      const combinedEnd = Math.max(a.sourceEndSec, b.sourceEndSec);
      const combinedWords = [...(a.words ?? []), ...(b.words ?? [])];
      const masterPool =
        normalizedProject.transcriptWords && normalizedProject.transcriptWords.length > 0
          ? normalizedProject.transcriptWords
          : combinedWords;

      const synced = syncSceneContentToSourceRange(
        {
          ...a,
          keywords: Array.from(new Set([...(a.keywords ?? []), ...(b.keywords ?? [])])),
        },
        combinedStart,
        combinedEnd,
        masterPool
      );

      const nextScenes = [
        ...normalizedProject.scenes.slice(0, idx),
        synced,
        ...normalizedProject.scenes.slice(idx + 2),
      ].map((s, i) => ({ ...s, index: i + 1 }));

      const { totalEditedDurationSec } = computeSmartVideoTimelineSlots(nextScenes, 30);
      onUpdateProject({
        ...normalizedProject,
        scenes: nextScenes,
        totalEditedDurationSec,
      });
      setSelectedSceneId(synced.id);
      playUiSoundCue('ui_toggle');
    },
    [normalizedProject, pushUndoSnapshot, onUpdateProject]
  );

  const handleToggleExcludeScene = useCallback(
    (sceneId: string) => {
      if (!normalizedProject) return;
      const activeCount = normalizedProject.scenes.filter((s) => !s.excluded).length;
      const target = normalizedProject.scenes.find((s) => s.id === sceneId);
      if (target && !target.excluded && activeCount <= 1) {
        setErrorMsg('حداقل یک صحنه فعال باید در ویدیو باقی بمونه.');
        return;
      }
      handleUpdateScene(sceneId, { excluded: !target?.excluded }, true);
      playUiSoundCue('ui_click');
    },
    [normalizedProject, handleUpdateScene]
  );

  // Independent per-scene AI visual regeneration with AbortController (never locks/freezes UI)
  const handleRegenerateSingleScene = useCallback(
    async (sceneId: string) => {
      if (!normalizedProject) return;
      const target = normalizedProject.scenes.find((s) => s.id === sceneId);
      if (!target) return;

      regenAbortMapRef.current.get(sceneId)?.abort();
      const controller = new AbortController();
      regenAbortMapRef.current.set(sceneId, controller);

      playUiSoundCue('ui_click');
      setErrorMsg(null);
      setRegeneratingSceneId(sceneId);

      try {
        const res = await fetch('/api/smart-video/regenerate-scene', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            projectTitle: normalizedProject.title,
            targetScene: target,
          }),
        });
        const data = await parseJsonSafely<Partial<SmartVideoScene> & { error?: string }>(
          res,
          'خطا در بازتولید گرافیک صحنه.'
        );
        if (!res.ok) {
          throw new Error(data.error || 'خطا در بازتولید گرافیک صحنه.');
        }

        handleUpdateScene(
          sceneId,
          {
            conceptNote: data.conceptNote ?? target.conceptNote,
            visualMode: (data.visualMode as SmartVideoVisualMode) ?? target.visualMode,
            visualArchetype: data.visualArchetype ?? target.visualArchetype,
            graphicPosition: data.graphicPosition ?? target.graphicPosition,
            kicker: data.kicker ?? target.kicker,
            headline: data.headline ?? target.headline,
            subline: data.subline ?? target.subline,
            diagramNodes: data.diagramNodes ?? target.diagramNodes,
            accentMetricLabel: data.accentMetricLabel ?? target.accentMetricLabel,
            svgIconId: data.svgIconId ?? target.svgIconId,
            soundEvent: data.soundEvent ?? target.soundEvent,
          },
          true
        );
        playUiSoundCue('success');
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setErrorMsg(err instanceof Error ? err.message : 'خطا در بازسازی صحنه.');
      } finally {
        regenAbortMapRef.current.delete(sceneId);
        setRegeneratingSceneId((curr) => (curr === sceneId ? null : curr));
      }
    },
    [normalizedProject, handleUpdateScene]
  );

  // ---------------------------------------------------------------------------
  // Stage 8: Final MP4 Render via Remotion + FFmpeg
  // ---------------------------------------------------------------------------
  const handleExportFinalMp4 = async () => {
    if (!normalizedProject || !normalizedProject.video?.videoId) return;
    playUiSoundCue('ui_click');
    setErrorMsg(null);
    setCurrentStage(8);
    setExportState({
      active: true,
      pct: 4,
      label: 'شروع رندر نهایی ۱۰۸۰×۱۹۲۰...',
    });

    try {
      const startRes = await fetch('/api/smart-video/export-mp4', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project: normalizedProject }),
      });
      const startData = await parseJsonSafely<{
        jobId?: string;
        progressPct?: number;
        stageLabel?: string;
        error?: string;
      }>(startRes, 'خطا در شروع خروجی MP4.');
      if (!startRes.ok || !startData.jobId) {
        throw new Error(startData.error || 'خطا در شروع خروجی MP4.');
      }

      const jobId = startData.jobId;
      let done = false;
      let transientErrors = 0;
      let rateLimitHits = 0;
      let lastKnownPct = 4;
      while (!done) {
        let pollData: {
          status: string;
          progressPct: number;
          stageLabel: string;
          error?: string;
        };
        try {
          const pollRes = await fetch(
            `/api/smart-video/export-mp4/${encodeURIComponent(
              jobId
            )}?wait=12000&lastPct=${lastKnownPct}`
          );
          if (pollRes.status === 429 || pollRes.status === 502 || pollRes.status === 503 || pollRes.status === 504) {
            rateLimitHits++;
            const backoffMs = Math.min(20000, 4000 * Math.min(5, rateLimitHits));
            await new Promise((r) => setTimeout(r, backoffMs));
            continue;
          }
          pollData = await parseJsonSafely<{
            status: string;
            progressPct: number;
            stageLabel: string;
            error?: string;
          }>(pollRes, 'خطا در دریافت وضعیت رندر از سرور.');
          if (!pollRes.ok) {
            transientErrors++;
            if (transientErrors > 10) {
              throw new Error(pollData.error || 'خطا در دریافت وضعیت رندر از سرور.');
            }
            await new Promise((r) => setTimeout(r, 2500));
            continue;
          }
          transientErrors = 0;
          rateLimitHits = 0;
        } catch (pollErr) {
          transientErrors++;
          if (transientErrors > 10) throw pollErr;
          await new Promise((r) => setTimeout(r, 2500));
          continue;
        }
        if (typeof pollData.progressPct === 'number') {
          lastKnownPct = pollData.progressPct;
        }
        setExportState({
          active: true,
          pct: pollData.progressPct ?? 30,
          label: pollData.stageLabel || 'در حال رندر فریم‌ها...',
        });

        if (pollData.status === 'done') {
          done = true;
          const dlRes = await fetch(
            `/api/smart-video/export-mp4/${encodeURIComponent(jobId)}/download`
          );
          if (!dlRes.ok) throw new Error('خطا در دریافت فایل نهایی MP4.');
          const blob = await dlRes.blob();
          triggerBlobDownload(blob, 'ravi-smart-video-1080x1920.mp4');
          onBankChanged?.();
          playUiSoundCue('success');
        } else if (pollData.status === 'error') {
          throw new Error(pollData.error || 'خطا در رندر نهایی MP4.');
        } else {
          await new Promise((r) => setTimeout(r, 1500));
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در خروجی نهایی MP4.');
    } finally {
      setExportState({ active: false, pct: 0, label: '' });
    }
  };

  // Transport helpers
  const handleTogglePlay = useCallback(() => {
    if (!playerRef.current) return;
    if (isPlaying) playerRef.current.pause();
    else playerRef.current.play();
  }, [isPlaying]);

  const handleSeekFrame = useCallback(
    (frame: number) => {
      const clamped = Math.max(
        0,
        Math.min(Math.max(1, timelineInfo.totalDurationInFrames - 1), frame)
      );
      notifyPlayhead(clamped);
      playerRef.current?.seekTo(clamped);
    },
    [notifyPlayhead, timelineInfo.totalDurationInFrames]
  );

  const handleToggleMute = useCallback(() => {
    setIsMuted((m) => {
      const next = !m;
      if (playerRef.current) {
        if (next) playerRef.current.mute();
        else playerRef.current.unmute();
      }
      return next;
    });
  }, []);

  const activeVideoMeta = uploadedVideo ?? normalizedProject?.video ?? null;
  const activeQuality = normalizedProject?.previewQuality ?? 'balanced';
  const qualityBoxClass =
    PREVIEW_QUALITY_OPTIONS.find((q) => q.id === activeQuality)?.maxWidthClass ??
    'max-w-[330px]';

  const speechIssues = normalizedProject?.speechIssues ?? [];
  const autoCutIssueCount = speechIssues.filter((i) => i.status === 'auto_cut').length;
  const pendingIssueCount = speechIssues.filter((i) => i.status === 'pending_review').length;

  return (
    <div className="space-y-6">
      {/* 8-Step Guided Workflow Bar */}
      <section className="rounded-2xl border border-white/10 bg-[#0B1120] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
          <div>
            <h2 className="text-base font-bold text-[#F4EFE6]">
              تدوین هوشمند ویدیو و موشن‌گرافیک آموزشی
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              ویدیوی واقعی شما با هر مدت زمانی، همراه با تشخیص تپق، استوری‌بورد قابل ویرایش، تایم‌لاین ۷ ترک و زیرنویس کلمه‌ای فارسی به ریلز ۱۰۸۰×۱۹۲۰ تبدیل میشه.
            </p>
          </div>
          {normalizedProject && (
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium tabular-nums">
              <span className="text-emerald-300">
                نمایش چهره: {toPersianDigits(facePresenceStats.pct)}٪
              </span>
              <span className="text-[#C9A96E]">
                خروجی فعلی: {toPersianDigits(timelineInfo.totalEditedDurationSec.toFixed(1))} ثانیه ·{' '}
                {toPersianDigits(timelineInfo.slots.length)} صحنه فعال
              </span>
            </div>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-8">
          {WORKFLOW_STEPS.map((st) => {
            const isCurrent = currentStage === st.id;
            const isReachable =
              st.id <= 2 ||
              (st.id === 3 && Boolean(activeVideoMeta)) ||
              (st.id >= 4 && Boolean(normalizedProject?.scenes?.length));
            return (
              <button
                key={st.id}
                type="button"
                disabled={!isReachable}
                onClick={() => setCurrentStage(st.id)}
                className={`rounded-xl border px-2.5 py-2 text-center text-[11px] font-semibold transition-all ${
                  isCurrent
                    ? 'border-[#C9A96E] bg-[#C9A96E]/20 text-[#F4EFE6]'
                    : isReachable
                    ? 'border-white/10 bg-[#070B14] text-slate-300 hover:border-white/25'
                    : 'border-white/5 bg-[#070B14]/40 text-slate-600 cursor-not-allowed'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>
      </section>

      {errorMsg && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-500/35 bg-red-950/35 p-4 text-xs text-red-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          <span className="flex-1">{errorMsg}</span>
        </div>
      )}

      {cleanNotice && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-950/35 p-4 text-xs text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span className="flex-1">{cleanNotice}</span>
        </div>
      )}

      {missingSourceVideo && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-950/35 p-4 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              فایل ویدیوی اصلی این پروژه قدیمی روی سرور در دسترس نیست (احتمالاً پس از ری‌استارت محیط پاک شده). لطفاً ویدیو را مجدد بارگذاری کنید.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCurrentStage(2)}
            className="rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-[#070B14] hover:bg-amber-400"
          >
            بارگذاری مجدد ویدیو
          </button>
        </div>
      )}

      {pendingCleanReview && (
        <div className="space-y-3 rounded-2xl border border-[#C9A96E]/50 bg-[#0B1120] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-xs font-bold text-[#C9A96E]">
                بررسی و تایید برش‌های پیشنهادی قبل از حذف ({toPersianDigits(pendingCleanReview.proposedCuts.length)} مورد)
              </h4>
              <p className="mt-0.5 text-[11px] text-slate-400">
                فقط مواردی که تیک خورده باشند به صورت غیرمخرب کنار گذاشته میشن؛ تکرارهای تاکیدی و کلمات مهم رو میتونید از لیست خارج کنید.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPendingCleanReview(null)}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-[11px] text-slate-300 hover:text-white"
              >
                انصراف
              </button>
              <button
                type="button"
                disabled={isRebuildingAudio}
                onClick={() => void handleApplyPendingCleanCuts()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#C9A96E] px-3.5 py-1.5 text-[11px] font-bold text-[#070B14] hover:bg-[#D8BA82] disabled:opacity-50"
              >
                {isRebuildingAudio ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>تایید و اعمال برش‌های انتخابی</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {pendingCleanReview.proposedCuts.map((cut) => {
              const checked = pendingCleanReview.selectedCutIds.includes(cut.sceneId);
              return (
                <label
                  key={cut.sceneId}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs ${
                    checked
                      ? 'border-amber-400/50 bg-amber-500/10'
                      : 'border-white/10 bg-[#070B14]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      const nextSelected = e.target.checked
                        ? [...pendingCleanReview.selectedCutIds, cut.sceneId]
                        : pendingCleanReview.selectedCutIds.filter((id) => id !== cut.sceneId);
                      setPendingCleanReview({
                        ...pendingCleanReview,
                        selectedCutIds: nextSelected,
                      });
                    }}
                    className="mt-0.5 h-4 w-4 accent-[#C9A96E]"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                      <span className="font-semibold text-amber-300">{cut.cutReason}</span>
                      <span className="text-slate-400">
                        {toPersianDigits(cut.sourceStartSec.toFixed(1))} تا{' '}
                        {toPersianDigits(cut.sourceEndSec.toFixed(1))} ثانیه
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-slate-300">
                      {cut.spokenText ? `«${cut.spokenText}»` : 'سکوت بدون گفتار'}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* STAGE 1: Script Generation */}
      {currentStage === 1 && (
        <section className="space-y-5 rounded-2xl border border-white/10 bg-[#0B1120] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#F4EFE6]">
                مرحله ۱: تولید متن گفتاری برای جلوی دوربین
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                متن با ساختار Hook، مسئله، راهکار و جمع‌بندی آماده میشه. اگر ویدیو رو از قبل ضبط کردید، مستقیم برید مرحله بعد.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCurrentStage(2)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C9A96E]/45 bg-[#C9A96E]/10 px-3.5 py-2 text-xs font-semibold text-[#C9A96E] hover:bg-[#C9A96E]/20"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>ویدیو رو از قبل دارم (رد شدن به بارگذاری)</span>
            </button>
          </div>

          <form onSubmit={handleGenerateScript} className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs text-slate-300">
                موضوع دلخواه (اختیاری — خالی بگذارید موضوع تازه پیشنهاد میشه)
              </label>
              <input
                type="text"
                value={topicHint}
                onChange={(e) => setTopicHint(e.target.value)}
                placeholder="مثلاً: اتصال هوش مصنوعی به صندوق فروشگاهی و انبار لاوین گالری..."
                className="w-full rounded-xl border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-xs text-[#F4EFE6] placeholder:text-slate-500 focus:border-[#C9A96E] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-slate-300 tabular-nums">
                زمان پیشنهادی متن: {toPersianDigits(targetDurationSec)} ثانیه
              </label>
              <input
                type="range"
                min={20}
                max={90}
                step={5}
                value={targetDurationSec}
                onChange={(e) => setTargetDurationSec(Number(e.target.value))}
                className="mt-2.5 w-full accent-[#C9A96E]"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={isGeneratingScript}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C9A96E] px-4 py-2.5 text-xs font-bold text-[#070B14] hover:bg-[#D8BA82] disabled:opacity-50"
              >
                {isGeneratingScript ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>در حال نگارش متن...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>تولید متن گفتاری</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {draftScript && (
            <div className="space-y-4 rounded-xl border border-white/10 bg-[#070B14] p-5">
              {draftScript.dedupNotice && (
                <div className="flex items-center gap-2 rounded-lg border border-[#C9A96E]/35 bg-[#C9A96E]/10 px-3 py-2 text-xs text-[#F4EFE6]">
                  <Info className="h-4 w-4 shrink-0 text-[#C9A96E]" />
                  <span>{toPersianDigits(draftScript.dedupNotice)}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-[#C9A96E]">{draftScript.title}</h4>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyScript()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-slate-200 hover:border-[#C9A96E]"
                  >
                    {copiedScript ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span>کپی شد</span>
                      </>
                    ) : (
                      <>
                        <ClipboardCopy className="h-3.5 w-3.5" />
                        <span>کپی کل متن</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentStage(2)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#C9A96E] px-3.5 py-1.5 text-xs font-bold text-[#070B14] hover:bg-[#D8BA82]"
                  >
                    <span>آماده ضبط / بارگذاری ویدیو</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {(
                  [
                    { key: 'hook', label: '۱) قلاب شروع (Hook)' },
                    { key: 'problem', label: '۲) بیان مسئله' },
                    { key: 'solution', label: '۳) راهکار و تجربه واقعی' },
                    { key: 'closing', label: '۴) جمع‌بندی و دعوت' },
                  ] as const
                ).map((part) => (
                  <div key={part.key}>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                      {part.label}
                    </label>
                    <textarea
                      rows={3}
                      value={draftScript[part.key]}
                      onChange={(e) => {
                        const updated = { ...draftScript, [part.key]: e.target.value };
                        updated.fullScript = [
                          updated.hook,
                          updated.problem,
                          updated.solution,
                          updated.closing,
                        ]
                          .filter(Boolean)
                          .join('\n\n');
                        setDraftScript(updated);
                      }}
                      className="w-full rounded-xl border border-white/10 bg-[#0B1120] p-3 text-xs leading-relaxed text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              {draftScript.freshSources && draftScript.freshSources.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 text-[11px] text-slate-400">
                  <span>منابع به‌روز موضوع:</span>
                  {draftScript.freshSources.map((src, sIdx) => (
                    <a
                      key={`${src.uri}-${sIdx}`}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#C9A96E] hover:underline"
                    >
                      <span>{src.title}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* STAGE 2: Video Upload or Live Camera Recording */}
      {currentStage === 2 && (
        <section className="space-y-5 rounded-2xl border border-white/10 bg-[#0B1120] p-6">
          <div>
            <h3 className="text-base font-bold text-[#F4EFE6]">
              مرحله ۲: بارگذاری فایل ویدیویی یا ضبط مستقیم جلوی دوربین
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              هیچ محدودیت ۱۵ ثانیه‌ای وجود نداره؛ ویدیوهای ۳۰، ۶۰ یا بیشتر مستقیماً با استریم دیسک و بدون افت کیفیت پردازش میشن.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Upload Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void uploadVideoBlobOrFile(f, f.name);
              }}
              className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
                dragActive
                  ? 'border-[#C9A96E] bg-[#C9A96E]/10'
                  : 'border-white/15 bg-[#070B14] hover:border-[#C9A96E]/50'
              }`}
            >
              <Upload className="mb-3 h-9 w-9 text-[#C9A96E]" />
              <p className="text-sm font-semibold text-[#F4EFE6]">
                فایل ویدیوی ضبط‌شده را اینجا بکشید یا انتخاب کنید
              </p>
              <p className="mt-1 text-xs text-slate-400">
                پشتیبانی از MP4 · MOV · WebM · MKV (بدون محدودیت حجم و مدت زمان)
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/quicktime,video/webm,video/x-matroska,.mp4,.mov,.webm,.mkv,.m4v"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void uploadVideoBlobOrFile(f, f.name);
                }}
              />

              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#C9A96E] px-5 py-2.5 text-xs font-bold text-[#070B14] hover:bg-[#D8BA82] disabled:opacity-50"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span className="tabular-nums">
                      {toPersianDigits(uploadStageLabel)} ({toPersianDigits(uploadProgressPct ?? 95)}٪)
                    </span>
                  </>
                ) : (
                  <>
                    <Video className="h-4 w-4" />
                    <span>انتخاب فایل ویدیو</span>
                  </>
                )}
              </button>

              {isUploading && uploadProgressPct !== null && (
                <div className="mt-4 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-[#C9A96E] transition-all"
                    style={{ width: `${uploadProgressPct}%` }}
                  />
                </div>
              )}
            </div>

            {/* Optional Browser Camera Recorder */}
            <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#070B14] p-5">
              <div>
                <h4 className="flex items-center gap-2 text-xs font-bold text-[#F4EFE6]">
                  <Camera className="h-4 w-4 text-[#C9A96E]" />
                  <span>ضبط مستقیم با وب‌کم و میکروفون (اختیاری)</span>
                </h4>
                <p className="mt-1 text-[11px] text-slate-400">
                  اگر متن مرحله ۱ رو آماده کردید، میتونید همین‌جا جلوی دوربین ضبط کنید تا خودکار بارگذاری بشه.
                </p>
              </div>

              <div className="my-3 overflow-hidden rounded-xl border border-white/10 bg-black aspect-video flex items-center justify-center">
                <video
                  ref={liveCamVideoRef}
                  muted
                  playsInline
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                {!isCameraRecording ? (
                  <button
                    type="button"
                    disabled={isUploading}
                    onClick={() => void startCameraCapture()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-[#F4EFE6] hover:border-[#C9A96E]"
                  >
                    <Camera className="h-4 w-4 text-[#C9A96E]" />
                    <span>شروع ضبط دوربین</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopCameraCapture}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-red-500 tabular-nums"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>پایان ضبط ({toPersianDigits(cameraRecordSec)} ثانیه)</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {activeVideoMeta && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
              <div className="space-y-1 text-xs">
                <p className="font-bold text-emerald-300">
                  ویدیو آماده تحلیل است: {activeVideoMeta.originalFilename}
                </p>
                <p className="text-slate-300 tabular-nums">
                  مدت دقیق: {toPersianDigits(activeVideoMeta.durationSec.toFixed(1))} ثانیه · ابعاد:{' '}
                  {toPersianDigits(activeVideoMeta.width)}×{toPersianDigits(activeVideoMeta.height)} ·{' '}
                  {toPersianDigits(activeVideoMeta.fps)} فریم بر ثانیه
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCurrentStage(3)}
                className="rounded-xl bg-[#C9A96E] px-4 py-2 text-xs font-bold text-[#070B14] hover:bg-[#D8BA82]"
              >
                مرحله بعد: تحلیل ویدیو
              </button>
            </div>
          )}
        </section>
      )}

      {/* STAGE 3: Gemini Speech Analysis, Word Timestamps & Stumble Detection */}
      {currentStage === 3 && activeVideoMeta && (
        <section className="space-y-5 rounded-2xl border border-white/10 bg-[#0B1120] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-[#F4EFE6]">
                مرحله ۳: تحلیل گفتار واقعی، زمان‌بندی کلمات و تشخیص تپق
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                صدای واقعی شما کلمه‌به‌کلمه زمان‌بندی میشه، تپق‌ها و شروع مجدد جملات شناسایی میشن و موارد مطمئن برای پاکسازی پیشنهاد داده میشن (بدون حذف تاکیدهای عمدی).
              </p>
            </div>

            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => void handleAnalyzeVideo()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#C9A96E] px-5 py-2.5 text-xs font-bold text-[#070B14] hover:bg-[#D8BA82] disabled:opacity-50"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{analyzeStageLabel}</span>
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" />
                  <span>
                    {normalizedProject
                      ? 'تحلیل مجدد ویدیو'
                      : 'شروع تحلیل هوشمند ویدیو'}
                  </span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="overflow-hidden rounded-xl border border-white/10 bg-black">
              {mediaChecked && !missingSourceVideo ? (
                <video
                  controls
                  src={activeVideoMeta.mediaUrl}
                  className="max-h-80 w-full object-contain"
                />
              ) : (
                <div className="flex h-60 items-center justify-center px-4 text-center text-xs text-slate-400">
                  فایل ویدیوی خام روی سرور موجود نیست؛ لطفاً ویدیو را مجدد بارگذاری کنید.
                </div>
              )}
            </div>

            <div className="lg:col-span-2 rounded-xl border border-white/10 bg-[#070B14] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#C9A96E]">
                  متن پیاده‌سازی‌شده واقعی از صدای شما
                </p>
                {normalizedProject && speechIssues.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {autoCutIssueCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        {toPersianDigits(autoCutIssueCount)} مورد تپق واضح کنار گذاشته شد
                      </span>
                    )}
                    {pendingIssueCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-amber-300">
                        <AlertTriangle className="h-3 w-3" />
                        {toPersianDigits(pendingIssueCount)} مورد مشکوک منتظر تایید شما در استوری‌بورد
                      </span>
                    )}
                  </div>
                )}
              </div>

              {normalizedProject?.fullTranscript ? (
                <>
                  <textarea
                    rows={6}
                    value={normalizedProject.fullTranscript}
                    onChange={(e) =>
                      handleUpdateProjectPatch({ fullTranscript: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0B1120] p-3 text-xs leading-relaxed text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setCurrentStage(4)}
                      className="rounded-xl bg-[#C9A96E] px-4 py-2 text-xs font-bold text-[#070B14] hover:bg-[#D8BA82]"
                    >
                      باز کردن استوری‌بورد و ویرایش برش‌ها ({toPersianDigits(normalizedProject.scenes.length)} صحنه)
                    </button>
                  </div>
                </>
              ) : (
                <p className="py-10 text-center text-xs text-slate-400">
                  روی دکمه «شروع تحلیل هوشمند ویدیو» بزنید تا متن واقعی صحبت شما، تپق‌ها و برش صحنه‌ها آماده بشه.
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* STAGE 4: Dedicated Storyboard Editor */}
      {currentStage === 4 && normalizedProject && (
        <StoryboardEditor
          project={normalizedProject}
          isAutoCleaning={isAutoCleaning}
          mediaAvailable={mediaChecked && !missingSourceVideo}
          onUpdateProject={handleUpdateProjectPatch}
          onReplaceAllScenes={handleReplaceAllScenes}
          onAutoCleanNow={() => void handleAutoCleanProject()}
          onRestoreOriginalSnapshot={handleRestoreOriginalSnapshot}
          onContinueToAutoEdit={() => setCurrentStage(5)}
        />
      )}

      {/* STAGE 5: Dedicated Auto-Edit Studio (No Remotion Player mounted here -> Zero Hang!) */}
      {currentStage === 5 && normalizedProject && (
        <section className="space-y-5 rounded-2xl border border-white/10 bg-[#0B1120] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <h3 className="text-base font-bold text-[#F4EFE6]">
                مرحله ۵: استودیوی تدوین خودکار، چیدمان چهره و مسترینگ صدا
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                نسبت حضور تصویر واقعی خودتان در کنار موشن‌گرافیک‌ها را تنظیم کنید، تنظیمات صدا را انتخاب کنید و هر صحنه را مستقل ویرایش یا بازطراحی کنید.
              </p>
            </div>

            <button
              type="button"
              disabled={isRebuildingAudio}
              onClick={() => void handleStartAutoEdit()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#C9A96E] px-5 py-2.5 text-xs font-bold text-[#070B14] hover:bg-[#D8BA82] disabled:opacity-50"
            >
              {isRebuildingAudio ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>در حال ساخت میکس صدا و همگام‌سازی...</span>
                </>
              ) : (
                <>
                  <Film className="h-4 w-4" />
                  <span>اجرای تدوین خودکار و ورود به پیش‌نمایش نهایی (مرحله ۶)</span>
                </>
              )}
            </button>
          </div>

          {/* Face Presence Balance Meter & Audio DSP Controls */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Speaker Face Presence Card */}
            <div className="rounded-xl border border-white/10 bg-[#070B14] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#F4EFE6]">
                  <Eye className="h-4 w-4 text-[#C9A96E]" />
                  <span>تراز حضور تصویر واقعی شما در ویدیو</span>
                </div>
                <span className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-300 tabular-nums">
                  {toPersianDigits(facePresenceStats.pct)}٪ از کل زمان
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-emerald-400 transition-all"
                  style={{ width: `${facePresenceStats.pct}%` }}
                />
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400">
                {facePresenceStats.pct >= 70
                  ? 'عالیه! چهره واقعی شما توی بخش اصلی ویدیو حضور داره و حتی توی صحنه‌های گرافیکی به صورت قاب گوشه‌ای (PiP) یا نیم‌قاب حفظ میشه.'
                  : 'پیشنهاد میشه در چند صحنه به جای موشن‌گرافیک تمام‌صفحه، از حالت «تصویر من در گوشه (PiP)» استفاده کنید تا ارتباط چهره با مخاطب قوی‌تر بمونه.'}
              </p>
            </div>

            {/* Audio DSP & Clean Controls Card */}
            <div className="rounded-xl border border-white/10 bg-[#070B14] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#F4EFE6]">
                  <Sliders className="h-4 w-4 text-[#C9A96E]" />
                  <span>تنظیمات صدای طبیعی و پاکسازی هوشمند</span>
                </div>
                <button
                  type="button"
                  disabled={isAutoCleaning}
                  onClick={() => void handleAutoCleanProject()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
                >
                  {isAutoCleaning ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Scissors className="h-3.5 w-3.5" />
                  )}
                  <span>بررسی تپق‌ها و سکوت‌های اضافه</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-[11px]">
                <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0B1120] px-2.5 py-2">
                  <span className="text-slate-200">حذف نویز ملایم</span>
                  <input
                    type="checkbox"
                    checked={normalizedProject.audioSettings.noiseReduction}
                    onChange={(e) =>
                      handleUpdateProjectPatch(
                        {
                          audioSettings: {
                            ...normalizedProject.audioSettings,
                            noiseReduction: e.target.checked,
                            bypassFilters: false,
                          },
                        },
                        true
                      )
                    }
                    className="h-3.5 w-3.5 accent-[#C9A96E]"
                  />
                </label>

                <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0B1120] px-2.5 py-2">
                  <span className="text-slate-200">وضوح گفتار</span>
                  <input
                    type="checkbox"
                    checked={normalizedProject.audioSettings.voiceClarity}
                    onChange={(e) =>
                      handleUpdateProjectPatch(
                        {
                          audioSettings: {
                            ...normalizedProject.audioSettings,
                            voiceClarity: e.target.checked,
                            bypassFilters: false,
                          },
                        },
                        true
                      )
                    }
                    className="h-3.5 w-3.5 accent-[#C9A96E]"
                  />
                </label>

                <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0B1120] px-2.5 py-2">
                  <span className="text-slate-200">افکت‌های صوتی</span>
                  <input
                    type="checkbox"
                    checked={normalizedProject.audioSettings.sfxEnabled}
                    onChange={(e) =>
                      handleUpdateProjectPatch(
                        {
                          audioSettings: {
                            ...normalizedProject.audioSettings,
                            sfxEnabled: e.target.checked,
                          },
                        },
                        true
                      )
                    }
                    className="h-3.5 w-3.5 accent-[#C9A96E]"
                  />
                </label>

                <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0B1120] px-2.5 py-2">
                  <span className="text-slate-200">موسیقی پس‌زمینه</span>
                  <input
                    type="checkbox"
                    checked={normalizedProject.audioSettings.musicEnabled}
                    onChange={(e) =>
                      handleUpdateProjectPatch(
                        {
                          audioSettings: {
                            ...normalizedProject.audioSettings,
                            musicEnabled: e.target.checked,
                          },
                        },
                        true
                      )
                    }
                    className="h-3.5 w-3.5 accent-[#C9A96E]"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Independent Per-Scene Visual Controls Grid */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {normalizedProject.scenes.map((scene, idx) => {
              const midpoint = (scene.sourceStartSec + scene.sourceEndSec) / 2;
              const thumbUrl =
                mediaChecked && !missingSourceVideo && normalizedProject.video?.videoId
                  ? `/api/smart-video/thumb/${encodeURIComponent(
                      normalizedProject.video.videoId
                    )}?t=${midpoint.toFixed(2)}`
                  : '';
              const isRegen = regeneratingSceneId === scene.id;

              return (
                <div
                  key={scene.id}
                  className={`flex flex-col justify-between rounded-xl border p-4 space-y-3 ${
                    scene.excluded
                      ? 'border-white/5 bg-[#070B14]/40 opacity-55'
                      : 'border-white/10 bg-[#070B14]'
                  }`}
                >
                  <div className="flex gap-3">
                    {thumbUrl ? (
                      <img
                        src={thumbUrl}
                        alt={`نمای صحنه ${toPersianDigits(idx + 1)}`}
                        loading="lazy"
                        className="h-24 w-16 shrink-0 rounded-lg border border-white/10 object-cover bg-slate-900"
                      />
                    ) : (
                      <div className="h-24 w-16 shrink-0 rounded-lg border border-white/10 bg-slate-900" />
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-[#C9A96E] tabular-nums">
                        <span className="font-bold">صحنه {toPersianDigits(idx + 1)}</span>
                        <span>
                          {toPersianDigits(scene.sourceStartSec.toFixed(1))}–
                          {toPersianDigits(scene.sourceEndSec.toFixed(1))} ثانیه
                        </span>
                      </div>
                      <p className="truncate text-xs font-bold text-[#F4EFE6]">
                        {scene.headline || 'موشن‌گرافیک هوشمند'}
                      </p>
                      <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-300">
                        «{scene.spokenText || '—'}»
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-white/10 pt-2.5">
                    <div>
                      <label className="mb-1 block text-[10px] text-slate-400">
                        نحوه ترکیب چهره و گرافیک
                      </label>
                      <select
                        value={scene.visualMode}
                        onChange={(e) =>
                          handleUpdateScene(
                            scene.id,
                            { visualMode: e.target.value as SmartVideoVisualMode },
                            true
                          )
                        }
                        className="w-full rounded-lg border border-white/15 bg-[#0B1120] px-2.5 py-1.5 text-[11px] text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                      >
                        {(Object.keys(VISUAL_MODE_LABELS) as SmartVideoVisualMode[]).map(
                          (m) => (
                            <option key={m} value={m}>
                              {VISUAL_MODE_LABELS[m]}
                            </option>
                          )
                        )}
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={scene.visualArchetype}
                        onChange={(e) =>
                          handleUpdateScene(
                            scene.id,
                            { visualArchetype: e.target.value as VisualStoryArchetype },
                            true
                          )
                        }
                        className="flex-1 rounded-lg border border-white/15 bg-[#0B1120] px-2.5 py-1.5 text-[11px] text-slate-200 focus:border-[#C9A96E] focus:outline-none"
                      >
                        {(Object.keys(ARCHETYPE_LABELS_FA) as VisualStoryArchetype[]).map(
                          (arch) => (
                            <option key={arch} value={arch}>
                              {ARCHETYPE_LABELS_FA[arch]}
                            </option>
                          )
                        )}
                      </select>

                      <button
                        type="button"
                        disabled={isRegen}
                        onClick={() => void handleRegenerateSingleScene(scene.id)}
                        title="بازطراحی مستقل همین صحنه"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#C9A96E]/40 bg-[#C9A96E]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#C9A96E] hover:bg-[#C9A96E]/20 disabled:opacity-40"
                      >
                        {isRegen ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3 w-3" />
                        )}
                        <span>بازطراحی</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleExcludeScene(scene.id)}
                        title={scene.excluded ? 'بازگرداندن صحنه' : 'حذف از تدوین'}
                        className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:text-amber-300"
                      >
                        <Scissors className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* STAGE 6: Clean Focused Screening Room (Preview Only — No Timeline Clutter) */}
      {currentStage === 6 && normalizedProject && playerInputProps && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Screening Monitor */}
          <div className="lg:col-span-6 rounded-2xl border border-white/10 bg-[#0B1120] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#070B14] p-1">
                <button
                  type="button"
                  onClick={() => setPreviewMode('edited')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    previewMode === 'edited'
                      ? 'bg-[#0C1322] text-[#C9A96E]'
                      : 'text-slate-400 hover:text-[#F4EFE6]'
                  }`}
                >
                  نسخه تدوین‌شده
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('original')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    previewMode === 'original'
                      ? 'bg-[#0C1322] text-[#C9A96E]'
                      : 'text-slate-400 hover:text-[#F4EFE6]'
                  }`}
                >
                  ویدیوی خام اصلی
                </button>
              </div>

              {previewMode === 'edited' && (
                <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#070B14] p-1 text-[11px]">
                  {PREVIEW_QUALITY_OPTIONS.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() =>
                        handleUpdateProjectPatch({ previewQuality: q.id })
                      }
                      className={`rounded-lg px-2 py-1 font-medium transition-colors ${
                        activeQuality === q.id
                          ? 'bg-[#C9A96E]/20 text-[#C9A96E]'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {previewMode === 'edited' && (
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-[#070B14] p-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => setCompareRawAudio(false)}
                  className={`rounded-lg py-1 font-medium transition-colors ${
                    !compareRawAudio
                      ? 'bg-[#C9A96E]/20 text-[#C9A96E]'
                      : 'text-slate-400 hover:text-[#F4EFE6]'
                  }`}
                >
                  صدای تدوین‌شده (میکس نهایی)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCompareRawAudio(true);
                    if (!rawAudioUrl && normalizedProject) {
                      void requestBuildEditedAudio(normalizedProject);
                    }
                  }}
                  className={`rounded-lg py-1 font-medium transition-colors ${
                    compareRawAudio
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'text-slate-400 hover:text-[#F4EFE6]'
                  }`}
                >
                  مقایسه A/B: صدای خام اصلی
                </button>
              </div>
            )}

            <div
              dir="ltr"
              className={`mx-auto w-full ${qualityBoxClass} overflow-hidden rounded-2xl border border-white/15 bg-black transition-all`}
              style={{ aspectRatio: '9 / 16' }}
            >
              {!isActiveTab || !mediaChecked ? (
                <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                  در حال آماده‌سازی پیش‌نمایش...
                </div>
              ) : previewMode === 'edited' ? (
                <Player
                  ref={playerRef}
                  component={SmartVideoComposition}
                  inputProps={playerInputProps}
                  durationInFrames={timelineInfo.totalDurationInFrames}
                  compositionWidth={1080}
                  compositionHeight={1920}
                  fps={30}
                  controls={false}
                  acknowledgeRemotionLicense
                  style={{ width: '100%', aspectRatio: '9 / 16' }}
                />
              ) : !missingSourceVideo && normalizedProject.video?.mediaUrl ? (
                <video
                  controls
                  src={normalizedProject.video.mediaUrl}
                  className="h-full w-full object-contain"
                />
              ) : (
                <div
                  dir="rtl"
                  className="flex h-full w-full items-center justify-center px-6 text-center text-xs text-amber-200"
                >
                  ویدیوی خام این پروژه قدیمی روی سرور یافت نشد؛ برای پیش‌نمایش خام لطفاً مجدد بارگذاری کنید.
                </div>
              )}
            </div>

            {previewMode === 'edited' && (
              <TransportBar
                totalDurationInFrames={timelineInfo.totalDurationInFrames}
                totalEditedDurationSec={timelineInfo.totalEditedDurationSec}
                initialFrame={playheadFrameRef.current}
                subscribePlayhead={subscribePlayhead}
                isPlaying={isPlaying}
                isMuted={isMuted}
                onTogglePlay={handleTogglePlay}
                onSeekFrame={handleSeekFrame}
                onToggleMute={handleToggleMute}
              />
            )}
          </div>

          {/* Right Clean Scene Chapters + Action CTAs */}
          <div className="lg:col-span-6 flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0B1120] p-5 space-y-5">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#F4EFE6]">
                    اتاق بازبینی نهایی تدوین
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    اینجا فقط پیش‌نمایش تمیز ویدیوی تدوین‌شده رو میبینید؛ روی هر صحنه کلیک کنید تا پلیر دقیقاً به همان لحظه بپره.
                  </p>
                </div>
                {isRebuildingAudio && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9A96E]/40 bg-[#C9A96E]/10 px-2.5 py-1 text-[11px] text-[#C9A96E]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>همگام‌سازی صدا...</span>
                  </span>
                )}
              </div>

              <div className="max-h-[420px] space-y-2 overflow-y-auto pl-1">
                {timelineInfo.slots.map((slot) => {
                  const isSel = selectedSceneId === slot.scene.id;
                  return (
                    <button
                      key={slot.scene.id}
                      type="button"
                      onClick={() => {
                        setSelectedSceneId(slot.scene.id);
                        setPreviewMode('edited');
                        handleSeekFrame(slot.startFrame);
                      }}
                      className={`w-full rounded-xl border p-3 text-right transition-all ${
                        isSel
                          ? 'border-[#C9A96E] bg-[#C9A96E]/10'
                          : 'border-white/10 bg-[#070B14] hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-[#C9A96E] tabular-nums">
                          صحنه {toPersianDigits(slot.activeIndex + 1)} ·{' '}
                          {toPersianDigits(slot.editedStartSec.toFixed(1))} تا{' '}
                          {toPersianDigits(slot.editedEndSec.toFixed(1))} ثانیه
                        </span>
                        <span className="rounded bg-white/5 px-2 py-0.5 text-[10px] text-slate-300">
                          {VISUAL_MODE_LABELS[slot.scene.visualMode]}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs font-semibold text-[#F4EFE6]">
                        {slot.scene.headline || 'بدون تیتر'}
                      </p>
                      <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">
                        «{slot.scene.spokenText || '—'}»
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setCurrentStage(7)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#C9A96E]/55 bg-[#C9A96E]/15 px-4 py-3 text-xs font-bold text-[#C9A96E] hover:bg-[#C9A96E]/25"
              >
                <Layers className="h-4 w-4" />
                <span>ویرایش دقیق در تایم‌لاین ۷ ترک (مرحله ۷)</span>
              </button>

              <button
                type="button"
                onClick={() => setCurrentStage(8)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#C9A96E] px-4 py-3 text-xs font-bold text-[#070B14] hover:bg-[#D8BA82]"
              >
                <Download className="h-4 w-4" />
                <span>تایید و رفتن به خروجی MP4 (مرحله ۸)</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* STAGE 7: Full NLE 7-Track Timeline + Sticky Compact Monitor */}
      {currentStage === 7 && normalizedProject && playerInputProps && (
        <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-4 space-y-4">
            <div className="sticky top-4 rounded-2xl border border-white/10 bg-[#0B1120] p-4 space-y-3">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#070B14] p-1">
                <button
                  type="button"
                  onClick={() => setPreviewMode('edited')}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                    previewMode === 'edited'
                      ? 'bg-[#0C1322] text-[#C9A96E]'
                      : 'text-slate-400 hover:text-[#F4EFE6]'
                  }`}
                >
                  نسخه تدوین‌شده
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('original')}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                    previewMode === 'original'
                      ? 'bg-[#0C1322] text-[#C9A96E]'
                      : 'text-slate-400 hover:text-[#F4EFE6]'
                  }`}
                >
                  ویدیوی خام اصلی
                </button>
              </div>

              <div
                dir="ltr"
                className="mx-auto w-full max-w-[310px] overflow-hidden rounded-2xl border border-white/15 bg-black"
                style={{ aspectRatio: '9 / 16' }}
              >
                {!isActiveTab || !mediaChecked ? (
                  <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                    در حال آماده‌سازی...
                  </div>
                ) : previewMode === 'edited' ? (
                  <Player
                    ref={playerRef}
                    component={SmartVideoComposition}
                    inputProps={playerInputProps}
                    durationInFrames={timelineInfo.totalDurationInFrames}
                    compositionWidth={1080}
                    compositionHeight={1920}
                    fps={30}
                    controls={false}
                    acknowledgeRemotionLicense
                    style={{ width: '100%', aspectRatio: '9 / 16' }}
                  />
                ) : !missingSourceVideo && normalizedProject.video?.mediaUrl ? (
                  <video
                    controls
                    src={normalizedProject.video.mediaUrl}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div
                    dir="rtl"
                    className="flex h-full w-full items-center justify-center px-5 text-center text-xs text-amber-200"
                  >
                    فایل ویدیوی خام در دسترس نیست.
                  </div>
                )}
              </div>

              {previewMode === 'edited' && (
                <TransportBar
                  totalDurationInFrames={timelineInfo.totalDurationInFrames}
                  totalEditedDurationSec={timelineInfo.totalEditedDurationSec}
                  initialFrame={playheadFrameRef.current}
                  subscribePlayhead={subscribePlayhead}
                  isPlaying={isPlaying}
                  isMuted={isMuted}
                  onTogglePlay={handleTogglePlay}
                  onSeekFrame={handleSeekFrame}
                  onToggleMute={handleToggleMute}
                />
              )}

              <div className="border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => setCurrentStage(8)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C9A96E] px-4 py-2.5 text-xs font-bold text-[#070B14] hover:bg-[#D8BA82]"
                >
                  <Download className="h-4 w-4" />
                  <span>اتمام ویرایش و رفتن به خروجی MP4 (مرحله ۸)</span>
                </button>
              </div>
            </div>
          </div>

          <div className="xl:col-span-8">
            <SmartVideoTimelineEditor
              project={normalizedProject}
              initialFrame={playheadFrameRef.current}
              subscribePlayhead={subscribePlayhead}
              selectedSceneId={selectedSceneId}
              regeneratingSceneId={regeneratingSceneId}
              isRebuildingAudio={isRebuildingAudio}
              isAutoCleaning={isAutoCleaning}
              canUndo={canUndo}
              canRedo={canRedo}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onSelectScene={(id) => setSelectedSceneId(id)}
              onSeekToFrame={(frame) => {
                setPreviewMode('edited');
                handleSeekFrame(frame);
              }}
              onUpdateProject={handleUpdateProjectPatch}
              onUpdateScene={handleUpdateScene}
              onReorderScene={handleReorderScene}
              onSplitScene={handleSplitScene}
              onMergeSceneNext={handleMergeSceneNext}
              onToggleExcludeScene={handleToggleExcludeScene}
              onRegenerateSceneVisual={(id) => void handleRegenerateSingleScene(id)}
              onRebuildAudioNow={() => void requestBuildEditedAudio(normalizedProject)}
              onAutoCleanNow={() => void handleAutoCleanProject()}
            />
          </div>
        </section>
      )}

      {/* STAGE 8: Dedicated Final MP4 Export Studio & Pre-Flight Check */}
      {currentStage === 8 && normalizedProject && playerInputProps && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0B1120] p-5 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-[#C9A96E]">
              <span>پیش‌نمایش نهایی قبل از خروجی</span>
              <span className="text-[11px] text-slate-400">۱۰۸۰×۱۹۲۰ · ۳۰fps</span>
            </div>

            <div
              dir="ltr"
              className="mx-auto w-full max-w-[300px] overflow-hidden rounded-2xl border border-white/15 bg-black"
              style={{ aspectRatio: '9 / 16' }}
            >
              {isActiveTab && mediaChecked ? (
                <Player
                  ref={playerRef}
                  component={SmartVideoComposition}
                  inputProps={playerInputProps}
                  durationInFrames={timelineInfo.totalDurationInFrames}
                  compositionWidth={1080}
                  compositionHeight={1920}
                  fps={30}
                  controls={false}
                  acknowledgeRemotionLicense
                  style={{ width: '100%', aspectRatio: '9 / 16' }}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                  در حال آماده‌سازی...
                </div>
              )}
            </div>

            <TransportBar
              totalDurationInFrames={timelineInfo.totalDurationInFrames}
              totalEditedDurationSec={timelineInfo.totalEditedDurationSec}
              initialFrame={playheadFrameRef.current}
              subscribePlayhead={subscribePlayhead}
              isPlaying={isPlaying}
              isMuted={isMuted}
              onTogglePlay={handleTogglePlay}
              onSeekFrame={handleSeekFrame}
              onToggleMute={handleToggleMute}
            />
          </div>

          <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0B1120] p-6 space-y-6">
            <div className="space-y-4">
              <div className="border-b border-white/10 pb-3">
                <h3 className="text-base font-bold text-[#F4EFE6]">
                  مرحله ۸: تایید نهایی و رندر فایل MP4 استاندارد
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  مشخصات خروجی دقیقاً مطابق همان ترکیبی رندر میشه که در پیش‌نمایش تایم‌لاین و اتاق بازبینی مشاهده کردید.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded-xl border border-white/10 bg-[#070B14] p-3">
                  <span className="text-[11px] text-slate-400">مدت ویدیوی نهایی</span>
                  <p className="mt-1 font-bold text-[#F4EFE6] tabular-nums">
                    {toPersianDigits(timelineInfo.totalEditedDurationSec.toFixed(1))} ثانیه
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#070B14] p-3">
                  <span className="text-[11px] text-slate-400">صحنه‌های فعال</span>
                  <p className="mt-1 font-bold text-[#F4EFE6] tabular-nums">
                    {toPersianDigits(timelineInfo.slots.length)} صحنه
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#070B14] p-3">
                  <span className="text-[11px] text-slate-400">نمایش چهره گوینده</span>
                  <p className="mt-1 font-bold text-emerald-300 tabular-nums">
                    {toPersianDigits(facePresenceStats.pct)}٪ از کل زمان
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#070B14] p-3">
                  <span className="text-[11px] text-slate-400">زیرنویس پویا</span>
                  <p className="mt-1 font-bold text-[#C9A96E] tabular-nums">
                    هر بار {toPersianDigits(normalizedProject.subtitleSettings.wordsPerChunk)} کلمه ·{' '}
                    {SUBTITLE_FONT_LABELS[normalizedProject.subtitleSettings.fontFamily].split(' ')[0]}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#070B14] p-3">
                  <span className="text-[11px] text-slate-400">پردازش صدا</span>
                  <p className="mt-1 font-bold text-[#F4EFE6]">
                    {normalizedProject.audioSettings.noiseReduction
                      ? 'حذف نویز ملایم روشن'
                      : 'صدای طبیعی بدون اکو'}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#070B14] p-3">
                  <span className="text-[11px] text-slate-400">فرمت استاندارد</span>
                  <p className="mt-1 font-bold text-[#F4EFE6]">H.264 · AAC · ۱۰۸۰×۱۹۲۰</p>
                </div>
              </div>

              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5 text-xs text-emerald-200 flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  رندر نهایی مستقیماً روی سرور با موتور Remotion + FFmpeg انجام میشه و فایل MP4 بدون افت کیفیت یا محدودیت زمانی آماده دانلود میشه.
                </span>
              </div>
            </div>

            <div className="space-y-3 border-t border-white/10 pt-4">
              <button
                type="button"
                disabled={exportState.active || isRebuildingAudio}
                onClick={() => void handleExportFinalMp4()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C9A96E] px-5 py-3.5 text-sm font-bold text-[#070B14] hover:bg-[#D8BA82] disabled:opacity-50"
              >
                {exportState.active ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span className="tabular-nums">
                      در حال رندر نهایی ({toPersianDigits(exportState.pct)}٪)...
                    </span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    <span>تایید و ساخت فایل نهایی MP4 (۱۰۸۰×۱۹۲۰)</span>
                  </>
                )}
              </button>

              {exportState.active && (
                <div className="space-y-1.5">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-[#C9A96E] transition-all"
                      style={{ width: `${exportState.pct}%` }}
                    />
                  </div>
                  <p className="text-center text-xs text-slate-300">
                    {toPersianDigits(exportState.label)}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <button
                  type="button"
                  onClick={() => setCurrentStage(7)}
                  className="text-[#C9A96E] hover:underline"
                >
                  بازگشت به تایم‌لاین و اصلاح جزئیات (مرحله ۷)
                </button>
                <span className="inline-flex items-center gap-1">
                  <Music className="h-3.5 w-3.5 text-slate-500" />
                  <span>خروجی H.264 · ۳۰fps · صدای AAC استریو</span>
                </span>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
