import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Database,
  Film,
  Images,
  Loader2,
  Mic,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { AnimatedStoryStudio } from './components/AnimatedStoryStudio.tsx';
import { FiveStoriesStudio } from './components/FiveStoriesStudio.tsx';
import { SmartVideoStudio } from './components/SmartVideoStudio.tsx';
import { VoiceStoryStudio } from './components/VoiceStoryStudio.tsx';
import type {
  AnimatedStoryProject,
  ContentBankEntry,
  FiveStoryPack,
  SmartVideoProject,
  StudioGalleryState,
  StudioSection,
  VoiceStoryProject,
} from './types/studio.ts';
import {
  createEmptyGallery,
  loadInitialGallery,
  saveGalleryToServer,
} from './utils/galleryStorage.ts';
import {
  preloadAllStudioBackdrops,
  toPersianDigits,
} from './utils/luxuryCanvasEngine.ts';
import { parseJsonSafely } from './utils/safeFetchJson.ts';
import { playUiSoundCue } from './utils/soundDesignEngine.ts';

const SECTION_LABELS: Record<ContentBankEntry['section'], string> = {
  five_stories: '۵ استوری تصویری',
  animated_story: 'استوری انیمیشنی',
  voice_story: 'استوری با صدای من',
  smart_video_edit: 'تدوین هوشمند ویدیو',
  manual: 'ثبت دستی شما',
};

