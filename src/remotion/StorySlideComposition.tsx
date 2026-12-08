import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Img, continueRender, delayRender, staticFile } from 'remotion';
import type { StoryImageSlide, StoryLayoutVariant } from '../types/studio.ts';
import {
  normalizeAndRepairPersianText,
  validatePersianTypography,
} from '../utils/persianTypography.ts';

export interface StorySlideCompositionProps {
  slide: StoryImageSlide;
}

const BACKDROP_ASSET_PATHS: Record<StoryLayoutVariant, string> = {
  editorial_monolith: 'src/assets/images/luxury_tech_server_1796415166620.jpg',
  split_blueprint: 'src/assets/images/luxury_ai_abstract_1796415166386.jpg',
  spotlight_insight: 'src/assets/images/luxury_architect_studio_1796415166590.jpg',
  case_study_frame: 'src/assets/images/luxury_retail_pos_1796415166323.jpg',
  executive_cta: 'src/assets/images/luxury_editorial_light_1796415166530.jpg',
};

function resolveBackdropSrc(slide: StoryImageSlide): string {
  const custom = slide.customBackdropUrl?.trim();
  if (custom) {
    if (/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(custom)) {
      return custom;
    }
    if (custom.startsWith('/src/assets/images/')) {
      const rel = custom.slice(1);
      try {
        return staticFile(rel);
      } catch {
        return custom;
      }
    }
  }
  const rel = BACKDROP_ASSET_PATHS[slide.layoutVariant] ?? BACKDROP_ASSET_PATHS.editorial_monolith;
  try {
    return staticFile(rel);
  } catch {
    return `/${rel}`;
  }
}

const RTL_TEXT_STYLE: React.CSSProperties = {
  fontFamily: '"Vazirmatn", "Noto Sans Arabic", sans-serif',
  direction: 'rtl',
  unicodeBidi: 'normal',
  letterSpacing: '0px',
  wordBreak: 'normal',
  overflowWrap: 'break-word',
  fontFeatureSettings: '"kern" 1, "liga" 1, "calt" 1',
};

