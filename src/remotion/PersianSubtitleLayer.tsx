import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type {
  SmartVideoScene,
  SmartVideoWordTiming,
  SubtitleFontFamily,
  SubtitleSettings,
} from '../types/studio.ts';
import { normalizeAndRepairPersianText } from '../utils/persianTypography.ts';
import {
  classifyWordSemanticImportance,
  resolveEffectiveSubtitleMode,
} from '../utils/smartVideoPresets.ts';

interface PersianSubtitleLayerProps {
  scene: SmartVideoScene;
  sceneIndex: number;
  settings: SubtitleSettings;
}

function getFontStack(family?: SubtitleFontFamily): string {
  switch (family) {
    case 'Lalezar':
      return '"Lalezar", "Vazirmatn", sans-serif';
    case 'Readex Pro':
      return '"Readex Pro", "Vazirmatn", sans-serif';
    case 'Noto Naskh Arabic':
      return '"Noto Naskh Arabic", "Vazirmatn", sans-serif';
    default:
      return '"Vazirmatn", "Noto Sans Arabic", sans-serif';
  }
}

export const PersianSubtitleLayer: React.FC<PersianSubtitleLayerProps> = React.memo(
  ({ scene, sceneIndex, settings }) => {
    const frame = useCurrentFrame();
    const { fps, durationInFrames } = useVideoConfig();

    const words = scene.words ?? [];
    if (words.length === 0 && !scene.spokenText) return null;

    const speed = Math.max(0.75, Math.min(1.5, scene.speed || 1));
    const localEditedSec = frame / fps;
    const currentSourceSec = scene.sourceStartSec + localEditedSec * speed;

    const mode = resolveEffectiveSubtitleMode(settings, scene, sceneIndex);
    const fontStack = getFontStack(settings.fontFamily);
    const criticalColor = settings.criticalColor || '#EF4444';
    const keyColor = settings.highlightColor || '#D4AF37';
    const normalColor = settings.primaryColor || '#FFFFFF';

    // Default 1-2 words at a time in word_by_word; slightly wider cap in keyword/full modes while never blocking the speaker
    const chunkSize =
      mode === 'word_by_word'
        ? Math.max(1, Math.min(5, settings.wordsPerChunk || 2))
        : mode === 'keyword_highlight'
        ? Math.max(2, Math.min(5, (settings.wordsPerChunk || 2) + 1))
        : Math.max(3, Math.min(6, (settings.wordsPerChunk || 2) + 2));

    const phraseGroups: SmartVideoWordTiming[][] = [];
    for (let i = 0; i < words.length; i += chunkSize) {
      phraseGroups.push(words.slice(i, i + chunkSize));
    }

    if (phraseGroups.length === 0) {
      const clean = normalizeAndRepairPersianText(scene.spokenText);
      if (!clean) return null;
      return (
        <SubtitleContainer settings={settings} opacity={1}>
          <span
            lang="fa"
            dir="rtl"
            style={baseWordStyle(settings.fontSizePx, normalColor, fontStack)}
          >
            {clean}
          </span>
        </SubtitleContainer>
      );
    }

    // Tight synchronization with current audio timestamp
    let activeGroupIdx = phraseGroups.findIndex((grp) => {
      const gStart = grp[0].startSec;
      const gEnd = grp[grp.length - 1].endSec;
      return currentSourceSec >= gStart - 0.08 && currentSourceSec <= gEnd + 0.14;
    });

    if (activeGroupIdx === -1) {
      if (currentSourceSec < phraseGroups[0][0].startSec) {
        activeGroupIdx = 0;
      } else {
        // Find the most recently ended phrase group rather than jumping straight to the end
        let lastStarted = 0;
        for (let g = 0; g < phraseGroups.length; g++) {
          if (currentSourceSec >= phraseGroups[g][0].startSec - 0.08) {
            lastStarted = g;
          }
        }
        activeGroupIdx = lastStarted;
      }
    }

    const activeGroup = phraseGroups[activeGroupIdx] ?? phraseGroups[0];
    const groupStartEditedSec = Math.max(
      0,
      (activeGroup[0].startSec - scene.sourceStartSec) / speed
    );
    const groupStartFrame = Math.round(groupStartEditedSec * fps);
    const enterProgress = spring({
      frame: Math.max(0, frame - groupStartFrame),
      fps,
      config: { damping: 16, stiffness: 175, mass: 0.65 },
    });

    const sceneFadeOut = interpolate(
      frame,
      [Math.max(0, durationInFrames - 5), durationInFrames],
      [1, 0],
      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) }
    );

    let containerTransform = 'none';
    if (settings.animationStyle === 'rise') {
      const y = interpolate(enterProgress, [0, 1], [14, 0]);
      containerTransform = `translate3d(0, ${y}px, 0)`;
    } else if (settings.animationStyle === 'pop') {
      const sc = interpolate(enterProgress, [0, 1], [0.88, 1]);
      containerTransform = `scale(${sc})`;
    }

    const resolveSemanticColor = (w: SmartVideoWordTiming) => {
      const importance = classifyWordSemanticImportance(
        w.text,
        scene.keywords,
        w.importance,
        w.emphasis
      );
      if (importance === 'critical') return { color: criticalColor, importance };
      if (importance === 'key') return { color: keyColor, importance };
      return { color: normalColor, importance };
    };

    return (
      <SubtitleContainer
        settings={settings}
        opacity={enterProgress * sceneFadeOut}
        transform={containerTransform}
      >
        <div
          lang="fa"
          dir="rtl"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            alignItems: 'center',
            columnGap: '0.44em',
            rowGap: '0.18em',
            direction: 'rtl',
            textAlign: 'center',
            fontFamily: fontStack,
            letterSpacing: '0px',
            fontFeatureSettings: '"kern" 1, "liga" 1, "calt" 1',
          }}
        >
          {activeGroup.map((word, wIdx) => {
            const isReached = currentSourceSec >= word.startSec - 0.05;
            const isCurrent =
              currentSourceSec >= word.startSec - 0.05 &&
              currentSourceSec <= word.endSec + 0.07;

            const { color: semanticColor, importance } = resolveSemanticColor(word);

            if (mode === 'word_by_word') {
              const wStartFrame = Math.max(
                0,
                Math.round(((word.startSec - scene.sourceStartSec) / speed) * fps)
              );
              const wPop = spring({
                frame: Math.max(0, frame - wStartFrame),
                fps,
                config: { damping: 13, stiffness: 200, mass: 0.55 },
              });
              const displayOpacity = isReached ? wPop : 0.36;
              const activeScale = isCurrent ? 1.1 : isReached ? 1 : 0.94;

              return (
                <span
                  key={`${word.id}-${wIdx}`}
                  lang="fa"
                  dir="rtl"
                  data-persian-word="true"
                  data-importance={importance}
                  style={{
                    ...baseWordStyle(settings.fontSizePx, semanticColor, fontStack),
                    transform: `scale(${activeScale})`,
                    opacity: displayOpacity,
                    borderBottom:
                      isCurrent && importance !== 'normal'
                        ? `3px solid ${semanticColor}`
                        : isCurrent
                        ? `3px solid ${keyColor}`
                        : '3px solid transparent',
                    paddingBottom: 2,
                    textShadow:
                      importance === 'critical'
                        ? `0 4px 20px ${criticalColor}66`
                        : importance === 'key' || isCurrent
                        ? `0 4px 20px ${keyColor}55`
                        : '0 4px 16px rgba(0,0,0,0.7)',
                  }}
                >
                  {word.text}
                </span>
              );
            }

            if (mode === 'keyword_highlight') {
              const isHighlighted = importance !== 'normal';
              return (
                <span
                  key={`${word.id}-${wIdx}`}
                  lang="fa"
                  dir="rtl"
                  data-persian-word="true"
                  data-importance={importance}
                  style={{
                    ...baseWordStyle(settings.fontSizePx, semanticColor, fontStack),
                    backgroundColor: isHighlighted ? `${semanticColor}22` : 'transparent',
                    borderRadius: isHighlighted ? 10 : 0,
                    padding: isHighlighted ? '2px 10px' : '0px',
                    opacity: isCurrent ? 1 : isReached ? 0.92 : 0.72,
                    transform: isCurrent ? 'scale(1.06)' : 'scale(1)',
                  }}
                >
                  {word.text}
                </span>
              );
            }

            // full_synced
            return (
              <span
                key={`${word.id}-${wIdx}`}
                lang="fa"
                dir="rtl"
                data-persian-word="true"
                data-importance={importance}
                style={{
                  ...baseWordStyle(
                    settings.fontSizePx,
                    importance !== 'normal'
                      ? semanticColor
                      : isCurrent
                      ? keyColor
                      : isReached
                      ? normalColor
                      : 'rgba(244, 239, 230, 0.56)',
                    fontStack
                  ),
                  transform: isCurrent ? 'scale(1.06)' : 'scale(1)',
                }}
              >
                {word.text}
              </span>
            );
          })}
        </div>
      </SubtitleContainer>
    );
  }
);

