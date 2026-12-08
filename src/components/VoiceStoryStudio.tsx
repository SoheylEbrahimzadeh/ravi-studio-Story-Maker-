import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  Info,
  Loader2,
  Mic,
  Music,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AudioCutRange,
  CredibilityBadge,
  TransitionSfxType,
  VoiceScriptSegment,
  VoiceStoryProject,
} from '../types/studio.ts';
import { triggerBlobDownload } from '../utils/galleryStorage.ts';
import { parseJsonSafely } from '../utils/safeFetchJson.ts';
import {
  ensureFontsLoaded,
  preloadAllStudioBackdrops,
  renderVoiceFrameToCanvas,
  STORY_H,
  STORY_W,
  toPersianDigits,
} from '../utils/luxuryCanvasEngine.ts';
import {
  computeVoiceSoundCues,
  createDuckedAmbientPad,
  createMasterSoundBus,
  playUiSoundCue,
  scheduleMotionSoundCue,
} from '../utils/soundDesignEngine.ts';
import {
  buildEditedVoiceBlob,
  exportVoiceStoryMp4,
} from '../utils/videoExportEngine.ts';
import { SFX_OPTIONS } from './AnimatedStoryStudio.tsx';

interface VoiceStoryStudioProps {
  activeProject: VoiceStoryProject | null;
  recentTopics: string[];
  isActiveTab: boolean;
  onSaveProject: (project: VoiceStoryProject) => void;
  onUpdateProject: (project: VoiceStoryProject) => void;
  onBusyChange?: (busy: boolean) => void;
  onBankChanged?: () => void;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || '');
      const commaIdx = res.indexOf(',');
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(new Error('خطا در خواندن فایل صوتی'));
    reader.readAsDataURL(blob);
  });
}

function assignProportionalTimings(
  segments: VoiceScriptSegment[],
  totalDurationSec: number
): VoiceScriptSegment[] {
  const weights = segments.map((s) => Math.max(4, s.spokenText.trim().length));
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  let cursor = 0;
  return segments.map((seg, idx) => {
    const share = (weights[idx] / totalWeight) * totalDurationSec;
    const startSec = Number(cursor.toFixed(2));
    cursor += share;
    const endSec = idx === segments.length - 1 ? totalDurationSec : Number(cursor.toFixed(2));
    return { ...seg, startSec, endSec };
  });
}