export default function App() {
  const [activeSection, setActiveSection] = useState<StudioSection>('five_stories');
  const [gallery, setGallery] = useState<StudioGalleryState>(createEmptyGallery);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'works' | 'bank'>('works');

  const [contentBank, setContentBank] = useState<ContentBankEntry[]>([]);
  const [manualBankInput, setManualBankInput] = useState('');
  const [bankFilter, setBankFilter] = useState<ContentBankEntry['section'] | 'all'>('all');
  const [bankQuery, setBankQuery] = useState('');
  const [bankFeedback, setBankFeedback] = useState<string | null>(null);
  const [isSavingBankEntry, setIsSavingBankEntry] = useState(false);

  const [activePackId, setActivePackId] = useState<string | null>(null);
  const [activeAnimId, setActiveAnimId] = useState<string | null>(null);
  const [activeVoiceId, setActiveVoiceId] = useState<string | null>(null);
  const [activeSmartVideoId, setActiveSmartVideoId] = useState<string | null>(null);

  const [busySections, setBusySections] = useState<Record<StudioSection, boolean>>({
    five_stories: false,
    animated_story: false,
    voice_story: false,
    smart_video_edit: false,
  });

  const gallerySaveTimerRef = useRef<number | null>(null);
  const latestGalleryRef = useRef<StudioGalleryState>(gallery);

  const refreshContentBank = useCallback(async () => {
    try {
      const res = await fetch('/api/content-bank');
      if (res.ok) {
        const data = await parseJsonSafely<{ entries?: ContentBankEntry[] }>(
          res,
          'خطا در دریافت بانک محتوا.'
        );
        if (Array.isArray(data.entries)) {
          setContentBank(data.entries);
        }
      }
    } catch {
      // ignore gracefully
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    void preloadAllStudioBackdrops();
    void refreshContentBank();
    loadInitialGallery().then((loaded) => {
      if (!mounted) return;
      latestGalleryRef.current = loaded;
      setGallery(loaded);
      if (loaded.fiveStoryPacks[0]) setActivePackId(loaded.fiveStoryPacks[0].id);
      if (loaded.animatedStories[0]) setActiveAnimId(loaded.animatedStories[0].id);
      if (loaded.voiceStories[0]) setActiveVoiceId(loaded.voiceStories[0].id);
      if (loaded.smartVideoProjects?.[0]) {
        setActiveSmartVideoId(loaded.smartVideoProjects[0].id);
      }
    });
    return () => {
      mounted = false;
      if (gallerySaveTimerRef.current) {
        window.clearTimeout(gallerySaveTimerRef.current);
        void saveGalleryToServer(latestGalleryRef.current);
      }
    };
  }, [refreshContentBank]);

  const updateGallery = useCallback(
    (updater: (prev: StudioGalleryState) => StudioGalleryState) => {
      setGallery((prev) => {
        const next = updater(prev);
        latestGalleryRef.current = next;
        if (gallerySaveTimerRef.current) {
          window.clearTimeout(gallerySaveTimerRef.current);
        }
        gallerySaveTimerRef.current = window.setTimeout(() => {
          gallerySaveTimerRef.current = null;
          void saveGalleryToServer(latestGalleryRef.current);
        }, 500);
        return next;
      });
    },
    []
  );

  const handleSaveNewPack = useCallback(
    (pack: FiveStoryPack) => {
      setActivePackId(pack.id);
      updateGallery((prev) => ({
        ...prev,
        fiveStoryPacks: [pack, ...prev.fiveStoryPacks].slice(0, 20),
        recentTopics: [pack.topicAngle, ...prev.recentTopics].slice(0, 20),
      }));
    },
    [updateGallery]
  );

  const handleUpdatePack = useCallback(
    (updated: FiveStoryPack) => {
      updateGallery((prev) => ({
        ...prev,
        fiveStoryPacks: prev.fiveStoryPacks.map((p) =>
          p.id === updated.id ? updated : p
        ),
      }));
    },
    [updateGallery]
  );

  const handleSaveAnimated = useCallback(
    (project: AnimatedStoryProject) => {
      setActiveAnimId(project.id);
      updateGallery((prev) => ({
        ...prev,
        animatedStories: [project, ...prev.animatedStories].slice(0, 20),
        recentTopics: [project.topicAngle, ...prev.recentTopics].slice(0, 20),
        recentAnimationStyles: [project.style, ...prev.recentAnimationStyles].slice(0, 6),
      }));
    },
    [updateGallery]
  );

  const handleUpdateAnimated = useCallback(
    (updated: AnimatedStoryProject) => {
      updateGallery((prev) => ({
        ...prev,
        animatedStories: prev.animatedStories.map((a) =>
          a.id === updated.id ? updated : a
        ),
      }));
    },
    [updateGallery]
  );

  const handleSaveVoice = useCallback(
    (project: VoiceStoryProject) => {
      setActiveVoiceId(project.id);
      updateGallery((prev) => ({
        ...prev,
        voiceStories: [project, ...prev.voiceStories].slice(0, 20),
        recentTopics: [project.topicAngle, ...prev.recentTopics].slice(0, 20),
      }));
    },
    [updateGallery]
  );

  const handleUpdateVoice = useCallback(
    (updated: VoiceStoryProject) => {
      updateGallery((prev) => ({
        ...prev,
        voiceStories: prev.voiceStories.map((v) =>
          v.id === updated.id ? updated : v
        ),
      }));
    },
    [updateGallery]
  );

  const handleSaveSmartVideo = useCallback(
    (project: SmartVideoProject) => {
      setActiveSmartVideoId(project.id);
      updateGallery((prev) => ({
        ...prev,
        smartVideoProjects: [project, ...(prev.smartVideoProjects ?? [])].slice(0, 20),
        recentTopics: [project.topicAngle, ...prev.recentTopics].slice(0, 20),
      }));
    },
    [updateGallery]
  );

  const handleUpdateSmartVideo = useCallback(
    (updated: SmartVideoProject) => {
      updateGallery((prev) => ({
        ...prev,
        smartVideoProjects: (prev.smartVideoProjects ?? []).map((sv) =>
          sv.id === updated.id ? updated : sv
        ),
      }));
    },
    [updateGallery]
  );

  const handleDeleteFromGallery = (
    kind: 'pack' | 'anim' | 'voice' | 'smart',
    id: string
  ) => {
    playUiSoundCue('ui_click');
    updateGallery((prev) => {
      if (kind === 'pack') {
        const remaining = prev.fiveStoryPacks.filter((p) => p.id !== id);
        if (activePackId === id) setActivePackId(remaining[0]?.id ?? null);
        return { ...prev, fiveStoryPacks: remaining };
      }
      if (kind === 'anim') {
        const remaining = prev.animatedStories.filter((a) => a.id !== id);
        if (activeAnimId === id) setActiveAnimId(remaining[0]?.id ?? null);
        return { ...prev, animatedStories: remaining };
      }
      if (kind === 'smart') {
        const remaining = (prev.smartVideoProjects ?? []).filter((s) => s.id !== id);
        if (activeSmartVideoId === id) setActiveSmartVideoId(remaining[0]?.id ?? null);
        return { ...prev, smartVideoProjects: remaining };
      }
      const remaining = prev.voiceStories.filter((v) => v.id !== id);
      if (activeVoiceId === id) setActiveVoiceId(remaining[0]?.id ?? null);
      return { ...prev, voiceStories: remaining };
    });
  };

  const handleAddManualBankEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = manualBankInput.trim();
    if (!val) return;
    setIsSavingBankEntry(true);
    setBankFeedback(null);
    try {
      const lines = val
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const payload =
        lines.length > 1
          ? { bulkText: val, section: bankFilter === 'all' ? 'manual' : bankFilter }
          : {
              title: lines[0] || val,
              topicAngle: lines[0] || val,
              summary: lines[0] || val,
              section: bankFilter === 'all' ? 'manual' : bankFilter,
            };

      const res = await fetch('/api/content-bank', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await parseJsonSafely<{
          entries?: ContentBankEntry[];
          addedCount?: number;
          skippedCount?: number;
          duplicateOf?: string;
        }>(res, 'خطا در ثبت در بانک محتوا.');
        if (Array.isArray(data.entries)) setContentBank(data.entries);
        setManualBankInput('');
        if (data.duplicateOf) {
          setBankFeedback(`مشابه این موضوع قبلاً توی بانک ثبت شده بود: «${data.duplicateOf}»`);
        } else if (typeof data.addedCount === 'number' && data.addedCount > 0) {
          const skipText =
            data.skippedCount && data.skippedCount > 0
              ? ` (${toPersianDigits(data.skippedCount)} مورد تکراری رد شد)`
              : '';
          setBankFeedback(
            `${toPersianDigits(data.addedCount)} موضوع توی بانک ثبت شد${skipText}.`
          );
        }
        playUiSoundCue('success');
      }
    } finally {
      setIsSavingBankEntry(false);
    }
  };

  const handleDeleteBankEntry = async (id: string) => {
    playUiSoundCue('ui_click');
    const res = await fetch(`/api/content-bank/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const data = await parseJsonSafely<{ entries?: ContentBankEntry[] }>(
        res,
        'خطا در حذف مورد از بانک محتوا.'
      );
      if (Array.isArray(data.entries)) setContentBank(data.entries);
    }
  };

  const setFiveBusy = useCallback((busy: boolean) => {
    setBusySections((prev) =>
      prev.five_stories === busy ? prev : { ...prev, five_stories: busy }
    );
  }, []);

  const setAnimBusy = useCallback((busy: boolean) => {
    setBusySections((prev) =>
      prev.animated_story === busy ? prev : { ...prev, animated_story: busy }
    );
  }, []);

  const setVoiceBusy = useCallback((busy: boolean) => {
    setBusySections((prev) =>
      prev.voice_story === busy ? prev : { ...prev, voice_story: busy }
    );
  }, []);

  const setSmartBusy = useCallback((busy: boolean) => {
    setBusySections((prev) =>
      prev.smart_video_edit === busy ? prev : { ...prev, smart_video_edit: busy }
    );
  }, []);

  const activePack =
    gallery.fiveStoryPacks.find((p) => p.id === activePackId) ??
    gallery.fiveStoryPacks[0] ??
    null;
  const activeAnim =
    gallery.animatedStories.find((a) => a.id === activeAnimId) ??
    gallery.animatedStories[0] ??
    null;
  const activeVoice =
    gallery.voiceStories.find((v) => v.id === activeVoiceId) ??
    gallery.voiceStories[0] ??
    null;
  const activeSmartVideo =
    (gallery.smartVideoProjects ?? []).find((s) => s.id === activeSmartVideoId) ??
    gallery.smartVideoProjects?.[0] ??
    null;

  const totalSavedCount =
    gallery.fiveStoryPacks.length +
    gallery.animatedStories.length +
    gallery.voiceStories.length +
    (gallery.smartVideoProjects?.length ?? 0);

  const studioCards: Array<{
    id: StudioSection;
    index: string;
    title: string;
    subtitle: string;
    icon: typeof Images;
  }> = [
    {
      id: 'five_stories',
      index: '۰۱',
      title: '۵ استوری تصویری',
      subtitle: 'تولید پنج تصویر ۱۰۸۰×۱۹۲۰ هماهنگ با روایت پیوسته و قابل دانلود تکی یا یکجا',
      icon: Images,
    },
    {
      id: 'animated_story',
      index: '۰۲',
      title: 'استوری انیمیشنی',
      subtitle: 'ساخت ویدیوی موشن‌گرافیک ۱۰ تا ۳۰ ثانیه با ۱۲ سبک چندلایه، دوربین سینمایی و تایپوگرافی دقیق فارسی',
      icon: Film,
    },
    {
      id: 'voice_story',
      index: '۰۳',
      title: 'استوری با صدای من',
      subtitle: 'تولید متن گفتاری طبیعی، ضبط و برش صدای شما و ساخت ویدیوی زیرنویس‌دار MP4',
      icon: Mic,
    },
    {
      id: 'smart_video_edit',
      index: '۰۴',
      title: 'تدوین هوشمند ویدیو',
      subtitle: 'تبدیل ویدیوی واقعی شما به ریلز آموزشی با موشن‌گرافیک هماهنگ، تایم‌لاین کامل و زیرنویس دقیق فارسی',
      icon: Wand2,
    },
  ];

  return (
    <div className="min-h-screen bg-[#070B14] text-[#F4EFE6]">
      {/* Minimal Luxury Header */}
      <header className="border-b border-white/10 bg-[#070B14]/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex items-baseline gap-4 whitespace-nowrap">
            <span className="text-lg font-bold tracking-tight text-[#F4EFE6]">
              استودیو راوی
            </span>
            <span className="hidden text-xs text-slate-400 sm:inline">
              تحول دیجیتال · هوش مصنوعی · برند شخصی
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              playUiSoundCue('popup_open');
              void refreshContentBank();
              setGalleryOpen(true);
            }}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-[#F4EFE6] transition-colors hover:border-[#C9A96E]/50 hover:bg-white/10 whitespace-nowrap"
          >
            <Archive className="h-4 w-4 text-[#C9A96E]" />
            <span className="tabular-nums">
              گالری و بانک محتوا ({toPersianDigits(totalSavedCount)})
            </span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        {/* Four Main Studio Navigation Cards */}
        <section
          aria-label="چهار بخش اصلی استودیو"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          {studioCards.map((card) => {
            const Icon = card.icon;
            const isActive = activeSection === card.id;
            const isBusy = busySections[card.id];
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => {
                  if (activeSection !== card.id) {
                    playUiSoundCue('ui_click');
                    setActiveSection(card.id);
                  }
                }}
                className={`group flex flex-col justify-between rounded-2xl border p-6 text-right transition-all ${
                  isActive
                    ? 'border-[#C9A96E] bg-[#0D1526]'
                    : 'border-white/10 bg-[#0B1120] hover:border-white/25 hover:bg-[#0D1424]'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="font-editorial-latin text-2xl font-semibold text-[#C9A96E]">
                    {card.index}
                  </span>
                  <div className="flex items-center gap-2">
                    {isBusy && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#C9A96E]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>در حال پردازش...</span>
                      </span>
                    )}
                    <Icon
                      className={`h-5 w-5 transition-colors ${
                        isActive ? 'text-[#C9A96E]' : 'text-slate-400 group-hover:text-[#F4EFE6]'
                      }`}
                    />
                  </div>
                </div>

                <div className="mt-5">
                  <h2 className="text-lg font-bold text-[#F4EFE6]">{card.title}</h2>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">
                    {card.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </section>

        {/* Keep all three studio sections mounted so background generation/export never pauses on tab switch */}
        <section>
          <div className={activeSection === 'five_stories' ? 'block' : 'hidden'}>
            <FiveStoriesStudio
              activePack={activePack}
              recentTopics={gallery.recentTopics}
              onSaveNewPack={handleSaveNewPack}
              onUpdatePack={handleUpdatePack}
              onBusyChange={setFiveBusy}
              onBankChanged={() => void refreshContentBank()}
            />
          </div>

          <div className={activeSection === 'animated_story' ? 'block' : 'hidden'}>
            <AnimatedStoryStudio
              activeProject={activeAnim}
              recentTopics={gallery.recentTopics}
              recentStyles={gallery.recentAnimationStyles}
              isActiveTab={activeSection === 'animated_story'}
              onSaveProject={handleSaveAnimated}
              onUpdateProject={handleUpdateAnimated}
              onBusyChange={setAnimBusy}
              onBankChanged={() => void refreshContentBank()}
            />
          </div>

          <div className={activeSection === 'voice_story' ? 'block' : 'hidden'}>
            <VoiceStoryStudio
              activeProject={activeVoice}
              recentTopics={gallery.recentTopics}
              isActiveTab={activeSection === 'voice_story'}
              onSaveProject={handleSaveVoice}
              onUpdateProject={handleUpdateVoice}
              onBusyChange={setVoiceBusy}
              onBankChanged={() => void refreshContentBank()}
            />
          </div>

          <div className={activeSection === 'smart_video_edit' ? 'block' : 'hidden'}>
            <SmartVideoStudio
              activeProject={activeSmartVideo}
              recentTopics={gallery.recentTopics}
              isActiveTab={activeSection === 'smart_video_edit'}
              onSaveProject={handleSaveSmartVideo}
              onUpdateProject={handleUpdateSmartVideo}
              onBusyChange={setSmartBusy}
              onBankChanged={() => void refreshContentBank()}
            />
          </div>
        </section>
      </main>

      {/* Gallery & Content Memory Bank Drawer */}
      {galleryOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/70"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex h-full w-full max-w-md flex-col border-r border-white/10 bg-[#0B1120] p-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h3 className="text-base font-bold text-[#F4EFE6]">
                گالری و بانک محتوای غیرتکراری
              </h3>
              <button
                type="button"
                onClick={() => {
                  playUiSoundCue('popup_close');
                  setGalleryOpen(false);
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10"
                aria-label="بستن"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Segmented Drawer Switch */}
            <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-[#070B14] p-1">
              <button
                type="button"
                onClick={() => {
                  playUiSoundCue('ui_click');
                  setDrawerTab('works');
                }}
                className={`rounded-lg py-2 text-xs font-medium transition-colors ${
                  drawerTab === 'works'
                    ? 'bg-[#0C1322] text-[#C9A96E]'
                    : 'text-slate-400 hover:text-[#F4EFE6]'
                }`}
              >
                آثار ذخیره‌شده ({toPersianDigits(totalSavedCount)})
              </button>
              <button
                type="button"
                onClick={() => {
                  playUiSoundCue('ui_click');
                  setDrawerTab('bank');
                }}
                className={`rounded-lg py-2 text-xs font-medium transition-colors ${
                  drawerTab === 'bank'
                    ? 'bg-[#0C1322] text-[#C9A96E]'
                    : 'text-slate-400 hover:text-[#F4EFE6]'
                }`}
              >
                بانک داده‌ها ({toPersianDigits(contentBank.length)})
              </button>
            </div>

            {drawerTab === 'works' ? (
              <div className="mt-5 flex-1 space-y-6 overflow-y-auto pl-1">
                {totalSavedCount === 0 ? (
                  <p className="py-12 text-center text-xs text-slate-400">
                    هنوز اثری تولید نشده است. هر مجموعه استوری، انیمیشن یا روایت صوتی که بسازید اینجا ذخیره می‌شود.
                  </p>
                ) : (
                  <>
                    {gallery.fiveStoryPacks.length > 0 && (
                      <div className="space-y-2.5">
                        <h4 className="text-xs font-semibold text-[#C9A96E]">
                          مجموعه‌های ۵ استوری تصویری
                        </h4>
                        {gallery.fiveStoryPacks.map((pack) => (
                          <div
                            key={pack.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#070B14] p-3"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setActivePackId(pack.id);
                                setActiveSection('five_stories');
                                setGalleryOpen(false);
                              }}
                              className="min-w-0 flex-1 text-right"
                            >
                              <p className="truncate text-xs font-semibold text-[#F4EFE6]">
                                {toPersianDigits(pack.narrativeTitle)}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-400">
                                {new Date(pack.createdAt).toLocaleDateString('fa-IR')}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteFromGallery('pack', pack.id)}
                              className="rounded p-1.5 text-slate-500 hover:text-red-400"
                              aria-label="حذف"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {gallery.animatedStories.length > 0 && (
                      <div className="space-y-2.5">
                        <h4 className="text-xs font-semibold text-[#C9A96E]">
                          استوری‌های انیمیشنی
                        </h4>
                        {gallery.animatedStories.map((anim) => (
                          <div
                            key={anim.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#070B14] p-3"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setActiveAnimId(anim.id);
                                setActiveSection('animated_story');
                                setGalleryOpen(false);
                              }}
                              className="min-w-0 flex-1 text-right"
                            >
                              <p className="truncate text-xs font-semibold text-[#F4EFE6]">
                                {toPersianDigits(anim.title)}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-400">
                                {toPersianDigits(anim.totalDurationSec.toFixed(0))} ثانیه ·{' '}
                                {new Date(anim.createdAt).toLocaleDateString('fa-IR')}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteFromGallery('anim', anim.id)}
                              className="rounded p-1.5 text-slate-500 hover:text-red-400"
                              aria-label="حذف"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {gallery.voiceStories.length > 0 && (
                      <div className="space-y-2.5">
                        <h4 className="text-xs font-semibold text-[#C9A96E]">
                          استوری‌های با صدای من
                        </h4>
                        {gallery.voiceStories.map((voice) => (
                          <div
                            key={voice.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#070B14] p-3"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setActiveVoiceId(voice.id);
                                setActiveSection('voice_story');
                                setGalleryOpen(false);
                              }}
                              className="min-w-0 flex-1 text-right"
                            >
                              <p className="truncate text-xs font-semibold text-[#F4EFE6]">
                                {toPersianDigits(voice.title)}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-400">
                                {toPersianDigits(voice.segments.length)} سکانس ·{' '}
                                {new Date(voice.createdAt).toLocaleDateString('fa-IR')}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteFromGallery('voice', voice.id)}
                              className="rounded p-1.5 text-slate-500 hover:text-red-400"
                              aria-label="حذف"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    {(gallery.smartVideoProjects?.length ?? 0) > 0 && (
                      <div className="space-y-2.5">
                        <h4 className="text-xs font-semibold text-[#C9A96E]">
                          ویدیوهای تدوین هوشمند
                        </h4>
                        {(gallery.smartVideoProjects ?? []).map((sv) => (
                          <div
                            key={sv.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#070B14] p-3"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setActiveSmartVideoId(sv.id);
                                setActiveSection('smart_video_edit');
                                setGalleryOpen(false);
                              }}
                              className="min-w-0 flex-1 text-right"
                            >
                              <p className="truncate text-xs font-semibold text-[#F4EFE6]">
                                {toPersianDigits(sv.title)}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-400">
                                {toPersianDigits(
                                  (sv.totalEditedDurationSec ?? sv.video?.durationSec ?? 0).toFixed(0)
                                )}{' '}
                                ثانیه · {new Date(sv.createdAt).toLocaleDateString('fa-IR')}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteFromGallery('smart', sv.id)}
                              className="rounded p-1.5 text-slate-500 hover:text-red-400"
                              aria-label="حذف"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div className="mt-4 flex flex-1 flex-col space-y-3 overflow-hidden">
                <p className="text-xs leading-relaxed text-slate-400">
                  هر عکس، انیمیشن یا ویدیویی که توی این چهار بخش ساخته بشه یا خودتون اینجا ثبت کنید توی بانک میمونه تا دیگه دوباره تولید نشه و استودیو دنبال موضوع جدید بگرده.
                </p>

                <form onSubmit={handleAddManualBankEntry} className="space-y-2">
                  <textarea
                    rows={2}
                    placeholder="یک یا چند موضوع قبلی رو وارد کنید (هر خط یه موضوع) تا دیگه تکرار نشن..."
                    value={manualBankInput}
                    onChange={(e) => setManualBankInput(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#070B14] px-3 py-2 text-xs leading-relaxed text-[#F4EFE6] placeholder:text-slate-500 focus:border-[#C9A96E] focus:outline-none"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">
                      برای ثبت چند مورد هم‌زمان، هر موضوع رو در یه خط بنویسید
                    </span>
                    <button
                      type="submit"
                      disabled={isSavingBankEntry || !manualBankInput.trim()}
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#C9A96E] px-3.5 py-2 text-xs font-bold text-[#070B14] hover:bg-[#D8BA82] disabled:opacity-50 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>ثبت در بانک</span>
                    </button>
                  </div>
                  {bankFeedback && (
                    <p className="rounded-lg border border-[#C9A96E]/30 bg-[#C9A96E]/10 px-3 py-1.5 text-[11px] text-[#F4EFE6]">
                      {toPersianDigits(bankFeedback)}
                    </p>
                  )}
                </form>

                {/* Filter & Search */}
                <div className="space-y-2 border-t border-white/10 pt-3">
                  <div className="relative">
                    <Search className="pointer-events-none absolute right-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
                    <input
                      type="text"
                      value={bankQuery}
                      onChange={(e) => setBankQuery(e.target.value)}
                      placeholder="جستجو توی موضوعات قبلی..."
                      className="w-full rounded-xl border border-white/10 bg-[#070B14] py-2 pr-8 pl-3 text-xs text-[#F4EFE6] placeholder:text-slate-500 focus:border-[#C9A96E] focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#070B14] p-1">
                    {(
                      [
                        { id: 'all', label: 'همه' },
                        { id: 'five_stories', label: '۵ استوری' },
                        { id: 'animated_story', label: 'انیمیشن' },
                        { id: 'voice_story', label: 'صدا' },
                        { id: 'smart_video_edit', label: 'تدوین ویدیو' },
                        { id: 'manual', label: 'دستی' },
                      ] as Array<{ id: ContentBankEntry['section'] | 'all'; label: string }>
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          playUiSoundCue('ui_click');
                          setBankFilter(tab.id);
                        }}
                        className={`rounded-lg py-1.5 text-[11px] font-medium transition-colors ${
                          bankFilter === tab.id
                            ? 'bg-[#0C1322] text-[#C9A96E]'
                            : 'text-slate-400 hover:text-[#F4EFE6]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 space-y-2.5 overflow-y-auto pl-1">
                  {(() => {
                    const q = bankQuery.trim().toLowerCase();
                    const filteredEntries = contentBank.filter((entry) => {
                      if (bankFilter !== 'all' && entry.section !== bankFilter) return false;
                      if (!q) return true;
                      return (
                        entry.title.toLowerCase().includes(q) ||
                        entry.topicAngle.toLowerCase().includes(q) ||
                        entry.summary.toLowerCase().includes(q)
                      );
                    });

                    if (filteredEntries.length === 0) {
                      return (
                        <div className="flex flex-col items-center justify-center py-10 text-center text-xs text-slate-400">
                          <Database className="mb-2 h-6 w-6 text-slate-500" />
                          <span>
                            {contentBank.length === 0
                              ? 'بانک محتوا هنوز خالیه.'
                              : 'موردی با این فیلتر پیدا نشد.'}
                          </span>
                        </div>
                      );
                    }

                    return filteredEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-start justify-between gap-2 rounded-xl border border-white/10 bg-[#070B14] p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[#F4EFE6]">
                            {toPersianDigits(entry.title)}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                            <span>{SECTION_LABELS[entry.section]}</span>
                            <span aria-hidden="true">·</span>
                            <span>{new Date(entry.createdAt).toLocaleDateString('fa-IR')}</span>
                            {entry.executed && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 text-emerald-400">
                                  <CheckCircle2 className="h-3 w-3" />
                                  <span>
                                    اجرا شده
                                    {entry.executedCount && entry.executedCount > 1
                                      ? ` (${toPersianDigits(entry.executedCount)} بار)`
                                      : ''}
                                  </span>
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteBankEntry(entry.id)}
                          className="rounded p-1.5 text-slate-500 hover:text-red-400"
                          aria-label="حذف از بانک محتوا"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ));
                  })()}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
