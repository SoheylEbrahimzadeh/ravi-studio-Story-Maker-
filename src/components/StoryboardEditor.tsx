import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Combine,
  Eye,
  EyeOff,
  Film,
  Pause,
  Play,
  Replace,
  RotateCcw,
  Scissors,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import type {
  SmartVideoProject,
  SmartVideoScene,
  SmartVideoVisualMode,
  SpeechIssueCandidate,
} from '../types/studio.ts';
import { toPersianDigits } from '../utils/motionPresets.ts';
import {
  ARCHETYPE_LABELS_FA,
  computeSmartVideoTimelineSlots,
  syncSceneContentToSourceRange,
  VISUAL_MODE_LABELS,
} from '../utils/smartVideoPresets.ts';

interface StoryboardEditorProps {
  project: SmartVideoProject;
  isAutoCleaning: boolean;
  mediaAvailable?: boolean;
  onUpdateProject: (patch: Partial<SmartVideoProject>, recordHistory?: boolean) => void;
  onReplaceAllScenes: (nextScenes: SmartVideoScene[], nextIssues?: SpeechIssueCandidate[]) => void;
  onAutoCleanNow: () => void;
  onRestoreOriginalSnapshot: () => void;
  onContinueToAutoEdit: () => void;
}

function fmtSec(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = (s % 60).toFixed(1);
  return m > 0
    ? `${toPersianDigits(m)}:${toPersianDigits(r.padStart(4, '0'))}`
    : `${toPersianDigits(r)}ث`;
}

