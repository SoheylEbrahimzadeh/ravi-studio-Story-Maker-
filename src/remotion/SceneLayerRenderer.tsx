import React from 'react';
import { Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type {
  AnimatedBeat,
  AnimationAdvancedSettings,
  CameraMovementType,
  SceneTransitionType,
  VisualEffectType,
} from '../types/studio.ts';
import {
  COLOR_PALETTES,
  getMotionIntensityMultiplier,
  getSpeedMultiplier,
  inferSemanticElementsForText,
  mapLegacyStyle,
  normalizePersianText,
  selectSceneCameraAndEffects,
} from '../utils/motionPresets.ts';
import { PersianTypographyLayer } from './PersianTypographyLayer.tsx';
import { AnimatedEmojiBadge } from './SemanticVisualAssets.tsx';
import { VisualStoryStage } from './VisualStoryStage.tsx';

interface SceneLayerRendererProps {
  beat: AnimatedBeat;
  beatIndex: number;
  totalBeats: number;
  settings: AnimationAdvancedSettings;
  previousCamera?: CameraMovementType;
  previousTransition?: SceneTransitionType;
}

const BACKDROP_IMAGES = [
  'src/assets/images/luxury_tech_server_1796415166620.jpg',
  'src/assets/images/luxury_ai_abstract_1796415166386.jpg',
  'src/assets/images/luxury_architect_studio_1796415166590.jpg',
  'src/assets/images/luxury_retail_pos_1796415166323.jpg',
  'src/assets/images/luxury_editorial_light_1796415166530.jpg',
];

function computeCameraTransform(
  camera: CameraMovementType,
  progress: number,
  motionScale: number,
  depthParallax: number
): {
  scale: number;
  tx: number;
  ty: number;
  rotateZ: number;
  rotateX: number;
  rotateY: number;
  blurPx: number;
} {
  const eased = Easing.inOut(Easing.cubic)(Math.max(0, Math.min(1, progress)));
  const amp = motionScale * (0.55 + (depthParallax / 100) * 0.75);

  switch (camera) {
    case 'smooth_zoom_in':
    case 'dolly_in':
      return { scale: 1 + 0.08 * eased * amp, tx: 0, ty: 0, rotateZ: 0, rotateX: 0, rotateY: 0, blurPx: 0 };
    case 'dynamic_push_in':
      return { scale: 1 + 0.14 * eased * amp, tx: 0, ty: -18 * eased * amp, rotateZ: 0, rotateX: 0, rotateY: 0, blurPx: 0 };
    case 'smooth_zoom_out':
    case 'dolly_out':
    case 'pull_back_reveal':
      return { scale: 1.11 - 0.11 * eased * Math.min(1.2, amp), tx: 0, ty: 14 * (1 - eased) * amp, rotateZ: 0, rotateX: 0, rotateY: 0, blurPx: 0 };
    case 'pan_left':
      return { scale: 1.06, tx: interpolate(eased, [0, 1], [34 * amp, -34 * amp]), ty: 0, rotateZ: 0, rotateX: 0, rotateY: 0, blurPx: 0 };
    case 'pan_right':
      return { scale: 1.06, tx: interpolate(eased, [0, 1], [-34 * amp, 34 * amp]), ty: 0, rotateZ: 0, rotateX: 0, rotateY: 0, blurPx: 0 };
    case 'tilt_up':
      return { scale: 1.06, tx: 0, ty: interpolate(eased, [0, 1], [36 * amp, -36 * amp]), rotateZ: 0, rotateX: 0, rotateY: 0, blurPx: 0 };
    case 'tilt_down':
      return { scale: 1.06, tx: 0, ty: interpolate(eased, [0, 1], [-36 * amp, 36 * amp]), rotateZ: 0, rotateX: 0, rotateY: 0, blurPx: 0 };
    case 'subtle_3d_rotation':
      return {
        scale: 1.04 + 0.04 * eased,
        tx: 0,
        ty: 0,
        rotateZ: interpolate(eased, [0, 1], [-1.4 * amp, 1.4 * amp]),
        rotateX: interpolate(eased, [0, 1], [2.2 * amp, -1.8 * amp]),
        rotateY: interpolate(eased, [0, 1], [-2.5 * amp, 2.5 * amp]),
        blurPx: 0,
      };
    case 'perspective_shift':
      return {
        scale: 1.05,
        tx: interpolate(eased, [0, 1], [-18 * amp, 18 * amp]),
        ty: 0,
        rotateZ: 0,
        rotateX: 1.8 * amp,
        rotateY: interpolate(eased, [0, 1], [-4 * amp, 4 * amp]),
        blurPx: 0,
      };
    case 'focus_pull':
      return {
        scale: 1.03 + 0.05 * eased,
        tx: 0,
        ty: 0,
        rotateZ: 0,
        rotateX: 0,
        rotateY: 0,
        blurPx: progress < 0.22 ? interpolate(progress, [0, 0.22], [9 * amp, 0]) : 0,
      };
    case 'tracking_motion':
      return {
        scale: 1.07,
        tx: interpolate(eased, [0, 1], [42 * amp, -42 * amp]),
        ty: Math.sin(eased * Math.PI) * -18 * amp,
        rotateZ: 0,
        rotateX: 0,
        rotateY: 0,
        blurPx: 0,
      };
    case 'dynamic_reframing':
      return {
        scale: 1.02 + Math.sin(eased * Math.PI) * 0.07 * amp,
        tx: Math.cos(eased * Math.PI) * 24 * amp,
        ty: Math.sin(eased * Math.PI * 0.5) * -22 * amp,
        rotateZ: Math.sin(eased * Math.PI) * 1.1 * amp,
        rotateX: 0,
        rotateY: 0,
        blurPx: 0,
      };
    case 'parallax_depth':
    default:
      return {
        scale: 1.03 + 0.05 * eased * amp,
        tx: Math.sin(eased * Math.PI) * 20 * amp,
        ty: -16 * eased * amp,
        rotateZ: 0,
        rotateX: 0,
        rotateY: 0,
        blurPx: 0,
      };
  }
}

export const SceneLayerRenderer: React.FC<SceneLayerRendererProps> = ({
  beat,
  beatIndex,
  totalBeats,
  settings,
  previousCamera,
  previousTransition,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const styleId = mapLegacyStyle(beat.styleOverride ?? settings.animationStyle);
  const palette = COLOR_PALETTES[settings.colorPalette] ?? COLOR_PALETTES.champagne_midnight;
  const motionScale = getMotionIntensityMultiplier(settings.motionIntensity);
  const speedScale = getSpeedMultiplier(settings.animationSpeed);
  const objectMoveScale = Math.max(0.15, (settings.objectMovementIntensity ?? 75) / 75);
  const parallaxFactor = (settings.depthParallax ?? 70) / 100;

  const { camera, transition, effects } = selectSceneCameraAndEffects(
    beat,
    beatIndex,
    totalBeats,
    settings,
    previousCamera,
    previousTransition
  );

  const hasEffect = (fx: VisualEffectType) => effects.includes(fx);
  const sceneProgress = frame / Math.max(1, durationInFrames);

  // Entry & Exit Transition curves
  const enterFrames = Math.max(10, Math.round(0.45 * fps / speedScale));
  const enterProgress = interpolate(frame, [0, enterFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  const exitFrames = Math.max(8, Math.round(0.35 * fps / speedScale));
  const exitProgress = interpolate(
    frame,
    [Math.max(0, durationInFrames - exitFrames), durationInFrames],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic) }
  );

  // Transition styling
  let transitionClipPath: string | undefined;
  let transitionTransform = '';
  let transitionOpacity = beatIndex === 0 ? 1 : enterProgress;

  if (beatIndex > 0) {
    if (transition === 'mask_reveal') {
      const pct = Math.round(enterProgress * 100);
      transitionClipPath = `inset(${Math.max(0, 50 - pct / 2)}% 0% ${Math.max(0, 50 - pct / 2)}% 0% round 24px)`;
      transitionOpacity = Math.min(1, enterProgress * 1.4);
    } else if (transition === 'split_curtain') {
      const pct = Math.round((1 - enterProgress) * 50);
      transitionClipPath = `inset(0% ${pct}% 0% ${pct}%)`;
      transitionOpacity = 1;
    } else if (transition === 'zoom_through') {
      const sc = interpolate(enterProgress, [0, 1], [1.22, 1]);
      transitionTransform = `scale(${sc})`;
    } else if (transition === 'parallax_slide') {
      const tx = interpolate(enterProgress, [0, 1], [140, 0]);
      transitionTransform = `translate3d(${tx}px, 0, 0)`;
    } else if (transition === 'liquid_morph') {
      const rad = interpolate(enterProgress, [0, 1], [48, 0]);
      transitionClipPath = `inset(${rad * 0.4}% ${rad * 0.25}% round ${rad * 6}px)`;
      transitionOpacity = Math.min(1, enterProgress * 1.5);
    } else if (transition === 'glitch_cut' && frame < 7) {
      const jitterX = ((frame % 2 === 0 ? 1 : -1) * 18 * motionScale);
      transitionTransform = `translate3d(${jitterX}px, 0, 0) skewX(${(frame % 3 - 1) * 2}deg)`;
    }
  }
  transitionOpacity *= exitProgress;

  // Camera rig motion
  const cam = computeCameraTransform(camera, sceneProgress, motionScale, settings.depthParallax);

  // Directional velocity blur during fast entrance transitions & high-velocity camera pans
  const isFastTransition =
    beatIndex > 0 &&
    (transition === 'parallax_slide' || transition === 'zoom_through') &&
    enterProgress < 0.72;
  const directionalBlurPx = isFastTransition
    ? interpolate(enterProgress, [0, 0.72], [7 * motionScale, 0])
    : hasEffect('motion_blur') && sceneProgress < 0.14
    ? interpolate(sceneProgress, [0, 0.14], [4.5 * motionScale, 0])
    : 0;
  const effectiveBlurPx = Math.max(cam.blurPx, directionalBlurPx);

  // Light sweep position across scene
  const sweepPos = interpolate(frame, [0, durationInFrames], [-40, 140]);

  // Emojis filtered by emojiUsage setting (keep precision schematic stages distraction-free)
  const isSchematicStage = Boolean(beat.stageVariant && beat.stageVariant.startsWith('overselling_'));
  const rawEmojis =
    beat.emojis && beat.emojis.length > 0
      ? beat.emojis
      : inferSemanticElementsForText(`${beat.headline} ${beat.subline} ${beat.kicker}`, 2);

  const visibleEmojis =
    isSchematicStage || settings.emojiUsage === 'off'
      ? []
      : settings.emojiUsage === 'minimal'
      ? rawEmojis.slice(0, 1)
      : settings.emojiUsage === 'normal'
      ? rawEmojis.slice(0, 2)
      : rawEmojis.slice(0, 4);

  const showEmojis = !isSchematicStage && settings.emojiUsage !== 'off';
  const particleCount =
    settings.visualDensity === 'minimal' ? 4 : settings.visualDensity === 'balanced' ? 9 : 16;

  // Vertical layout arrangement from textPosition & visualPosition
  const textPos = settings.textPosition;
  const stagePos = beat.visualPosition ?? 'middle';
  const showStageFirst = textPos === 'bottom' || (textPos === 'split' && stagePos === 'top');

  const backdropRelPath = BACKDROP_IMAGES[beatIndex % BACKDROP_IMAGES.length];
  let backdropSrc = '';
  try {
    backdropSrc = staticFile(backdropRelPath);
  } catch {
    backdropSrc = `/${backdropRelPath}`;
  }

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        backgroundColor: palette.bgPrimary,
        opacity: transitionOpacity,
        clipPath: transitionClipPath,
        transform: transitionTransform || undefined,
      }}
    >
      {/* LAYER 1: Background + Gradient Flow + Optional Photo Depth */}
      <div
        style={{
          position: 'absolute',
          inset: -60,
          transform: `translate3d(${cam.tx * 0.35 * parallaxFactor}px, ${cam.ty * 0.35 * parallaxFactor}px, 0) scale(${1 + (cam.scale - 1) * 0.45})`,
          background:
            settings.backgroundStyle === 'gradient_mesh'
              ? `radial-gradient(circle at ${30 + Math.sin(sceneProgress * 4) * 20}% ${28 + Math.cos(sceneProgress * 3) * 18}%, ${palette.accent}28, transparent 58%), radial-gradient(circle at 75% 75%, ${palette.accentSecondary}30, ${palette.bgPrimary} 72%)`
              : `linear-gradient(165deg, ${palette.bgPrimary} 0%, ${palette.bgSecondary} 55%, ${palette.bgPrimary} 100%)`,
          filter: hasEffect('depth_of_field') ? 'blur(2px)' : undefined,
        }}
      >
        {(settings.backgroundStyle === 'photographic_depth' ||
          settings.backgroundStyle === 'midnight_luxury') && (
          <Img
            src={backdropSrc}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              opacity: settings.backgroundStyle === 'photographic_depth' ? 0.34 : 0.2,
              filter: hasEffect('depth_of_field') ? 'blur(5px)' : 'blur(1.5px)',
            }}
          />
        )}

        {/* Scrim for WCAG AA Persian contrast */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: palette.isLight
              ? 'linear-gradient(180deg, rgba(245,241,234,0.72) 0%, rgba(245,241,234,0.88) 100%)'
              : 'linear-gradient(180deg, rgba(7,11,20,0.76) 0%, rgba(7,11,20,0.62) 48%, rgba(7,11,20,0.88) 100%)',
          }}
        />
      </div>

      {/* LAYER 2: Architectural Grid / Cyber Matrix / Geometric Ornaments */}
      {(settings.backgroundStyle === 'architectural_grid' ||
        settings.backgroundStyle === 'cyber_matrix' ||
        hasEffect('animated_grid_network')) && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            opacity: palette.isLight ? 0.14 : 0.18,
            backgroundImage: `linear-gradient(${palette.accent}33 1px, transparent 1px), linear-gradient(90deg, ${palette.accent}33 1px, transparent 1px)`,
            backgroundSize: '108px 108px',
            backgroundPosition: `${frame * 0.6 * speedScale}px ${frame * 0.4 * speedScale}px`,
            transform: `translate3d(${cam.tx * 0.55}px, ${cam.ty * 0.55}px, 0)`,
          }}
        />
      )}

      {/* Drifting Atmospheric Particles */}
      {hasEffect('particle_motion') || settings.visualDensity !== 'minimal' ? (
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          {Array.from({ length: particleCount }).map((_, idx) => {
            const px = ((idx * 173 + frame * (0.8 + (idx % 3) * 0.4) * speedScale) % 1080);
            const py = ((idx * 293 + Math.sin(frame / 28 + idx) * 65 * motionScale) % 1920);
            const size = 4 + (idx % 4) * 3;
            return (
              <div
                key={idx}
                style={{
                  position: 'absolute',
                  left: px,
                  top: py < 0 ? py + 1920 : py,
                  width: size,
                  height: size,
                  borderRadius: '50%',
                  backgroundColor: idx % 2 === 0 ? palette.accent : palette.accentSecondary,
                  opacity: 0.22 + (idx % 3) * 0.12,
                  boxShadow: `0 0 ${size * 3}px ${palette.glow}`,
                }}
              />
            );
          })}
        </div>
      ) : null}

      {/* Soft Lens Flare & Light Sweep */}
      {(hasEffect('light_sweep') || hasEffect('soft_lens_flare')) && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background: `linear-gradient(115deg, transparent ${sweepPos - 18}%, ${palette.accent}18 ${sweepPos}%, transparent ${sweepPos + 18}%)`,
          }}
        />
      )}

      {/* Subtle Editorial Frame Borders */}
      <div
        style={{
          position: 'absolute',
          inset: 46,
          borderRadius: 24,
          border: `1px solid ${palette.surfaceBorder}`,
          opacity: 0.42,
          pointerEvents: 'none',
        }}
      />

      {/* LAYER 3: Camera Rig Container (Perspective 2.5D + Motion Blur) */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          perspective: 1400,
          filter: effectiveBlurPx > 0.1 ? `blur(${effectiveBlurPx.toFixed(1)}px)` : undefined,
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            padding: '155px 76px 175px 76px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent:
              textPos === 'center'
                ? 'center'
                : textPos === 'top'
                ? 'flex-start'
                : textPos === 'bottom'
                ? 'flex-end'
                : 'space-between',
            gap: 44,
            transform: `translate3d(${cam.tx}px, ${cam.ty}px, 0) scale(${cam.scale}) rotateZ(${cam.rotateZ}deg) rotateX(${cam.rotateX}deg) rotateY(${cam.rotateY}deg)`,
          }}
        >
          {/* Independent Emoji Choreographed Layer */}
          {visibleEmojis.map((emo, idx) => (
            <AnimatedEmojiBadge
              key={emo.id ? `${emo.id}-${idx}` : `emo-${beat.id || beatIndex}-${idx}-${emo.emoji}`}
              element={emo}
              index={idx}
              accentColor={palette.accent}
              secondaryColor={palette.accentSecondary}
              surfaceColor={palette.surface}
              surfaceBorder={palette.surfaceBorder}
              iconStyle={settings.iconStyle}
              emojiUsage={settings.emojiUsage}
              motionScale={motionScale}
              objectMoveScale={objectMoveScale}
              speedScale={speedScale}
            />
          ))}

          {/* Visual Stage & Typography Order based on textPosition / visualPosition */}
          {showStageFirst ? (
            <>
              <div
                style={{
                  transform: `translate3d(${cam.tx * 0.22 * parallaxFactor}px, ${cam.ty * 0.22 * parallaxFactor}px, 0)`,
                }}
              >
                <VisualStoryStage
                  beat={beat}
                  styleId={styleId}
                  palette={palette}
                  iconStyle={settings.iconStyle}
                  visualDensity={settings.visualDensity}
                  motionScale={motionScale}
                  objectMoveScale={objectMoveScale}
                  speedScale={speedScale}
                  showEmojis={showEmojis}
                />
              </div>
              <PersianTypographyLayer
                kicker={beat.kicker}
                headline={beat.headline}
                subline={beat.subline}
                highlightKeywords={beat.highlightKeywords}
                accentColor={palette.accent}
                textPrimary={palette.textPrimary}
                textSecondary={palette.textSecondary}
                headlineSize={settings.headlineSize}
                supportingTextSize={settings.supportingTextSize}
                textAnimationStyle={settings.textAnimationStyle}
                textEntranceSpeed={settings.textEntranceSpeed}
                textAlignment={settings.textAlignment}
                motionScale={motionScale}
                hasTextBackdrop={settings.backgroundStyle === 'photographic_depth'}
                backdropColor={palette.surface}
              />
            </>
          ) : (
            <>
              <PersianTypographyLayer
                kicker={beat.kicker}
                headline={beat.headline}
                subline={beat.subline}
                highlightKeywords={beat.highlightKeywords}
                accentColor={palette.accent}
                textPrimary={palette.textPrimary}
                textSecondary={palette.textSecondary}
                headlineSize={settings.headlineSize}
                supportingTextSize={settings.supportingTextSize}
                textAnimationStyle={settings.textAnimationStyle}
                textEntranceSpeed={settings.textEntranceSpeed}
                textAlignment={settings.textAlignment}
                motionScale={motionScale}
                hasTextBackdrop={settings.backgroundStyle === 'photographic_depth'}
                backdropColor={palette.surface}
              />

              {textPos !== 'center' && (
                <div
                  style={{
                    transform: `translate3d(${cam.tx * 0.25 * parallaxFactor}px, ${cam.ty * 0.25 * parallaxFactor}px, 0)`,
                  }}
                >
                  <VisualStoryStage
                    beat={beat}
                    styleId={styleId}
                    palette={palette}
                    iconStyle={settings.iconStyle}
                    visualDensity={settings.visualDensity}
                    motionScale={motionScale}
                    objectMoveScale={objectMoveScale}
                    speedScale={speedScale}
                    showEmojis={showEmojis}
                  />
                </div>
              )}
            </>
          )}

          {/* Accent Highlight Callout Strip */}
          {beat.accentMetricLabel && beat.accentMetricLabel.trim().length > 0 && (
            <div
              lang="fa"
              dir="rtl"
              style={{
                alignSelf: settings.textAlignment === 'center' ? 'center' : 'flex-start',
                padding: '18px 30px',
                borderRadius: 18,
                background: palette.surface,
                border: `1.5px solid ${palette.accent}`,
                boxShadow: `0 12px 32px ${palette.glow}`,
                opacity: spring({
                  frame: Math.max(0, frame - Math.round(fps * 0.55)),
                  fps,
                  config: { damping: 15, stiffness: 120 },
                }),
                transform: `translateY(${interpolate(
                  spring({
                    frame: Math.max(0, frame - Math.round(fps * 0.55)),
                    fps,
                    config: { damping: 15, stiffness: 120 },
                  }),
                  [0, 1],
                  [20, 0]
                )}px)`,
              }}
            >
              <span
                style={{
                  fontFamily: '"Vazirmatn", "Noto Sans Arabic", sans-serif',
                  fontSize: 27,
                  fontWeight: 700,
                  color: palette.accent,
                  letterSpacing: 0,
                  unicodeBidi: 'plaintext',
                }}
              >
                {normalizePersianText(beat.accentMetricLabel)}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* LAYER 4: Foreground Depth Parallax Bokéh / Specular Corner Planes */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          transform: `translate3d(${cam.tx * 1.45 * parallaxFactor}px, ${cam.ty * 1.45 * parallaxFactor}px, 0)`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: 220,
            right: -65,
            width: 190,
            height: 190,
            borderRadius: '50%',
            background: `radial-gradient(circle, ${palette.accent}22, transparent 70%)`,
            filter: 'blur(14px)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: 240,
            left: -75,
            width: 220,
            height: 220,
            borderRadius: '50%',
            background: `radial-gradient(circle, ${palette.accentSecondary}20, transparent 72%)`,
            filter: 'blur(16px)',
          }}
        />
      </div>
    </div>
  );
};