export const StorySlideComposition: React.FC<StorySlideCompositionProps> = ({ slide }) => {
  const [fontHandle] = useState(() => delayRender('Loading Vazirmatn Persian font weights'));

  useEffect(() => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        continueRender(fontHandle);
      }
    };

    const loadFonts = async () => {
      try {
        if (typeof document !== 'undefined' && document.fonts) {
          await Promise.all([
            document.fonts.load('400 38px "Vazirmatn"'),
            document.fonts.load('500 32px "Vazirmatn"'),
            document.fonts.load('600 30px "Vazirmatn"'),
            document.fonts.load('700 62px "Vazirmatn"'),
            document.fonts.load('800 64px "Vazirmatn"'),
          ]);
          await document.fonts.ready;
        }
      } catch {
        // Proceed with local bundled font fallback
      } finally {
        finish();
      }
    };

    void loadFonts();
    const safetyTimer = setTimeout(finish, 2500);
    return () => clearTimeout(safetyTimer);
  }, [fontHandle]);

  const variant: StoryLayoutVariant = slide.layoutVariant ?? 'editorial_monolith';
  const backdropSrc = resolveBackdropSrc(slide);

  // Separate Copy Validation Layer: strictly preserve ZWNJ (U+200C) and repair broken prefixes
  const cleanKicker = normalizeAndRepairPersianText(slide.kicker || 'تحلیل تخصصی');
  const cleanHeadline = validatePersianTypography(slide.headline || '').repairedText;
  const cleanBody = validatePersianTypography(slide.body || '').repairedText;
  const cleanHighlight = normalizeAndRepairPersianText(slide.highlightNote || '');
  const cleanCta = normalizeAndRepairPersianText(slide.cta || '');
  const cleanCredibility = normalizeAndRepairPersianText(slide.credibilityLabel || 'تحلیل فنی');
  const cleanNodes = (Array.isArray(slide.diagramNodes) ? slide.diagramNodes : [])
    .map((n) => normalizeAndRepairPersianText(n))
    .filter(Boolean)
    .slice(0, 3);

  const showDiagram =
    cleanNodes.length > 0 &&
    (variant === 'split_blueprint' ||
      variant === 'case_study_frame' ||
      variant === 'spotlight_insight');

  // Dynamic sizing guard to prevent overflow/clipping on long headlines or body paragraphs
  const headlinePx =
    cleanHeadline.length > 72 ? 50 : cleanHeadline.length > 52 ? 56 : 62;
  const bodyPx = cleanBody.length > 180 ? 34 : cleanBody.length > 130 ? 36 : 38;

  const isCaseStudy = variant === 'case_study_frame';
  const isExecutiveCta = variant === 'executive_cta';
  const isBlueprint = variant === 'split_blueprint';
  const padX = isCaseStudy ? 118 : 104;

  return (
    <AbsoluteFill
      lang="fa"
      dir="rtl"
      data-persian-story-slide="true"
      style={{
        ...RTL_TEXT_STYLE,
        backgroundColor: '#070B14',
        color: '#F4EFE6',
        overflow: 'hidden',
      }}
    >
      {/* STAGE 1: Text-Free Visual Backdrop */}
      <Img
        src={backdropSrc}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: 0.44,
        }}
      />

      {/* Measured Midnight Editorial Scrim */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(180deg, rgba(7,11,20,0.82) 0%, rgba(9,14,26,0.72) 46%, rgba(7,11,20,0.92) 100%)',
        }}
      />

      {/* Architectural Grid Layer (Blueprint / Tech Variants) */}
      {(isBlueprint || variant === 'spotlight_insight') && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            opacity: isBlueprint ? 0.14 : 0.08,
            backgroundImage:
              'linear-gradient(rgba(201,169,110,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(201,169,110,0.22) 1px, transparent 1px)',
            backgroundSize: '108px 108px',
          }}
        />
      )}

      {/* Subtle Champagne & Midnight Geometric Vector Ornament (Separate from Text Layer) */}
      <svg
        width={1080}
        height={1920}
        viewBox="0 0 1080 1920"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      >
        <defs>
          <radialGradient id="storyGlowTop" cx="80%" cy="18%" r="48%">
            <stop offset="0%" stopColor="rgba(201, 169, 110, 0.16)" />
            <stop offset="100%" stopColor="rgba(7, 11, 20, 0)" />
          </radialGradient>
          <radialGradient id="storyGlowBottom" cx="20%" cy="82%" r="46%">
            <stop offset="0%" stopColor="rgba(59, 116, 126, 0.14)" />
            <stop offset="100%" stopColor="rgba(7, 11, 20, 0)" />
          </radialGradient>
        </defs>
        <rect x={0} y={0} width={1080} height={1920} fill="url(#storyGlowTop)" />
        <rect x={0} y={0} width={1080} height={1920} fill="url(#storyGlowBottom)" />

        {/* Luxury Hairline Border & Corner Brackets */}
        <rect
          x={56}
          y={56}
          width={968}
          height={1808}
          rx={isCaseStudy ? 24 : 6}
          fill={isCaseStudy ? 'rgba(10, 16, 30, 0.42)' : 'none'}
          stroke="rgba(201, 169, 110, 0.22)"
          strokeWidth={1.5}
        />
        {/* Top-left bracket */}
        <path d="M 56 94 L 56 56 L 94 56" fill="none" stroke="#C9A96E" strokeWidth={3} strokeOpacity={0.55} />
        {/* Top-right bracket */}
        <path d="M 986 56 L 1024 56 L 1024 94" fill="none" stroke="#C9A96E" strokeWidth={3} strokeOpacity={0.55} />
        {/* Bottom-left bracket */}
        <path d="M 56 1826 L 56 1864 L 94 1864" fill="none" stroke="#C9A96E" strokeWidth={3} strokeOpacity={0.55} />
        {/* Bottom-right bracket */}
        <path d="M 986 1864 L 1024 1864 L 1024 1826" fill="none" stroke="#C9A96E" strokeWidth={3} strokeOpacity={0.55} />
      </svg>

      {/* STAGE 2 & 3: HTML/CSS Browser Typography Layer (True RTL HarfBuzz + Vazirmatn) */}
      <div
        lang="fa"
        dir="rtl"
        style={{
          ...RTL_TEXT_STYLE,
          position: 'relative',
          zIndex: 10,
          width: '100%',
          height: '100%',
          padding: `168px ${padX}px 180px ${padX}px`,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          boxSizing: 'border-box',
        }}
      >
        {/* Top Content Stack */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 28,
          }}
        >
          {/* Kicker (No 1-5 slide numbering as requested) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <span
              lang="fa"
              dir="rtl"
              data-persian-field="kicker"
              style={{
                ...RTL_TEXT_STYLE,
                color: '#C9A96E',
                fontSize: 30,
                fontWeight: 600,
                lineHeight: 1.4,
              }}
            >
              {cleanKicker}
            </span>
            <div
              style={{
                width: 156,
                height: 2.5,
                background: 'linear-gradient(90deg, transparent, #C9A96E)',
              }}
            />
          </div>

          {/* Main Headline */}
          <h1
            lang="fa"
            dir="rtl"
            data-persian-field="headline"
            style={{
              ...RTL_TEXT_STYLE,
              margin: '14px 0 0 0',
              color: '#F4EFE6',
              fontSize: headlinePx,
              fontWeight: 800,
              lineHeight: 1.45,
              textAlign: 'right',
              textShadow: '0 8px 28px rgba(0, 0, 0, 0.35)',
            }}
          >
            {cleanHeadline}
          </h1>

          {/* Supporting Body Copy */}
          <p
            lang="fa"
            dir="rtl"
            data-persian-field="body"
            style={{
              ...RTL_TEXT_STYLE,
              margin: '6px 0 0 0',
              color: '#E4DDD0',
              fontSize: bodyPx,
              fontWeight: 400,
              lineHeight: 1.75,
              textAlign: 'right',
            }}
          >
            {cleanBody}
          </p>
        </div>

        {/* Middle Architecture / Diagram Nodes Block */}
        {showDiagram && (
          <div
            lang="fa"
            dir="rtl"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 14,
              margin: '12px 0',
            }}
          >
            {cleanNodes.map((nodeLabel, idx) => (
              <React.Fragment key={`${idx}-${nodeLabel}`}>
                <div
                  style={{
                    flex: 1,
                    minHeight: 124,
                    padding: '18px 20px',
                    borderRadius: 16,
                    background:
                      idx === 1
                        ? 'rgba(22, 39, 56, 0.92)'
                        : 'rgba(13, 20, 36, 0.88)',
                    border:
                      idx === 1
                        ? '2px solid rgba(201, 169, 110, 0.8)'
                        : '1.5px solid rgba(201, 169, 110, 0.34)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    boxShadow: '0 16px 36px rgba(0, 0, 0, 0.28)',
                  }}
                >
                  <span
                    lang="fa"
                    dir="rtl"
                    data-persian-field="diagramNode"
                    style={{
                      ...RTL_TEXT_STYLE,
                      color: '#F4EFE6',
                      fontSize: cleanNodes.length === 1 ? 30 : 25,
                      fontWeight: 600,
                      lineHeight: 1.45,
                      textAlign: 'center',
                    }}
                  >
                    {nodeLabel}
                  </span>
                </div>
                {idx < cleanNodes.length - 1 && (
                  <svg width={32} height={24} viewBox="0 0 32 24" style={{ flexShrink: 0 }}>
                    <line x1={30} y1={12} x2={4} y2={12} stroke="#C9A96E" strokeWidth={2.2} />
                    <polyline
                      points="11,6 4,12 11,18"
                      fill="none"
                      stroke="#C9A96E"
                      strokeWidth={2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </React.Fragment>
            ))}
          </div>
        )}

        {/* Bottom Highlight Card + CTA Strip */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          {cleanHighlight && (
            <div
              style={{
                padding: '26px 32px',
                borderRadius: 18,
                background: 'rgba(13, 20, 36, 0.9)',
                border: '1.5px solid rgba(201, 169, 110, 0.38)',
                boxShadow: '0 18px 40px rgba(0, 0, 0, 0.3)',
              }}
            >
              <p
                lang="fa"
                dir="rtl"
                data-persian-field="highlightNote"
                style={{
                  ...RTL_TEXT_STYLE,
                  margin: 0,
                  color: '#C9A96E',
                  fontSize: 31,
                  fontWeight: 500,
                  lineHeight: 1.65,
                  textAlign: 'right',
                }}
              >
                {cleanHighlight}
              </p>
            </div>
          )}

          {cleanCta && cleanCta.length > 2 && (
            <div
              style={{
                padding: '24px 36px',
                borderRadius: 16,
                background: isExecutiveCta
                  ? 'rgba(201, 169, 110, 0.18)'
                  : 'rgba(59, 116, 126, 0.22)',
                border: `2px solid ${isExecutiveCta ? '#C9A96E' : '#3B747E'}`,
                textAlign: 'center',
              }}
            >
              <span
                lang="fa"
                dir="rtl"
                data-persian-field="cta"
                style={{
                  ...RTL_TEXT_STYLE,
                  color: '#F4EFE6',
                  fontSize: 29,
                  fontWeight: 600,
                  lineHeight: 1.5,
                  textAlign: 'center',
                }}
              >
                {cleanCta}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Personal Brand Editorial Footer */}
      <div
        lang="fa"
        dir="rtl"
        style={{
          ...RTL_TEXT_STYLE,
          position: 'absolute',
          left: 96,
          right: 96,
          bottom: 86,
          borderTop: '1.5px solid rgba(201, 169, 110, 0.22)',
          paddingTop: 24,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 12,
        }}
      >
        <span
          data-persian-field="footer"
          style={{
            ...RTL_TEXT_STYLE,
            color: '#A3B0C2',
            fontSize: 24,
            fontWeight: 500,
          }}
        >
          {normalizeAndRepairPersianText(
            `مشاور تحول دیجیتال و هوش مصنوعی  ·  ${cleanCredibility}`
          )}
        </span>
      </div>
    </AbsoluteFill>
  );
};
