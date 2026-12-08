import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { SmartVideoScene } from '../types/studio.ts';
import type { PaletteTokens } from '../utils/motionPresets.ts';
import { normalizePersianText, toPersianDigits } from '../utils/motionPresets.ts';
import { SemanticSvgIcon } from './SemanticVisualAssets.tsx';

interface ConceptInfographicLibraryProps {
  scene: SmartVideoScene;
  palette: PaletteTokens;
  compact?: boolean;
  entryOffsetFrames?: number;
}

export const ConceptInfographicLibrary: React.FC<ConceptInfographicLibraryProps> = React.memo(
  ({ scene, palette, compact = false, entryOffsetFrames = 0 }) => {
    const frame = useCurrentFrame();
    const { fps } = useVideoConfig();

    const localFrame = Math.max(0, frame - entryOffsetFrames);
    const enterSpring = spring({
      frame: localFrame,
      fps,
      config: { damping: 15, stiffness: 145, mass: 0.75 },
    });

    const nodes = (scene.diagramNodes ?? [])
      .map((n) => normalizePersianText(n))
      .filter(Boolean)
      .slice(0, 4);

    const effectiveNodes =
      nodes.length >= 2
        ? nodes
        : [
            normalizePersianText(scene.kicker || 'ورودی داده'),
            normalizePersianText(scene.headline || 'پردازش هوشمند').slice(0, 26),
            normalizePersianText(scene.accentMetricLabel || 'خروجی یکپارچه'),
          ];

    const headline = normalizePersianText(scene.headline || '');
    const kicker = normalizePersianText(scene.kicker || '');
    const subline = normalizePersianText(scene.subline || '');
    const pulsePhase = ((frame / fps) * 0.9) % 1;

    // 1. AI Collector / Connected Network -> Central Orchestration Hub + Connected Nodes + Live Data Pulses
    if (
      scene.visualArchetype === 'ai_collector' ||
      scene.visualArchetype === 'connected_network'
    ) {
      const targetAngles =
        effectiveNodes.length <= 2
          ? [-140, -40]
          : effectiveNodes.length === 3
          ? [-150, -90, -30]
          : [-155, -110, -70, -25];

      const svgW = 860;
      const svgH = compact ? 235 : 370;
      const hubX = svgW / 2;
      const hubY = compact ? 68 : 96;
      const nodeY = compact ? 185 : 292;
      const spread = compact ? 265 : 300;

      const nodePositions = effectiveNodes.map((label, idx) => {
        const count = effectiveNodes.length;
        const t = count === 1 ? 0.5 : idx / (count - 1);
        const x = hubX - spread + t * (spread * 2);
        return { label, x, y: nodeY, angle: targetAngles[idx] ?? -90 };
      });

      const activeIdx = Math.floor(((frame / fps) * 1.15) % nodePositions.length);

      return (
        <div
          lang="fa"
          dir="rtl"
          style={{
            width: '100%',
            borderRadius: compact ? 24 : 30,
            background: 'rgba(8, 13, 26, 0.88)',
            border: `1.5px solid ${palette.accent}55`,
            padding: compact ? '18px 20px' : '24px 28px',
            boxShadow: `0 20px 54px rgba(0,0,0,0.48), 0 0 28px ${palette.glow}`,
          }}
        >
          <CardHeader
            kicker={kicker}
            headline={headline}
            iconId={scene.svgIconId ?? 'ai_agent'}
            palette={palette}
            progress={enterSpring}
            compact={compact}
          />

          <div style={{ position: 'relative', width: '100%', marginTop: compact ? 8 : 16 }}>
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
            >
              {/* Subtle concentric orbit rings around central orchestrator */}
              <circle
                cx={hubX}
                cy={hubY}
                r={compact ? 52 : 70}
                fill="none"
                stroke={palette.accent}
                strokeOpacity={0.18}
                strokeWidth={1.5}
                strokeDasharray="6 6"
              />
              <circle
                cx={hubX}
                cy={hubY}
                r={(compact ? 64 : 88) + Math.sin(frame * 0.1) * 4}
                fill="none"
                stroke={palette.accentSecondary}
                strokeOpacity={0.12}
                strokeWidth={1.5}
              />

              {/* Animated connection curved paths from central AI hub to each real system node */}
              {nodePositions.map((np, idx) => {
                const pathD = `M ${hubX} ${hubY + 28} C ${hubX} ${(hubY + nodeY) / 2}, ${np.x} ${
                  (hubY + nodeY) / 2
                }, ${np.x} ${np.y - 34}`;
                const isLit = idx === activeIdx;
                const dotT = (pulsePhase + idx * 0.23) % 1;
                const dotX = interpolate(dotT, [0, 1], [hubX, np.x]);
                const dotY = interpolate(dotT, [0, 1], [hubY + 28, np.y - 34]);

                return (
                  <g key={`edge-${idx}-${np.label}`}>
                    <path
                      d={pathD}
                      fill="none"
                      stroke={isLit ? palette.accent : 'rgba(255,255,255,0.22)'}
                      strokeWidth={isLit ? 3.2 : 2}
                      strokeDasharray="8 6"
                      strokeDashoffset={-frame * 1.9}
                    />
                    <circle
                      cx={dotX}
                      cy={dotY}
                      r={isLit ? 6.5 : 4.5}
                      fill={isLit ? palette.accent : palette.accentSecondary}
                      style={{ filter: `drop-shadow(0 0 8px ${palette.accent})` }}
                    />
                  </g>
                );
              })}

              {/* Central Orchestrator Hub */}
              <g transform={`translate(${hubX}, ${hubY})`}>
                <rect
                  x={-110}
                  y={-32}
                  width={220}
                  height={64}
                  rx={20}
                  fill={`${palette.accent}24`}
                  stroke={palette.accent}
                  strokeWidth={2}
                />
                <text
                  x={0}
                  y={6}
                  textAnchor="middle"
                  fill={palette.textPrimary}
                  fontSize={compact ? 22 : 24}
                  fontWeight={800}
                  fontFamily="Vazirmatn, sans-serif"
                >
                  {normalizePersianText(scene.accentMetricLabel || 'هسته هوشمند هماهنگ‌ساز')}
                </text>
              </g>

              {/* Target System Nodes */}
              {nodePositions.map((np, idx) => {
                const isLit = idx === activeIdx;
                const nodePop = spring({
                  frame: Math.max(0, localFrame - idx * 4),
                  fps,
                  config: { damping: 14, stiffness: 160 },
                });
                const boxW = compact ? 170 : 190;
                const boxH = compact ? 54 : 64;
                return (
                  <g
                    key={`node-${idx}-${np.label}`}
                    transform={`translate(${np.x}, ${np.y}) scale(${interpolate(
                      nodePop,
                      [0, 1],
                      [0.82, isLit ? 1.04 : 1]
                    )})`}
                    opacity={nodePop}
                  >
                    <rect
                      x={-boxW / 2}
                      y={-boxH / 2}
                      width={boxW}
                      height={boxH}
                      rx={16}
                      fill={isLit ? `${palette.accent}22` : 'rgba(255,255,255,0.06)'}
                      stroke={isLit ? palette.accent : 'rgba(255,255,255,0.2)'}
                      strokeWidth={isLit ? 2.2 : 1.4}
                    />
                    <text
                      x={0}
                      y={6}
                      textAnchor="middle"
                      fill={isLit ? palette.accent : palette.textPrimary}
                      fontSize={compact ? 20 : 22}
                      fontWeight={700}
                      fontFamily="Vazirmatn, sans-serif"
                    >
                      {np.label.slice(0, 18)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {subline && !compact && (
            <p
              style={{
                margin: '8px 0 0',
                fontFamily: '"Vazirmatn", sans-serif',
                fontSize: 22,
                color: palette.textSecondary,
                lineHeight: 1.5,
              }}
            >
              {subline}
            </p>
          )}
        </div>
      );
    }

    // 2. Growth Curve / Infographic Bars -> Interactive Analytics Dashboard Panel
    if (
      scene.visualArchetype === 'growth_curve' ||
      scene.visualArchetype === 'infographic_bars'
    ) {
      const chartPoints =
        Array.isArray(scene.chartValues) && scene.chartValues.length >= 3
          ? scene.chartValues.slice(0, 5)
          : effectiveNodes.map((label, idx) => ({
              label,
              value: Math.min(95, 32 + idx * 20),
            }));

      const drawProgress = interpolate(localFrame, [0, 26], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
        easing: Easing.out(Easing.cubic),
      });

      const w = 820;
      const h = compact ? 180 : 280;
      const maxVal = Math.max(1, ...chartPoints.map((p) => p.value));

      const curvePts = chartPoints.map((pt, i) => {
        const x = 70 + (i / Math.max(1, chartPoints.length - 1)) * (w - 140);
        const y = h - 38 - (pt.value / maxVal) * (h - 86) * drawProgress;
        return { x, y, label: normalizePersianText(pt.label), value: pt.value };
      });

      const linePath = curvePts
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
        .join(' ');

      return (
        <div
          lang="fa"
          dir="rtl"
          style={{
            width: '100%',
            borderRadius: compact ? 24 : 30,
            background: 'rgba(8, 13, 26, 0.88)',
            border: `1.5px solid ${palette.accent}55`,
            padding: compact ? '18px 20px' : '24px 28px',
            boxShadow: `0 20px 54px rgba(0,0,0,0.48), 0 0 28px ${palette.glow}`,
          }}
        >
          <CardHeader
            kicker={kicker}
            headline={headline}
            iconId={scene.svgIconId ?? 'analytics'}
            palette={palette}
            progress={enterSpring}
            compact={compact}
          />

          {scene.visualArchetype === 'growth_curve' ? (
            <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', marginTop: 12 }}>
              {[0.25, 0.5, 0.75].map((ratio) => (
                <line
                  key={ratio}
                  x1={40}
                  y1={h - 38 - ratio * (h - 80)}
                  x2={w - 40}
                  y2={h - 38 - ratio * (h - 80)}
                  stroke="rgba(255,255,255,0.08)"
                  strokeDasharray="4 6"
                />
              ))}
              <path
                d={linePath}
                fill="none"
                stroke={palette.accent}
                strokeWidth={5}
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ filter: `drop-shadow(0 0 10px ${palette.accent}88)` }}
              />
              {curvePts.map((pt, idx) => (
                <g key={`pt-${idx}-${pt.label}`}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={idx === curvePts.length - 1 ? 10 : 7}
                    fill={idx === curvePts.length - 1 ? palette.accent : '#0A1222'}
                    stroke={palette.accent}
                    strokeWidth={3}
                  />
                  <text
                    x={pt.x}
                    y={h - 10}
                    textAnchor="middle"
                    fill={palette.textSecondary}
                    fontSize={19}
                    fontWeight={600}
                    fontFamily="Vazirmatn, sans-serif"
                  >
                    {pt.label.slice(0, 14)}
                  </text>
                </g>
              ))}
            </svg>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? 10 : 14, marginTop: 16 }}>
              {chartPoints.map((pt, idx) => {
                const barProg = spring({
                  frame: Math.max(0, localFrame - idx * 3),
                  fps,
                  config: { damping: 16, stiffness: 130 },
                });
                const pct = Math.max(14, Math.min(100, (pt.value / maxVal) * 100)) * barProg;
                return (
                  <div key={`bar-${idx}-${pt.label}`} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span
                      style={{
                        width: compact ? 150 : 190,
                        fontFamily: '"Vazirmatn", sans-serif',
                        fontSize: compact ? 19 : 21,
                        fontWeight: 700,
                        color: palette.textPrimary,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {normalizePersianText(pt.label)}
                    </span>
                    <div
                      style={{
                        flex: 1,
                        height: compact ? 16 : 22,
                        borderRadius: 999,
                        background: 'rgba(255,255,255,0.08)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${pct}%`,
                          height: '100%',
                          borderRadius: 999,
                          background: `linear-gradient(90deg, ${palette.accentSecondary}, ${palette.accent})`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    // 3. Chaos Requests -> Convergence Funnel from scattered tickets into single orchestrated outcome
    if (scene.visualArchetype === 'chaos_requests') {
      const items = effectiveNodes.slice(0, 4);
      return (
        <div
          lang="fa"
          dir="rtl"
          style={{
            width: '100%',
            borderRadius: compact ? 24 : 30,
            background: 'rgba(8, 13, 26, 0.88)',
            border: `1.5px solid ${palette.accent}55`,
            padding: compact ? '18px 20px' : '24px 28px',
            boxShadow: `0 20px 54px rgba(0,0,0,0.48), 0 0 28px ${palette.glow}`,
          }}
        >
          <CardHeader
            kicker={kicker}
            headline={headline}
            iconId={scene.svgIconId ?? 'speed'}
            palette={palette}
            progress={enterSpring}
            compact={compact}
          />

          <div
            style={{
              marginTop: compact ? 12 : 20,
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: compact ? 10 : 14,
            }}
          >
            {items.map((item, idx) => {
              const drift = Math.sin(frame * 0.08 + idx * 1.4) * 3.5;
              const settled = spring({
                frame: Math.max(0, localFrame - idx * 3),
                fps,
                config: { damping: 14, stiffness: 150 },
              });
              return (
                <div
                  key={`chaos-${idx}-${item}`}
                  style={{
                    borderRadius: 16,
                    padding: compact ? '10px 12px' : '14px 16px',
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: '1.5px solid rgba(239, 68, 68, 0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    transform: `translate3d(0, ${drift}px, 0) scale(${interpolate(
                      settled,
                      [0, 1],
                      [0.9, 1]
                    )})`,
                  }}
                >
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      backgroundColor: '#EF4444',
                      flexShrink: 0,
                    }}
                  />
                  <span
                    style={{
                      fontFamily: '"Vazirmatn", sans-serif',
                      fontSize: compact ? 19 : 22,
                      fontWeight: 700,
                      color: '#F8FAFC',
                    }}
                  >
                    {item}
                  </span>
                </div>
              );
            })}
          </div>

          <div
            style={{
              marginTop: compact ? 12 : 16,
              borderRadius: 16,
              padding: compact ? '10px 16px' : '14px 18px',
              background: `${palette.accent}1A`,
              border: `1.5px solid ${palette.accent}66`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span
              style={{
                fontFamily: '"Vazirmatn", sans-serif',
                fontSize: compact ? 20 : 22,
                fontWeight: 800,
                color: palette.accent,
              }}
            >
              {normalizePersianText(scene.accentMetricLabel || 'یکپارچه‌سازی و نظم‌دهی خودکار')}
            </span>
            <span
              style={{
                fontFamily: '"Vazirmatn", sans-serif',
                fontSize: 18,
                fontWeight: 700,
                color: palette.textSecondary,
              }}
            >
              {toPersianDigits(items.length)} جریان فعال
            </span>
          </div>
        </div>
      );
    }

    // 4. Default / Workflow Automation / Isometric Stack / Split Contrast / Spotlight Statement
    const activeStep = Math.floor(((frame / fps) * 1.15) % effectiveNodes.length);
    return (
      <div
        lang="fa"
        dir="rtl"
        style={{
          width: '100%',
          borderRadius: compact ? 24 : 30,
          background: 'rgba(8, 13, 26, 0.88)',
          border: `1.5px solid ${palette.accent}55`,
          padding: compact ? '18px 20px' : '24px 28px',
          boxShadow: `0 20px 54px rgba(0,0,0,0.48), 0 0 28px ${palette.glow}`,
        }}
      >
        <CardHeader
          kicker={kicker}
          headline={headline}
          iconId={scene.svgIconId ?? 'workflow'}
          palette={palette}
          progress={enterSpring}
          compact={compact}
        />

        <div
          style={{
            marginTop: compact ? 14 : 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          {effectiveNodes.map((nodeLabel, nIdx) => {
            const nodePop = spring({
              frame: Math.max(0, localFrame - nIdx * 4),
              fps,
              config: { damping: 14, stiffness: 150 },
            });
            const isActive = nIdx === activeStep;
            return (
              <React.Fragment key={`wf-${nIdx}-${nodeLabel}`}>
                <div
                  style={{
                    flex: 1,
                    padding: compact ? '12px 10px' : '16px 14px',
                    borderRadius: 16,
                    background: isActive ? `${palette.accent}24` : 'rgba(255,255,255,0.05)',
                    border: `1.5px solid ${isActive ? palette.accent : 'rgba(255,255,255,0.16)'}`,
                    textAlign: 'center',
                    transform: `scale(${interpolate(nodePop, [0, 1], [0.85, isActive ? 1.03 : 1])})`,
                    opacity: Math.max(0.45, nodePop),
                  }}
                >
                  <div
                    style={{
                      fontFamily: '"Vazirmatn", sans-serif',
                      fontSize: compact ? 15 : 17,
                      fontWeight: 700,
                      color: palette.textSecondary,
                      marginBottom: 4,
                    }}
                  >
                    گام {toPersianDigits(nIdx + 1)}
                  </div>
                  <div
                    style={{
                      fontFamily: '"Vazirmatn", sans-serif',
                      fontSize: compact ? 19 : 22,
                      fontWeight: 800,
                      color: isActive ? palette.accent : palette.textPrimary,
                    }}
                  >
                    {nodeLabel}
                  </div>
                </div>
                {nIdx < effectiveNodes.length - 1 && (
                  <svg width={30} height={18} viewBox="0 0 36 18" style={{ flexShrink: 0 }}>
                    <line
                      x1={34}
                      y1={9}
                      x2={4}
                      y2={9}
                      stroke={palette.accent}
                      strokeWidth={2.5}
                      strokeDasharray="6 6"
                      strokeDashoffset={frame * 1.8}
                    />
                    <polyline
                      points="10,4 4,9 10,14"
                      fill="none"
                      stroke={palette.accent}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {subline && (
          <p
            style={{
              margin: '12px 0 0',
              fontFamily: '"Vazirmatn", sans-serif',
              fontSize: compact ? 20 : 22,
              color: palette.textSecondary,
              lineHeight: 1.5,
            }}
          >
            {subline}
          </p>
        )}
      </div>
    );
  }
);

const CardHeader: React.FC<{
  kicker: string;
  headline: string;
  iconId: NonNullable<SmartVideoScene['svgIconId']>;
  palette: PaletteTokens;
  progress: number;
  compact: boolean;
}> = ({ kicker, headline, iconId, palette, progress, compact }) => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
    <div style={{ flex: 1, minWidth: 0 }}>
      {kicker && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              width: 24,
              height: 3,
              borderRadius: 3,
              backgroundColor: palette.accent,
              display: 'inline-block',
            }}
          />
          <span
            style={{
              fontFamily: '"Vazirmatn", sans-serif',
              fontSize: compact ? 20 : 22,
              fontWeight: 700,
              color: palette.accent,
            }}
          >
            {kicker}
          </span>
        </div>
      )}
      {headline && (
        <h3
          style={{
            margin: '6px 0 0',
            fontFamily: '"Vazirmatn", sans-serif',
            fontSize: compact ? 29 : 34,
            fontWeight: 800,
            color: palette.textPrimary,
            lineHeight: 1.35,
          }}
        >
          {headline}
        </h3>
      )}
    </div>

    <div
      style={{
        width: compact ? 58 : 68,
        height: compact ? 58 : 68,
        borderRadius: 18,
        background: `${palette.accent}1A`,
        border: `1.5px solid ${palette.accent}55`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <SemanticSvgIcon
        iconId={iconId}
        size={compact ? 32 : 38}
        accentColor={palette.accent}
        secondaryColor={palette.accentSecondary}
        iconStyle="duotone_luxury"
        progress={progress}
      />
    </div>
  </div>
);
