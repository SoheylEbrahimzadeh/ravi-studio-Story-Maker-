import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Film,
  Layers,
  Mic,
  Music,
  Pause,
  Play,
  Plus,
  Search,
  Sliders,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import type {
  AnimatedStoryProject,
  AudioTimelineData,
  AudioTrackState,
  SoundCategoryId,
  SoundCueItem,
  SoundTrackType,
  VoiceOverAsset,
} from '../types/studio.ts';
import { toPersianDigits } from '../utils/motionPresets.ts';
import { parseJsonSafely } from '../utils/safeFetchJson.ts';
import {
  SOUND_CATEGORY_LABELS,
  SOUND_LIBRARY_CATALOG,
  getSoundAssetMeta,
} from '../utils/soundCatalog.ts';

interface LibraryAssetDto {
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
  source: string;
  license: string;
  attributionRequired: boolean;
  tags: string[];
  url: string;
  peaks: number[];
}

interface StoryMotionTimelineProps {
  project: AnimatedStoryProject;
  currentFrame: number;
  totalFrames: number;
  masterPeaks?: number[];
  onSeekFrame: (frame: number) => void;
  onUpdateTimeline: (timeline: AudioTimelineData) => void;
}

const TRACK_LABELS: Record<SoundTrackType, { title: string; icon: typeof Music; accent: string }> = {
  music: { title: 'موسیقی متن', icon: Music, accent: '#60A5FA' },
  voice: { title: 'صدای گوینده (VO)', icon: Mic, accent: '#34D399' },
  sfx: { title: 'افکت‌های صوتی', icon: Waves, accent: '#C9A96E' },
  ambient: { title: 'فضای پس‌زمینه', icon: Layers, accent: '#A78BFA' },
};

const WaveformSvg: React.FC<{
  peaks: number[];
  color: string;
  height?: number;
  opacity?: number;
}> = ({ peaks, color, height = 28, opacity = 0.85 }) => {
  const bars = peaks.length > 0 ? peaks : [0.25, 0.55, 0.4, 0.72, 0.38, 0.65, 0.48, 0.3];
  return (
    <svg
      viewBox={`0 0 ${bars.length * 4} ${height}`}
      preserveAspectRatio="none"
      className="h-full w-full pointer-events-none"
      style={{ opacity }}
    >
      {bars.map((val, idx) => {
        const barH = Math.max(2, Math.round(val * (height - 4)));
        const y = Math.round((height - barH) / 2);
        return (
          <rect
            key={idx}
            x={idx * 4 + 0.5}
            y={y}
            width={2.6}
            height={barH}
            rx={1}
            fill={color}
          />
        );
      })}
    </svg>
  );
};

