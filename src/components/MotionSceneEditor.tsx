import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type {
  AnimatedBeat,
  CameraMovementType,
  ModernAnimationStyleId,
  SceneEmojiElement,
  SceneSoundEvent,
  SceneTransitionType,
  SceneVisualPosition,
  SemanticIconId,
  VisualStoryArchetype,
} from '../types/studio.ts';
import {
  ANIMATION_STYLES,
  CAMERA_MOVEMENT_LABELS,
  EMOJI_CONCEPT_CATALOG,
  getStyleLabel,
  normalizePersianText,
  toPersianDigits,
  TRANSITION_LABELS,
  VISUAL_ARCHETYPE_LABELS,
} from '../utils/motionPresets.ts';

interface MotionSceneEditorProps {
  beats: AnimatedBeat[];
  projectStyle: ModernAnimationStyleId;
  regeneratingIndex: number | null;
  onUpdateBeat: (index: number, patch: Partial<AnimatedBeat>) => void;
  onAddScene: () => void;
  onRemoveScene: (index: number) => void;
  onRegenerateScene: (index: number) => void;
}

const SOUND_EVENT_LABELS: Record<SceneSoundEvent, string> = {
  auto: 'خودکار متناسب با گرافیک',
  whoosh: 'جریان هوا (Whoosh)',
  chime: 'درخشش نکته (Chime)',
  pop: 'ورود ایموجی (Soft Pop)',
  connection: 'اتصال سیستم‌ها (Signal)',
  thock: 'نشستن کارت (Soft Thock)',
  signature: 'امضای پایانی (Signature)',
  none: 'بدون صدا در این صحنه',
};

const VISUAL_POS_LABELS: Record<SceneVisualPosition, string> = {
  top: 'بالای کادر',
  middle: 'مرکز کادر',
  bottom: 'پایین کادر',
  floating: 'شناور لایه‌لایه',
};

