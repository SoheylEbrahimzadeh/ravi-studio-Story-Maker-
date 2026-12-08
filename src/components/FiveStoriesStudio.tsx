import React, { useCallback, useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  ExternalLink,
  FolderDown,
  Info,
  Loader2,
  Maximize2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  CredibilityBadge,
  FiveStoryPack,
  StoryImageSlide,
} from '../types/studio.ts';
import { triggerBlobDownload } from '../utils/galleryStorage.ts';
import {
  ALL_BACKDROP_LIST,
  ensureFontsLoaded,
  renderStorySlideToCanvas,
  STORY_H,
  STORY_W,
  toPersianDigits,
} from '../utils/luxuryCanvasEngine.ts';
import { normalizeAndRepairPersianText } from '../utils/persianTypography.ts';
import { parseJsonSafely } from '../utils/safeFetchJson.ts';
import { playUiSoundCue } from '../utils/soundDesignEngine.ts';

interface FiveStoriesStudioProps {
  activePack: FiveStoryPack | null;
  recentTopics: string[];
  onSaveNewPack: (pack: FiveStoryPack) => void;
  onUpdatePack: (pack: FiveStoryPack) => void;
  onBusyChange?: (busy: boolean) => void;
  onBankChanged?: () => void;
}

const StorySlideCard: React.FC<{
  slide: StoryImageSlide;
  isRegenerating: boolean;
  onInspect: (previewDataUrl: string) => void;
  onRegenerate: () => void;
  onEditSlide: () => void;
  onPreviewReady?: (slideId: string, dataUrl: string) => void;
  onDownloaded?: () => void;
}> = ({
  slide,
  isRegenerating,
  onInspect,
  onRegenerate,
  onEditSlide,
  onPreviewReady,
  onDownloaded,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>(slide.renderedImageUrl || '');

  useEffect(() => {
    if (slide.renderedImageUrl) {
      setPreviewUrl(slide.renderedImageUrl);
      onPreviewReady?.(slide.id, slide.renderedImageUrl);
      return;
    }

    let cancelled = false;
    (async () => {
      await ensureFontsLoaded();
      if (cancelled || !canvasRef.current) return;
      await renderStorySlideToCanvas(canvasRef.current, slide, slide.customBackdropUrl);
      if (cancelled || !canvasRef.current) return;
      const url = canvasRef.current.toDataURL('image/png');
      setPreviewUrl(url);
      onPreviewReady?.(slide.id, url);
    })();
    return () => {
      cancelled = true;
    };
  }, [slide, onPreviewReady]);

  const handleDownloadSingle = async () => {
    playUiSoundCue('ui_click');
    if (slide.renderedImageUrl) {
      try {
        const res = await fetch(slide.renderedImageUrl);
        if (res.ok) {
          const blob = await res.blob();
          triggerBlobDownload(blob, `ravi-story-${slide.slideNumber}.png`);
          onDownloaded?.();
          playUiSoundCue('success');
          return;
        }
      } catch {
        // Fallback below if stale file
      }
    }
    await ensureFontsLoaded();
    const offscreen = document.createElement('canvas');
    offscreen.width = STORY_W;
    offscreen.height = STORY_H;
    await renderStorySlideToCanvas(offscreen, slide, slide.customBackdropUrl);
    offscreen.toBlob((blob) => {
      if (blob) {
        triggerBlobDownload(blob, `ravi-story-${slide.slideNumber}.png`);
        onDownloaded?.();
        playUiSoundCue('success');
      }
    }, 'image/png');
  };

  return (
    <div className="flex flex-col rounded-xl border border-white/10 bg-[#0D1424] p-3">
      <canvas ref={canvasRef} className="hidden" />

      <button
        type="button"
        onClick={() => {
          if (previewUrl) {
            playUiSoundCue('popup_open');
            onInspect(previewUrl);
          }
        }}
        className="group relative aspect-[9/16] w-full overflow-hidden rounded-lg border border-[#C9A96E]/20 bg-[#070B14] text-right focus:outline-none focus:ring-2 focus:ring-[#C9A96E]"
        title="مشاهده تمام‌صفحه برای بررسی قبل از دانلود"
      >
        {previewUrl ? (
          <>
            <img
              src={previewUrl}
              alt={`استوری ${slide.slideNumber}: ${slide.headline}`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#070B14]/45 opacity-0 transition-opacity group-hover:opacity-100">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#C9A96E]/60 bg-[#070B14]/90 px-3 py-1.5 text-xs font-medium text-[#F4EFE6]">
                <Maximize2 className="h-3.5 w-3.5 text-[#C9A96E]" />
                <span>نمایش تمام‌صفحه</span>
              </span>
            </span>
          </>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-slate-400">
            در حال رندر تصویر...
          </div>
        )}
      </button>

      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-400">
        <span className="truncate text-[#C9A96E]">{normalizeAndRepairPersianText(slide.kicker)}</span>
        <span className="shrink-0">{normalizeAndRepairPersianText(slide.credibilityLabel)}</span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={handleDownloadSingle}
          className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#C9A96E] px-2 py-2 text-xs font-semibold text-[#070B14] transition-colors hover:bg-[#D8BA82] whitespace-nowrap"
          title="دانلود تصویر ۱۰۸۰×۱۹۲۰"
        >
          <Download className="h-3.5 w-3.5" />
          <span>دانلود</span>
        </button>

        <button
          type="button"
          onClick={() => {
            playUiSoundCue('ui_click');
            onRegenerate();
          }}
          disabled={isRegenerating}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-2 text-xs text-[#F4EFE6] transition-colors hover:bg-white/10 disabled:opacity-50 whitespace-nowrap"
          title="بازتولید این اسلاید"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRegenerating ? 'animate-spin' : ''}`} />
          <span>بازتولید</span>
        </button>

        <button
          type="button"
          onClick={() => {
            playUiSoundCue('popup_open');
            onEditSlide();
          }}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-2 text-xs text-[#F4EFE6] transition-colors hover:bg-white/10 whitespace-nowrap"
          title="ویرایش متن تصویر"
        >
          <Edit3 className="h-3.5 w-3.5" />
          <span>ویرایش</span>
        </button>
      </div>
    </div>
  );
};

export const FiveStoriesStudio: React.FC<FiveStoriesStudioProps> = ({
  activePack,
  recentTopics,
  onSaveNewPack,
  onUpdatePack,
  onBusyChange,
  onBankChanged,
}) => {
  const [topicHint, setTopicHint] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [regeneratingSlide, setRegeneratingSlide] = useState<number | null>(null);
  const [isZipping, setIsZipping] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editingSlide, setEditingSlide] = useState<StoryImageSlide | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const [lightboxSlideIndex, setLightboxSlideIndex] = useState<number | null>(null);
  const [previewMap, setPreviewMap] = useState<Record<string, string>>({});

  useEffect(() => {
    onBusyChange?.(isGenerating || regeneratingSlide !== null || isZipping || isSavingEdit);
  }, [isGenerating, regeneratingSlide, isZipping, isSavingEdit, onBusyChange]);

  const handlePreviewReady = useCallback((slideId: string, dataUrl: string) => {
    setPreviewMap((prev) => ({ ...prev, [slideId]: dataUrl }));
  }, []);

  const markPackExecuted = useCallback(
    async (pack: FiveStoryPack) => {
      try {
        await fetch('/api/content-bank/mark-executed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: pack.id,
            section: 'five_stories',
            title: pack.narrativeTitle,
            topicAngle: pack.topicAngle,
            summary: pack.slides.map((s) => s.headline).join(' · '),
          }),
        });
        onBankChanged?.();
      } catch {
        // non-blocking
      }
    },
    [onBankChanged]
  );

  const handleGeneratePack = async () => {
    playUiSoundCue('ui_click');
    setIsGenerating(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/studio/generate-five-stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicHint: topicHint.trim(),
          recentTopics,
        }),
      });
      const data = await parseJsonSafely<{
        slides?: Array<Partial<StoryImageSlide>>;
        credibilityLabel?: CredibilityBadge;
        narrativeTitle?: string;
        topicAngle?: string;
        dedupNotice?: unknown;
        freshSources?: unknown;
        error?: string;
      }>(res, 'خطا در تولید ۵ استوری.');
      if (!res.ok) {
        throw new Error(data.error || 'خطا در تولید ۵ استوری');
      }

      const slides: StoryImageSlide[] = (Array.isArray(data.slides) ? data.slides : [])
        .slice(0, 5)
        .map((s: Partial<StoryImageSlide>, idx: number) => ({
          id: s.id || `slide-${Date.now()}-${idx + 1}`,
          slideNumber: typeof s.slideNumber === 'number' ? s.slideNumber : idx + 1,
          kicker: s.kicker || 'تحلیل تخصصی',
          headline: s.headline || '',
          body: s.body || '',
          highlightNote: s.highlightNote || '',
          diagramNodes: Array.isArray(s.diagramNodes) ? s.diagramNodes : [],
          cta: s.cta || '',
          layoutVariant: s.layoutVariant || 'editorial_monolith',
          credibilityLabel: s.credibilityLabel || data.credibilityLabel || 'تحلیل فنی',
          renderedImageUrl: s.renderedImageUrl,
          typographyWarnings: s.typographyWarnings,
        }));

      const newPack: FiveStoryPack = {
        id: `pack-${Date.now()}`,
        createdAt: new Date().toISOString(),
        narrativeTitle: data.narrativeTitle || 'مجموعه استوری برند شخصی',
        topicAngle: data.topicAngle || data.narrativeTitle || '',
        slides,
        dedupNotice: typeof data.dedupNotice === 'string' ? data.dedupNotice : undefined,
        freshSources: Array.isArray(data.freshSources) ? data.freshSources : undefined,
      };
      onSaveNewPack(newPack);
      onBankChanged?.();
      playUiSoundCue('success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در تولید استوری‌ها');
      playUiSoundCue('error');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRegenerateSingle = async (slide: StoryImageSlide) => {
    if (!activePack) return;
    setRegeneratingSlide(slide.slideNumber);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/studio/regenerate-slide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          narrativeTitle: activePack.narrativeTitle,
          targetSlideNumber: slide.slideNumber,
          layoutVariant: slide.layoutVariant,
          currentSlides: activePack.slides.map((s) => ({
            slideNumber: s.slideNumber,
            headline: s.headline,
            body: s.body,
          })),
        }),
      });
      const data = await parseJsonSafely<Partial<StoryImageSlide> & { error?: string }>(
        res,
        'خطا در بازتولید اسلاید.'
      );
      if (!res.ok) {
        throw new Error(data.error || 'خطا در بازتولید اسلاید');
      }

      const updatedSlides = activePack.slides.map((s) =>
        s.slideNumber === slide.slideNumber
          ? {
              ...s,
              kicker: data.kicker || s.kicker,
              headline: data.headline || s.headline,
              body: data.body || s.body,
              highlightNote: data.highlightNote ?? s.highlightNote,
              diagramNodes: Array.isArray(data.diagramNodes)
                ? data.diagramNodes
                : s.diagramNodes,
              cta: data.cta ?? s.cta,
              credibilityLabel: data.credibilityLabel || s.credibilityLabel,
              renderedImageUrl: data.renderedImageUrl || s.renderedImageUrl,
              typographyWarnings: data.typographyWarnings,
            }
          : s
      );

      onUpdatePack({ ...activePack, slides: updatedSlides });
      playUiSoundCue('success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در بازتولید اسلاید');
      playUiSoundCue('error');
    } finally {
      setRegeneratingSlide(null);
    }
  };

  const handleDownloadSlideHighRes = async (slide: StoryImageSlide) => {
    if (slide.renderedImageUrl) {
      try {
        const res = await fetch(slide.renderedImageUrl);
        if (res.ok) {
          const blob = await res.blob();
          triggerBlobDownload(blob, `ravi-story-${slide.slideNumber}.png`);
          if (activePack) void markPackExecuted(activePack);
          playUiSoundCue('success');
          return;
        }
      } catch {
        // Fallback below
      }
    }
    await ensureFontsLoaded();
    const offscreen = document.createElement('canvas');
    offscreen.width = STORY_W;
    offscreen.height = STORY_H;
    await renderStorySlideToCanvas(offscreen, slide, slide.customBackdropUrl);
    offscreen.toBlob((blob) => {
      if (blob) {
        triggerBlobDownload(blob, `ravi-story-${slide.slideNumber}.png`);
        if (activePack) void markPackExecuted(activePack);
        playUiSoundCue('success');
      }
    }, 'image/png');
  };

  const handleDownloadAllZip = async () => {
    if (!activePack || activePack.slides.length === 0) return;
    playUiSoundCue('ui_click');
    setIsZipping(true);
    try {
      await ensureFontsLoaded();
      const zip = new JSZip();
      for (const slide of activePack.slides) {
        let blob: Blob | null = null;
        if (slide.renderedImageUrl) {
          try {
            const res = await fetch(slide.renderedImageUrl);
            if (res.ok) {
              blob = await res.blob();
            }
          } catch {
            blob = null;
          }
        }
        if (!blob) {
          const offscreen = document.createElement('canvas');
          offscreen.width = STORY_W;
          offscreen.height = STORY_H;
          await renderStorySlideToCanvas(offscreen, slide, slide.customBackdropUrl);
          blob = await new Promise<Blob | null>((resolve) =>
            offscreen.toBlob((b) => resolve(b), 'image/png')
          );
        }
        if (blob) {
          zip.file(`story-${slide.slideNumber}.png`, blob);
        }
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      triggerBlobDownload(zipBlob, `ravi-5-stories-${Date.now()}.zip`);
      void markPackExecuted(activePack);
      playUiSoundCue('success');
    } finally {
      setIsZipping(false);
    }
  };

  const handleSaveSlideEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePack || !editingSlide) return;
    setIsSavingEdit(true);
    setErrorMsg(null);

    const sanitizedSlide: StoryImageSlide = {
      ...editingSlide,
      kicker: normalizeAndRepairPersianText(editingSlide.kicker),
      headline: normalizeAndRepairPersianText(editingSlide.headline),
      body: normalizeAndRepairPersianText(editingSlide.body),
      highlightNote: normalizeAndRepairPersianText(editingSlide.highlightNote),
      cta: normalizeAndRepairPersianText(editingSlide.cta),
    };

    try {
      const res = await fetch('/api/studio/render-story-slide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slide: sanitizedSlide }),
      });
      let finalSlide = sanitizedSlide;
      if (res.ok) {
        const data = await parseJsonSafely<{ slide?: StoryImageSlide; imageUrl?: string }>(
          res,
          'خطا در رندر اسلاید.'
        );
        if (data.slide) {
          finalSlide = {
            ...data.slide,
            renderedImageUrl: data.imageUrl || data.slide.renderedImageUrl,
          };
        }
      }
      onUpdatePack({
        ...activePack,
        slides: activePack.slides.map((s) =>
          s.id === finalSlide.id ? finalSlide : s
        ),
      });
      setEditingSlide(null);
      playUiSoundCue('popup_close');
    } catch {
      onUpdatePack({
        ...activePack,
        slides: activePack.slides.map((s) =>
          s.id === sanitizedSlide.id ? { ...sanitizedSlide, renderedImageUrl: undefined } : s
        ),
      });
      setEditingSlide(null);
      playUiSoundCue('popup_close');
    } finally {
      setIsSavingEdit(false);
    }
  };

  useEffect(() => {
    if (lightboxSlideIndex === null || !activePack) return;
    const total = activePack.slides.length;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playUiSoundCue('popup_close');
        setLightboxSlideIndex(null);
      } else if (e.key === 'ArrowLeft') {
        setLightboxSlideIndex((prev) =>
          prev === null ? null : (prev + 1) % total
        );
      } else if (e.key === 'ArrowRight') {
        setLightboxSlideIndex((prev) =>
          prev === null ? null : (prev - 1 + total) % total
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxSlideIndex, activePack]);

  const lightboxSlide =
    activePack && lightboxSlideIndex !== null
      ? activePack.slides[lightboxSlideIndex] ?? null
      : null;

  return (
    <div className="space-y-6">
      {/* Control Bar */}
      <div className="rounded-2xl border border-white/10 bg-[#0C1322] p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex-1 space-y-2">
            <label className="block text-xs font-medium text-[#C9A96E]">
              جهت‌دهی موضوع (اختیاری — برای جستجوی موضوع به‌روز و غیرتکراری خالی بگذارید)
            </label>
            <textarea
              rows={2}
              placeholder="متن، موضوع یا نکته مورد نظرتان را بنویسید (در صورت تکراری بودن در بانک محتوا، به‌طور خودکار زاویه جدیدی جایگزین می‌شود)..."
              value={topicHint}
              onChange={(e) => setTopicHint(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#070B14] px-4 py-2.5 text-sm leading-relaxed text-[#F4EFE6] placeholder:text-slate-500 focus:border-[#C9A96E] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 lg:pt-6">
            <button
              type="button"
              onClick={handleGeneratePack}
              disabled={isGenerating}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#C9A96E] px-6 py-3 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#D8BA82] disabled:opacity-60 whitespace-nowrap"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>در حال جستجو و طراحی ۵ استوری...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>تولید ۵ استوری</span>
                </>
              )}
            </button>

            {activePack && activePack.slides.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadAllZip}
                disabled={isZipping}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#C9A96E]/40 bg-[#C9A96E]/10 px-5 py-3 text-sm font-medium text-[#F4EFE6] transition-colors hover:bg-[#C9A96E]/20 disabled:opacity-60 whitespace-nowrap"
              >
                <FolderDown className="h-4 w-4 text-[#C9A96E]" />
                <span>{isZipping ? 'در حال فشرده‌سازی...' : 'دانلود هر ۵ تصویر (ZIP)'}</span>
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-950/40 px-4 py-3 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Generated 5-Slide Grid */}
      {!activePack ? (
        <div className="flex min-h-[340px] flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#0C1322] p-8 text-center">
          <p className="font-editorial-latin text-3xl text-[#C9A96E]">1080 × 1920</p>
          <h3 className="mt-3 text-lg font-semibold text-[#F4EFE6]">
            پنج تصویر عمودی هماهنگ با هویت بصری برند شما
          </h3>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-400">
            با هر کلیک، موضوعات قبلی از بانک محتوا کنار گذاشته می‌شوند و یک روایت تازه و به‌روز در ۵ چیدمان متمایز ساخته می‌شود. برای بررسی تمام‌صفحه قبل از دانلود روی هر تصویر کلیک کنید.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {activePack.dedupNotice && (
            <div className="flex items-center gap-2 rounded-xl border border-[#C9A96E]/35 bg-[#C9A96E]/10 px-4 py-3 text-xs text-[#F4EFE6]">
              <Info className="h-4 w-4 shrink-0 text-[#C9A96E]" />
              <span>{toPersianDigits(activePack.dedupNotice)}</span>
            </div>
          )}

          <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
            <h3 className="text-base font-bold text-[#F4EFE6]">
              {normalizeAndRepairPersianText(activePack.narrativeTitle)}
            </h3>
            <span className="text-xs text-slate-400">
              برای دیدن تمام‌صفحه و تصمیم درباره دانلود، روی هر تصویر کلیک کنید
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {activePack.slides.map((slide, idx) => (
              <StorySlideCard
                key={slide.id}
                slide={slide}
                isRegenerating={regeneratingSlide === slide.slideNumber}
                onInspect={() => setLightboxSlideIndex(idx)}
                onRegenerate={() => handleRegenerateSingle(slide)}
                onEditSlide={() => setEditingSlide({ ...slide })}
                onPreviewReady={handlePreviewReady}
                onDownloaded={() => void markPackExecuted(activePack)}
              />
            ))}
          </div>

          {activePack.freshSources && activePack.freshSources.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[11px] text-slate-400">
              <span className="text-[#C9A96E]">منابع الهام به‌روز:</span>
              {activePack.freshSources.map((src, idx) => (
                <a
                  key={idx}
                  href={src.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-[#F4EFE6]"
                >
                  <span>{src.title}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Fullscreen Lightbox Inspection Modal */}
      {lightboxSlide && activePack && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-black/95 p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            playUiSoundCue('popup_close');
            setLightboxSlideIndex(null);
          }}
        >
          <div
            className="flex w-full max-w-5xl items-center justify-between gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#C9A96E]">
                تصویر {toPersianDigits((lightboxSlideIndex ?? 0) + 1)} از{' '}
                {toPersianDigits(activePack.slides.length)} ·{' '}
                {normalizeAndRepairPersianText(lightboxSlide.kicker)}
              </p>
              <h4 className="truncate text-sm font-bold text-[#F4EFE6]">
                {normalizeAndRepairPersianText(lightboxSlide.headline)}
              </h4>
            </div>

            <button
              type="button"
              onClick={() => {
                playUiSoundCue('popup_close');
                setLightboxSlideIndex(null);
              }}
              className="rounded-xl border border-white/15 bg-white/10 p-2 text-[#F4EFE6] hover:bg-white/20"
              aria-label="بستن پیش‌نمایش تمام‌صفحه"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div
            className="relative my-3 flex w-full max-w-5xl flex-1 items-center justify-center gap-3 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() =>
                setLightboxSlideIndex((prev) =>
                  prev === null
                    ? 0
                    : (prev - 1 + activePack.slides.length) % activePack.slides.length
                )
              }
              className="rounded-full border border-white/15 bg-[#0C1322]/90 p-2.5 text-[#F4EFE6] transition-colors hover:border-[#C9A96E] hover:text-[#C9A96E]"
              aria-label="تصویر قبلی"
            >
              <ChevronRight className="h-5 w-5" />
            </button>

            <div className="flex h-full max-h-[74vh] items-center justify-center">
              {previewMap[lightboxSlide.id] ? (
                <img
                  src={previewMap[lightboxSlide.id]}
                  alt={lightboxSlide.headline}
                  className="max-h-[74vh] w-auto rounded-2xl border border-[#C9A96E]/35 object-contain shadow-2xl"
                />
              ) : (
                <div className="flex aspect-[9/16] h-[68vh] items-center justify-center rounded-2xl border border-white/10 bg-[#0C1322] text-xs text-slate-400">
                  در حال آماده‌سازی تصویر...
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() =>
                setLightboxSlideIndex((prev) =>
                  prev === null ? 0 : (prev + 1) % activePack.slides.length
                )
              }
              className="rounded-full border border-white/15 bg-[#0C1322]/90 p-2.5 text-[#F4EFE6] transition-colors hover:border-[#C9A96E] hover:text-[#C9A96E]"
              aria-label="تصویر بعدی"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          </div>

          <div
            className="flex flex-wrap items-center justify-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => void handleDownloadSlideHighRes(lightboxSlide)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#C9A96E] px-6 py-2.5 text-sm font-bold text-[#070B14] transition-colors hover:bg-[#D8BA82]"
            >
              <Download className="h-4 w-4" />
              <span>پسندیدم · دانلود ۱۰۸۰×۱۹۲۰</span>
            </button>

            <button
              type="button"
              onClick={() => void handleRegenerateSingle(lightboxSlide)}
              disabled={regeneratingSlide === lightboxSlide.slideNumber}
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-medium text-[#F4EFE6] hover:bg-white/15 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  regeneratingSlide === lightboxSlide.slideNumber ? 'animate-spin' : ''
                }`}
              />
              <span>بازتولید این تصویر</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingSlide({ ...lightboxSlide });
                setLightboxSlideIndex(null);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-medium text-[#F4EFE6] hover:bg-white/15"
            >
              <Edit3 className="h-4 w-4" />
              <span>ویرایش متن</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playUiSoundCue('popup_close');
                setLightboxSlideIndex(null);
              }}
              className="rounded-xl border border-white/15 px-4 py-2.5 text-xs text-slate-300 hover:bg-white/5"
            >
              بستن بدون دانلود
            </button>
          </div>
        </div>
      )}

      {/* Slide Text Editor Modal */}
      {editingSlide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/15 bg-[#0C1322] p-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h4 className="text-base font-bold text-[#F4EFE6]">
                ویرایش متن اسلاید {toPersianDigits(editingSlide.slideNumber)}
              </h4>
              <button
                type="button"
                onClick={() => {
                  playUiSoundCue('popup_close');
                  setEditingSlide(null);
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSlideEdit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs text-slate-400">عنوان بالا (Kicker)</label>
                <input
                  type="text"
                  value={editingSlide.kicker}
                  onChange={(e) =>
                    setEditingSlide({ ...editingSlide, kicker: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-white/10 bg-[#070B14] px-3 py-2 text-sm text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400">تیتر اصلی</label>
                <input
                  type="text"
                  value={editingSlide.headline}
                  onChange={(e) =>
                    setEditingSlide({ ...editingSlide, headline: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-white/10 bg-[#070B14] px-3 py-2 text-sm text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400">متن بدنه</label>
                <textarea
                  rows={3}
                  value={editingSlide.body}
                  onChange={(e) =>
                    setEditingSlide({ ...editingSlide, body: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-white/10 bg-[#070B14] px-3 py-2 text-sm leading-relaxed text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400">نکته برجسته</label>
                <input
                  type="text"
                  value={editingSlide.highlightNote}
                  onChange={(e) =>
                    setEditingSlide({ ...editingSlide, highlightNote: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-white/10 bg-[#070B14] px-3 py-2 text-sm text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400">دعوت به اقدام (CTA)</label>
                <input
                  type="text"
                  value={editingSlide.cta}
                  onChange={(e) =>
                    setEditingSlide({ ...editingSlide, cta: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-white/10 bg-[#070B14] px-3 py-2 text-sm text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400">تصویر پس‌زمینه رایگان استوری</label>
                <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select
                    value={editingSlide.customBackdropUrl || ''}
                    onChange={(e) =>
                      setEditingSlide({
                        ...editingSlide,
                        customBackdropUrl: e.target.value || undefined,
                      })
                    }
                    className="rounded-xl border border-white/10 bg-[#070B14] px-3 py-2 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                  >
                    <option value="">پیش‌فرض چیدمان</option>
                    {ALL_BACKDROP_LIST.map((b) => (
                      <option key={b.id} value={b.url}>
                        {b.label}
                      </option>
                    ))}
                  </select>

                  <label className="flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-white/20 bg-[#070B14] px-3 py-2 text-xs text-slate-300 hover:border-[#C9A96E]">
                    <span>یا آپلود تصویر دلخواه</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          setEditingSlide({
                            ...editingSlide,
                            customBackdropUrl: String(reader.result || ''),
                          });
                        };
                        reader.readAsDataURL(file);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    playUiSoundCue('popup_close');
                    setEditingSlide(null);
                  }}
                  className="rounded-xl border border-white/15 px-4 py-2 text-xs text-slate-300 hover:bg-white/5"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#C9A96E] px-5 py-2 text-xs font-bold text-[#070B14] hover:bg-[#D8BA82] disabled:opacity-60"
                >
                  {isSavingEdit && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{isSavingEdit ? 'در حال بازرندر ۱۰۸۰×۱۹۲۰...' : 'اعمال و بازرندر تصویر'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
