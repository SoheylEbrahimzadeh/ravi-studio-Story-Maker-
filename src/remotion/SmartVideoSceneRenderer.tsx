import React, { useEffect, useState } from 'react';
import {
  Easing,
  OffthreadVideo,
  interpolate,
  spring,
  useCurrentFrame,
  useRemotionEnvironment,
  useVideoConfig,
} from 'remotion';
import type {
  AnimatedBeat,
  AnimationAdvancedSettings,
  SmartVideoProject,
  SmartVideoScene,
} from '../types/studio.ts';
import {
  COLOR_PALETTES,
  DEFAULT_ANIMATION_SETTINGS,
  normalizePersianText,
} from '../utils/motionPresets.ts';
import { ConceptInfographicLibrary } from './ConceptInfographicLibrary.tsx';
import { PersianSubtitleLayer } from './PersianSubtitleLayer.tsx';
import { SceneLayerRenderer } from './SceneLayerRenderer.tsx';
import { AnimatedEmojiBadge, SemanticSvgIcon } from './SemanticVisualAssets.tsx';

interface SmartVideoSceneRendererProps {
  project: SmartVideoProject;
  scene: SmartVideoScene;
  sceneIndex: number;
  totalScenes: number;
  videoSrc: string;
}

export const SmartVideoSceneRenderer: React.FC<SmartVideoSceneRendererProps> = React.memo(
  ({ project, scene, sceneIndex, totalScenes, videoSrc }) => {
    const frame = useCurrentFrame();
    const { fps, durationInFrames } = useVideoConfig();
    const { isRendering } = useRemotionEnvironment();
    const [videoErrored, setVideoErrored] = useState(false);

    useEffect(() => {
      setVideoErrored(false);
    }, [videoSrc]);

    const palette =
      COLOR_PALETTES[project.colorPalette] ?? COLOR_PALETTES.champagne_midnight;
    const styleId = scene.styleOverride ?? project.style ?? 'luxury_kinetic_typography';

    const srcWidth = project.video?.width || 1080;
    const srcHeight = project.video?.height || 1920;
    const isLandscapeSource = srcWidth > srcHeight * 1.08;

    const speakerScale = Math.max(0.8, Math.min(1.35, scene.speakerScale ?? 1));
    const speakerPosX = Math.max(0, Math.min(100, scene.speakerPosX ?? 50));
    const speakerPosY = Math.max(0, Math.min(100, scene.speakerPosY ?? 22));
    const objectPos = `${speakerPosX}% ${speakerPosY}%`;

    const baseSettings: AnimationAdvancedSettings = {
      ...DEFAULT_ANIMATION_SETTINGS,
      animationStyle: styleId,
      colorPalette: project.colorPalette ?? 'champagne_midnight',
      textPosition: 'bottom',
      headlineSize: 'md',
      supportingTextSize: 'sm',
      emojiUsage: scene.emojis && scene.emojis.length > 0 ? 'normal' : 'minimal',
    };

    const beatEquivalent: AnimatedBeat = {
      id: scene.id,
      beatNumber: sceneIndex + 1,
      durationSec: Math.max(1, (scene.sourceEndSec - scene.sourceStartSec) / (scene.speed || 1)),
      kicker: scene.kicker,
      headline: scene.headline,
      subline: scene.subline,
      diagramNodes: scene.diagramNodes ?? [],
      accentMetricLabel: scene.accentMetricLabel,
      visualArchetype: scene.visualArchetype,
      styleOverride: styleId,
      cameraMovement: scene.cameraMovement ?? 'smooth_zoom_in',
      visualPosition: scene.graphicPosition,
      emojis: scene.emojis,
      svgIconId: scene.svgIconId,
      chartValues: scene.chartValues,
      soundEvent: scene.soundEvent,
    };

    const sourceFps = project.video?.fps || 30;
    const startFromFrame = Math.max(0, Math.round(scene.sourceStartSec * sourceFps));
    const endAtFrame = Math.max(
      startFromFrame + 4,
      Math.round(scene.sourceEndSec * sourceFps)
    );
    const playbackRate = Math.max(0.75, Math.min(1.5, scene.speed || 1));

    const enterProgress = interpolate(frame, [0, Math.min(10, durationInFrames)], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.out(Easing.cubic),
    });
    const cameraScale =
      interpolate(frame, [0, durationInFrames], [1.0, 1.03], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      }) * speakerScale;

    // Entry & optional exit window for overlay motion graphics
    const animOffsetFrames = Math.round(Math.max(0, scene.animationStartOffsetSec || 0) * fps);
    const animDurationFrames =
      typeof scene.animationDurationSec === 'number' && scene.animationDurationSec > 0
        ? Math.max(12, Math.round(scene.animationDurationSec * fps))
        : durationInFrames - animOffsetFrames;
    const animEndFrame = animOffsetFrames + animDurationFrames;

    const animSpring = spring({
      frame: Math.max(0, frame - animOffsetFrames),
      fps,
      config: { damping: 14, stiffness: 138, mass: 0.76 },
    });
    const animExitOpacity =
      frame >= animEndFrame - 6 && animEndFrame < durationInFrames
        ? interpolate(frame, [animEndFrame - 6, animEndFrame], [1, 0], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          })
        : 1;
    const graphicOpacity =
      frame < animOffsetFrames ? 0 : Math.min(1, animSpring) * animExitOpacity;

    const renderUserVideoLayer = (opts?: {
      clipStyle?: React.CSSProperties;
      fit?: 'cover' | 'contain';
      objectPosition?: string;
      zoom?: number;
    }) => {
      const fit = opts?.fit ?? 'cover';
      const pos = opts?.objectPosition ?? objectPos;
      const zoom = opts?.zoom ?? cameraScale;

      const thumbFallbackUrl =
        !isRendering && Boolean(videoSrc) && !videoErrored && project.video?.videoId
          ? `/api/smart-video/thumb/${encodeURIComponent(
              project.video.videoId
            )}?t=${scene.sourceStartSec.toFixed(2)}`
          : '';

      return (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            overflow: 'hidden',
            backgroundColor: '#070B14',
            ...opts?.clipStyle,
          }}
        >
          {thumbFallbackUrl && (
            <img
              src={thumbFallbackUrl}
              alt=""
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: fit,
                objectPosition: pos,
                transform: `scale(${zoom})`,
                transformOrigin: pos,
              }}
            />
          )}
          {videoSrc && !videoErrored ? (
            <OffthreadVideo
              src={videoSrc}
              startFrom={startFromFrame}
              endAt={endAtFrame}
              playbackRate={playbackRate}
              pauseWhenBuffering
              muted
              onError={() => {
                setVideoErrored(true);
              }}
              style={{
                position: 'relative',
                width: '100%',
                height: '100%',
                objectFit: fit,
                objectPosition: pos,
                transform: `scale(${zoom})`,
                transformOrigin: pos,
              }}
            />
          ) : !thumbFallbackUrl ? (
            <div
              style={{
                width: '100%',
                height: '100%',
                background: `linear-gradient(160deg, ${palette.bgPrimary}, ${palette.bgSecondary})`,
              }}
            />
          ) : null}
        </div>
      );
    };

    // 1. PIP CORNER: Smooth spring transition docking real speaker frame into selected corner + full custom infographic center stage
    if (scene.visualMode === 'pip_corner') {
      const morphSpring = spring({
        frame,
        fps,
        config: { damping: 16, stiffness: 118, mass: 0.85 },
      });

      const targetW = isLandscapeSource ? 380 : 284;
      const targetH = isLandscapeSource ? 220 : 386;
      const corner = scene.pipCorner ?? 'top_left';

      const targetLeft =
        corner === 'top_left' || corner === 'bottom_left' ? 48 : 1080 - targetW - 48;
      const targetTop =
        corner === 'top_left' || corner === 'top_right' ? 56 : 1920 - targetH - 290;

      // Smoothly shrink and dock from large centered frame to corner PiP card
      const curW = interpolate(morphSpring, [0, 1], [1080, targetW]);
      const curH = interpolate(morphSpring, [0, 1], [1920, targetH]);
      const curLeft = interpolate(morphSpring, [0, 1], [0, targetLeft]);
      const curTop = interpolate(morphSpring, [0, 1], [0, targetTop]);
      const curRadius = interpolate(morphSpring, [0, 1], [0, 28]);

      const stageReveal = interpolate(morphSpring, [0.25, 1], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });

      return (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `linear-gradient(168deg, ${palette.bgPrimary} 0%, ${palette.bgSecondary} 100%)`,
            overflow: 'hidden',
          }}
        >
          {/* Subtle animated grid behind infographic canvas */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              opacity: 0.14 * stageReveal,
              backgroundImage: `linear-gradient(to right, ${palette.accent}44 1px, transparent 1px), linear-gradient(to bottom, ${palette.accent}44 1px, transparent 1px)`,
              backgroundSize: '68px 68px',
              transform: `translateY(${((frame * 0.45) % 68)}px)`,
            }}
          />

          {/* Main Concept Infographic Stage */}
          <div
            style={{
              position: 'absolute',
              left: 48,
              right: 48,
              top: corner.startsWith('top') ? 470 : 150,
              zIndex: 25,
              opacity: stageReveal * graphicOpacity,
              transform: `translate3d(0, ${interpolate(stageReveal, [0, 1], [32, 0])}px, 0)`,
            }}
          >
            <ConceptInfographicLibrary
              scene={scene}
              palette={palette}
              entryOffsetFrames={animOffsetFrames}
            />
          </div>

          {/* Smooth Spring-Animated Corner Speaker PiP Card */}
          <div
            style={{
              position: 'absolute',
              left: curLeft,
              top: curTop,
              width: curW,
              height: curH,
              borderRadius: curRadius,
              overflow: 'hidden',
              border: `2.5px solid ${palette.accent}`,
              boxShadow: `0 22px 54px rgba(0,0,0,0.62), 0 0 26px ${palette.glow}`,
              zIndex: 42,
            }}
          >
            {renderUserVideoLayer({ fit: 'cover', objectPosition: objectPos, zoom: speakerScale })}
          </div>

          <PersianSubtitleLayer
            scene={scene}
            sceneIndex={sceneIndex}
            settings={project.subtitleSettings}
          />
        </div>
      );
    }

    // 2. MOTION FULL: Full multi-layered Remotion animation + continuous speaker audio + optional PiP speaker cameo
    if (scene.visualMode === 'motion_full') {
      const showPip = scene.showPipInMotionFull !== false && Boolean(videoSrc);
      const pipW = isLandscapeSource ? 388 : 264;
      const pipH = isLandscapeSource ? 222 : 356;

      return (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: palette.bgPrimary,
            opacity: Math.max(0.35, enterProgress),
          }}
        >
          <div
            lang="fa"
            dir="rtl"
            style={{
              position: 'absolute',
              inset: 0,
              transform: showPip ? 'scale(0.84)' : 'scale(0.88)',
              transformOrigin: '50% 24%',
            }}
          >
            <SceneLayerRenderer
              beat={beatEquivalent}
              beatIndex={sceneIndex}
              totalBeats={totalScenes}
              settings={baseSettings}
            />
          </div>

          {showPip && (
            <div
              style={{
                position: 'absolute',
                top: 52,
                left: 44,
                width: pipW,
                height: pipH,
                borderRadius: 24,
                overflow: 'hidden',
                border: `2.5px solid ${palette.accent}`,
                boxShadow: `0 18px 42px rgba(0, 0, 0, 0.65), 0 0 24px ${palette.glow}`,
                zIndex: 45,
                transform: `scale(${interpolate(enterProgress, [0, 1], [0.9, 1])})`,
              }}
            >
              {renderUserVideoLayer({ fit: 'cover', objectPosition: objectPos, zoom: speakerScale })}
            </div>
          )}

          <PersianSubtitleLayer
            scene={scene}
            sceneIndex={sceneIndex}
            settings={project.subtitleSettings}
          />
        </div>
      );
    }

    // 3. SPLIT FOCUS: Balanced Dual-Zone Studio (Speaker Frame Top/Side + Custom Infographic Stage)
    if (scene.visualMode === 'split_focus') {
      const beamProgress = ((frame / fps) * 0.75) % 1;

      return (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `linear-gradient(170deg, ${palette.bgPrimary} 0%, ${palette.bgSecondary} 100%)`,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              opacity: 0.14,
              backgroundImage: `linear-gradient(to right, ${palette.accent}44 1px, transparent 1px), linear-gradient(to bottom, ${palette.accent}44 1px, transparent 1px)`,
              backgroundSize: '64px 64px',
              transform: `translateY(${((frame * 0.5) % 64)}px)`,
            }}
          />

          {/* Top Speaker Window (Aspect-Preserving, Zero Distortion) */}
          {isLandscapeSource ? (
            <div
              style={{
                position: 'absolute',
                left: 56,
                right: 56,
                top: 120,
                height: 545,
                borderRadius: 30,
                overflow: 'hidden',
                border: `2px solid ${palette.accent}77`,
                boxShadow: '0 24px 64px rgba(0,0,0,0.48)',
                transform: `scale(${interpolate(enterProgress, [0, 1], [0.97, 1])})`,
              }}
            >
              {renderUserVideoLayer({ fit: 'cover', objectPosition: objectPos })}
            </div>
          ) : (
            <div
              style={{
                position: 'absolute',
                left: 48,
                right: 48,
                top: 120,
                height: 545,
                display: 'flex',
                gap: 20,
                alignItems: 'stretch',
              }}
            >
              <div
                style={{
                  width: 390,
                  height: 545,
                  borderRadius: 28,
                  overflow: 'hidden',
                  border: `2px solid ${palette.accent}77`,
                  boxShadow: '0 22px 54px rgba(0,0,0,0.48)',
                  position: 'relative',
                  flexShrink: 0,
                }}
              >
                {renderUserVideoLayer({ fit: 'cover', objectPosition: objectPos })}
              </div>

              <div
                lang="fa"
                dir="rtl"
                style={{
                  flex: 1,
                  borderRadius: 28,
                  border: `1.5px solid ${palette.surfaceBorder}`,
                  background: palette.surface,
                  padding: '28px 26px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <SemanticSvgIcon
                  iconId={scene.svgIconId ?? 'ai_agent'}
                  size={46}
                  accentColor={palette.accent}
                  secondaryColor={palette.accentSecondary}
                  iconStyle="duotone_luxury"
                  progress={animSpring}
                />
                <div>
                  <p
                    style={{
                      margin: 0,
                      fontFamily: '"Vazirmatn", sans-serif',
                      fontSize: 22,
                      fontWeight: 700,
                      color: palette.accent,
                    }}
                  >
                    {normalizePersianText(scene.kicker)}
                  </p>
                  <h3
                    style={{
                      margin: '8px 0 0',
                      fontFamily: '"Vazirmatn", sans-serif',
                      fontSize: 34,
                      fontWeight: 800,
                      color: palette.textPrimary,
                      lineHeight: 1.35,
                    }}
                  >
                    {normalizePersianText(scene.headline)}
                  </h3>
                  {scene.subline && (
                    <p
                      style={{
                        margin: '12px 0 0',
                        fontFamily: '"Vazirmatn", sans-serif',
                        fontSize: 22,
                        color: palette.textSecondary,
                        lineHeight: 1.5,
                      }}
                    >
                      {normalizePersianText(scene.subline)}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Animated Connection Pulse Bridging Speaker & Custom Infographic */}
          <svg
            width={1080}
            height={76}
            style={{ position: 'absolute', left: 0, top: 666, zIndex: 15, pointerEvents: 'none' }}
          >
            <line
              x1={540}
              y1={6}
              x2={540}
              y2={70}
              stroke={palette.accent}
              strokeWidth={3}
              strokeDasharray="8 8"
              strokeDashoffset={-frame * 2.4}
            />
            <circle
              cx={540}
              cy={6 + beamProgress * 64}
              r={7}
              fill={palette.accent}
              style={{ filter: `drop-shadow(0 0 10px ${palette.accent})` }}
            />
          </svg>

          {/* Bottom-Mid Custom Infographic Stage (above bottom subtitles) */}
          <div
            style={{
              position: 'absolute',
              left: 44,
              right: 44,
              top: 742,
              zIndex: 28,
              opacity: graphicOpacity,
              transform: `translate3d(0, ${interpolate(animSpring, [0, 1], [18, 0])}px, 0)`,
            }}
          >
            <ConceptInfographicLibrary
              scene={scene}
              palette={palette}
              entryOffsetFrames={animOffsetFrames}
            />
          </div>

          <PersianSubtitleLayer
            scene={scene}
            sceneIndex={sceneIndex}
            settings={project.subtitleSettings}
          />
        </div>
      );
    }

    // 4. USER WITH OVERLAY (Landscape-safe frame + card below; Portrait full frame + non-blocking compact infographic)
    if (scene.visualMode === 'user_with_overlay') {
      if (isLandscapeSource) {
        return (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              overflow: 'hidden',
              background: `linear-gradient(168deg, ${palette.bgPrimary} 0%, ${palette.bgSecondary} 100%)`,
            }}
          >
            <div
              style={{
                position: 'absolute',
                left: 44,
                right: 44,
                top: 126,
                height: 558,
                borderRadius: 30,
                overflow: 'hidden',
                border: `2px solid ${palette.accent}77`,
                boxShadow: '0 24px 64px rgba(0,0,0,0.48)',
              }}
            >
              {renderUserVideoLayer({ fit: 'cover', objectPosition: objectPos })}
            </div>

            <div
              style={{
                position: 'absolute',
                left: 44,
                right: 44,
                top: 724,
                zIndex: 32,
                opacity: graphicOpacity,
                transform: `translate3d(0, ${interpolate(animSpring, [0, 1], [20, 0])}px, 0)`,
              }}
            >
              <ConceptInfographicLibrary
                scene={scene}
                palette={palette}
                compact
                entryOffsetFrames={animOffsetFrames}
              />
            </div>

            {scene.emojis && scene.emojis.length > 0 && (
              <div style={{ position: 'absolute', left: 56, top: 140, zIndex: 35, pointerEvents: 'none' }}>
                {scene.emojis.slice(0, 1).map((emo, i) => (
                  <AnimatedEmojiBadge
                    key={emo.id || `sv-emo-${i}`}
                    element={{ ...emo, xPct: 50, yPct: 50 }}
                    accentColor={palette.accent}
                    secondaryColor={palette.accentSecondary}
                    surfaceColor={palette.surface}
                    surfaceBorder={palette.surfaceBorder}
                    iconStyle="duotone_luxury"
                    emojiUsage="minimal"
                    motionScale={0.85}
                    objectMoveScale={0.85}
                    speedScale={1}
                    index={i}
                  />
                ))}
              </div>
            )}

            <PersianSubtitleLayer
              scene={scene}
              sceneIndex={sceneIndex}
              settings={project.subtitleSettings}
            />
          </div>
        );
      }

      const overlayPosStyle: React.CSSProperties =
        scene.graphicPosition === 'top'
          ? { top: 126 }
          : scene.graphicPosition === 'middle'
          ? { top: 960 }
          : project.subtitleSettings.position === 'bottom'
          ? { bottom: 300 }
          : { bottom: 135 };

      return (
        <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', backgroundColor: '#070B14' }}>
          {renderUserVideoLayer({ fit: 'cover', objectPosition: objectPos })}

          <div
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'linear-gradient(180deg, rgba(7,11,20,0.44) 0%, transparent 24%, transparent 62%, rgba(7,11,20,0.72) 100%)',
              pointerEvents: 'none',
            }}
          />

          <div
            style={{
              position: 'absolute',
              left: 44,
              right: 44,
              zIndex: 32,
              ...overlayPosStyle,
              opacity: graphicOpacity,
              transform: `translate3d(0, ${interpolate(animSpring, [0, 1], [22, 0])}px, 0)`,
            }}
          >
            <ConceptInfographicLibrary
              scene={scene}
              palette={palette}
              compact
              entryOffsetFrames={animOffsetFrames}
            />
          </div>

          <PersianSubtitleLayer
            scene={scene}
            sceneIndex={sceneIndex}
            settings={project.subtitleSettings}
          />
        </div>
      );
    }

    // 5. USER FULL ("ویدیوی کامل شما" — natural face + crisp word-synced subtitles)
    if (isLandscapeSource) {
      return (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            overflow: 'hidden',
            background: `linear-gradient(165deg, ${palette.bgPrimary} 0%, ${palette.bgSecondary} 100%)`,
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              opacity: 0.12,
              backgroundImage: `linear-gradient(to right, ${palette.accent}44 1px, transparent 1px), linear-gradient(to bottom, ${palette.accent}44 1px, transparent 1px)`,
              backgroundSize: '72px 72px',
            }}
          />

          {(scene.kicker || scene.headline) && (
            <div
              lang="fa"
              dir="rtl"
              style={{
                position: 'absolute',
                top: 230,
                left: 56,
                right: 56,
                textAlign: 'center',
                zIndex: 20,
              }}
            >
              {scene.kicker && (
                <span
                  style={{
                    display: 'inline-block',
                    padding: '6px 18px',
                    borderRadius: 999,
                    background: `${palette.accent}1A`,
                    border: `1px solid ${palette.accent}55`,
                    fontFamily: '"Vazirmatn", sans-serif',
                    fontSize: 22,
                    fontWeight: 700,
                    color: palette.accent,
                  }}
                >
                  {normalizePersianText(scene.kicker)}
                </span>
              )}
              {scene.headline && (
                <h3
                  style={{
                    margin: '14px 0 0',
                    fontFamily: '"Vazirmatn", sans-serif',
                    fontSize: 38,
                    fontWeight: 800,
                    color: palette.textPrimary,
                  }}
                >
                  {normalizePersianText(scene.headline)}
                </h3>
              )}
            </div>
          )}

          <div
            style={{
              position: 'absolute',
              left: 32,
              right: 32,
              top: 430,
              height: 572,
              borderRadius: 30,
              overflow: 'hidden',
              border: `2px solid ${palette.accent}77`,
              boxShadow: `0 28px 70px rgba(0, 0, 0, 0.58), 0 0 32px ${palette.glow}`,
            }}
          >
            {renderUserVideoLayer({ fit: 'cover', objectPosition: objectPos })}
          </div>

          <PersianSubtitleLayer
            scene={scene}
            sceneIndex={sceneIndex}
            settings={project.subtitleSettings}
          />
        </div>
      );
    }

    return (
      <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', backgroundColor: '#070B14' }}>
        {renderUserVideoLayer({ fit: 'cover', objectPosition: objectPos })}

        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(7,11,20,0.42) 0%, transparent 24%, transparent 64%, rgba(7,11,20,0.72) 100%)',
            pointerEvents: 'none',
          }}
        />

        <PersianSubtitleLayer
          scene={scene}
          sceneIndex={sceneIndex}
          settings={project.subtitleSettings}
        />
      </div>
    );
  }
);