function baseWordStyle(
  fontSizePx: number,
  color: string,
  fontFamily: string
): React.CSSProperties {
  return {
    display: 'inline-block',
    whiteSpace: 'nowrap',
    unicodeBidi: 'isolate',
    fontFamily,
    fontSize: Math.max(28, Math.min(72, fontSizePx)),
    fontWeight: 800,
    lineHeight: 1.38,
    color,
    letterSpacing: '0px',
    textShadow: '0 4px 18px rgba(0, 0, 0, 0.76)',
  };
}

const SubtitleContainer: React.FC<{
  settings: SubtitleSettings;
  opacity: number;
  transform?: string;
  children: React.ReactNode;
}> = ({ settings, opacity, transform = 'none', children }) => {
  const posStyle: React.CSSProperties =
    settings.position === 'top'
      ? { top: 145 }
      : settings.position === 'middle'
      ? { top: '50%', transform: `translateY(-50%) ${transform}` }
      : { bottom: 118 };

  const backdropCss: React.CSSProperties =
    settings.backdropStyle === 'solid'
      ? {
          background: 'rgba(7, 11, 20, 0.9)',
          border: '1.5px solid rgba(255, 255, 255, 0.14)',
          boxShadow: '0 18px 48px rgba(0, 0, 0, 0.52)',
        }
      : settings.backdropStyle === 'dark_glass'
      ? {
          background: 'rgba(7, 11, 20, 0.6)',
          backdropFilter: 'blur(14px)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          boxShadow: '0 16px 40px rgba(0, 0, 0, 0.42)',
        }
      : {
          background: 'transparent',
        };

  return (
    <div
      style={{
        position: 'absolute',
        left: 56,
        right: 56,
        zIndex: 55,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        opacity,
        transform: settings.position === 'middle' ? posStyle.transform : transform,
        ...(settings.position === 'middle' ? { top: '50%' } : posStyle),
      }}
    >
      <div
        style={{
          ...backdropCss,
          maxWidth: 940,
          borderRadius: 22,
          padding: settings.backdropStyle === 'none' ? '8px 12px' : '14px 26px',
        }}
      >
        {children}
      </div>
    </div>
  );
};