export const StoryMotionTimeline: React.FC<StoryMotionTimelineProps> = ({
  project,
  currentFrame,
  totalFrames,
  masterPeaks,
  onSeekFrame,
  onUpdateTimeline,
}) => {
  const timeline = project.audioTimeline;
  const [libraryAssets, setLibraryAssets] = useState<LibraryAssetDto[]>([]);
  const [selectedCueId, setSelectedCueId] = useState<string | null>(null);
  const [expandedTrack, setExpandedTrack] = useState<SoundTrackType | null>(null);
  const [libraryModalMode, setLibraryModalMode] = useState<{
    open: boolean;
    targetTrack: 'sfx' | 'music' | 'ambient';
    replaceCueId?: string;
  }>({ open: false, targetTrack: 'sfx' });
  const [categoryFilter, setCategoryFilter] = useState<SoundCategoryId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewPlayingId, setPreviewPlayingId] = useState<string | null>(null);
  const [isRecordingVo, setIsRecordingVo] = useState(false);
  const [isUploadingVo, setIsUploadingVo] = useState(false);
  const [voError, setVoError] = useState<string | null>(null);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const trackStripRef = useRef<HTMLDivElement | null>(null);
  const draggingCueRef = useRef<{
    cueId: string;
    startClientX: number;
    originFrame: number;
  } | null>(null);
  const voInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    let active = true;
    fetch('/api/sound-library')
      .then((r) => r.json())
      .then((data: { assets?: LibraryAssetDto[] }) => {
        if (active && Array.isArray(data.assets)) {
          setLibraryAssets(data.assets);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
      previewAudioRef.current?.pause();
    };
  }, []);

  const assetLookup = useMemo(() => {
    const map: Record<string, LibraryAssetDto> = {};
    libraryAssets.forEach((a) => {
      map[a.id] = a;
    });
    return map;
  }, [libraryAssets]);

  const sceneRanges = useMemo(() => {
    let cursor = 0;
    return project.beats.map((b, idx) => {
      const durFrames = Math.max(45, Math.round(b.durationSec * 30));
      const startFrame = cursor;
      cursor += durFrames;
      return {
        idx,
        beat: b,
        startFrame,
        durFrames,
        leftPct: (startFrame / Math.max(1, totalFrames)) * 100,
        widthPct: Math.min(100, (durFrames / Math.max(1, totalFrames)) * 100),
      };
    });
  }, [project.beats, totalFrames]);

  if (!timeline) return null;

  const selectedCue = timeline.cues.find((c) => c.id === selectedCueId) ?? null;

  const updateTrack = (track: SoundTrackType, patch: Partial<AudioTrackState>) => {
    onUpdateTimeline({
      ...timeline,
      tracks: {
        ...timeline.tracks,
        [track]: {
          ...timeline.tracks[track],
          ...patch,
        },
      },
    });
  };

  const updateCue = (cueId: string, patch: Partial<SoundCueItem>) => {
    onUpdateTimeline({
      ...timeline,
      cues: timeline.cues.map((c) => (c.id === cueId ? { ...c, ...patch } : c)),
    });
  };

  const removeCue = (cueId: string) => {
    if (selectedCueId === cueId) setSelectedCueId(null);
    onUpdateTimeline({
      ...timeline,
      cues: timeline.cues.filter((c) => c.id !== cueId),
    });
  };

  const handleToggleMute = (track: SoundTrackType) => {
    updateTrack(track, { muted: !timeline.tracks[track].muted });
  };

  const handleToggleSolo = (track: SoundTrackType) => {
    updateTrack(track, { solo: !timeline.tracks[track].solo });
  };

  const handlePreviewLibraryAsset = (asset: LibraryAssetDto) => {
    if (previewPlayingId === asset.id) {
      previewAudioRef.current?.pause();
      setPreviewPlayingId(null);
      return;
    }
    if (!previewAudioRef.current) {
      previewAudioRef.current = new Audio();
      previewAudioRef.current.onended = () => setPreviewPlayingId(null);
    }
    previewAudioRef.current.src = asset.url;
    previewAudioRef.current.currentTime = 0;
    void previewAudioRef.current.play().catch(() => {});
    setPreviewPlayingId(asset.id);
  };

  const handleSelectLibraryAsset = (asset: LibraryAssetDto) => {
    if (libraryModalMode.targetTrack === 'music') {
      updateTrack('music', { assetId: asset.id, muted: false });
    } else if (libraryModalMode.targetTrack === 'ambient') {
      updateTrack('ambient', { assetId: asset.id, muted: false });
    } else if (libraryModalMode.replaceCueId) {
      updateCue(libraryModalMode.replaceCueId, {
        assetId: asset.id,
        labelFa: asset.titleFa,
        durationFrames: Math.max(6, Math.round(asset.durationSec * 30)),
        volumeDb: asset.defaultVolumeDb,
        fadeInFrames: asset.fadeInFrames,
        fadeOutFrames: asset.fadeOutFrames,
      });
    } else {
      const newCue: SoundCueItem = {
        id: `cue-user-${Date.now()}`,
        track: 'sfx',
        assetId: asset.id,
        startFrame: Math.max(0, Math.min(totalFrames - 6, currentFrame)),
        durationFrames: Math.max(6, Math.round(asset.durationSec * 30)),
        volumeDb: asset.defaultVolumeDb,
        fadeInFrames: asset.fadeInFrames,
        fadeOutFrames: asset.fadeOutFrames,
        trigger: 'manual_insert',
        labelFa: asset.titleFa,
      };
      onUpdateTimeline({
        ...timeline,
        cues: [...timeline.cues, newCue].sort((a, b) => a.startFrame - b.startFrame),
      });
      setSelectedCueId(newCue.id);
    }
    previewAudioRef.current?.pause();
    setPreviewPlayingId(null);
    setLibraryModalMode({ open: false, targetTrack: 'sfx' });
  };

  const uploadVoiceOverBlob = async (
    blob: Blob,
    sourceType: 'recorded' | 'uploaded',
    titleFa: string
  ) => {
    setIsUploadingVo(true);
    setVoError(null);
    try {
      const buf = await blob.arrayBuffer();
      const res = await fetch('/api/studio/voice-over/upload', {
        method: 'POST',
        headers: {
          'Content-Type': blob.type || 'audio/webm',
          'x-voice-source': sourceType,
          'x-voice-title': encodeURIComponent(titleFa),
        },
        body: buf,
      });
      const data = await parseJsonSafely<VoiceOverAsset & { error?: string }>(
        res,
        'خطا در بارگذاری صدای گوینده.'
      );
      if (!res.ok) throw new Error(data.error || 'خطا در آپلود نریشن');
      onUpdateTimeline({
        ...timeline,
        voiceOver: data,
        tracks: {
          ...timeline.tracks,
          voice: {
            ...timeline.tracks.voice,
            muted: false,
            startOffsetFrame: 0,
            trimStartSec: 0,
            trimEndSec: data.durationSec,
          },
        },
      });
    } catch (err) {
      setVoError(err instanceof Error ? err.message : 'خطا در پردازش نریشن');
    } finally {
      setIsUploadingVo(false);
    }
  };

  const handleToggleRecordVo = async () => {
    if (isRecordingVo) {
      mediaRecorderRef.current?.stop();
      setIsRecordingVo(false);
      return;
    }
    setVoError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      recordedChunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedChunksRef.current, { type: 'audio/webm' });
        void uploadVoiceOverBlob(blob, 'recorded', 'ضبط مستقیم نریشن');
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setIsRecordingVo(true);
    } catch {
      setVoError('دسترسی به میکروفون تایید نشد.');
    }
  };

  const handleCuePointerDown = (e: React.PointerEvent, cue: SoundCueItem) => {
    e.stopPropagation();
    setSelectedCueId(cue.id);
    draggingCueRef.current = {
      cueId: cue.id,
      startClientX: e.clientX,
      originFrame: cue.startFrame,
    };
    const onMove = (ev: PointerEvent) => {
      const drag = draggingCueRef.current;
      const strip = trackStripRef.current;
      if (!drag || !strip) return;
      const rect = strip.getBoundingClientRect();
      const deltaPx = ev.clientX - drag.startClientX;
      // Track ruler flows LTR (0s on left -> totalDuration on right)
      const deltaFrames = Math.round((deltaPx / Math.max(120, rect.width)) * totalFrames);
      const nextFrame = Math.max(0, Math.min(totalFrames - 6, drag.originFrame + deltaFrames));
      updateCue(drag.cueId, { startFrame: nextFrame });
    };
    const onUp = () => {
      draggingCueRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const playheadPct = (currentFrame / Math.max(1, totalFrames)) * 100;

  const filteredLibraryAssets = (
    libraryAssets.length > 0
      ? libraryAssets
      : SOUND_LIBRARY_CATALOG.map((m) => ({
          ...m,
          url: `/api/sound-library/file/${m.id}.wav`,
          peaks: [],
        }))
  ).filter((asset) => {
    if (libraryModalMode.targetTrack === 'music' && asset.category !== 'background_music') {
      return false;
    }
    if (libraryModalMode.targetTrack === 'ambient' && asset.category !== 'ambient') {
      return false;
    }
    if (
      libraryModalMode.targetTrack === 'sfx' &&
      (asset.category === 'background_music' || asset.category === 'ambient')
    ) {
      return false;
    }
    if (categoryFilter !== 'all' && asset.category !== categoryFilter) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        asset.titleFa.toLowerCase().includes(q) ||
        asset.id.toLowerCase().includes(q) ||
        asset.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const musicMeta = getSoundAssetMeta(timeline.tracks.music.assetId);
  const ambientMeta = getSoundAssetMeta(timeline.tracks.ambient.assetId);

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0C1322] p-5 space-y-4">
      {/* NLE Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
        <div className="flex items-center gap-2.5">
          <Waves className="h-4 w-4 text-[#C9A96E]" />
          <h3 className="text-sm font-bold text-[#F4EFE6]">
            تایم‌لاین حرفه‌ای ۵ لایه صدا و تصویر (NLE · ۳۰ FPS)
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onUpdateTimeline({ ...timeline, autoDucking: !timeline.autoDucking })
            }
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
              timeline.autoDucking
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-white/15 bg-[#070B14] text-slate-400'
            }`}
          >
            {timeline.autoDucking
              ? 'کاهش خودکار موسیقی روی گوینده: فعال'
              : 'کاهش خودکار موسیقی: خاموش'}
          </button>

          <button
            type="button"
            onClick={() => {
              setCategoryFilter('all');
              setLibraryModalMode({ open: true, targetTrack: 'sfx' });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C9A96E] px-3 py-1.5 text-xs font-bold text-[#070B14] hover:bg-[#D8BA82] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>افزودن افکت در فریم {toPersianDigits(currentFrame)}</span>
          </button>
        </div>
      </div>

      {voError && (
        <div className="rounded-lg border border-red-500/30 bg-red-950/40 px-3 py-2 text-xs text-red-200">
          {voError}
        </div>
      )}

      {/* 5-Track Timeline Grid (LTR timeline axis inside dark slate frame) */}
      <div className="space-y-2 overflow-x-auto">
        <div className="min-w-[680px] space-y-1.5">
          {/* Time Ruler */}
          <div className="flex items-center gap-3">
            <div className="w-52 shrink-0 text-[11px] text-slate-400 tabular-nums">
              فریم {toPersianDigits(currentFrame)} / {toPersianDigits(totalFrames)} (
              {toPersianDigits((currentFrame / 30).toFixed(1))}ث)
            </div>
            <div
              dir="ltr"
              ref={trackStripRef}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                onSeekFrame(Math.round(ratio * Math.max(1, totalFrames - 1)));
              }}
              className="relative h-6 flex-1 cursor-pointer rounded-md border border-white/10 bg-[#070B14]"
            >
              {Array.from({ length: Math.ceil(project.totalDurationSec) + 1 }).map((_, sec) => {
                const pct = ((sec * 30) / Math.max(1, totalFrames)) * 100;
                if (pct > 99) return null;
                return (
                  <div
                    key={sec}
                    style={{ left: `${pct}%` }}
                    className="absolute top-0 bottom-0 border-l border-white/15 pl-1 text-[10px] text-slate-500 tabular-nums"
                  >
                    {sec}s
                  </div>
                );
              })}
              <div
                style={{ left: `${playheadPct}%` }}
                className="absolute top-0 bottom-0 w-0.5 bg-[#C9A96E]"
              />
            </div>
          </div>

          {/* TRACK 1: VIDEO / SCENES */}
          <div className="flex items-center gap-3">
            <div className="flex w-52 shrink-0 items-center justify-between rounded-lg border border-white/10 bg-[#070B14] px-2.5 py-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F4EFE6]">
                <Film className="h-3.5 w-3.5 text-[#C9A96E]" />
                <span>ویدیو و صحنه‌ها</span>
              </div>
              <span className="text-[10px] text-slate-400 tabular-nums">
                {toPersianDigits(project.beats.length)}
              </span>
            </div>

            <div
              dir="ltr"
              className="relative h-10 flex-1 overflow-hidden rounded-lg border border-white/10 bg-[#070B14]"
            >
              {sceneRanges.map((sr) => (
                <button
                  key={sr.beat.id || sr.idx}
                  type="button"
                  onClick={() => onSeekFrame(sr.startFrame)}
                  style={{ left: `${sr.leftPct}%`, width: `${sr.widthPct}%` }}
                  title={`${sr.beat.headline} (${sr.beat.durationSec}s)`}
                  className="absolute top-1 bottom-1 overflow-hidden rounded border border-[#C9A96E]/35 bg-[#C9A96E]/10 px-2 text-right transition-colors hover:bg-[#C9A96E]/20"
                >
                  <span className="block truncate text-[10px] font-bold text-[#F4EFE6]">
                    صحنه {toPersianDigits(sr.idx + 1)} · {sr.beat.headline}
                  </span>
                </button>
              ))}
              <div
                style={{ left: `${playheadPct}%` }}
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#C9A96E]"
              />
            </div>
          </div>

          {/* TRACK 2: BACKGROUND MUSIC */}
          {(['music', 'voice', 'sfx', 'ambient'] as SoundTrackType[]).map((trackKey) => {
            const trackState = timeline.tracks[trackKey];
            const meta = TRACK_LABELS[trackKey];
            const Icon = meta.icon;
            const isExpanded = expandedTrack === trackKey;

            return (
              <div key={trackKey} className="space-y-1.5">
                <div className="flex items-center gap-3">
                  {/* Track Header + Mute / Solo / Settings */}
                  <div className="flex w-52 shrink-0 items-center justify-between rounded-lg border border-white/10 bg-[#070B14] px-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => setExpandedTrack(isExpanded ? null : trackKey)}
                      className="flex min-w-0 items-center gap-1.5 text-right text-xs font-medium text-[#F4EFE6] hover:text-[#C9A96E]"
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: meta.accent }} />
                      <span className="truncate">{meta.title}</span>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleMute(trackKey)}
                        title="بی‌صدا (Mute)"
                        className={`h-5 w-5 rounded text-[10px] font-bold ${
                          trackState.muted
                            ? 'bg-red-500/25 text-red-300'
                            : 'bg-white/5 text-slate-400 hover:text-[#F4EFE6]'
                        }`}
                      >
                        M
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleSolo(trackKey)}
                        title="تک‌صدا (Solo)"
                        className={`h-5 w-5 rounded text-[10px] font-bold ${
                          trackState.solo
                            ? 'bg-amber-400/25 text-amber-300'
                            : 'bg-white/5 text-slate-400 hover:text-[#F4EFE6]'
                        }`}
                      >
                        S
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedTrack(isExpanded ? null : trackKey)}
                        title="تنظیمات لایه"
                        className="h-5 w-5 rounded bg-white/5 text-slate-400 hover:text-[#F4EFE6] flex items-center justify-center"
                      >
                        <Sliders className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {/* Track Lane Content */}
                  <div
                    dir="ltr"
                    className={`relative h-12 flex-1 overflow-hidden rounded-lg border border-white/10 bg-[#070B14] ${
                      trackState.muted ? 'opacity-45' : ''
                    }`}
                  >
                    {trackKey === 'music' && (
                      <button
                        type="button"
                        onClick={() => {
                          setCategoryFilter('background_music');
                          setLibraryModalMode({ open: true, targetTrack: 'music' });
                        }}
                        className="relative flex h-full w-full items-center justify-between px-2.5 hover:bg-white/[0.02]"
                      >
                        <div className="absolute inset-0 px-1 py-1.5">
                          <WaveformSvg
                            peaks={assetLookup[trackState.assetId || '']?.peaks ?? masterPeaks ?? []}
                            color={meta.accent}
                            height={34}
                            opacity={0.5}
                          />
                        </div>
                        <span
                          dir="rtl"
                          className="relative z-10 truncate rounded bg-[#070B14]/80 px-2 py-0.5 text-[11px] font-semibold text-[#F4EFE6]"
                        >
                          {musicMeta.titleFa} · {toPersianDigits(trackState.volumeDb)} dB
                        </span>
                      </button>
                    )}

                    {trackKey === 'ambient' && (
                      <button
                        type="button"
                        onClick={() => {
                          setCategoryFilter('ambient');
                          setLibraryModalMode({ open: true, targetTrack: 'ambient' });
                        }}
                        className="relative flex h-full w-full items-center justify-between px-2.5 hover:bg-white/[0.02]"
                      >
                        <div className="absolute inset-0 px-1 py-2">
                          <WaveformSvg
                            peaks={assetLookup[trackState.assetId || '']?.peaks ?? []}
                            color={meta.accent}
                            height={26}
                            opacity={0.45}
                          />
                        </div>
                        <span
                          dir="rtl"
                          className="relative z-10 truncate rounded bg-[#070B14]/80 px-2 py-0.5 text-[11px] font-medium text-slate-200"
                        >
                          {ambientMeta.titleFa} · {toPersianDigits(trackState.volumeDb)} dB
                        </span>
                      </button>
                    )}

                    {trackKey === 'voice' && (
                      <div className="flex h-full items-center justify-between gap-2 px-2.5">
                        {timeline.voiceOver ? (
                          <>
                            <div
                              style={{
                                left: `${((trackState.startOffsetFrame ?? 0) / Math.max(1, totalFrames)) * 100}%`,
                                width: `${Math.min(
                                  100,
                                  ((timeline.voiceOver.durationSec * 30) / Math.max(1, totalFrames)) *
                                    100
                                )}%`,
                              }}
                              className="absolute top-1 bottom-1 rounded border border-emerald-400/50 bg-emerald-500/15 px-2 flex items-center"
                            >
                              <div className="absolute inset-0 px-1 py-1">
                                <WaveformSvg
                                  peaks={timeline.voiceOver.peaks ?? []}
                                  color="#34D399"
                                  height={28}
                                  opacity={0.7}
                                />
                              </div>
                              <span
                                dir="rtl"
                                className="relative z-10 truncate text-[10px] font-bold text-emerald-100"
                              >
                                {timeline.voiceOver.titleFa} ({toPersianDigits(timeline.voiceOver.durationSec.toFixed(1))}ث)
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateTimeline({ ...timeline, voiceOver: null })
                              }
                              title="حذف نریشن"
                              className="relative z-10 ml-auto rounded bg-[#070B14]/85 p-1 text-slate-400 hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <div dir="rtl" className="flex w-full items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-400">
                              نریشن یا صدای گوینده اضافه نشده
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={handleToggleRecordVo}
                                disabled={isUploadingVo}
                                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-semibold whitespace-nowrap ${
                                  isRecordingVo
                                    ? 'bg-red-500 text-white'
                                    : 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                                }`}
                              >
                                {isRecordingVo ? (
                                  <>
                                    <Square className="h-2.5 w-2.5" />
                                    <span>توقف ضبط</span>
                                  </>
                                ) : (
                                  <>
                                    <Mic className="h-3 w-3" />
                                    <span>ضبط میکروفون</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => voInputRef.current?.click()}
                                disabled={isUploadingVo || isRecordingVo}
                                className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/5 px-2 py-1 text-[10px] text-slate-200 hover:border-[#C9A96E]/50 whitespace-nowrap"
                              >
                                <Upload className="h-3 w-3" />
                                <span>{isUploadingVo ? 'در حال پردازش...' : 'آپلود فایل'}</span>
                              </button>
                              <input
                                ref={voInputRef}
                                type="file"
                                accept="audio/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) {
                                    void uploadVoiceOverBlob(f, 'uploaded', f.name);
                                    e.target.value = '';
                                  }
                                }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {trackKey === 'sfx' && (
                      <div className="relative h-full w-full">
                        {timeline.cues
                          .filter((c) => c.track === 'sfx')
                          .map((cue) => {
                            const leftPct = (cue.startFrame / Math.max(1, totalFrames)) * 100;
                            const widthPct = Math.max(
                              4.5,
                              (cue.durationFrames / Math.max(1, totalFrames)) * 100
                            );
                            const isSelected = selectedCueId === cue.id;
                            const cueAsset = assetLookup[cue.assetId];
                            const cueMeta = getSoundAssetMeta(cue.assetId);

                            return (
                              <div
                                key={cue.id}
                                role="button"
                                tabIndex={0}
                                onPointerDown={(e) => handleCuePointerDown(e, cue)}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedCueId(cue.id);
                                }}
                                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                                title={`${cue.labelFa || cueMeta.titleFa} · فریم ${cue.startFrame}`}
                                className={`absolute top-1 bottom-1 cursor-grab overflow-hidden rounded border px-1.5 flex items-center select-none ${
                                  isSelected
                                    ? 'z-20 border-[#F4EFE6] bg-[#C9A96E]/35'
                                    : 'z-10 border-[#C9A96E]/50 bg-[#C9A96E]/18 hover:bg-[#C9A96E]/28'
                                }`}
                              >
                                <div className="absolute inset-0 opacity-60">
                                  <WaveformSvg
                                    peaks={cueAsset?.peaks ?? []}
                                    color="#F4EFE6"
                                    height={30}
                                    opacity={0.55}
                                  />
                                </div>
                                <span
                                  dir="rtl"
                                  className="relative z-10 truncate text-[9px] font-bold text-[#F4EFE6]"
                                >
                                  {cue.labelFa || cueMeta.titleFa}
                                </span>
                              </div>
                            );
                          })}
                      </div>
                    )}

                    <div
                      style={{ left: `${playheadPct}%` }}
                      className="pointer-events-none absolute top-0 bottom-0 z-30 w-0.5 bg-[#C9A96E]"
                    />
                  </div>
                </div>

                {/* Inline Track Controls when expanded */}
                {isExpanded && (
                  <div className="mr-48 grid grid-cols-2 gap-3 rounded-lg border border-white/10 bg-[#070B14] p-3 text-xs sm:grid-cols-4">
                    <div>
                      <span className="block text-[10px] text-slate-400">
                        سطح صدا ({toPersianDigits(trackState.volumeDb)} dB)
                      </span>
                      <input
                        type="range"
                        min={-36}
                        max={6}
                        step={1}
                        value={trackState.volumeDb}
                        onChange={(e) =>
                          updateTrack(trackKey, { volumeDb: Number(e.target.value) })
                        }
                        className="mt-1.5 w-full accent-[#C9A96E]"
                      />
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">
                        Fade In ({toPersianDigits(trackState.fadeInFrames)} فریم)
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={45}
                        step={1}
                        value={trackState.fadeInFrames}
                        onChange={(e) =>
                          updateTrack(trackKey, { fadeInFrames: Number(e.target.value) })
                        }
                        className="mt-1.5 w-full accent-[#C9A96E]"
                      />
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">
                        Fade Out ({toPersianDigits(trackState.fadeOutFrames)} فریم)
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={60}
                        step={1}
                        value={trackState.fadeOutFrames}
                        onChange={(e) =>
                          updateTrack(trackKey, { fadeOutFrames: Number(e.target.value) })
                        }
                        className="mt-1.5 w-full accent-[#C9A96E]"
                      />
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">
                        سرعت پخش ({toPersianDigits((trackState.playbackRate ?? 1).toFixed(2))}x)
                      </span>
                      <input
                        type="range"
                        min={0.75}
                        max={1.25}
                        step={0.05}
                        value={trackState.playbackRate ?? 1}
                        onChange={(e) =>
                          updateTrack(trackKey, { playbackRate: Number(e.target.value) })
                        }
                        className="mt-1.5 w-full accent-[#C9A96E]"
                      />
                    </div>
                    {trackKey === 'voice' && timeline.voiceOver && (
                      <div>
                        <span className="block text-[10px] text-slate-400">
                          شروع نریشن (فریم {toPersianDigits(trackState.startOffsetFrame ?? 0)})
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0, totalFrames - 30)}
                          step={3}
                          value={trackState.startOffsetFrame ?? 0}
                          onChange={(e) =>
                            updateTrack('voice', { startOffsetFrame: Number(e.target.value) })
                          }
                          className="mt-1.5 w-full accent-[#C9A96E]"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected SFX Cue Inspector */}
      {selectedCue && (
        <div className="rounded-xl border border-[#C9A96E]/35 bg-[#070B14] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <Volume2 className="h-3.5 w-3.5 text-[#C9A96E]" />
              <span className="font-bold text-[#F4EFE6]">
                {selectedCue.labelFa || getSoundAssetMeta(selectedCue.assetId).titleFa}
              </span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="text-slate-400 tabular-nums">
                فریم {toPersianDigits(selectedCue.startFrame)} (
                {toPersianDigits((selectedCue.startFrame / 30).toFixed(2))} ثانیه)
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('all');
                  setLibraryModalMode({
                    open: true,
                    targetTrack: 'sfx',
                    replaceCueId: selectedCue.id,
                  });
                }}
                className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-[#C9A96E] hover:border-[#C9A96E]"
              >
                جایگزینی از کتابخانه
              </button>
              <button
                type="button"
                onClick={() => removeCue(selectedCue.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] text-red-300 hover:bg-red-500/20"
              >
                <Trash2 className="h-3 w-3" />
                <span>حذف افکت</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedCueId(null)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
            <div>
              <label className="block text-[10px] text-slate-400">
                فریم شروع ({toPersianDigits(selectedCue.startFrame)})
              </label>
              <input
                type="range"
                min={0}
                max={Math.max(10, totalFrames - 6)}
                step={1}
                value={selectedCue.startFrame}
                onChange={(e) =>
                  updateCue(selectedCue.id, { startFrame: Number(e.target.value) })
                }
                className="mt-1.5 w-full accent-[#C9A96E]"
              />
            </div>

            <div>
              <label className="block text-[10px] text-slate-400">
                مدت ({toPersianDigits(selectedCue.durationFrames)} فریم)
              </label>
              <input
                type="range"
                min={4}
                max={90}
                step={1}
                value={selectedCue.durationFrames}
                onChange={(e) =>
                  updateCue(selectedCue.id, { durationFrames: Number(e.target.value) })
                }
                className="mt-1.5 w-full accent-[#C9A96E]"
              />
            </div>

            <div>
              <label className="block text-[10px] text-slate-400">
                حجم صدا ({toPersianDigits(selectedCue.volumeDb)} dB)
              </label>
              <input
                type="range"
                min={-24}
                max={6}
                step={1}
                value={selectedCue.volumeDb}
                onChange={(e) =>
                  updateCue(selectedCue.id, { volumeDb: Number(e.target.value) })
                }
                className="mt-1.5 w-full accent-[#C9A96E]"
              />
            </div>

            <div>
              <label className="block text-[10px] text-slate-400">
                Fade Out ({toPersianDigits(selectedCue.fadeOutFrames)} فریم)
              </label>
              <input
                type="range"
                min={0}
                max={24}
                step={1}
                value={selectedCue.fadeOutFrames}
                onChange={(e) =>
                  updateCue(selectedCue.id, { fadeOutFrames: Number(e.target.value) })
                }
                className="mt-1.5 w-full accent-[#C9A96E]"
              />
            </div>

            <div>
              <label className="block text-[10px] text-slate-400">
                سرعت ({toPersianDigits((selectedCue.playbackRate ?? 1).toFixed(2))}x)
              </label>
              <input
                type="range"
                min={0.7}
                max={1.4}
                step={0.05}
                value={selectedCue.playbackRate ?? 1}
                onChange={(e) =>
                  updateCue(selectedCue.id, { playbackRate: Number(e.target.value) })
                }
                className="mt-1.5 w-full accent-[#C9A96E]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Categorized 10-Category Sound Library Modal */}
      {libraryModalMode.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl border border-white/15 bg-[#0C1322] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h4 className="text-sm font-bold text-[#F4EFE6]">
                  کتابخانه استودیویی افکت‌ها و موسیقی راوی
                </h4>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  تمامی فایل‌ها به‌صورت WAV استریو با مجوز تجاری آزاد (CC0) ذخیره شده‌اند
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  previewAudioRef.current?.pause();
                  setPreviewPlayingId(null);
                  setLibraryModalMode({ open: false, targetTrack: 'sfx' });
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Search & Category Filter */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute right-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="جستجو نام یا کاربرد صدا (مثلاً lock، sync، impact)..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#070B14] py-2 pr-8 pl-3 text-xs text-[#F4EFE6] placeholder:text-slate-500 focus:border-[#C9A96E] focus:outline-none"
                />
              </div>

              {libraryModalMode.targetTrack === 'sfx' && (
                <select
                  value={categoryFilter}
                  onChange={(e) =>
                    setCategoryFilter(e.target.value as SoundCategoryId | 'all')
                  }
                  className="rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                >
                  <option value="all">همه دسته‌های افکت</option>
                  {(Object.keys(SOUND_CATEGORY_LABELS) as SoundCategoryId[])
                    .filter((k) => k !== 'background_music' && k !== 'ambient')
                    .map((k) => (
                      <option key={k} value={k}>
                        {SOUND_CATEGORY_LABELS[k]}
                      </option>
                    ))}
                </select>
              )}
            </div>

            {/* Asset List */}
            <div className="flex-1 overflow-y-auto space-y-2 pl-1">
              {filteredLibraryAssets.map((asset) => {
                const isPlayingAsset = previewPlayingId === asset.id;
                return (
                  <div
                    key={asset.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#070B14] px-3.5 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => handlePreviewLibraryAsset(asset)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#C9A96E]/40 bg-[#C9A96E]/10 text-[#C9A96E] hover:bg-[#C9A96E]/25"
                      title="پیش‌شنوایی صدا"
                    >
                      {isPlayingAsset ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-bold text-[#F4EFE6] truncate">
                          {asset.titleFa}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="text-[11px] text-[#C9A96E] shrink-0">
                          {asset.categoryFa}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                          {toPersianDigits(asset.durationSec.toFixed(2))}ث
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-400">
                        {asset.descriptionFa} · {asset.license}
                      </p>
                    </div>

                    <div className="hidden h-7 w-28 shrink-0 sm:block">
                      <WaveformSvg peaks={asset.peaks} color="#C9A96E" height={28} opacity={0.75} />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectLibraryAsset(asset)}
                      className="rounded-lg bg-[#C9A96E] px-3 py-1.5 text-xs font-bold text-[#070B14] hover:bg-[#D8BA82] whitespace-nowrap shrink-0"
                    >
                      انتخاب
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