const InlineClipPreviewPlayer: React.FC<{
  mediaUrl: string;
  startSec: number;
  endSec: number;
  onClose: () => void;
}> = ({ mediaUrl, startSec, endSec, onClose }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(true);
  const [nowSec, setNowSec] = useState(startSec);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.currentTime = startSec;
    setNowSec(startSec);
    void vid.play().catch(() => setPlaying(false));
  }, [startSec, endSec]);

  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid) return;
    setNowSec(vid.currentTime);
    if (vid.currentTime >= endSec) {
      vid.currentTime = startSec;
      if (!playing) vid.pause();
    }
  };

  return (
    <div className="relative overflow-hidden rounded-xl border border-[#C9A96E]/50 bg-[#050811]">
      <video
        ref={videoRef}
        src={mediaUrl}
        playsInline
        onTimeUpdate={handleTimeUpdate}
        className="aspect-[9/16] max-h-56 w-full bg-black object-contain"
      />
      <div className="flex items-center justify-between gap-2 bg-[#070B14]/95 px-2.5 py-1.5 text-[11px]">
        <button
          type="button"
          onClick={() => {
            const vid = videoRef.current;
            if (!vid) return;
            if (vid.paused) {
              if (vid.currentTime < startSec || vid.currentTime >= endSec) {
                vid.currentTime = startSec;
              }
              void vid.play().catch(() => {});
              setPlaying(true);
            } else {
              vid.pause();
              setPlaying(false);
            }
          }}
          className="inline-flex items-center gap-1 rounded-md bg-[#C9A96E]/20 px-2 py-0.5 font-semibold text-[#C9A96E]"
        >
          {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          <span>{playing ? 'توقف' : 'پخش'}</span>
        </button>
        <span className="text-slate-300 tabular-nums">
          {fmtSec(nowSec)} / {fmtSec(endSec)}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-0.5 text-slate-400 hover:text-white"
          title="بستن پیش‌نمایش"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

const DualHandleRangeScrubber: React.FC<{
  videoId?: string;
  maxDurationSec: number;
  startSec: number;
  endSec: number;
  onChangeRange: (nextStart: number, nextEnd: number) => void;
}> = ({ videoId, maxDurationSec, startSec, endSec, onChangeRange }) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState<'start' | 'end' | null>(null);

  const safeMax = Math.max(1, maxDurationSec);
  const startPct = Math.max(0, Math.min(100, (startSec / safeMax) * 100));
  const endPct = Math.max(startPct + 2, Math.min(100, (endSec / safeMax) * 100));

  const filmstripSamples = useMemo(() => {
    if (!videoId) return [];
    const count = 6;
    return Array.from({ length: count }, (_, idx) => {
      const t = ((idx + 0.5) / count) * safeMax;
      return `/api/smart-video/thumb/${encodeURIComponent(videoId)}?t=${t.toFixed(2)}`;
    });
  }, [videoId, safeMax]);

  const computeSecFromPointer = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return startSec;
    const rect = el.getBoundingClientRect();
    // Visual bar runs left-to-right from 0 -> maxDurationSec for consistent frame scrubbing
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return Number((ratio * safeMax).toFixed(2));
  };

  useEffect(() => {
    if (!dragging) return;
    const handleMove = (e: PointerEvent) => {
      const sec = computeSecFromPointer(e.clientX);
      if (dragging === 'start') {
        const clamped = Math.max(0, Math.min(endSec - 0.5, sec));
        onChangeRange(clamped, endSec);
      } else {
        const clamped = Math.min(safeMax, Math.max(startSec + 0.5, sec));
        onChangeRange(startSec, clamped);
      }
    };
    const handleUp = () => setDragging(null);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [dragging, startSec, endSec, safeMax, onChangeRange]);

  return (
    <div dir="ltr" className="space-y-2 rounded-xl border border-white/10 bg-[#070B14] p-3">
      <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums" dir="rtl">
        <span>برش بصری از ویدیوی اصلی (بکشید یا دقیق تنظیم کنید):</span>
        <span className="font-semibold text-[#C9A96E]">
          {fmtSec(startSec)} تا {fmtSec(endSec)} ({toPersianDigits((endSec - startSec).toFixed(1))}ث)
        </span>
      </div>

      {/* Filmstrip + Dual Handles */}
      <div
        ref={trackRef}
        className="relative h-12 w-full select-none overflow-hidden rounded-lg border border-white/15 bg-slate-950"
      >
        {/* Background frame thumbnails */}
        <div className="grid h-full w-full grid-cols-6 opacity-45">
          {filmstripSamples.map((url, idx) => (
            <img
              key={`${idx}-${url}`}
              src={url}
              alt=""
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ))}
        </div>

        {/* Selected active clip window */}
        <div
          className="absolute top-0 bottom-0 border-y-2 border-[#C9A96E] bg-[#C9A96E]/20"
          style={{
            left: `${startPct}%`,
            width: `${Math.max(2, endPct - startPct)}%`,
          }}
        />

        {/* Start handle */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            setDragging('start');
          }}
          title="تغییر نقطه شروع صحنه"
          style={{ left: `calc(${startPct}% - 7px)` }}
          className="absolute top-0 bottom-0 z-10 flex w-3.5 cursor-ew-resize items-center justify-center rounded-l bg-[#C9A96E] text-[#070B14] shadow"
        >
          <span className="h-4 w-0.5 rounded bg-[#070B14]" />
        </button>

        {/* End handle */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            setDragging('end');
          }}
          title="تغییر نقطه پایان صحنه"
          style={{ left: `calc(${endPct}% - 7px)` }}
          className="absolute top-0 bottom-0 z-10 flex w-3.5 cursor-ew-resize items-center justify-center rounded-r bg-emerald-400 text-[#070B14] shadow"
        >
          <span className="h-4 w-0.5 rounded bg-[#070B14]" />
        </button>
      </div>

      {/* Precise Nudge Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]" dir="rtl">
        <div className="flex items-center gap-1.5">
          <span className="text-slate-400">نقطه شروع:</span>
          <button
            type="button"
            onClick={() => onChangeRange(Math.max(0, Number((startSec - 0.3).toFixed(2))), endSec)}
            className="rounded border border-white/15 bg-white/5 px-2 py-0.5 text-slate-200 hover:border-[#C9A96E]"
          >
            -۰.۳ث
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeRange(Math.min(endSec - 0.5, Number((startSec + 0.3).toFixed(2))), endSec)
            }
            className="rounded border border-white/15 bg-white/5 px-2 py-0.5 text-slate-200 hover:border-[#C9A96E]"
          >
            +۰.۳ث
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-slate-400">نقطه پایان:</span>
          <button
            type="button"
            onClick={() =>
              onChangeRange(startSec, Math.max(startSec + 0.5, Number((endSec - 0.3).toFixed(2))))
            }
            className="rounded border border-white/15 bg-white/5 px-2 py-0.5 text-slate-200 hover:border-emerald-400"
          >
            -۰.۳ث
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeRange(startSec, Math.min(safeMax, Number((endSec + 0.3).toFixed(2))))
            }
            className="rounded border border-white/15 bg-white/5 px-2 py-0.5 text-slate-200 hover:border-emerald-400"
          >
            +۰.۳ث
          </button>
        </div>
      </div>
    </div>
  );
};

export const StoryboardEditor: React.FC<StoryboardEditorProps> = ({
  project,
  isAutoCleaning,
  mediaAvailable = true,
  onUpdateProject,
  onReplaceAllScenes,
  onAutoCleanNow,
  onRestoreOriginalSnapshot,
  onContinueToAutoEdit,
}) => {
  const [playingSceneId, setPlayingSceneId] = useState<string | null>(null);
  const [replacingSceneId, setReplacingSceneId] = useState<string | null>(null);
  const [replaceInSec, setReplaceInSec] = useState<number>(0);
  const [replaceOutSec, setReplaceOutSec] = useState<number>(3);
  const replaceVideoRef = useRef<HTMLVideoElement | null>(null);

  const maxSourceSec = Math.max(2, project.video?.durationSec || 20);
  const { slots, totalEditedDurationSec } = useMemo(
    () => computeSmartVideoTimelineSlots(project.scenes, 30),
    [project.scenes]
  );

  const speechIssues = project.speechIssues ?? [];
  const pendingIssues = speechIssues.filter((i) => i.status === 'pending_review');
  const autoCutIssues = speechIssues.filter(
    (i) => i.status === 'auto_cut' || i.status === 'approved_cut'
  );

  const handleIssueDecision = (issue: SpeechIssueCandidate, decision: 'cut' | 'keep') => {
    const nextIssues: SpeechIssueCandidate[] = speechIssues.map((it) =>
      it.id === issue.id
        ? { ...it, status: decision === 'cut' ? 'approved_cut' : 'kept' }
        : it
    );
    const nextScenes = project.scenes.map((sc) => {
      if (sc.id !== issue.sceneId) return sc;
      if (decision === 'cut') {
        return { ...sc, excluded: true, cutReason: issue.reason };
      }
      return { ...sc, excluded: false, cutReason: undefined, suggestedCutReason: undefined };
    });
    onReplaceAllScenes(nextScenes, nextIssues);
  };

  const handleTrimSceneRange = (scene: SmartVideoScene, newStart: number, newEnd: number) => {
    const synced = syncSceneContentToSourceRange(
      scene,
      newStart,
      newEnd,
      project.transcriptWords
    );
    const nextScenes = project.scenes.map((sc) => (sc.id === scene.id ? synced : sc));
    onUpdateProject({ scenes: nextScenes }, false);
  };

  const openReplaceModal = (scene: SmartVideoScene) => {
    setReplacingSceneId(scene.id);
    setReplaceInSec(scene.sourceStartSec);
    setReplaceOutSec(scene.sourceEndSec);
  };

  const confirmReplaceClip = () => {
    if (!replacingSceneId) return;
    const target = project.scenes.find((s) => s.id === replacingSceneId);
    if (!target) return;
    const synced = syncSceneContentToSourceRange(
      target,
      replaceInSec,
      replaceOutSec,
      project.transcriptWords
    );
    const nextScenes = project.scenes.map((s) => (s.id === target.id ? synced : s));
    onReplaceAllScenes(nextScenes);
    setReplacingSceneId(null);
  };

  const handleSplitAtMidpoint = (sceneId: string) => {
    const idx = project.scenes.findIndex((s) => s.id === sceneId);
    if (idx < 0) return;
    const target = project.scenes[idx];
    const span = target.sourceEndSec - target.sourceStartSec;
    if (span < 1.4) return;
    const mid = Number((target.sourceStartSec + span / 2).toFixed(2));
    const firstPart = syncSceneContentToSourceRange(
      { ...target, id: `${target.id}-a` },
      target.sourceStartSec,
      mid,
      project.transcriptWords
    );
    const secondPart = syncSceneContentToSourceRange(
      {
        ...target,
        id: `${target.id}-b`,
        visualMode: target.visualMode === 'user_full' ? 'pip_corner' : 'user_with_overlay',
      },
      mid,
      target.sourceEndSec,
      project.transcriptWords
    );
    const next = [...project.scenes];
    next.splice(idx, 1, firstPart, secondPart);
    onReplaceAllScenes(next.map((s, i) => ({ ...s, index: i + 1 })));
  };

  const handleMergeWithNext = (sceneId: string) => {
    const idx = project.scenes.findIndex((s) => s.id === sceneId);
    if (idx < 0 || idx >= project.scenes.length - 1) return;
    const cur = project.scenes[idx];
    const nxt = project.scenes[idx + 1];
    const combinedStart = Math.min(cur.sourceStartSec, nxt.sourceStartSec);
    const combinedEnd = Math.max(cur.sourceEndSec, nxt.sourceEndSec);
    const merged = syncSceneContentToSourceRange(
      {
        ...cur,
        excluded: false,
        cutReason: undefined,
        keywords: Array.from(new Set([...cur.keywords, ...nxt.keywords])),
      },
      combinedStart,
      combinedEnd,
      project.transcriptWords
    );
    const next = [...project.scenes];
    next.splice(idx, 2, merged);
    onReplaceAllScenes(next.map((s, i) => ({ ...s, index: i + 1 })));
  };

  const handleReorder = (sceneId: string, dir: 'up' | 'down') => {
    const idx = project.scenes.findIndex((s) => s.id === sceneId);
    if (idx < 0) return;
    const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= project.scenes.length) return;
    const next = [...project.scenes];
    const tmp = next[idx];
    next[idx] = next[swapIdx];
    next[swapIdx] = tmp;
    onReplaceAllScenes(next.map((s, i) => ({ ...s, index: i + 1 })));
  };

  const handleToggleExclude = (sceneId: string) => {
    const next = project.scenes.map((sc) =>
      sc.id === sceneId
        ? {
            ...sc,
            excluded: !sc.excluded,
            cutReason: !sc.excluded ? sc.cutReason || 'حذف‌شده در استوری‌بورد' : undefined,
          }
        : sc
    );
    onReplaceAllScenes(next);
  };

  const replacingScene = replacingSceneId
    ? project.scenes.find((s) => s.id === replacingSceneId) || null
    : null;

  return (
    <div className="space-y-5">
      {/* Top Storyboard Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#070B14] p-4">
        <div>
          <h3 className="text-base font-bold text-[#F4EFE6]">
            استوری‌بورد واقعی و ویرایشگر صحنه‌ها
          </h3>
          <p className="mt-1 text-xs text-slate-400 tabular-nums">
            {toPersianDigits(slots.length)} صحنه فعال از {toPersianDigits(project.scenes.length)} بخش · مدت نهایی فعلی:{' '}
            <span className="font-bold text-[#C9A96E]">{fmtSec(totalEditedDurationSec)}</span> · با تغییر بازه هر صحنه، متن و زیرنویس هم خودکار همگام میشن
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAutoCleanNow}
            disabled={isAutoCleaning}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
          >
            <Scissors className="h-3.5 w-3.5" />
            <span>{isAutoCleaning ? 'در حال بررسی...' : 'تحلیل مجدد تپق و مکث'}</span>
          </button>

          {project.originalScenesSnapshot && project.originalScenesSnapshot.length > 0 && (
            <button
              type="button"
              onClick={onRestoreOriginalSnapshot}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-slate-300 hover:border-[#C9A96E]/50 hover:text-[#F4EFE6]"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>بازگردانی وضعیت اولیه</span>
            </button>
          )}

          <button
            type="button"
            onClick={onContinueToAutoEdit}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-[#C9A96E] to-[#DFC48E] px-4 py-2 text-xs font-bold text-[#070B14] shadow-lg shadow-[#C9A96E]/20"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>ادامه به تدوین خودکار</span>
          </button>
        </div>
      </div>

      {/* Speech Analysis Issues Review Panel (Confidence-Based: High=Auto-Cut, Medium/Low=Pending Review) */}
      {(pendingIssues.length > 0 || autoCutIssues.length > 0) && (
        <div className="space-y-3 rounded-2xl border border-amber-500/30 bg-[#090F1D] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              <h4 className="text-sm font-bold text-[#F4EFE6]">
                تشخیص هوشمند تپق، تکرار و مکث‌های گفتاری
              </h4>
            </div>
            <div className="flex items-center gap-3 text-[11px] tabular-nums">
              <span className="text-amber-300">
                {toPersianDigits(pendingIssues.length)} مورد نیازمند تصمیم شما
              </span>
              <span className="text-emerald-300">
                {toPersianDigits(autoCutIssues.length)} مورد برش‌خورده با اطمینان بالا
              </span>
            </div>
          </div>

          {pendingIssues.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] text-slate-300">
                موارد زیر ممکنه تپق باشن یا تاکید عمدی شما؛ به‌صورت خودکار حذف نشدن تا خودتون تایید کنید:
              </p>
              <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
                {pendingIssues.map((iss) => (
                  <div
                    key={iss.id}
                    className="flex flex-col justify-between gap-2.5 rounded-xl border border-amber-400/35 bg-[#070B14] p-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-amber-300">{iss.labelFa}</span>
                        <span className="text-slate-400 tabular-nums">
                          {fmtSec(iss.sourceStartSec)} تا {fmtSec(iss.sourceEndSec)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs font-medium text-[#F4EFE6]">
                        «{iss.spokenText}»
                      </p>
                      {iss.keptAlternativeText && (
                        <p className="mt-1 text-[11px] text-emerald-300">
                          نسخه کامل‌تر بعدی: «{iss.keptAlternativeText.slice(0, 72)}»
                        </p>
                      )}
                      <p className="mt-1 text-[11px] text-slate-400">{iss.reason}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPlayingSceneId(iss.sceneId)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-slate-200 hover:border-[#C9A96E]"
                      >
                        <Play className="h-3 w-3 text-[#C9A96E]" />
                        <span>شنیدن و دیدن</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleIssueDecision(iss, 'cut')}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 border border-rose-400/45 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/30"
                      >
                        <Scissors className="h-3 w-3" />
                        <span>تایید و حذف</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleIssueDecision(iss, 'keep')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-400/45 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/30"
                      >
                        <Check className="h-3 w-3" />
                        <span>نگه‌داشتن (عمدی است)</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {autoCutIssues.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-2.5 text-xs">
              <span className="text-[11px] text-slate-400">حذف‌های خودکار قابل بازگشت:</span>
              {autoCutIssues.map((iss) => (
                <button
                  key={`undo-${iss.id}`}
                  type="button"
                  onClick={() => handleIssueDecision(iss, 'keep')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#070B14] px-2.5 py-1 text-[11px] text-slate-200 hover:border-[#C9A96E]"
                  title={iss.reason}
                >
                  <RotateCcw className="h-3 w-3 text-[#C9A96E]" />
                  <span>
                    {iss.labelFa} ({fmtSec(iss.sourceStartSec)}–{fmtSec(iss.sourceEndSec)})
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Scene-by-Scene Real Storyboard Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {project.scenes.map((scene, idx) => {
          const mid = (scene.sourceStartSec + scene.sourceEndSec) / 2;
          const thumbUrl =
            mediaAvailable && project.video?.videoId
              ? `/api/smart-video/thumb/${encodeURIComponent(project.video.videoId)}?t=${mid.toFixed(2)}`
              : '';
          const isPlaying = playingSceneId === scene.id;

          return (
            <div
              key={scene.id}
              className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 transition-colors ${
                scene.excluded
                  ? 'border-rose-500/25 bg-[#070B14]/45 opacity-65'
                  : 'border-white/12 bg-[#090F1D]'
              }`}
            >
              {/* Top Row: Thumbnail / Inline Clip Player + Scene Metadata */}
              <div className="flex gap-3.5">
                <div className="w-28 shrink-0">
                  {mediaAvailable && isPlaying && project.video?.mediaUrl ? (
                    <InlineClipPreviewPlayer
                      mediaUrl={project.video.mediaUrl}
                      startSec={scene.sourceStartSec}
                      endSec={scene.sourceEndSec}
                      onClose={() => setPlayingSceneId(null)}
                    />
                  ) : (
                    <div className="group relative overflow-hidden rounded-xl border border-white/15 bg-black">
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={`فریم صحنه ${toPersianDigits(idx + 1)}`}
                          referrerPolicy="no-referrer"
                          className="aspect-[9/16] w-full object-cover"
                        />
                      ) : (
                        <div className="aspect-[9/16] w-full bg-slate-900" />
                      )}
                      {project.video?.mediaUrl && (
                        <button
                          type="button"
                          onClick={() => setPlayingSceneId(scene.id)}
                          className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-90 transition hover:bg-black/55"
                          title="پخش همین کلیپ"
                        >
                          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#C9A96E] text-[#070B14] shadow-lg">
                            <Play className="h-4 w-4 fill-current" />
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold text-[#C9A96E] tabular-nums">
                        صحنه {toPersianDigits(idx + 1)}
                      </span>
                      <span className="text-slate-400 tabular-nums">
                        {fmtSec(scene.sourceStartSec)} تا {fmtSec(scene.sourceEndSec)}
                      </span>
                    </div>

                    {scene.excluded ? (
                      <span className="rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
                        برش‌خورده: {scene.cutReason || 'حذف موقت'}
                      </span>
                    ) : (
                      <span className="text-[11px] text-emerald-300">
                        فعال در خروجی
                      </span>
                    )}
                  </div>

                  {/* Direct editable visual headline & synced spoken transcript */}
                  <div className="rounded-xl border border-white/10 bg-[#070B14] p-2.5">
                    <p className="text-[11px] font-semibold text-[#C9A96E]">
                      گفتار واقعی این صحنه (همگام‌سازی خودکار با بازه ویدیو):
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#F4EFE6]">
                      {scene.spokenText || 'بدون کلام در این بازه زمانی'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <select
                      value={scene.visualMode}
                      onChange={(e) => {
                        const nextScenes = project.scenes.map((s) =>
                          s.id === scene.id
                            ? { ...s, visualMode: e.target.value as SmartVideoVisualMode }
                            : s
                        );
                        onUpdateProject({ scenes: nextScenes }, true);
                      }}
                      className="w-full rounded-lg border border-white/15 bg-[#070B14] px-2 py-1.5 text-[11px] text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                    >
                      {(Object.keys(VISUAL_MODE_LABELS) as SmartVideoVisualMode[]).map((vm) => (
                        <option key={vm} value={vm}>
                          {VISUAL_MODE_LABELS[vm]}
                        </option>
                      ))}
                    </select>

                    <div className="rounded-lg border border-white/10 bg-[#070B14] px-2.5 py-1.5 text-[11px] text-slate-300 truncate">
                      مفهوم بصری: {ARCHETYPE_LABELS_FA[scene.visualArchetype] ?? scene.headline}
                    </div>
                  </div>
                </div>
              </div>

              {/* Dual-Handle Interactive Range Scrubber */}
              <DualHandleRangeScrubber
                videoId={project.video?.videoId}
                maxDurationSec={maxSourceSec}
                startSec={scene.sourceStartSec}
                endSec={scene.sourceEndSec}
                onChangeRange={(ns, ne) => handleTrimSceneRange(scene, ns, ne)}
              />

              {/* Real Storyboard Editing Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-white/10 pt-2.5 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openReplaceModal(scene)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#C9A96E]/40 bg-[#C9A96E]/10 px-2.5 py-1 font-medium text-[#C9A96E] hover:bg-[#C9A96E]/20"
                  >
                    <Replace className="h-3 w-3" />
                    <span>انتخاب بخش دیگر ویدیو</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSplitAtMidpoint(scene.id)}
                    disabled={scene.sourceEndSec - scene.sourceStartSec < 1.4}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 py-1 text-slate-200 hover:border-[#C9A96E] disabled:opacity-35"
                  >
                    <Scissors className="h-3 w-3" />
                    <span>تقسیم</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleMergeWithNext(scene.id)}
                    disabled={idx === project.scenes.length - 1}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 py-1 text-slate-200 hover:border-[#C9A96E] disabled:opacity-35"
                  >
                    <Combine className="h-3 w-3" />
                    <span>ادغام با بعدی</span>
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleReorder(scene.id, 'up')}
                    disabled={idx === 0}
                    title="جابجایی به قبل"
                    className="rounded-lg border border-white/10 p-1.5 text-slate-300 hover:border-[#C9A96E] disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReorder(scene.id, 'down')}
                    disabled={idx === project.scenes.length - 1}
                    title="جابجایی به بعد"
                    className="rounded-lg border border-white/10 p-1.5 text-slate-300 hover:border-[#C9A96E] disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleExclude(scene.id)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium ${
                      scene.excluded
                        ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                        : 'border-rose-400/35 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20'
                    }`}
                  >
                    {scene.excluded ? (
                      <>
                        <Eye className="h-3 w-3" />
                        <span>بازگرداندن</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3 w-3" />
                        <span>حذف از خروجی</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Replace Clip From Original Source Video Modal */}
      {mediaAvailable && replacingScene && project.video?.mediaUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl space-y-4 rounded-2xl border border-[#C9A96E]/40 bg-[#0B1120] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Film className="h-4 w-4 text-[#C9A96E]" />
                <h4 className="text-sm font-bold text-[#F4EFE6]">
                  انتخاب بخش جایگزین از ویدیوی اصلی برای صحنه {toPersianDigits(replacingScene.index)}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setReplacingSceneId(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <video
                ref={replaceVideoRef}
                src={project.video.mediaUrl}
                controls
                playsInline
                className="aspect-[9/16] max-h-72 w-full rounded-xl border border-white/15 bg-black object-contain"
              />
              <div className="flex flex-col justify-between space-y-3">
                <div className="space-y-2 text-xs">
                  <p className="text-slate-300">
                    نقطه شروع و پایان دلخواه را روی ویدیوی خام تنظیم کنید؛ گفتار و زیرنویس متناسب با بازه جدید به‌صورت خودکار همگام‌سازی میشن.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const v = replaceVideoRef.current;
                      if (!v) return;
                      v.currentTime = replaceInSec;
                      void v.play().catch(() => {});
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] text-[#C9A96E] hover:border-[#C9A96E]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>پخش از نقطه شروع انتخابی ({fmtSec(replaceInSec)})</span>
                  </button>
                </div>

                <DualHandleRangeScrubber
                  videoId={project.video.videoId}
                  maxDurationSec={maxSourceSec}
                  startSec={replaceInSec}
                  endSec={replaceOutSec}
                  onChangeRange={(ns, ne) => {
                    setReplaceInSec(ns);
                    setReplaceOutSec(ne);
                    if (replaceVideoRef.current) {
                      replaceVideoRef.current.currentTime = ns;
                    }
                  }}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => setReplacingSceneId(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs text-slate-300 hover:bg-white/5"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={confirmReplaceClip}
                className="rounded-xl bg-gradient-to-l from-[#C9A96E] to-[#DFC48E] px-5 py-2 text-xs font-bold text-[#070B14]"
              >
                تایید جایگزینی و همگام‌سازی زیرنویس
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
