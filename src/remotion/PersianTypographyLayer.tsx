import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type {
  HeadlineSizeLevel,
  SpeedLevel,
  SupportingTextSizeLevel,
  TextAlignmentType,
  TextAnimationStyleType,
} from '../types/studio.ts';
import {
  normalizePersianText,
  tokenizePersianWordsPreservingZwnj,
} from '../utils/motionPresets.ts';

interface PersianTypographyLayerProps {
  kicker: string;
  headline: string;
  subline: string;
  highlightKeywords?: string[];
  accentColor: string;
  textPrimary: string;
  textSecondary: string;
  headlineSize: HeadlineSizeLevel;
  supportingTextSize: SupportingTextSizeLevel;
  textAnimationStyle: TextAnimationStyleType;
  textEntranceSpeed: SpeedLevel;
  textAlignment: TextAlignmentType;
  motionScale: number;
  hasTextBackdrop?: boolean;
  backdropColor?: string;
}

const HEADLINE_PX: Record<HeadlineSizeLevel, number> = {
  sm: 46,
  md: 54,
  lg: 62,
  xl: 70,
};

const SUBLINE_PX: Record<SupportingTextSizeLevel, number> = {
  sm: 27,
  md: 33,
  lg: 38,
};

export const PersianTypographyLayer: React.FC<PersianTypographyLayerProps> = ({
  kicker,
  headline,
  subline,
  highlightKeywords = [],
  accentColor,
  textPrimary,
  textSecondary,
  headlineSize,
  supportingTextSize,
  textAnimationStyle,
  textEntranceSpeed,
  textAlignment,
  motionScale,
  hasTextBackdrop = false,
  backdropColor = 'rgba(7, 11, 20, 0.55)',
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const speedFactor =
    textEntranceSpeed === 'fast' ? 1.45 : textEntranceSpeed === 'slow' ? 0.68 : 1;

  const cleanKicker = normalizePersianText(kicker);
  const headlineWords = tokenizePersianWordsPreservingZwnj(headline);
  const sublineWords = tokenizePersianWordsPreservingZwnj(subline);

  // Clamp headline size dynamically when headline has many words or characters so it never clips
  const headlineCharLen = headlineWords.join(' ').length;
  const baseHeadPx = HEADLINE_PX[headlineSize];
  const responsiveHeadlinePx =
    headlineCharLen > 42
      ? Math.round(baseHeadPx * 0.82)
      : headlineCharLen > 30
      ? Math.round(baseHeadPx * 0.9)
      : baseHeadPx;

  const keywordSet = new Set(
    highlightKeywords
      .flatMap((kw) => tokenizePersianWordsPreservingZwnj(kw))
      .map((w) => w.replace(/[،.!؟:؛]/g, '').trim())
      .filter((w) => w.length >= 2)
  );

  // Kicker animation
  const kickerSpring = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 120 * speedFactor },
  });

  // Smooth exit fade in final 0.35s
  const exitOpacity = interpolate(
    frame,
    [Math.max(0, durationInFrames - Math.round(0.35 * fps)), durationInFrames],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic) }
  );

  const rtlBaseStyle: React.CSSProperties = {
    fontFamily: '"Vazirmatn", "Noto Sans Arabic", sans-serif',
    direction: 'rtl',
    textAlign: textAlignment,
    unicodeBidi: 'normal',
    wordBreak: 'normal',
    overflowWrap: 'normal',
    letterSpacing: '0px',
    fontFeatureSettings: '"kern" 1, "liga" 1, "calt" 1',
  };

  const renderAnimatedWord = (
    word: string,
    wordIdx: number,
    baseDelayFrames: number,
    staggerFrames: number
  ) => {
    const startFrame = Math.round((baseDelayFrames + wordIdx * staggerFrames) / speedFactor);
    const cleanWordToken = word.replace(/[،.!؟:؛]/g, '').trim();
    const isHighlighted = keywordSet.has(cleanWordToken);

    const progress = spring({
      frame: Math.max(0, frame - startFrame),
      fps,
      config: {
        damping: textAnimationStyle === 'kinetic_pop' ? 11 : 17,
        stiffness: (textAnimationStyle === 'kinetic_pop' ? 175 : 130) * speedFactor,
        mass: 0.72,
      },
    });

    const emphasizeProgress = isHighlighted
      ? spring({
          frame: Math.max(0, frame - Math.round(startFrame + fps * 0.28)),
          fps,
          config: { damping: 14, stiffness: 130 },
        })
      : 0;

    let transform = 'none';
    const opacity = progress;
    let filter = 'none';

    const dist = 28 * motionScale;
    if (textAnimationStyle === 'word_rise') {
      const y = interpolate(progress, [0, 1], [dist, 0]);
      transform = `translate3d(0, ${y}px, 0)`;
    } else if (textAnimationStyle === 'kinetic_pop') {
      const sc = interpolate(progress, [0, 1], [0.68, 1]);
      const y = interpolate(progress, [0, 1], [14 * motionScale, 0]);
      transform = `translate3d(0, ${y}px, 0) scale(${sc})`;
    } else if (textAnimationStyle === 'blur_focus') {
      const blurPx = interpolate(progress, [0, 1], [10 * motionScale, 0]);
      const sc = interpolate(progress, [0, 1], [1.06, 1]);
      transform = `scale(${sc})`;
      filter = `blur(${blurPx.toFixed(1)}px)`;
    } else if (textAnimationStyle === 'mask_wipe') {
      const y = interpolate(progress, [0, 1], [34 * motionScale, 0]);
      transform = `translate3d(0, ${y}px, 0)`;
    } else {
      const x = interpolate(progress, [0, 1], [16 * motionScale, 0]);
      transform = `translate3d(${x}px, 0, 0)`;
    }

    // Critical RTL rule: each complete word stays indivisible inside one span,
    // and «می» / «نمی» verb prefixes are already joined directly to the stem.
    return (
      <span
        key={`${wordIdx}-${word}`}
        lang="fa"
        dir="rtl"
        data-persian-word="true"
        style={{
          position: 'relative',
          display: 'inline-block',
          whiteSpace: 'nowrap',
          unicodeBidi: 'isolate',
          letterSpacing: '0px',
          color: isHighlighted && emphasizeProgress > 0.25 ? accentColor : undefined,
          textShadow:
            isHighlighted && emphasizeProgress > 0.25
              ? `0 0 22px ${accentColor}55`
              : undefined,
          transform,
          opacity,
          filter,
        }}
      >
        {word}
        {isHighlighted && (
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              right: 0,
              bottom: -2,
              height: 4,
              width: `${Math.round(emphasizeProgress * 100)}%`,
              borderRadius: 4,
              backgroundColor: accentColor,
              opacity: 0.85,
            }}
          />
        )}
      </span>
    );
  };

  const sublineDelay = Math.round((8 + Math.min(6, headlineWords.length) * 1.8) / speedFactor);
  const sublineProgress = spring({
    frame: Math.max(0, frame - sublineDelay),
    fps,
    config: { damping: 18, stiffness: 105 * speedFactor },
  });

  const sublineY = interpolate(sublineProgress, [0, 1], [22 * motionScale, 0]);
  const sublineBlur =
    textAnimationStyle === 'blur_focus'
      ? interpolate(sublineProgress, [0, 1], [8 * motionScale, 0])
      : 0;

  return (
    <div
      lang="fa"
      dir="rtl"
      style={{
        ...rtlBaseStyle,
        opacity: exitOpacity,
        width: '100%',
        padding: hasTextBackdrop ? '28px 34px' : '0px',
        borderRadius: hasTextBackdrop ? 26 : 0,
        background: hasTextBackdrop ? backdropColor : 'transparent',
        backdropFilter: hasTextBackdrop ? 'blur(10px)' : undefined,
      }}
    >
      {/* Kicker line */}
      {cleanKicker && (
        <div
          lang="fa"
          dir="rtl"
          style={{
            ...rtlBaseStyle,
            display: 'flex',
            alignItems: 'center',
            justifyContent: textAlignment === 'center' ? 'center' : 'flex-start',
            gap: 14,
            marginBottom: 18,
            opacity: kickerSpring,
            transform: `translate3d(${interpolate(kickerSpring, [0, 1], [20 * motionScale, 0])}px, 0, 0)`,
          }}
        >
          <span
            style={{
              width: Math.round(interpolate(kickerSpring, [0, 1], [8, 42])),
              height: 3,
              borderRadius: 4,
              backgroundColor: accentColor,
              display: 'inline-block',
            }}
          />
          <span
            style={{
              color: accentColor,
              fontSize: 27,
              fontWeight: 600,
              lineHeight: 1.4,
            }}
          >
            {cleanKicker}
          </span>
        </div>
      )}

      {/* Headline: RTL flex-wrap guarantees words flow strictly right-to-left while animating each intact word */}
      <h2
        lang="fa"
        dir="rtl"
        style={{
          ...rtlBaseStyle,
          margin: 0,
          display: 'flex',
          flexWrap: 'wrap',
          flexDirection: 'row',
          justifyContent: textAlignment === 'center' ? 'center' : 'flex-start',
          columnGap: '0.28em',
          rowGap: '0.16em',
          color: textPrimary,
          fontSize: responsiveHeadlinePx,
          fontWeight: 800,
          lineHeight: 1.34,
          textShadow: '0 6px 24px rgba(0, 0, 0, 0.25)',
        }}
      >
        {headlineWords.map((word, idx) =>
          renderAnimatedWord(word, idx, 3, 2.2)
        )}
      </h2>

      {/* Supporting text: rendered as one connected RTL paragraph to guarantee effortless flow */}
      {sublineWords.length > 0 && (
        <p
          lang="fa"
          dir="rtl"
          style={{
            ...rtlBaseStyle,
            marginTop: 22,
            marginBottom: 0,
            color: textSecondary,
            fontSize: SUBLINE_PX[supportingTextSize],
            fontWeight: 400,
            lineHeight: 1.62,
            opacity: sublineProgress,
            transform: `translate3d(0, ${sublineY}px, 0)`,
            filter: sublineBlur > 0.1 ? `blur(${sublineBlur.toFixed(1)}px)` : undefined,
          }}
        >
          {sublineWords.map((w, i) => (
            <React.Fragment key={`${i}-${w}`}>
              <span
                lang="fa"
                dir="rtl"
                data-persian-word="true"
                style={{
                  display: 'inline',
                  unicodeBidi: 'normal',
                  letterSpacing: '0px',
                }}
              >
                {w}
              </span>
              {i < sublineWords.length - 1 ? ' ' : ''}
            </React.Fragment>
          ))}
        </p>
      )}
    </div>
  );
};
