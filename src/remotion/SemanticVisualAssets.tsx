import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type {
  EmojiUsageLevel,
  IconStyleType,
  SceneEmojiElement,
  SemanticIconId,
} from '../types/studio.ts';

interface SvgIconProps {
  iconId: SemanticIconId;
  size?: number;
  accentColor: string;
  secondaryColor: string;
  iconStyle: IconStyleType;
  progress?: number; // 0..1 stroke/reveal progress
}

export const SemanticSvgIcon: React.FC<SvgIconProps> = ({
  iconId,
  size = 54,
  accentColor,
  secondaryColor,
  iconStyle,
  progress = 1,
}) => {
  const strokeDasharray = 160;
  const strokeDashoffset = interpolate(progress, [0, 1], [strokeDasharray, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const commonStroke = {
    stroke: accentColor,
    strokeWidth: iconStyle === 'minimal_line' ? 2 : 2.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: iconStyle === 'duotone_luxury' || iconStyle === 'isometric_3d' ? `${accentColor}22` : 'none',
    strokeDasharray,
    strokeDashoffset,
  };

  const glowFilter =
    iconStyle === 'neon_glow'
      ? `drop-shadow(0 0 12px ${accentColor})`
      : iconStyle === 'isometric_3d'
      ? `drop-shadow(0 8px 14px rgba(0,0,0,0.45))`
      : undefined;

  const renderPaths = () => {
    switch (iconId) {
      case 'ai_agent':
      case 'intelligence':
        return (
          <>
            <rect x="6" y="7" width="12" height="10" rx="3" {...commonStroke} />
            <circle cx="9.5" cy="12" r="1.3" fill={accentColor} stroke="none" />
            <circle cx="14.5" cy="12" r="1.3" fill={secondaryColor} stroke="none" />
            <path d="M12 3v4M9 21h6M3 12h3M18 12h3" {...commonStroke} />
          </>
        );
      case 'automation':
      case 'workflow':
        return (
          <>
            <circle cx="12" cy="12" r="3.5" {...commonStroke} />
            <path
              d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"
              {...commonStroke}
            />
          </>
        );
      case 'integration':
        return (
          <>
            <path d="M9 15l6-6" {...commonStroke} />
            <path
              d="M11 6l1.4-1.4a4 4 0 0 1 5.6 5.6L16.6 11.6M13 18l-1.4 1.4a4 4 0 0 1-5.6-5.6L7.4 12.4"
              {...commonStroke}
            />
          </>
        );
      case 'analytics':
      case 'growth':
        return (
          <>
            <path d="M4 20V14M10 20V10M16 20V6M20 20H3" {...commonStroke} />
            <path d="M4 11l6-3 5 2 5-6" stroke={secondaryColor} strokeWidth={2.4} fill="none" strokeLinecap="round" />
          </>
        );
      case 'speed':
        return <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" {...commonStroke} />;
      case 'idea':
        return (
          <>
            <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.8 10.6c.7.6 1.2 1.4 1.3 2.4h5c.1-1 .6-1.8 1.3-2.4A6 6 0 0 0 12 3z" {...commonStroke} />
          </>
        );
      case 'business':
      case 'pos':
        return (
          <>
            <rect x="4" y="4" width="16" height="16" rx="2" {...commonStroke} />
            <path d="M8 9h2M14 9h2M8 13h2M14 13h2M10 20v-4h4v4" {...commonStroke} />
          </>
        );
      case 'cloud':
        return (
          <path
            d="M7 18h10a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7.2 8.7 3.8 3.8 0 0 0 7 18z"
            {...commonStroke}
          />
        );
      case 'shield':
        return (
          <>
            <path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z" {...commonStroke} />
            <path d="M9 12l2 2 4-4" stroke={secondaryColor} strokeWidth={2.4} fill="none" strokeLinecap="round" />
          </>
        );
      case 'layers':
      default:
        return (
          <>
            <path d="M12 3l9 4.5-9 4.5-9-4.5L12 3z" {...commonStroke} />
            <path d="M3 12l9 4.5 9-4.5M3 16.5l9 4.5 9-4.5" {...commonStroke} />
          </>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      style={{ filter: glowFilter, overflow: 'visible' }}
      aria-hidden="true"
    >
      {renderPaths()}
    </svg>
  );
};

interface AnimatedEmojiBadgeProps {
  element: SceneEmojiElement;
  index: number;
  accentColor: string;
  secondaryColor: string;
  surfaceColor: string;
  surfaceBorder: string;
  iconStyle: IconStyleType;
  emojiUsage: EmojiUsageLevel;
  motionScale: number;
  objectMoveScale: number;
  speedScale: number;
}

export const AnimatedEmojiBadge: React.FC<AnimatedEmojiBadgeProps> = ({
  element,
  index,
  accentColor,
  secondaryColor,
  surfaceColor,
  surfaceBorder,
  iconStyle,
  emojiUsage,
  motionScale,
  objectMoveScale,
  speedScale,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const enterDelay = Math.round((0.18 + index * 0.16) * fps);
  const enterSpring = spring({
    frame: Math.max(0, frame - enterDelay),
    fps,
    config: {
      damping: 12,
      stiffness: 110 * speedScale,
      mass: 0.75,
    },
  });

  const exitProgress = interpolate(
    frame,
    [Math.max(0, durationInFrames - Math.round(0.45 * fps)), durationInFrames],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic) }
  );

  const t = (frame / fps) * speedScale;
  const amp = 16 * motionScale * objectMoveScale;

  let dx = 0;
  let dy = 0;
  let rot = 0;
  let pulse = 1;

  switch (element.motionBehavior) {
    case 'orbit':
      dx = Math.cos(t * 1.4 + index) * amp * 1.35;
      dy = Math.sin(t * 1.4 + index) * amp * 1.1;
      rot = Math.sin(t * 1.2 + index) * 8 * motionScale;
      break;
    case 'pulse':
      pulse = 1 + Math.sin(t * 3.1 + index) * 0.11 * motionScale;
      dy = Math.sin(t * 1.8) * (amp * 0.45);
      break;
    case 'path_flow':
      dx = interpolate(
        frame,
        [enterDelay, durationInFrames],
        [-amp * 1.8, amp * 1.8],
        { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
      );
      dy = Math.sin(t * 2.2 + index) * amp * 0.9;
      rot = Math.cos(t * 1.6) * 10 * motionScale;
      break;
    case 'interact':
      dx = Math.sin(t * 2.1 + index) * amp;
      dy = -Math.abs(Math.cos(t * 1.8 + index)) * amp * 0.85;
      rot = Math.sin(t * 2.6) * 12 * motionScale;
      pulse = 1 + Math.sin(t * 2.6) * 0.08 * motionScale;
      break;
    case 'float':
    default:
      dy = Math.sin(t * 1.7 + index * 1.3) * amp;
      dx = Math.cos(t * 1.1 + index) * (amp * 0.45);
      rot = Math.sin(t * 1.3 + index) * 6 * motionScale;
      break;
  }

  const baseX = element.xPct ?? (index % 2 === 0 ? 15 : 85);
  const rawY = element.yPct ?? (index === 0 ? 39 : index === 1 ? 77 : 39);
  const baseY =
    rawY < 54
      ? Math.max(36, Math.min(41, rawY))
      : Math.max(76, Math.min(80, rawY));
  const sizeScale = (element.scale ?? 1) * (emojiUsage === 'dynamic' ? 1.15 : 1);

  const opacity = interpolate(enterSpring, [0, 1], [0, 1]) * exitProgress;
  const scale = interpolate(enterSpring, [0, 1], [0.35, 1]) * pulse * sizeScale;

  const badgeSize = emojiUsage === 'minimal' ? 84 : 104;

  return (
    <div
      style={{
        position: 'absolute',
        left: `${baseX}%`,
        top: `${baseY}%`,
        transform: `translate(-50%, -50%) translate3d(${dx}px, ${dy}px, 0) scale(${scale}) rotate(${rot}deg)`,
        opacity,
        zIndex: 18,
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          width: badgeSize,
          height: badgeSize,
          borderRadius: 28,
          background: surfaceColor,
          border: `1.5px solid ${surfaceBorder}`,
          boxShadow: `0 16px 38px rgba(0,0,0,0.42), 0 0 24px ${accentColor}26`,
          backdropFilter: 'blur(12px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
        }}
      >
        <span
          role="img"
          aria-label={element.label}
          style={{
            fontSize: emojiUsage === 'minimal' ? 44 : 56,
            lineHeight: 1,
            fontFamily:
              '"Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", "Twemoji Mozilla", sans-serif',
            display: 'block',
            transform: 'translateZ(0)',
          }}
        >
          {element.emoji}
        </span>

        {/* Crisp SVG Corner Signature Badge ensuring vector sharpness even alongside emoji */}
        <div
          style={{
            position: 'absolute',
            bottom: -10,
            right: -10,
            width: 34,
            height: 34,
            borderRadius: 11,
            background: '#09101E',
            border: `1.5px solid ${accentColor}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <SemanticSvgIcon
            iconId={element.svgIconId}
            size={18}
            accentColor={accentColor}
            secondaryColor={secondaryColor}
            iconStyle={iconStyle}
            progress={enterSpring}
          />
        </div>
      </div>
    </div>
  );
};