export const MotionSceneEditor: React.FC<MotionSceneEditorProps> = ({
  beats,
  projectStyle,
  regeneratingIndex,
  onUpdateBeat,
  onAddScene,
  onRemoveScene,
  onRegenerateScene,
}) => {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);

  const toggleEmojiForBeat = (
    beat: AnimatedBeat,
    beatIdx: number,
    concept: (typeof EMOJI_CONCEPT_CATALOG)[number]
  ) => {
    const existing = beat.emojis ?? [];
    const found = existing.some((e) => e.emoji === concept.emoji);
    const updated: SceneEmojiElement[] = found
      ? existing.filter((e) => e.emoji !== concept.emoji)
      : [
          ...existing,
          {
            id: `emo-${concept.svgIconId}-${Date.now()}`,
            emoji: concept.emoji,
            svgIconId: concept.svgIconId,
            label: concept.label,
            motionBehavior: (existing.length % 2 === 0 ? 'float' : 'orbit') as SceneEmojiElement['motionBehavior'],
            xPct: existing.length % 2 === 0 ? 16 : 82,
            yPct: existing.length === 0 ? 22 : 66,
            scale: 1,
          },
        ].slice(0, 4);

    onUpdateBeat(beatIdx, {
      emojis: updated,
      svgIconId: updated[0]?.svgIconId ?? beat.svgIconId,
    });
  };

  return (
    <div className="space-y-3">
      {beats.map((beat, idx) => {
        const isOpen = expandedIdx === idx;
        const isRegenerating = regeneratingIndex === idx;
        const sceneStyleLabel = getStyleLabel(beat.styleOverride ?? projectStyle);
        const archetypeLabel =
          VISUAL_ARCHETYPE_LABELS[beat.visualArchetype ?? 'connected_network'];
        const transitionLabel = TRANSITION_LABELS[beat.transitionType ?? 'auto'];
        const soundLabel = SOUND_EVENT_LABELS[beat.soundEvent ?? 'auto'];

        return (
          <div
            key={beat.id || `scene-${idx}`}
            className="rounded-xl border border-white/10 bg-[#070B14]/75 p-4"
          >
            {/* Scene Summary Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[#C9A96E]">
                  صحنه {toPersianDigits(idx + 1)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums text-[#F4EFE6]">
                  {toPersianDigits(beat.durationSec.toFixed(1))} ثانیه
                </span>
                <span aria-hidden="true">·</span>
                <span>{archetypeLabel}</span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onRegenerateScene(idx)}
                  disabled={regeneratingIndex !== null}
                  title="بازتولید فقط همین صحنه بدون تغییر سایر صحنه‌ها"
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-slate-200 hover:border-[#C9A96E]/50 disabled:opacity-50"
                >
                  {isRegenerating ? (
                    <Loader2 className="h-3 w-3 animate-spin text-[#C9A96E]" />
                  ) : (
                    <RefreshCw className="h-3 w-3 text-[#C9A96E]" />
                  )}
                  <span>بازتولید صحنه</span>
                </button>

                <button
                  type="button"
                  onClick={() => setExpandedIdx(isOpen ? null : idx)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-[#F4EFE6] hover:border-[#C9A96E]/50"
                >
                  <Edit3 className="h-3 w-3 text-[#C9A96E]" />
                  <span>{isOpen ? 'بستن' : 'ویرایش'}</span>
                  {isOpen ? (
                    <ChevronUp className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                </button>

                {beats.length > 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (expandedIdx === idx) setExpandedIdx(null);
                      onRemoveScene(idx);
                    }}
                    title="حذف صحنه"
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-red-400"
                    aria-label="حذف صحنه"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Scene Preview Strip (Headline, Supporting text, Metadata) */}
            {!isOpen ? (
              <div className="mt-2.5 space-y-1.5">
                <p className="text-sm font-bold text-[#F4EFE6]">
                  {normalizePersianText(beat.headline)}
                </p>
                <p className="text-xs leading-relaxed text-slate-400">
                  {normalizePersianText(beat.subline)}
                </p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-[11px] text-slate-400">
                  <span className="text-[#C9A96E]">{sceneStyleLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>ترنزیشن: {transitionLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>صدا: {soundLabel}</span>
                  {beat.emojis && beat.emojis.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        عناصر: {beat.emojis.map((e) => e.emoji).join(' ')}
                      </span>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-4 border-t border-white/10 pt-3">
                {/* Text & Duration */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-slate-400">کیکر بالای صحنه</label>
                    <input
                      type="text"
                      value={beat.kicker}
                      onChange={(e) => onUpdateBeat(idx, { kicker: e.target.value })}
                      onBlur={(e) =>
                        onUpdateBeat(idx, { kicker: normalizePersianText(e.target.value) })
                      }
                      className="mt-1 w-full rounded-lg border border-white/10 bg-[#0C1322] px-3 py-1.5 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400">مدت صحنه (ثانیه)</label>
                    <input
                      type="number"
                      min={1.5}
                      max={12}
                      step={0.5}
                      value={beat.durationSec}
                      onChange={(e) =>
                        onUpdateBeat(idx, {
                          durationSec: Math.max(
                            1.5,
                            Math.min(12, Number(e.target.value) || 3)
                          ),
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-white/10 bg-[#0C1322] px-3 py-1.5 text-xs text-[#F4EFE6] tabular-nums focus:border-[#C9A96E] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400">تیتر اصلی صحنه</label>
                  <input
                    type="text"
                    value={beat.headline}
                    onChange={(e) => onUpdateBeat(idx, { headline: e.target.value })}
                    onBlur={(e) =>
                      onUpdateBeat(idx, { headline: normalizePersianText(e.target.value) })
                    }
                    className="mt-1 w-full rounded-lg border border-white/10 bg-[#0C1322] px-3 py-1.5 text-sm text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400">متن توضیحی</label>
                  <textarea
                    rows={2}
                    value={beat.subline}
                    onChange={(e) => onUpdateBeat(idx, { subline: e.target.value })}
                    onBlur={(e) =>
                      onUpdateBeat(idx, { subline: normalizePersianText(e.target.value) })
                    }
                    className="mt-1 w-full rounded-lg border border-white/10 bg-[#0C1322] px-3 py-1.5 text-xs leading-relaxed text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                  />
                </div>

                {/* Diagram Nodes & Accent Label */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] text-slate-400">
                      گره‌های بصری و دیاگرام (با «،» جدا کنید)
                    </label>
                    <input
                      type="text"
                      value={(beat.diagramNodes ?? []).join('، ')}
                      onChange={(e) =>
                        onUpdateBeat(idx, {
                          diagramNodes: e.target.value
                            .split(/[،,]/)
                            .map((s) => s.trim())
                            .filter(Boolean)
                            .slice(0, 4),
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-white/10 bg-[#0C1322] px-3 py-1.5 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400">برچسب تاکیدی پایین</label>
                    <input
                      type="text"
                      value={beat.accentMetricLabel}
                      onChange={(e) =>
                        onUpdateBeat(idx, { accentMetricLabel: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-white/10 bg-[#0C1322] px-3 py-1.5 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Style Override, Visual Archetype, Camera, Transition, Position & Sound */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="block text-[11px] text-slate-400">الگوی داستان بصری</label>
                    <select
                      value={beat.visualArchetype ?? 'connected_network'}
                      onChange={(e) =>
                        onUpdateBeat(idx, {
                          visualArchetype: e.target.value as VisualStoryArchetype,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-2.5 py-1.5 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                    >
                      {Object.entries(VISUAL_ARCHETYPE_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400">سبک اختصاصی این صحنه</label>
                    <select
                      value={beat.styleOverride ?? ''}
                      onChange={(e) =>
                        onUpdateBeat(idx, {
                          styleOverride: e.target.value
                            ? (e.target.value as ModernAnimationStyleId)
                            : undefined,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-2.5 py-1.5 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                    >
                      <option value="">هماهنگ با سبک کل ویدیو</option>
                      {ANIMATION_STYLES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.labelFa}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400">حرکت دوربین صحنه</label>
                    <select
                      value={beat.cameraMovement ?? 'auto'}
                      onChange={(e) =>
                        onUpdateBeat(idx, {
                          cameraMovement: e.target.value as CameraMovementType,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-2.5 py-1.5 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                    >
                      {Object.entries(CAMERA_MOVEMENT_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400">ترنزیشن ورود</label>
                    <select
                      value={beat.transitionType ?? 'auto'}
                      onChange={(e) =>
                        onUpdateBeat(idx, {
                          transitionType: e.target.value as SceneTransitionType,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-2.5 py-1.5 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                    >
                      {Object.entries(TRANSITION_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400">موقعیت عناصر بصری</label>
                    <select
                      value={beat.visualPosition ?? 'middle'}
                      onChange={(e) =>
                        onUpdateBeat(idx, {
                          visualPosition: e.target.value as SceneVisualPosition,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-2.5 py-1.5 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                    >
                      {Object.entries(VISUAL_POS_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400">رویداد صوتی صحنه</label>
                    <select
                      value={beat.soundEvent ?? 'auto'}
                      onChange={(e) =>
                        onUpdateBeat(idx, {
                          soundEvent: e.target.value as SceneSoundEvent,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-white/15 bg-[#0C1322] px-2.5 py-1.5 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                    >
                      {Object.entries(SOUND_EVENT_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Smart Emoji & SVG Icon Selector */}
                <div>
                  <span className="block text-[11px] text-slate-400">
                    انتخاب ایموجی و آیکون معنادار صحنه (حداکثر ۴ مورد)
                  </span>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {EMOJI_CONCEPT_CATALOG.map((concept) => {
                      const active = (beat.emojis ?? []).some(
                        (e) => e.emoji === concept.emoji
                      );
                      return (
                        <button
                          key={concept.svgIconId}
                          type="button"
                          onClick={() => toggleEmojiForBeat(beat, idx, concept)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                            active
                              ? 'border-[#C9A96E] bg-[#C9A96E]/20 text-[#F4EFE6]'
                              : 'border-white/10 bg-[#0C1322] text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <span>{concept.emoji}</span>
                          <span>{concept.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Primary SVG Icon override */}
                <div>
                  <label className="block text-[11px] text-slate-400">آیکون وکتور اصلی</label>
                  <select
                    value={beat.svgIconId ?? 'ai_agent'}
                    onChange={(e) =>
                      onUpdateBeat(idx, { svgIconId: e.target.value as SemanticIconId })
                    }
                    className="mt-1 w-full max-w-xs rounded-lg border border-white/15 bg-[#0C1322] px-2.5 py-1.5 text-xs text-[#F4EFE6] focus:border-[#C9A96E] focus:outline-none"
                  >
                    {EMOJI_CONCEPT_CATALOG.map((c) => (
                      <option key={c.svgIconId} value={c.svgIconId}>
                        {c.label}
                      </option>
                    ))}
                    <option value="pos">صندوق فروش (POS)</option>
                    <option value="cloud">زیرساخت ابری</option>
                    <option value="shield">امنیت و کنترل</option>
                    <option value="layers">معماری چندلایه</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {beats.length < 8 && (
        <button
          type="button"
          onClick={onAddScene}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-white/[0.02] py-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-[#C9A96E]/60 hover:text-[#C9A96E]"
        >
          <Plus className="h-4 w-4" />
          <span>افزودن صحنه جدید به تایم‌لاین</span>
        </button>
      )}
    </div>
  );
};