export const VoiceStoryStudio: React.FC<VoiceStoryStudioProps> = ({
  activeProject,
  recentTopics,
  isActiveTab,
  onSaveProject,
  onUpdateProject,
  onBusyChange,
  onBankChanged,
}) => {
  const [topicHint, setTopicHint] = useState('');
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [scriptApproved, setScriptApproved] = useState(false);
  const [editingMetaSegId, setEditingMetaSegId] = useState<string | null>(null);

  // Original raw audio & non-destructive trim/cut state
  const [rawVoiceBlob, setRawVoiceBlob] = useState<Blob | null>(null);
  const [rawDurationSec, setRawDurationSec] = useState<number>(0);
  const [trimStartSec, setTrimStartSec] = useState<number>(0);
  const [trimEndSec, setTrimEndSec] = useState<number>(0);
  const [cuts, setCuts] = useState<AudioCutRange[]>([]);
  const [cutDraftStart, setCutDraftStart] = useState<number>(1);
  const [cutDraftEnd, setCutDraftEnd] = useState<number>(2.5);
  const [isApplyingAudioEdit, setIsApplyingAudioEdit] = useState(false);

  // Active processed voice recording / upload state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const [voiceDurationSec, setVoiceDurationSec] = useState<number>(0);
  const [isAligning, setIsAligning] = useState(false);

  // Live preview & SFX
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [previewTime, setPreviewTime] = useState(0);

  const [exportProgress, setExportProgress] = useState<{
    active: boolean;
    pct: number;
    label: string;
  }>({ active: false, pct: 0, label: '' });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingChunksRef = useRef<BlobPart[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const audioElemRef = useRef<HTMLAudioElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sfxAudioCtxRef = useRef<AudioContext | null>(null);
  const liveMusicStopRef = useRef<(() => void) | null>(null);
  const firedCueIdsRef = useRef<Set<string>>(new Set());

  const sfxEnabled = activeProject?.sfxEnabled ?? true;
  const sfxVolume = activeProject?.sfxVolume ?? 0.6;
  const musicVolume = activeProject?.musicVolume ?? 0;

  const scheduledCues = useMemo(
    () =>
      activeProject
        ? computeVoiceSoundCues(activeProject, voiceDurationSec || 24)
        : [],
    [activeProject, voiceDurationSec]
  );

  useEffect(() => {
    onBusyChange?.(
      isGeneratingScript ||
        isRecording ||
        isAligning ||
        isApplyingAudioEdit ||
        exportProgress.active
    );
  }, [
    isGeneratingScript,
    isRecording,
    isAligning,
    isApplyingAudioEdit,
    exportProgress.active,
    onBusyChange,
  ]);

  const stopLiveMusicBed = () => {
    if (liveMusicStopRef.current) {
      liveMusicStopRef.current();
      liveMusicStopRef.current = null;
    }
  };

  const ensureLiveAudioCtx = (): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (!sfxAudioCtxRef.current || sfxAudioCtxRef.current.state === 'closed') {
      sfxAudioCtxRef.current = new AudioContext();
    }
    if (sfxAudioCtxRef.current.state === 'suspended') {
      void sfxAudioCtxRef.current.resume().catch(() => {});
    }
    return sfxAudioCtxRef.current;
  };

  useEffect(() => {
    if (!isPreviewPlaying || !isActiveTab) {
      stopLiveMusicBed();
    }
  }, [isPreviewPlaying, isActiveTab]);

  const handleGenerateScript = async () => {
    playUiSoundCue('ui_click');
    setIsGeneratingScript(true);
    setErrorMsg(null);
    setScriptApproved(false);
    try {
      const res = await fetch('/api/studio/generate-voice-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicHint: topicHint.trim(),
          recentTopics,
        }),
      });
      const data = await parseJsonSafely<{
        title?: string;
        topicAngle?: string;
        credibilityLabel?: CredibilityBadge;
        segments?: Array<Partial<VoiceScriptSegment>>;
        dedupNotice?: unknown;
        freshSources?: unknown;
        error?: string;
      }>(res, 'خطا در تولید متن گفتاری.');
      if (!res.ok) {
        throw new Error(data.error || 'خطا در تولید متن گفتاری');
      }

      const segments: VoiceScriptSegment[] = (
        Array.isArray(data.segments) ? data.segments : []
      ).map((seg: Partial<VoiceScriptSegment>, idx: number) => ({
        id: `vseg-${Date.now()}-${idx + 1}`,
        index: typeof seg.index === 'number' ? seg.index : idx + 1,
        spokenText: seg.spokenText || '',
        sceneTitle: seg.sceneTitle || '',
        visualKeyword: seg.visualKeyword || '',
        diagramNodes: Array.isArray(seg.diagramNodes) ? seg.diagramNodes : [],
        visualType: seg.visualType || 'kinetic_statement',
      }));

      const project: VoiceStoryProject = {
        id: `voice-${Date.now()}`,
        createdAt: new Date().toISOString(),
        title: data.title || 'استوری با روایت صدای شخصی',
        topicAngle: data.topicAngle || data.title || '',
        credibilityLabel: data.credibilityLabel || 'تحلیل فنی',
        sfxType: 'smart_minimal',
        sfxEnabled: true,
        sfxVolume: 0.6,
        musicVolume: 0,
        segments,
        dedupNotice: typeof data.dedupNotice === 'string' ? data.dedupNotice : undefined,
        freshSources: Array.isArray(data.freshSources) ? data.freshSources : undefined,
      };
      onSaveProject(project);
      onBankChanged?.();
      playUiSoundCue('success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در تولید متن');
      playUiSoundCue('error');
    } finally {
      setIsGeneratingScript(false);
    }
  };

  const handleSegmentUpdate = (
    id: string,
    patch: Partial<VoiceScriptSegment>
  ) => {
    if (!activeProject) return;
    onUpdateProject({
      ...activeProject,
      segments: activeProject.segments.map((s) =>
        s.id === id ? { ...s, ...patch } : s
      ),
    });
  };

  const handleDeleteSegment = (id: string) => {
    if (!activeProject || activeProject.segments.length <= 1) return;
    playUiSoundCue('ui_click');
    const filtered = activeProject.segments
      .filter((s) => s.id !== id)
      .map((s, idx) => ({ ...s, index: idx + 1 }));
    const timed =
      voiceDurationSec > 0
        ? assignProportionalTimings(filtered, voiceDurationSec)
        : filtered;
    onUpdateProject({ ...activeProject, segments: timed });
  };

  const handleTestSfx = () => {
    if (!activeProject || !sfxEnabled || activeProject.sfxType === 'none') return;
    const ctx = ensureLiveAudioCtx();
    if (!ctx) return;
    const bus = createMasterSoundBus(ctx, ctx.destination, sfxVolume);
    scheduleMotionSoundCue(ctx, bus, 'scene_transition', ctx.currentTime + 0.02, 0.55);
  };

  const applyAudioTrimAndCuts = async (
    baseBlob: Blob,
    nextTrimStart: number,
    nextTrimEnd: number,
    nextCuts: AudioCutRange[]
  ) => {
    setIsApplyingAudioEdit(true);
    setErrorMsg(null);
    try {
      const { blob: editedBlob, durationSec } = await buildEditedVoiceBlob(
        baseBlob,
        nextTrimStart,
        nextTrimEnd,
        nextCuts
      );
      if (voiceUrl) URL.revokeObjectURL(voiceUrl);
      const nextUrl = URL.createObjectURL(editedBlob);
      setVoiceBlob(editedBlob);
      setVoiceUrl(nextUrl);
      setVoiceDurationSec(durationSec);
      setPreviewTime(0);
      setIsPreviewPlaying(false);
      stopLiveMusicBed();
      firedCueIdsRef.current.clear();

      if (activeProject) {
        const retimed = assignProportionalTimings(activeProject.segments, durationSec);
        onUpdateProject({ ...activeProject, segments: retimed });
      }
      playUiSoundCue('success');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'خطا در برش و ویرایش فایل صوتی'
      );
      playUiSoundCue('error');
    } finally {
      setIsApplyingAudioEdit(false);
    }
  };

  const processLoadedVoiceBlob = async (blob: Blob) => {
    if (voiceUrl) URL.revokeObjectURL(voiceUrl);
    const nextUrl = URL.createObjectURL(blob);
    setRawVoiceBlob(blob);
    setVoiceBlob(blob);
    setVoiceUrl(nextUrl);
    setPreviewTime(0);
    setIsPreviewPlaying(false);
    stopLiveMusicBed();
    firedCueIdsRef.current.clear();

    let duration = 20;
    try {
      const ctx = new AudioContext();
      const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      duration = Math.max(1.5, Number(buf.duration.toFixed(2)));
      void ctx.close();
    } catch {
      // keep fallback
    }
    setRawDurationSec(duration);
    setVoiceDurationSec(duration);
    setTrimStartSec(0);
    setTrimEndSec(duration);
    setCuts([]);
    setCutDraftStart(Math.min(1, Number((duration * 0.2).toFixed(1))));
    setCutDraftEnd(Math.min(duration, Number((duration * 0.4).toFixed(1))));

    if (activeProject) {
      const initialTimed = assignProportionalTimings(activeProject.segments, duration);
      onUpdateProject({ ...activeProject, segments: initialTimed });

      setIsAligning(true);
      try {
        const base64 = await blobToBase64(blob);
        const res = await fetch('/api/studio/align-voice-audio', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64: base64,
            mimeType: blob.type || 'audio/webm',
            totalDurationSec: duration,
            segments: activeProject.segments.map((s) => ({
              index: s.index,
              spokenText: s.spokenText,
            })),
          }),
        });
        if (res.ok) {
          const data = await parseJsonSafely<{
            timings?: Array<{ index: number; startSec: number; endSec: number }>;
          }>(res, 'خطا در همگام‌سازی صدا.');
          if (Array.isArray(data.timings) && data.timings.length > 0) {
            const aligned = activeProject.segments.map((seg) => {
              const found = data.timings?.find((t) => t.index === seg.index);
              if (found && found.endSec > found.startSec) {
                return {
                  ...seg,
                  startSec: Math.max(0, found.startSec),
                  endSec: Math.min(duration, found.endSec),
                };
              }
              return seg;
            });
            onUpdateProject({ ...activeProject, segments: aligned });
          }
        }
      } catch {
        // Keep proportional timings silently if alignment fails
      } finally {
        setIsAligning(false);
      }
    }
  };

  const handleStartRecording = async () => {
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordingChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordingChunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordingChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        void processLoadedVoiceBlob(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setRecordingSec(0);
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSec((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMsg('دسترسی به میکروفون تایید نشد. می‌توانید فایل صوتی را هم بارگذاری کنید.');
      playUiSoundCue('error');
    }
  };

  const handleStopRecording = () => {
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleUploadAudioFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    void processLoadedVoiceBlob(file);
    e.target.value = '';
  };

  const handleAddCutRange = async () => {
    if (!rawVoiceBlob) return;
    const s = Math.max(trimStartSec, Math.min(trimEndSec - 0.1, cutDraftStart));
    const e = Math.max(s + 0.1, Math.min(trimEndSec, cutDraftEnd));
    if (e - s < 0.1) return;
    const nextCuts = [
      ...cuts,
      { id: `cut-${Date.now()}`, startSec: Number(s.toFixed(2)), endSec: Number(e.toFixed(2)) },
    ];
    setCuts(nextCuts);
    await applyAudioTrimAndCuts(rawVoiceBlob, trimStartSec, trimEndSec, nextCuts);
  };

  const handleRemoveCutRange = async (cutId: string) => {
    if (!rawVoiceBlob) return;
    const nextCuts = cuts.filter((c) => c.id !== cutId);
    setCuts(nextCuts);
    await applyAudioTrimAndCuts(rawVoiceBlob, trimStartSec, trimEndSec, nextCuts);
  };

  const handleResetAudioEdits = async () => {
    if (!rawVoiceBlob) return;
    setTrimStartSec(0);
    setTrimEndSec(rawDurationSec);
    setCuts([]);
    await applyAudioTrimAndCuts(rawVoiceBlob, 0, rawDurationSec, []);
  };

  // Sync preview canvas with <audio> playback + event-locked ducked SFX
  useEffect(() => {
    if (!activeProject || !previewCanvasRef.current) return;
    let rafId = 0;

    const renderFrame = async () => {
      await Promise.all([ensureFontsLoaded(), preloadAllStudioBackdrops()]);
      const draw = () => {
        const audio = audioElemRef.current;
        const t = audio ? audio.currentTime : previewTime;
        const dur = voiceDurationSec || 24;
        if (audio && isPreviewPlaying) {
          setPreviewTime(audio.currentTime);
        }

        if (
          isPreviewPlaying &&
          isActiveTab &&
          sfxEnabled &&
          activeProject.sfxType !== 'none'
        ) {
          const ctx = sfxAudioCtxRef.current;
          if (ctx && ctx.state === 'running') {
            for (const cue of scheduledCues) {
              if (
                !firedCueIdsRef.current.has(cue.id) &&
                t >= cue.timeSec &&
                t - cue.timeSec < 0.35
              ) {
                firedCueIdsRef.current.add(cue.id);
                const bus = createMasterSoundBus(ctx, ctx.destination, sfxVolume);
                scheduleMotionSoundCue(ctx, bus, cue.cue, ctx.currentTime + 0.01, 0.45);
              }
            }
          }
        }

        const ctx = previewCanvasRef.current?.getContext('2d');
        if (ctx) {
          renderVoiceFrameToCanvas(
            ctx,
            activeProject,
            t,
            dur,
            isPreviewPlaying ? 0.45 : 0.15
          );
        }
        if (isPreviewPlaying && isActiveTab) {
          rafId = requestAnimationFrame(draw);
        }
      };
      draw();
    };

    void renderFrame();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    activeProject,
    isPreviewPlaying,
    previewTime,
    voiceDurationSec,
    isActiveTab,
    sfxEnabled,
    sfxVolume,
    scheduledCues,
  ]);

  const handleTogglePreviewPlayback = () => {
    const audio = audioElemRef.current;
    if (!audio) return;

    if (isPreviewPlaying) {
      audio.pause();
      stopLiveMusicBed();
      setIsPreviewPlaying(false);
    } else {
      const ctx = ensureLiveAudioCtx();
      firedCueIdsRef.current.clear();
      if (ctx && musicVolume > 0.005) {
        stopLiveMusicBed();
        liveMusicStopRef.current = createDuckedAmbientPad(
          ctx,
          ctx.destination,
          musicVolume,
          Math.max(1, (voiceDurationSec || 20) - audio.currentTime),
          true
        );
      }
      void audio.play();
      setIsPreviewPlaying(true);
    }
  };

  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current);
      stopLiveMusicBed();
      if (sfxAudioCtxRef.current && sfxAudioCtxRef.current.state !== 'closed') {
        void sfxAudioCtxRef.current.close();
      }
      if (voiceUrl) URL.revokeObjectURL(voiceUrl);
    };
  }, []);

  const handleExportMp4 = async () => {
    if (!activeProject || !voiceBlob) return;
    playUiSoundCue('ui_click');
    setIsPreviewPlaying(false);
    stopLiveMusicBed();
    setErrorMsg(null);
    setExportProgress({ active: true, pct: 2, label: 'آماده‌سازی میکس صدا و تصویر...' });
    try {
      const mp4Blob = await exportVoiceStoryMp4(
        activeProject,
        voiceBlob,
        (pct, label) => setExportProgress({ active: true, pct, label })
      );
      triggerBlobDownload(mp4Blob, `ravi-voice-story-${Date.now()}.mp4`);
      void fetch('/api/content-bank/mark-executed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: activeProject.id,
          section: 'voice_story',
          title: activeProject.title,
          topicAngle: activeProject.topicAngle,
          summary: activeProject.segments.map((s) => s.sceneTitle).join(' · '),
        }),
      })
        .then(() => onBankChanged?.())
        .catch(() => {});
      playUiSoundCue('success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در خروجی ویدیو');
      playUiSoundCue('error');
    } finally {
      setTimeout(() => {
        setExportProgress({ active: false, pct: 0, label: '' });
      }, 1200);
    }
  };

  const hasTrimOrCut =
    rawDurationSec > 0 &&
    (trimStartSec > 0.05 ||
      trimEndSec < rawDurationSec - 0.05 ||
      cuts.length > 0);

  return (
    <div className="space-y-6">
      {/* Step 1: Script Generation Bar */}
      <div className="rounded-2xl border border-white/10 bg-[#0C1322] p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex-1 space-y-2">
            <label className="block text-xs font-medium text-[#C9A96E]">
              موضوع روایت صوتی (اختیاری — برای جستجوی موضوع به‌روز و غیرتکراری خالی بگذارید)
            </label>
            <textarea
              rows={2}
              placeholder="موضوع یا متن اولیه مورد نظرتان را بنویسید (در صورت ثبت قبلی در بانک محتوا، زاویه جدیدی جایگزین می‌شود)..."
              value={topicHint}
              onChange={(e) => setTopicHint(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#070B14] px-4 py-2.5 text-sm leading-relaxed text-[#F4EFE6] placeholder:text-slate-500 focus:border-[#C9A96E] focus:outline-none"
            />
          </div>

          <div className="lg:pt-6">
            <button
              type="button"
              onClick={handleGenerateScript}
              disabled={isGeneratingScript}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#C9A96E] px-6 py-3 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#D8BA82] disabled:opacity-60 whitespace-nowrap"
            >
              {isGeneratingScript ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>در حال جستجو و نوشتن متن...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>ساخت استوری با صدای من</span>
                </>
              )}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-950/40 px-4 py-3 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {!activeProject ? (
        <div className="flex min-h-[340px] flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#0C1322] p-8 text-center">
          <p className="font-editorial-latin text-3xl text-[#C9A96E]">Your Voice · Synced Motion</p>
          <h3 className="mt-3 text-lg font-semibold text-[#F4EFE6]">
            متن گفتاری طبیعی، ضبط و برش صدای واقعی شما و انیمیشن هماهنگ با زیرنویس فارسی
          </h3>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-400">
            ابتدا متن کامل با پرهیز از موضوعات تکراری آماده می‌شود؛ سپس صدای خودتان را ضبط یا آپلود و بخش‌های اضافی را برش می‌زنید و ویدیو با افکت صوتی ملایم (بدون رقابت با صدای شما) رندر می‌گردد.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {activeProject.dedupNotice && (
            <div className="flex items-center gap-2 rounded-xl border border-[#C9A96E]/35 bg-[#C9A96E]/10 px-4 py-3 text-xs text-[#F4EFE6]">
              <Info className="h-4 w-4 shrink-0 text-[#C9A96E]" />
              <span>{toPersianDigits(activeProject.dedupNotice)}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Column (RTL Start): Script Approval + Voice Capture & Cutter */}
            <div className="space-y-6 lg:col-span-7">
              {/* Step 2: Show Full Script & Allow Edit/Approve */}
              <section className="rounded-2xl border border-white/10 bg-[#0C1322] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <div className="min-w-0 flex-1">
                    <span className="text-xs text-[#C9A96E]">
                      گام ۱ · متن گفتاری آماده اجرا ({activeProject.credibilityLabel})
                    </span>
                    <input
                      type="text"
                      value={activeProject.title}
                      onChange={(e) =>
                        onUpdateProject({ ...activeProject, title: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-base font-bold text-[#F4EFE6] hover:border-white/10 focus:border-[#C9A96E] focus:bg-[#070B14] focus:outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      playUiSoundCue(scriptApproved ? 'ui_click' : 'success');
                      setScriptApproved((v) => !v);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      scriptApproved
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'border border-[#C9A96E]/50 text-[#C9A96E] hover:bg-[#C9A96E]/10'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{scriptApproved ? 'متن تایید شد' : 'تایید متن برای ضبط'}</span>
                  </button>
                </div>

                <div className="mt-4 space-y-3">
                  {activeProject.segments.map((seg) => {
                    const isEditingMeta = editingMetaSegId === seg.id;
                    return (
                      <div
                        key={seg.id}
                        className="rounded-xl border border-white/10 bg-[#070B14]/70 p-4"
                      >
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                          <span className="text-[#C9A96E]">
                            سکانس {toPersianDigits(seg.index)} · {toPersianDigits(seg.sceneTitle)}
                          </span>
                          <div className="flex items-center gap-2">
                            {typeof seg.startSec === 'number' && typeof seg.endSec === 'number' && (
                              <span className="tabular-nums">
                                {toPersianDigits(seg.startSec.toFixed(1))} تا{' '}
                                {toPersianDigits(seg.endSec.toFixed(1))} ثانیه
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setEditingMetaSegId(isEditingMeta ? null : seg.id)
                              }
                              className="rounded border border-white/10 px-2 py-0.5 text-[11px] text-slate-300 hover:border-[#C9A96E]/50"
                              title="ویرایش تیتر صحنه"
                            >
                              <Edit3 className="inline h-3 w-3 text-[#C9A96E]" />
                            </button>
                            {activeProject.segments.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleDeleteSegment(seg.id)}
                                className="rounded border border-white/10 p-1 text-slate-400 hover:text-red-400"
                                title="حذف این سکانس"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        {isEditingMeta && (
                          <div className="mb-3 grid grid-cols-1 gap-2 rounded-lg border border-white/10 bg-[#0C1322] p-3 sm:grid-cols-2">
                            <div>
                              <label className="block text-[11px] text-slate-400">
                                تیتر تصویر سکانس
                              </label>
                              <input
                                type="text"
                                value={seg.sceneTitle}
                                onChange={(e) =>
                                  handleSegmentUpdate(seg.id, { sceneTitle: e.target.value })
                                }
                                className="mt-1 w-full rounded border border-white/10 bg-[#070B14] px-2.5 py-1 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-slate-400">
                                برچسب بالای سکانس
                              </label>
                              <input
                                type="text"
                                value={seg.visualKeyword}
                                onChange={(e) =>
                                  handleSegmentUpdate(seg.id, { visualKeyword: e.target.value })
                                }
                                className="mt-1 w-full rounded border border-white/10 bg-[#070B14] px-2.5 py-1 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                              />
                            </div>
                          </div>
                        )}

                        <textarea
                          rows={2}
                          value={seg.spokenText}
                          onChange={(e) =>
                            handleSegmentUpdate(seg.id, { spokenText: e.target.value })
                          }
                          className="w-full rounded-lg border border-white/10 bg-[#0C1322] px-3 py-2 text-sm leading-relaxed text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                        />
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Step 3: Record/Upload + Audio Trim & Cut Editor */}
              <section className="rounded-2xl border border-white/10 bg-[#0C1322] p-6">
                <div className="border-b border-white/10 pb-4">
                  <span className="text-xs text-[#C9A96E]">
                    گام ۲ · صدای واقعی شما و برش بخش‌های اضافه
                  </span>
                  <h4 className="mt-1 text-base font-bold text-[#F4EFE6]">
                    ضبط مستقیم یا بارگذاری فایل صوتی
                  </h4>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  {!isRecording ? (
                    <button
                      type="button"
                      onClick={handleStartRecording}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#C9A96E] px-5 py-2.5 text-sm font-bold text-[#070B14] hover:bg-[#D8BA82]"
                    >
                      <Mic className="h-4 w-4" />
                      <span>{voiceBlob ? 'ضبط مجدد صدا' : 'شروع ضبط با میکروفون'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStopRecording}
                      className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-red-700"
                    >
                      <Square className="h-4 w-4" />
                      <span className="tabular-nums">
                        توقف ضبط ({toPersianDigits(recordingSec)} ثانیه)
                      </span>
                    </button>
                  )}

                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm text-[#F4EFE6] hover:bg-white/10">
                    <Upload className="h-4 w-4 text-[#C9A96E]" />
                    <span>آپلود فایل صوتی</span>
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={handleUploadAudioFile}
                      className="hidden"
                    />
                  </label>

                  {isAligning && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-[#C9A96E]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>در حال هماهنگ‌سازی زیرنویس...</span>
                    </span>
                  )}
                </div>

                {voiceUrl && (
                  <div className="mt-5 space-y-5 rounded-xl border border-white/10 bg-[#070B14]/70 p-4">
                    <audio
                      ref={audioElemRef}
                      src={voiceUrl}
                      onEnded={() => {
                        stopLiveMusicBed();
                        setIsPreviewPlaying(false);
                      }}
                      className="w-full"
                      controls
                    />

                    {/* Audio Trim & Middle Cut Panel */}
                    {rawVoiceBlob && rawDurationSec > 1 && (
                      <div className="space-y-4 border-t border-white/10 pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-semibold text-[#C9A96E]">
                            <Scissors className="h-4 w-4" />
                            <span>برش ابتدا، انتها و قسمت‌های میانی صدا</span>
                          </div>
                          <div className="flex items-center gap-3 text-xs text-slate-400">
                            <span className="tabular-nums">
                              خروجی فعلی: {toPersianDigits(voiceDurationSec.toFixed(1))} ثانیه
                            </span>
                            {hasTrimOrCut && (
                              <button
                                type="button"
                                onClick={handleResetAudioEdits}
                                disabled={isApplyingAudioEdit}
                                className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-white/5"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>بازگردانی اصل صدا</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Visual Audio Track Bar */}
                        <div className="relative h-5 w-full overflow-hidden rounded-lg border border-white/10 bg-[#0C1322]">
                          <div
                            className="absolute top-0 bottom-0 bg-[#C9A96E]/35"
                            style={{
                              left: `${(trimStartSec / rawDurationSec) * 100}%`,
                              width: `${Math.max(
                                0,
                                ((trimEndSec - trimStartSec) / rawDurationSec) * 100
                              )}%`,
                            }}
                          />
                          {cuts.map((c) => (
                            <div
                              key={c.id}
                              className="absolute top-0 bottom-0 bg-red-600/75"
                              style={{
                                left: `${(c.startSec / rawDurationSec) * 100}%`,
                                width: `${Math.max(
                                  1,
                                  ((c.endSec - c.startSec) / rawDurationSec) * 100
                                )}%`,
                              }}
                            />
                          ))}
                        </div>

                        {/* Trim Start / End Sliders */}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px] text-slate-400">
                              <span>برش از ابتدا</span>
                              <span className="tabular-nums text-[#F4EFE6]">
                                {toPersianDigits(trimStartSec.toFixed(1))} ثانیه
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={Math.max(0, trimEndSec - 0.5)}
                              step={0.1}
                              value={trimStartSec}
                              onChange={(e) => setTrimStartSec(Number(e.target.value))}
                              onMouseUp={() =>
                                void applyAudioTrimAndCuts(
                                  rawVoiceBlob,
                                  trimStartSec,
                                  trimEndSec,
                                  cuts
                                )
                              }
                              onTouchEnd={() =>
                                void applyAudioTrimAndCuts(
                                  rawVoiceBlob,
                                  trimStartSec,
                                  trimEndSec,
                                  cuts
                                )
                              }
                              onKeyUp={() =>
                                void applyAudioTrimAndCuts(
                                  rawVoiceBlob,
                                  trimStartSec,
                                  trimEndSec,
                                  cuts
                                )
                              }
                              className="w-full accent-[#C9A96E]"
                            />
                          </div>

                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px] text-slate-400">
                              <span>برش تا انتها</span>
                              <span className="tabular-nums text-[#F4EFE6]">
                                {toPersianDigits(trimEndSec.toFixed(1))} ثانیه
                              </span>
                            </div>
                            <input
                              type="range"
                              min={Math.min(rawDurationSec, trimStartSec + 0.5)}
                              max={rawDurationSec}
                              step={0.1}
                              value={trimEndSec}
                              onChange={(e) => setTrimEndSec(Number(e.target.value))}
                              onMouseUp={() =>
                                void applyAudioTrimAndCuts(
                                  rawVoiceBlob,
                                  trimStartSec,
                                  trimEndSec,
                                  cuts
                                )
                              }
                              onTouchEnd={() =>
                                void applyAudioTrimAndCuts(
                                  rawVoiceBlob,
                                  trimStartSec,
                                  trimEndSec,
                                  cuts
                                )
                              }
                              onKeyUp={() =>
                                void applyAudioTrimAndCuts(
                                  rawVoiceBlob,
                                  trimStartSec,
                                  trimEndSec,
                                  cuts
                                )
                              }
                              className="w-full accent-[#C9A96E]"
                            />
                          </div>
                        </div>

                        {/* Middle Section Cut Adder */}
                        <div className="flex flex-wrap items-end gap-2.5 rounded-lg border border-white/10 bg-[#0C1322] p-3">
                          <div className="flex-1 min-w-[90px]">
                            <label className="block text-[11px] text-slate-400">
                              حذف از ثانیه
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={rawDurationSec}
                              step={0.1}
                              value={cutDraftStart}
                              onChange={(e) =>
                                setCutDraftStart(Math.max(0, Number(e.target.value)))
                              }
                              className="mt-1 w-full rounded border border-white/10 bg-[#070B14] px-2.5 py-1.5 text-xs text-[#F4EFE6] tabular-nums focus:border-[#C9A96E] focus:outline-none"
                            />
                          </div>

                          <div className="flex-1 min-w-[90px]">
                            <label className="block text-[11px] text-slate-400">
                              تا ثانیه
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={rawDurationSec}
                              step={0.1}
                              value={cutDraftEnd}
                              onChange={(e) =>
                                setCutDraftEnd(
                                  Math.min(rawDurationSec, Number(e.target.value))
                                )
                              }
                              className="mt-1 w-full rounded border border-white/10 bg-[#070B14] px-2.5 py-1.5 text-xs text-[#F4EFE6] tabular-nums focus:border-[#C9A96E] focus:outline-none"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={handleAddCutRange}
                            disabled={isApplyingAudioEdit || cutDraftEnd <= cutDraftStart + 0.1}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9A96E]/50 bg-[#C9A96E]/15 px-3.5 py-1.5 text-xs font-semibold text-[#F4EFE6] hover:bg-[#C9A96E]/25 disabled:opacity-45"
                          >
                            <Scissors className="h-3.5 w-3.5 text-[#C9A96E]" />
                            <span>حذف این بازه میانی</span>
                          </button>
                        </div>

                        {cuts.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {cuts.map((c) => (
                              <span
                                key={c.id}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-950/40 px-2.5 py-1 text-[11px] text-red-200 tabular-nums"
                              >
                                <span>
                                  برش {toPersianDigits(c.startSec.toFixed(1))} تا{' '}
                                  {toPersianDigits(c.endSec.toFixed(1))} ثانیه
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleRemoveCutRange(c.id)}
                                  className="text-red-300 hover:text-white"
                                  aria-label="لغو برش"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Minimal Sound Design Controls with Automatic Voice Ducking */}
                    <div className="space-y-3 border-t border-white/10 pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Volume2 className="h-4 w-4 text-[#C9A96E]" />
                          <span className="text-xs font-semibold text-[#F4EFE6]">
                            طراحی صدا و تعادل خودکار با صدای گوینده
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              playUiSoundCue('ui_toggle');
                              onUpdateProject({
                                ...activeProject,
                                sfxEnabled: !sfxEnabled,
                              });
                            }}
                            className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                              sfxEnabled
                                ? 'bg-[#C9A96E]/20 text-[#C9A96E]'
                                : 'bg-white/5 text-slate-400'
                            }`}
                          >
                            {sfxEnabled ? 'افکت صوتی فعال' : 'افکت صوتی خاموش'}
                          </button>

                          <button
                            type="button"
                            onClick={handleTestSfx}
                            disabled={!sfxEnabled || activeProject.sfxType === 'none'}
                            className="rounded-lg border border-white/15 px-2.5 py-1 text-xs text-slate-300 hover:bg-white/5 disabled:opacity-40"
                          >
                            تست
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <label className="block text-[11px] text-slate-400">
                            خانواده صوتی سکانس‌ها
                          </label>
                          <select
                            value={activeProject.sfxType ?? 'smart_minimal'}
                            onChange={(e) =>
                              onUpdateProject({
                                ...activeProject,
                                sfxType: e.target.value as TransitionSfxType,
                              })
                            }
                            className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-2.5 py-1.5 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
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
                            <span>حجم افکت (داکینگ خودکار)</span>
                            <span className="tabular-nums text-[#F4EFE6]">
                              {toPersianDigits(Math.round(sfxVolume * 100))}٪
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            disabled={!sfxEnabled}
                            value={sfxVolume}
                            onChange={(e) =>
                              onUpdateProject({
                                ...activeProject,
                                sfxVolume: Number(e.target.value),
                              })
                            }
                            className="mt-2 w-full accent-[#C9A96E] disabled:opacity-40"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span className="inline-flex items-center gap-1">
                              <Music className="h-3 w-3 text-[#C9A96E]" />
                              <span>موسیقی پس‌زمینه</span>
                            </span>
                            <span className="tabular-nums text-[#F4EFE6]">
                              {musicVolume <= 0.005
                                ? 'خاموش'
                                : `${toPersianDigits(Math.round(musicVolume * 100))}٪`}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={0.4}
                            step={0.02}
                            value={musicVolume}
                            onChange={(e) =>
                              onUpdateProject({
                                ...activeProject,
                                musicVolume: Number(e.target.value),
                              })
                            }
                            className="mt-2 w-full accent-[#C9A96E]"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            </div>

            {/* Right Column (RTL End): Live Synced 9:16 Video Preview & MP4 Export */}
            <div className="flex flex-col items-center justify-between rounded-2xl border border-white/10 bg-[#0C1322] p-6 lg:col-span-5">
              <div className="w-full space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#C9A96E]">
                    گام ۳ · پیش‌نمایش هماهنگ و خروجی MP4
                  </span>
                  {voiceUrl && (
                    <button
                      type="button"
                      onClick={handleTogglePreviewPlayback}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-[#F4EFE6] hover:bg-white/10"
                    >
                      {isPreviewPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5" />
                          <span>توقف پیش‌نمایش</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" />
                          <span>پخش با صدای من</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                <div className="mx-auto w-full max-w-[320px] overflow-hidden rounded-xl border border-[#C9A96E]/25 bg-[#070B14]">
                  <canvas
                    ref={previewCanvasRef}
                    width={STORY_W}
                    height={STORY_H}
                    className="aspect-[9/16] w-full"
                  />
                </div>

                {activeProject.freshSources && activeProject.freshSources.length > 0 && (
                  <div className="mx-auto w-full max-w-[320px] space-y-1 border-t border-white/10 pt-3 text-[11px] text-slate-400">
                    <span className="block text-[#C9A96E]">منابع الهام به‌روز:</span>
                    {activeProject.freshSources.map((src, idx) => (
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

              <div className="mt-6 w-full space-y-3">
                {exportProgress.active && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-[#C9A96E]">
                      <span>{exportProgress.label}</span>
                      <span className="font-mono-tabular">{toPersianDigits(exportProgress.pct)}٪</span>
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
                  disabled={
                    !voiceBlob ||
                    exportProgress.active ||
                    isRecording ||
                    isApplyingAudioEdit
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C9A96E] px-6 py-3 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#D8BA82] disabled:opacity-45"
                >
                  {exportProgress.active ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>در حال تولید MP4...</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      <span>
                        {voiceBlob
                          ? 'خروجی ویدیوی عمودی MP4 با صدای من'
                          : 'ابتدا صدای خود را ضبط یا آپلود کنید'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
