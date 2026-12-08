import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type {
  AnimatedBeat,
  IconStyleType,
  ModernAnimationStyleId,
  SemanticIconId,
  VisualDensityLevel,
} from '../types/studio.ts';
import {
  normalizePersianText,
  type PaletteTokens,
} from '../utils/motionPresets.ts';
import { SemanticSvgIcon } from './SemanticVisualAssets.tsx';

interface VisualStoryStageProps {
  beat: AnimatedBeat;
  styleId: ModernAnimationStyleId;
  palette: PaletteTokens;
  iconStyle: IconStyleType;
  visualDensity: VisualDensityLevel;
  motionScale: number;
  objectMoveScale: number;
  speedScale: number;
  showEmojis: boolean;
}

export const VisualStoryStage: React.FC<VisualStoryStageProps> = ({
  beat,
  styleId,
  palette,
  iconStyle,
  visualDensity,
  motionScale,
  objectMoveScale,
  speedScale,
  showEmojis,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const archetype = beat.visualArchetype ?? 'connected_network';
  const stageVariant = beat.stageVariant ?? '';
  const t = (frame / fps) * speedScale;
  const amp = motionScale * objectMoveScale;
  const sceneProgress = frame / Math.max(1, durationInFrames);

  // 3-phase scene structure: Phase 1 Intro (0-25%), Phase 2 Core Motion (25-75%), Phase 3 Emphasis & Transition Prep (75-100%)
  const phaseIntro = interpolate(sceneProgress, [0, 0.25], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  const phaseAction = interpolate(sceneProgress, [0.22, 0.72], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });
  const phaseSettle = interpolate(sceneProgress, [0.72, 0.94], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });

  const nodes =
    beat.diagramNodes && beat.diagramNodes.length > 0
      ? beat.diagramNodes.slice(0, 4).map((n) => normalizePersianText(n))
      : ['درخواست ورودی', 'هوش مصنوعی', 'عملیات خودکار'];

  const chartData =
    beat.chartValues && beat.chartValues.length >= 2
      ? beat.chartValues
      : [
          { label: nodes[0] || 'فاز ۱', value: 38 },
          { label: nodes[1] || 'فاز ۲', value: 64 },
          { label: nodes[2] || 'فاز ۳', value: 88 },
          { label: 'ثبات', value: 96 },
        ];

  const cardStyle: React.CSSProperties = {
    background:
      styleId === 'glassmorphism_motion'
        ? 'rgba(255, 255, 255, 0.08)'
        : styleId === 'minimalist_editorial'
        ? palette.surface
        : palette.surface,
    borderWidth:
      styleId === 'minimalist_editorial'
        ? 1
        : styleId === 'neon_digital_architecture'
        ? 2
        : 1.5,
    borderStyle: 'solid',
    borderColor:
      styleId === 'neon_digital_architecture'
        ? palette.accent
        : palette.surfaceBorder,
    backdropFilter: 'blur(16px)',
    borderRadius:
      styleId === 'hand_drawn_motion'
        ? 18
        : styleId === 'geometric_3d_motion'
        ? 12
        : styleId === 'minimalist_editorial'
        ? 8
        : 22,
    boxShadow:
      styleId === 'neon_digital_architecture'
        ? `0 0 28px ${palette.glow}, inset 0 0 18px ${palette.glow}`
        : styleId === 'glassmorphism_motion'
        ? `0 18px 40px rgba(0, 0, 0, 0.25), inset 0 1px 0 rgba(255,255,255,0.22)`
        : `0 20px 44px rgba(0, 0, 0, 0.32)`,
  };

  // OVERSELLING SCENE 1: Concurrent Website + POS purchase requests + low-stock warning
  if (stageVariant === 'overselling_conflict') {
    const webSlideX = interpolate(phaseAction, [0, 1], [-55, 36]);
    const posSlideX = interpolate(phaseAction, [0, 1], [55, -36]);
    const alertPulse = 0.65 + Math.abs(Math.sin(t * 5.2)) * 0.35;
    const collisionShake =
      sceneProgress > 0.35 && sceneProgress < 0.72
        ? Math.sin(frame * 1.4) * 5 * amp
        : 0;

    return (
      <div style={{ position: 'relative', width: 900, height: 520, margin: '0 auto' }}>
        {/* Connecting Request Paths */}
        <svg width={900} height={520} style={{ position: 'absolute', inset: 0 }}>
          <line
            x1={220}
            y1={145}
            x2={450}
            y2={350}
            stroke="#F59E0B"
            strokeWidth={3}
            strokeDasharray="10 8"
            strokeDashoffset={-frame * 4}
            strokeOpacity={0.75}
          />
          <line
            x1={680}
            y1={145}
            x2={450}
            y2={350}
            stroke="#FB7185"
            strokeWidth={3}
            strokeDasharray="10 8"
            strokeDashoffset={-frame * 4}
            strokeOpacity={0.75}
          />
        </svg>

        {/* Left Channel: Website Order */}
        <div
          style={{
            ...cardStyle,
            position: 'absolute',
            left: 195 + webSlideX,
            top: 125,
            transform: `translate(-50%, -50%) scale(${phaseIntro})`,
            opacity: phaseIntro,
            padding: '20px 26px',
            width: 315,
            borderColor: 'rgba(245, 158, 11, 0.65)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <span style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 22, fontWeight: 700, color: '#FCD34D' }}>
              سفارش آنلاین سایت
            </span>
            <SemanticSvgIcon iconId="cloud" size={28} accentColor="#FCD34D" secondaryColor={palette.accent} iconStyle={iconStyle} progress={phaseIntro} />
          </div>
          <div style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 21, color: palette.textSecondary }}>
            درخواست همزمان: خرید ۱ عدد
          </div>
        </div>

        {/* Right Channel: In-store POS */}
        <div
          style={{
            ...cardStyle,
            position: 'absolute',
            left: 705 + posSlideX,
            top: 125,
            transform: `translate(-50%, -50%) scale(${phaseIntro})`,
            opacity: phaseIntro,
            padding: '20px 26px',
            width: 315,
            borderColor: 'rgba(251, 113, 133, 0.65)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <span style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 22, fontWeight: 700, color: '#FDA4AF' }}>
              صندوق حضوری POS
            </span>
            <SemanticSvgIcon iconId="pos" size={28} accentColor="#FDA4AF" secondaryColor={palette.accent} iconStyle={iconStyle} progress={phaseIntro} />
          </div>
          <div style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 21, color: palette.textSecondary }}>
            ثبت همزمان: خرید ۱ عدد
          </div>
        </div>

        {/* Shared Inventory Core with Low-Stock Warning Ring */}
        <div
          style={{
            ...cardStyle,
            position: 'absolute',
            left: 450 + collisionShake,
            top: 370,
            transform: `translate(-50%, -50%) scale(${0.92 + 0.08 * phaseSettle})`,
            width: 480,
            padding: '24px 32px',
            borderColor: `rgba(245, 158, 11, ${alertPulse})`,
            boxShadow: `0 0 42px rgba(245, 158, 11, ${0.28 * alertPulse})`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 21, fontWeight: 700, color: '#F59E0B' }}>
              هشدار تداخل موجودی انبار
            </div>
            <div style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 27, fontWeight: 800, color: palette.textPrimary, marginTop: 4 }}>
              موجودی مشترک: ۵ عدد
            </div>
          </div>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 20,
              background: 'rgba(245, 158, 11, 0.16)',
              border: '2px solid #F59E0B',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontFamily: '"Vazirmatn", sans-serif',
              fontSize: 34,
              fontWeight: 900,
              color: '#FCD34D',
            }}
          >
            !
          </div>
        </div>
      </div>
    );
  }

  // OVERSELLING SCENE 2: Mechanical Inventory Lock animation synchronized to mechanical-lock-01
  if (stageVariant === 'overselling_lock') {
    const boltEngage = interpolate(sceneProgress, [0.24, 0.44], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.out(Easing.back(1.4)),
    });
    const isLocked = sceneProgress >= 0.38;
    const boltTravelY = interpolate(boltEngage, [0, 1], [-48, 0]);
    const flashGlow = isLocked ? Math.max(0, 1 - (sceneProgress - 0.38) * 4) : 0;

    return (
      <div style={{ position: 'relative', width: 900, height: 520, margin: '0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 26 }}>
        {/* Central Mechanical Lock Unit */}
        <div
          style={{
            ...cardStyle,
            width: 560,
            padding: '28px 36px',
            borderColor: isLocked ? '#34D399' : palette.accent,
            boxShadow: isLocked
              ? `0 0 ${32 + flashGlow * 40}px rgba(52, 211, 153, ${0.35 + flashGlow * 0.4})`
              : `0 18px 40px rgba(0,0,0,0.35)`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 24,
          }}
        >
          {/* Animated SVG Deadbolt Padlock */}
          <svg width={116} height={116} viewBox="0 0 120 120" style={{ flexShrink: 0 }}>
            <path
              d="M 36 52 V 36 A 24 24 0 0 1 84 36 V 52"
              fill="none"
              stroke={isLocked ? '#34D399' : palette.accent}
              strokeWidth={10}
              strokeLinecap="round"
              transform={`translate(0, ${boltTravelY})`}
            />
            <rect
              x="22"
              y="52"
              width="76"
              height="54"
              rx="14"
              fill={isLocked ? 'rgba(52, 211, 153, 0.18)' : 'rgba(96, 165, 250, 0.14)'}
              stroke={isLocked ? '#34D399' : palette.accent}
              strokeWidth={5}
            />
            <circle cx="60" cy="75" r="7" fill={isLocked ? '#34D399' : palette.accent} />
            <rect x="57" y="79" width="6" height="14" rx="3" fill={isLocked ? '#34D399' : palette.accent} />
          </svg>

          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 21, fontWeight: 700, color: isLocked ? '#34D399' : palette.accent }}>
              {isLocked ? 'وضعیت: قفل اتمیک فعال شد' : 'در حال قفل‌گذاری موجودی...'}
            </div>
            <div style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 29, fontWeight: 800, color: palette.textPrimary, marginTop: 6 }}>
              رزرو انحصاری ۱ عدد از ۵ عدد
            </div>
          </div>
        </div>

        {/* Bottom 2-card Guardrail Status */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 22, width: 780 }}>
          <div
            style={{
              ...cardStyle,
              padding: '18px 24px',
              borderColor: '#34D399',
              opacity: phaseIntro,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 23, fontWeight: 700, color: palette.textPrimary }}>
              سفارش اول: تایید و قفل
            </span>
            <SemanticSvgIcon iconId="shield" size={28} accentColor="#34D399" secondaryColor={palette.accent} iconStyle={iconStyle} />
          </div>

          <div
            style={{
              ...cardStyle,
              padding: '18px 24px',
              borderColor: isLocked ? '#F59E0B' : palette.surfaceBorder,
              opacity: isLocked ? 1 : 0.6,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 23, fontWeight: 700, color: isLocked ? '#FCD34D' : palette.textSecondary }}>
              درخواست دوم: صف امن انتظار
            </span>
            <SemanticSvgIcon iconId="layers" size={28} accentColor="#F59E0B" secondaryColor={palette.accent} iconStyle={iconStyle} />
          </div>
        </div>
      </div>
    );
  }

  // OVERSELLING SCENE 3: Live POS <-> Online Store synchronization + packet travel + count 5 -> 4
  if (stageVariant === 'overselling_sync') {
    const syncFlipped = sceneProgress >= 0.56;
    const stockCount = syncFlipped ? '۴' : '۵';
    const flipScale = syncFlipped
      ? spring({
          frame: Math.max(0, frame - Math.round(durationInFrames * 0.56)),
          fps,
          config: { damping: 10, stiffness: 180 },
        })
      : 1;

    return (
      <div style={{ position: 'relative', width: 900, height: 520, margin: '0 auto' }}>
        {/* Bidirectional Data Packet Lines */}
        <svg width={900} height={520} style={{ position: 'absolute', inset: 0 }}>
          <path
            d="M 225 180 Q 450 85 675 180"
            fill="none"
            stroke={palette.accent}
            strokeWidth={3.5}
            strokeOpacity={0.55}
          />
          <path
            d="M 675 240 Q 450 335 225 240"
            fill="none"
            stroke="#34D399"
            strokeWidth={3.5}
            strokeOpacity={0.55}
          />
          {[0, 1, 2].map((pkt) => {
            const u = ((t * 0.9 + pkt * 0.33) % 1);
            const xTop = interpolate(u, [0, 1], [225, 675]);
            const yTop = interpolate(u, [0, 0.5, 1], [180, 132, 180]);
            const xBot = interpolate(u, [0, 1], [675, 225]);
            const yBot = interpolate(u, [0, 0.5, 1], [240, 288, 240]);
            return (
              <g key={pkt}>
                <circle cx={xTop} cy={yTop} r={8} fill={palette.accent} style={{ filter: `drop-shadow(0 0 10px ${palette.accent})` }} />
                <circle cx={xBot} cy={yBot} r={8} fill="#34D399" style={{ filter: 'drop-shadow(0 0 10px #34D399)' }} />
              </g>
            );
          })}
        </svg>

        {/* POS Card */}
        <div
          style={{
            ...cardStyle,
            position: 'absolute',
            left: 165,
            top: 210,
            transform: 'translate(-50%, -50%)',
            width: 260,
            padding: '22px 24px',
            textAlign: 'center',
            borderColor: syncFlipped ? '#34D399' : palette.accent,
          }}
        >
          <SemanticSvgIcon iconId="pos" size={38} accentColor={palette.accent} secondaryColor="#34D399" iconStyle={iconStyle} />
          <div style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 24, fontWeight: 700, color: palette.textPrimary, marginTop: 10 }}>
            صندوق POS
          </div>
          <div style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 28, fontWeight: 800, color: syncFlipped ? '#34D399' : '#FCD34D', marginTop: 6 }}>
            موجودی: {stockCount}
          </div>
        </div>

        {/* Center Live Counter Badge */}
        <div
          style={{
            ...cardStyle,
            position: 'absolute',
            left: 450,
            top: 210,
            transform: `translate(-50%, -50%) scale(${0.92 + 0.14 * flipScale})`,
            width: 220,
            padding: '24px 20px',
            textAlign: 'center',
            borderColor: syncFlipped ? '#34D399' : palette.accent,
            boxShadow: `0 0 40px ${syncFlipped ? 'rgba(52,211,153,0.32)' : palette.glow}`,
          }}
        >
          <div style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 19, color: palette.textSecondary }}>
            موجودی کل انبار
          </div>
          <div style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 64, fontWeight: 900, lineHeight: 1.15, color: syncFlipped ? '#34D399' : palette.textPrimary }}>
            {stockCount}
          </div>
          <div style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 19, fontWeight: 700, color: syncFlipped ? '#34D399' : palette.accent }}>
            {syncFlipped ? '۵ ← ۴ به‌روز شد' : 'در حال همگام‌سازی'}
          </div>
        </div>

        {/* Online Store Card */}
        <div
          style={{
            ...cardStyle,
            position: 'absolute',
            left: 735,
            top: 210,
            transform: 'translate(-50%, -50%)',
            width: 260,
            padding: '22px 24px',
            textAlign: 'center',
            borderColor: syncFlipped ? '#34D399' : palette.accent,
          }}
        >
          <SemanticSvgIcon iconId="cloud" size={38} accentColor="#34D399" secondaryColor={palette.accent} iconStyle={iconStyle} />
          <div style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 24, fontWeight: 700, color: palette.textPrimary, marginTop: 10 }}>
            فروشگاه آنلاین
          </div>
          <div style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 28, fontWeight: 800, color: syncFlipped ? '#34D399' : '#FCD34D', marginTop: 6 }}>
            موجودی: {stockCount}
          </div>
        </div>

        <div
          style={{
            ...cardStyle,
            position: 'absolute',
            left: 450,
            top: 430,
            transform: 'translate(-50%, -50%)',
            padding: '14px 32px',
            borderColor: '#34D399',
          }}
        >
          <span style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 23, fontWeight: 700, color: '#34D399' }}>
            سینک دوطرفه زنده · تاخیر زیر ۱ ثانیه
          </span>
        </div>
      </div>
    );
  }

  // OVERSELLING SCENE 4: Final Unified Confirmation
  if (stageVariant === 'overselling_confirm') {
    const confirmSpring = spring({
      frame: Math.max(0, frame - Math.round(fps * 0.25)),
      fps,
      config: { damping: 13, stiffness: 125 },
    });

    return (
      <div style={{ position: 'relative', width: 900, height: 500, margin: '0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 26 }}>
        <div
          style={{
            ...cardStyle,
            width: 640,
            padding: '34px 40px',
            borderColor: '#34D399',
            boxShadow: '0 0 55px rgba(52, 211, 153, 0.28)',
            transform: `scale(${interpolate(confirmSpring, [0, 1], [0.88, 1])})`,
            opacity: confirmSpring,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 24,
          }}
        >
          <div>
            <div style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 22, fontWeight: 700, color: '#34D399' }}>
              فروش دقیق و یکپارچه
            </div>
            <div style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 34, fontWeight: 800, color: palette.textPrimary, marginTop: 6 }}>
              سفارش با موفقیت ثبت شد
            </div>
            <div style={{ fontFamily: '"Vazirmatn", sans-serif', fontSize: 22, color: palette.textSecondary, marginTop: 8 }}>
              موجودی آنلاین و حضوری کاملاً تراز است
            </div>
          </div>

          <div
            style={{
              width: 96,
              height: 96,
              borderRadius: '50%',
              background: 'rgba(52, 211, 153, 0.16)',
              border: '3px solid #34D399',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <SemanticSvgIcon iconId="shield" size={50} accentColor="#34D399" secondaryColor={palette.accent} iconStyle={iconStyle} progress={confirmSpring} />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 18, opacity: phaseSettle }}>
          {nodes.slice(0, 3).map((lbl, idx) => (
            <div
              key={idx}
              style={{
                ...cardStyle,
                padding: '14px 24px',
                borderColor: 'rgba(52, 211, 153, 0.4)',
                fontFamily: '"Vazirmatn", sans-serif',
                fontSize: 23,
                fontWeight: 600,
                color: palette.textPrimary,
              }}
            >
              ✓ {lbl}
            </div>
          ))}
        </div>
      </div>
    );
  }

  const renderHeaderChip = (
    label: string,
    icon: SemanticIconId,
    x: number,
    y: number,
    delaySec: number,
    chipIdx = 0
  ) => {
    const sc = spring({
      frame: Math.max(0, frame - Math.round(delaySec * fps)),
      fps,
      config: { damping: 14, stiffness: 120 * speedScale },
    });
    const bob = Math.sin(t * 2 + delaySec * 4) * 7 * amp;
    return (
      <div
        key={`${chipIdx}-${label}-${x}-${y}`}
        style={{
          ...cardStyle,
          position: 'absolute',
          left: x,
          top: y,
          transform: `translate(-50%, -50%) translateY(${bob}px) scale(${interpolate(sc, [0, 1], [0.6, 1])})`,
          opacity: sc,
          padding: '16px 24px',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          minWidth: 210,
          justifyContent: 'center',
        }}
      >
        <SemanticSvgIcon
          iconId={icon}
          size={28}
          accentColor={palette.accent}
          secondaryColor={palette.accentSecondary}
          iconStyle={iconStyle}
          progress={sc}
        />
        <span
          lang="fa"
          dir="rtl"
          style={{
            fontFamily: '"Vazirmatn", sans-serif',
            fontSize: 25,
            fontWeight: 600,
            color: palette.textPrimary,
            whiteSpace: 'nowrap',
            letterSpacing: 0,
          }}
        >
          {label}
        </span>
      </div>
    );
  };

  // 1. CHAOS REQUESTS: Independent floating alerts, documents, messages moving along individual timelines
  if (archetype === 'chaos_requests') {
    const items = [
      { label: nodes[0] || 'پیام مشتری', emoji: '💬', icon: 'business' as SemanticIconId, x: 190, y: 120, rx: 32, ry: 22, rot: -9 },
      { label: nodes[1] || 'فاکتور انبار', emoji: '📄', icon: 'analytics' as SemanticIconId, x: 700, y: 145, rx: 28, ry: 26, rot: 7 },
      { label: nodes[2] || 'هشدار موجودی', emoji: '⚡', icon: 'speed' as SemanticIconId, x: 455, y: 260, rx: 36, ry: 18, rot: -4 },
      { label: 'تایید سفارش', emoji: '📥', icon: 'workflow' as SemanticIconId, x: 245, y: 390, rx: 24, ry: 30, rot: 8 },
      { label: 'گزارش دستی', emoji: '📊', icon: 'layers' as SemanticIconId, x: 675, y: 380, rx: 30, ry: 24, rot: -6 },
    ];
    const visibleCount = visualDensity === 'minimal' ? 3 : items.length;

    return (
      <div style={{ position: 'relative', width: 900, height: 520, margin: '0 auto' }}>
        {/* Connecting jitter lines */}
        <svg width={900} height={520} style={{ position: 'absolute', inset: 0, opacity: 0.45 }}>
          {items.slice(0, visibleCount - 1).map((it, i) => {
            const next = items[i + 1];
            const dashOffset = -(frame * 2.5 * speedScale + i * 25);
            return (
              <line
                key={i}
                x1={it.x}
                y1={it.y}
                x2={next.x}
                y2={next.y}
                stroke={palette.accentSecondary}
                strokeWidth={2}
                strokeDasharray="10 12"
                strokeDashoffset={dashOffset}
              />
            );
          })}
        </svg>

        {items.slice(0, visibleCount).map((item, idx) => {
          const enter = spring({
            frame: Math.max(0, frame - idx * 4),
            fps,
            config: { damping: 11, stiffness: 120 * speedScale },
          });
          const dx = Math.sin(t * 2.3 + idx * 1.4) * item.rx * amp;
          const dy = Math.cos(t * 1.9 + idx * 1.1) * item.ry * amp;
          const rot = item.rot + Math.sin(t * 2.5 + idx) * 6 * amp;

          return (
            <div
              key={idx}
              style={{
                ...cardStyle,
                position: 'absolute',
                left: item.x,
                top: item.y,
                transform: `translate(-50%, -50%) translate3d(${dx}px, ${dy}px, 0) rotate(${rot}deg) scale(${interpolate(enter, [0, 1], [0.4, 1])})`,
                opacity: enter,
                padding: '16px 24px',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
              }}
            >
              {showEmojis ? (
                <span
                  style={{
                    fontSize: 30,
                    fontFamily: '"Noto Color Emoji", "Apple Color Emoji", sans-serif',
                  }}
                >
                  {item.emoji}
                </span>
              ) : (
                <SemanticSvgIcon
                  iconId={item.icon}
                  size={28}
                  accentColor={palette.accent}
                  secondaryColor={palette.accentSecondary}
                  iconStyle={iconStyle}
                  progress={enter}
                />
              )}
              <span
                lang="fa"
                dir="rtl"
                style={{
                  fontFamily: '"Vazirmatn", sans-serif',
                  fontSize: 24,
                  fontWeight: 600,
                  color: palette.textPrimary,
                  whiteSpace: 'nowrap',
                  letterSpacing: 0,
                }}
              >
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    );
  }

  // 2. AI COLLECTOR: Chaotic items pulled smoothly into central AI Agent core and organized
  if (archetype === 'ai_collector') {
    const gatherProgress = interpolate(
      frame,
      [Math.round(0.25 * fps), Math.round(durationInFrames * 0.72)],
      [0, 1],
      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic) }
    );
    const corePulse = 1 + Math.sin(t * 3.4) * 0.08 * amp;

    const sources = [
      { label: nodes[0] || 'سفارش سایت', sx: 165, sy: 95, tx: 165, ty: 425 },
      { label: nodes[1] || 'فروش حضوری', sx: 450, sy: 335, tx: 450, ty: 425 },
      { label: nodes[2] || 'پیام و تیکت', sx: 735, sy: 95, tx: 735, ty: 425 },
    ];

    return (
      <div style={{ position: 'relative', width: 900, height: 520, margin: '0 auto' }}>
        <svg width={900} height={520} style={{ position: 'absolute', inset: 0 }}>
          {sources.map((s, idx) => (
            <path
              key={idx}
              d={`M ${s.sx} ${s.sy} Q 450 205 ${s.tx} ${s.ty}`}
              fill="none"
              stroke={palette.accent}
              strokeOpacity={0.35 + gatherProgress * 0.4}
              strokeWidth={2.5}
              strokeDasharray="12 10"
              strokeDashoffset={-frame * 3 * speedScale}
            />
          ))}
        </svg>

        {/* Central AI Core */}
        <div
          style={{
            position: 'absolute',
            left: 450,
            top: 175,
            transform: `translate(-50%, -50%) scale(${corePulse})`,
            width: 168,
            height: 168,
            borderRadius: '50%',
            background: `radial-gradient(circle, ${palette.accent}35, ${palette.surface})`,
            border: `2px solid ${palette.accent}`,
            boxShadow: `0 0 55px ${palette.glow}`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          {showEmojis ? (
            <span style={{ fontSize: 54, fontFamily: '"Noto Color Emoji", sans-serif' }}>🤖</span>
          ) : (
            <SemanticSvgIcon
              iconId="ai_agent"
              size={58}
              accentColor={palette.accent}
              secondaryColor={palette.accentSecondary}
              iconStyle={iconStyle}
              progress={1}
            />
          )}
          <span
            style={{
              fontFamily: '"JetBrains Mono", monospace',
              fontSize: 16,
              fontWeight: 700,
              color: palette.accent,
            }}
          >
            AI AGENT
          </span>
        </div>

        {/* Moving & Settling Organized Cards */}
        {sources.map((s, idx) => {
          const curX = interpolate(gatherProgress, [0, 1], [s.sx, s.tx]);
          const curY = interpolate(gatherProgress, [0, 1], [s.sy, s.ty]);
          const rot = interpolate(gatherProgress, [0, 1], [(idx - 1) * 14, 0]);
          return (
            <div
              key={idx}
              style={{
                ...cardStyle,
                position: 'absolute',
                left: curX,
                top: curY,
                transform: `translate(-50%, -50%) rotate(${rot}deg)`,
                padding: '14px 22px',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                borderColor: gatherProgress > 0.7 ? palette.accent : palette.surfaceBorder,
              }}
            >
              <SemanticSvgIcon
                iconId={idx === 0 ? 'integration' : idx === 1 ? 'pos' : 'workflow'}
                size={24}
                accentColor={palette.accent}
                secondaryColor={palette.accentSecondary}
                iconStyle={iconStyle}
                progress={1}
              />
              <span
                lang="fa"
                dir="rtl"
                style={{
                  fontFamily: '"Vazirmatn", sans-serif',
                  fontSize: 23,
                  fontWeight: 600,
                  color: palette.textPrimary,
                  whiteSpace: 'nowrap',
                  letterSpacing: 0,
                }}
              >
                {s.label}
              </span>
            </div>
          );
        })}
      </div>
    );
  }

  // 3. CONNECTED NETWORK: Animated nodes & pulsing packets traveling along curved SVG links
  if (archetype === 'connected_network') {
    const coords = [
      { x: 450, y: 110, icon: 'ai_agent' as SemanticIconId },
      { x: 185, y: 280, icon: 'business' as SemanticIconId },
      { x: 715, y: 280, icon: 'analytics' as SemanticIconId },
      { x: 450, y: 425, icon: 'integration' as SemanticIconId },
    ];
    const links = [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 3],
      [1, 2],
    ];
    const lineDraw = interpolate(frame, [4, Math.round(fps * 1.1)], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.out(Easing.cubic),
    });

    return (
      <div style={{ position: 'relative', width: 900, height: 520, margin: '0 auto' }}>
        <svg width={900} height={520} style={{ position: 'absolute', inset: 0 }}>
          {links.map(([a, b], idx) => {
            const p1 = coords[a];
            const p2 = coords[b];
            const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
            const packetT = ((t * 0.7 + idx * 0.23) % 1);
            const px = p1.x + (p2.x - p1.x) * packetT;
            const py = p1.y + (p2.y - p1.y) * packetT;

            return (
              <g key={idx}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={palette.accent}
                  strokeOpacity={0.55}
                  strokeWidth={2.5}
                  strokeDasharray={len}
                  strokeDashoffset={len * (1 - lineDraw)}
                />
                {lineDraw > 0.7 && (
                  <circle
                    cx={px}
                    cy={py}
                    r={7}
                    fill={palette.accentSecondary}
                    style={{ filter: `drop-shadow(0 0 10px ${palette.accent})` }}
                  />
                )}
              </g>
            );
          })}
        </svg>

        {nodes.slice(0, 4).map((label, idx) => {
          const pos = coords[idx % coords.length];
          return renderHeaderChip(label, pos.icon, pos.x, pos.y, 0.1 + idx * 0.14, idx);
        })}
      </div>
    );
  }

  // 4. WORKFLOW AUTOMATION: Smooth conveyor + spinning gears + executive exception highlight
  if (archetype === 'workflow_automation') {
    const gearRot = frame * 1.8 * speedScale;
    return (
      <div style={{ position: 'relative', width: 900, height: 500, margin: '0 auto' }}>
        {/* Automated pipeline track */}
        <div
          style={{
            ...cardStyle,
            position: 'absolute',
            left: 50,
            right: 50,
            top: 90,
            height: 150,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 36px',
          }}
        >
          <div style={{ transform: `rotate(${gearRot}deg)` }}>
            <SemanticSvgIcon
              iconId="automation"
              size={58}
              accentColor={palette.accent}
              secondaryColor={palette.accentSecondary}
              iconStyle={iconStyle}
            />
          </div>

          <div style={{ flex: 1, margin: '0 24px', position: 'relative', height: 6, borderRadius: 4, background: 'rgba(255,255,255,0.1)' }}>
            {[0, 1, 2].map((dot) => {
              const p = ((t * 0.55 + dot * 0.33) % 1) * 100;
              return (
                <div
                  key={dot}
                  style={{
                    position: 'absolute',
                    left: `${p}%`,
                    top: '50%',
                    transform: 'translate(-50%, -50%)',
                    width: 24,
                    height: 24,
                    borderRadius: 8,
                    background: palette.accent,
                    boxShadow: `0 0 16px ${palette.glow}`,
                  }}
                />
              );
            })}
          </div>

          <div style={{ transform: `rotate(${-gearRot * 1.2}deg)` }}>
            <SemanticSvgIcon
              iconId="workflow"
              size={54}
              accentColor={palette.accentSecondary}
              secondaryColor={palette.accent}
              iconStyle={iconStyle}
            />
          </div>
        </div>

        {/* Bottom row: Routine vs Critical Manager Alert */}
        <div
          style={{
            position: 'absolute',
            left: 50,
            right: 50,
            top: 295,
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 24,
          }}
        >
          {nodes.slice(0, 2).map((lbl, idx) => {
            const sc = spring({
              frame: Math.max(0, frame - 12 - idx * 8),
              fps,
              config: { damping: 14, stiffness: 115 * speedScale },
            });
            const pulse = idx === 1 ? 1 + Math.sin(t * 3.2) * 0.04 * amp : 1;
            return (
              <div
                key={idx}
                style={{
                  ...cardStyle,
                  padding: '24px 28px',
                  transform: `scale(${sc * pulse})`,
                  opacity: sc,
                  borderColor: idx === 1 ? palette.accent : palette.surfaceBorder,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                }}
              >
                <SemanticSvgIcon
                  iconId={idx === 0 ? 'shield' : 'speed'}
                  size={34}
                  accentColor={idx === 1 ? palette.accent : palette.accentSecondary}
                  secondaryColor={palette.accent}
                  iconStyle={iconStyle}
                />
                <span
                  lang="fa"
                  dir="rtl"
                  style={{
                    fontFamily: '"Vazirmatn", sans-serif',
                    fontSize: 26,
                    fontWeight: 700,
                    color: palette.textPrimary,
                    letterSpacing: 0,
                  }}
                >
                  {lbl}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 5. INFOGRAPHIC BARS OR GROWTH CURVE
  if (archetype === 'infographic_bars' || archetype === 'growth_curve') {
    const drawCurve = interpolate(frame, [8, Math.round(fps * 1.5)], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.out(Easing.cubic),
    });

    return (
      <div
        style={{
          ...cardStyle,
          width: 880,
          height: 490,
          margin: '0 auto',
          padding: '34px 40px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span
            lang="fa"
            dir="rtl"
            style={{
              fontFamily: '"Vazirmatn", sans-serif',
              fontSize: 26,
              fontWeight: 700,
              color: palette.accent,
              letterSpacing: 0,
            }}
          >
            {normalizePersianText(beat.accentMetricLabel || 'روند واقعی عملیات')}
          </span>
          <SemanticSvgIcon
            iconId="analytics"
            size={34}
            accentColor={palette.accent}
            secondaryColor={palette.accentSecondary}
            iconStyle={iconStyle}
          />
        </div>

        {archetype === 'infographic_bars' ? (
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around', height: 290, paddingTop: 20 }}>
            {chartData.slice(0, 4).map((pt, idx) => {
              const barSpring = spring({
                frame: Math.max(0, frame - 8 - idx * 6),
                fps,
                config: { damping: 14, stiffness: 100 * speedScale },
              });
              const barH = Math.max(24, (pt.value / 100) * 230 * barSpring);
              return (
                <div key={idx} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, width: 140 }}>
                  <div
                    style={{
                      width: 78,
                      height: barH,
                      borderRadius: '14px 14px 6px 6px',
                      background:
                        idx === chartData.length - 1
                          ? `linear-gradient(180deg, ${palette.accent}, ${palette.accentSecondary})`
                          : `linear-gradient(180deg, ${palette.accent}BB, ${palette.accent}33)`,
                      boxShadow: idx === chartData.length - 1 ? `0 0 28px ${palette.glow}` : undefined,
                    }}
                  />
                  <span
                    lang="fa"
                    dir="rtl"
                    style={{
                      fontFamily: '"Vazirmatn", sans-serif',
                      fontSize: 22,
                      fontWeight: 600,
                      color: palette.textSecondary,
                      letterSpacing: 0,
                    }}
                  >
                    {normalizePersianText(pt.label)}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ position: 'relative', height: 290 }}>
            <svg width={800} height={270} viewBox="0 0 800 270">
              <defs>
                <linearGradient id="curveFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={palette.accent} stopOpacity="0.38" />
                  <stop offset="100%" stopColor={palette.accent} stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d="M 40 220 C 190 215, 250 155, 380 140 C 510 125, 600 65, 750 38 L 750 245 L 40 245 Z"
                fill="url(#curveFill)"
                opacity={drawCurve}
              />
              <path
                d="M 40 220 C 190 215, 250 155, 380 140 C 510 125, 600 65, 750 38"
                fill="none"
                stroke={palette.accent}
                strokeWidth={5}
                strokeLinecap="round"
                strokeDasharray={900}
                strokeDashoffset={900 * (1 - drawCurve)}
              />
              <circle
                cx={interpolate(drawCurve, [0, 1], [40, 750])}
                cy={interpolate(drawCurve, [0, 1], [220, 38])}
                r={10 + Math.sin(t * 4) * 3}
                fill={palette.accent}
                style={{ filter: `drop-shadow(0 0 12px ${palette.accent})` }}
              />
            </svg>
          </div>
        )}
      </div>
    );
  }

  // 6. ISOMETRIC STACK: 2.5D layered architecture plates breathing in perspective
  if (archetype === 'isometric_stack') {
    const layers = nodes.slice(0, 3);
    return (
      <div
        style={{
          position: 'relative',
          width: 900,
          height: 520,
          margin: '0 auto',
          perspective: 1200,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {layers.map((lbl, idx) => {
          const enter = spring({
            frame: Math.max(0, frame - idx * 8),
            fps,
            config: { damping: 14, stiffness: 110 * speedScale },
          });
          const hoverY = Math.sin(t * 2 + idx * 1.1) * 10 * amp;
          const baseOffset = (idx - 1) * 115;

          return (
            <div
              key={idx}
              style={{
                ...cardStyle,
                position: 'absolute',
                width: 480,
                height: 170,
                transform: `translate3d(0, ${baseOffset + hoverY}px, 0) rotateX(46deg) rotateZ(-22deg) scale(${interpolate(enter, [0, 1], [0.7, 1])})`,
                opacity: enter,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 36px',
                borderColor: idx === 1 ? palette.accent : palette.surfaceBorder,
                background:
                  idx === 1
                    ? `linear-gradient(135deg, ${palette.accent}24, ${palette.surface})`
                    : palette.surface,
              }}
            >
              <SemanticSvgIcon
                iconId={idx === 0 ? 'business' : idx === 1 ? 'pos' : 'layers'}
                size={40}
                accentColor={palette.accent}
                secondaryColor={palette.accentSecondary}
                iconStyle={iconStyle}
              />
              <span
                lang="fa"
                dir="rtl"
                style={{
                  fontFamily: '"Vazirmatn", sans-serif',
                  fontSize: 30,
                  fontWeight: 700,
                  color: palette.textPrimary,
                  letterSpacing: 0,
                }}
              >
                {lbl}
              </span>
            </div>
          );
        })}
      </div>
    );
  }

  // 7. SPLIT CONTRAST OR SPOTLIGHT STATEMENT
  const centerPulse = 1 + Math.sin(t * 2.2) * 0.05 * amp;
  const ringRot = frame * 0.9 * speedScale;

  return (
    <div style={{ position: 'relative', width: 900, height: 470, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {/* Rotating Geometric Rings */}
      <svg width={440} height={440} viewBox="0 0 440 440" style={{ position: 'absolute' }}>
        <g transform={`translate(220,220) rotate(${ringRot})`}>
          <circle
            r={185}
            fill="none"
            stroke={palette.accent}
            strokeOpacity={0.35}
            strokeWidth={2}
            strokeDasharray="18 14"
          />
        </g>
        <g transform={`translate(220,220) rotate(${-ringRot * 1.4})`}>
          <circle
            r={140}
            fill="none"
            stroke={palette.accentSecondary}
            strokeOpacity={0.5}
            strokeWidth={2.5}
            strokeDasharray="8 16"
          />
        </g>
      </svg>

      {/* Center Feature Emblem + Connected Nodes */}
      <div
        style={{
          ...cardStyle,
          padding: '28px 42px',
          transform: `scale(${centerPulse})`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 18,
          maxWidth: 680,
        }}
      >
        <SemanticSvgIcon
          iconId={beat.svgIconId ?? 'intelligence'}
          size={58}
          accentColor={palette.accent}
          secondaryColor={palette.accentSecondary}
          iconStyle={iconStyle}
        />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, justifyContent: 'center' }}>
          {nodes.slice(0, 3).map((n, i) => (
            <span
              key={i}
              lang="fa"
              dir="rtl"
              style={{
                fontFamily: '"Vazirmatn", sans-serif',
                fontSize: 25,
                fontWeight: 600,
                color: palette.textPrimary,
                padding: '10px 20px',
                borderRadius: 14,
                background: 'rgba(255,255,255,0.05)',
                border: `1px solid ${palette.surfaceBorder}`,
                letterSpacing: 0,
              }}
            >
              {n}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
