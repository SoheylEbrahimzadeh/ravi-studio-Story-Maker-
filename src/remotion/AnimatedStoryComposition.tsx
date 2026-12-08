import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import type {
  AnimatedStoryProject,
  CameraMovementType,
  SceneTransitionType,
} from '../types/studio.ts';
import {
  COLOR_PALETTES,
  DEFAULT_ANIMATION_SETTINGS,
  normalizeAnimatedProject,
  normalizePersianText,
  selectSceneCameraAndEffects,
} from '../utils/motionPresets.ts';
import { SceneLayerRenderer } from './SceneLayerRenderer.tsx';

export interface AnimatedStoryCompositionProps {
  project: AnimatedStoryProject;
  audioSrc?: string;
}

export const AnimatedStoryComposition: React.FC<AnimatedStoryCompositionProps> = ({
  project,
  audioSrc,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const normalized = normalizeAnimatedProject(project);
  const settings = normalized.settings ?? DEFAULT_ANIMATION_SETTINGS;
  const palette = COLOR_PALETTES[settings.colorPalette] ?? COLOR_PALETTES.champagne_midnight;

  const beats = normalized.beats;
  const progress = Math.max(0, Math.min(1, frame / Math.max(1, durationInFrames - 1)));
  const ringRadius = 22;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progress);

  // Compute exact frame slices so total duration matches project.totalDurationSec cleanly
  let cursorFrame = 0;
  let prevCam: CameraMovementType | undefined;
  let prevTrans: SceneTransitionType | undefined;

  const timeline = beats.map((beat, idx) => {
    const startFrame = cursorFrame;
    const isLast = idx === beats.length - 1;
    const rawDurFrames = Math.max(Math.round(fps * 1.5), Math.round(beat.durationSec * fps));
    const durFrames = isLast
      ? Math.max(rawDurFrames, durationInFrames - startFrame)
      : rawDurFrames;
    cursorFrame += durFrames;

    const camSnapshot = prevCam;
    const transSnapshot = prevTrans;
    const resolved = selectSceneCameraAndEffects(
      beat,
      idx,
      beats.length,
      settings,
      prevCam,
      prevTrans
    );
    prevCam = resolved.camera;
    prevTrans = resolved.transition;

    // Overlap slightly (6 frames) for fluid scene crossfades without dead frames
    const overlap = idx > 0 ? Math.min(8, Math.floor(durFrames * 0.15)) : 0;
    return {
      beat,
      idx,
      from: Math.max(0, startFrame - overlap),
      durationInFrames: durFrames + overlap,
      prevCam: camSnapshot,
      prevTrans: transSnapshot,
    };
  });

  return (
    <AbsoluteFill
      lang="fa"
      dir="rtl"
      style={{
        backgroundColor: palette.bgPrimary,
        fontFamily: '"Vazirmatn", "Noto Sans Arabic", sans-serif',
      }}
    >
      {/* Sample-accurate synchronized SFX + optional music track */}
      {audioSrc ? <Audio src={audioSrc} /> : null}

      {/* Multi-layered Scene Sequences */}
      {timeline.map((item) => (
        <Sequence
          key={item.beat.id || `seq-${item.idx}`}
          from={item.from}
          durationInFrames={item.durationInFrames}
        >
          <SceneLayerRenderer
            beat={item.beat}
            beatIndex={item.idx}
            totalBeats={beats.length}
            settings={settings}
            previousCamera={item.prevCam}
            previousTransition={item.prevTrans}
          />
        </Sequence>
      ))}

      {/* Subtle Top-Left Circular Progress Ring (Persian RTL-appropriate corner indicator) */}
      <div
        style={{
          position: 'absolute',
          top: 86,
          left: 82,
          width: 60,
          height: 60,
          zIndex: 40,
          pointerEvents: 'none',
        }}
      >
        <svg width={60} height={60} viewBox="0 0 60 60">
          <circle
            cx={30}
            cy={30}
            r={ringRadius + 6}
            fill="rgba(7, 11, 20, 0.72)"
          />
          <circle
            cx={30}
            cy={30}
            r={ringRadius}
            fill="none"
            stroke="rgba(244, 239, 230, 0.2)"
            strokeWidth={4}
          />
          <circle
            cx={30}
            cy={30}
            r={ringRadius}
            fill="none"
            stroke={palette.accent}
            strokeWidth={4.5}
            strokeLinecap="round"
            strokeDasharray={ringCircumference}
            strokeDashoffset={ringOffset}
            transform="rotate(-90 30 30)"
          />
          <circle cx={30} cy={30} r={3.5} fill={palette.accent} />
        </svg>
      </div>

      {/* Quiet Personal Brand Footer */}
      <div
        lang="fa"
        dir="rtl"
        style={{
          position: 'absolute',
          left: 84,
          right: 84,
          bottom: 72,
          borderTop: `1px solid ${palette.surfaceBorder}`,
          paddingTop: 22,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 40,
          pointerEvents: 'none',
        }}
      >
        <span
          style={{
            fontFamily: '"Vazirmatn", "Noto Sans Arabic", sans-serif',
            fontSize: 23,
            fontWeight: 500,
            color: palette.textSecondary,
            letterSpacing: 0,
          }}
        >
          {normalizePersianText(
            `مشاور تحول دیجیتال و هوش مصنوعی  ·  ${normalized.credibilityLabel}`
          )}
        </span>
      </div>
    </AbsoluteFill>
  );
};
