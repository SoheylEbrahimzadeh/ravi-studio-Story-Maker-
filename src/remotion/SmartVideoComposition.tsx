import React, { useMemo } from 'react';
import {
  AbsoluteFill,
  Audio,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import type { SmartVideoProject } from '../types/studio.ts';
import { COLOR_PALETTES, toPersianDigits } from '../utils/motionPresets.ts';
import {
  computeSmartVideoTimelineSlots,
  DEFAULT_SUBTITLE_SETTINGS,
} from '../utils/smartVideoPresets.ts';
import { SmartVideoSceneRenderer } from './SmartVideoSceneRenderer.tsx';

export interface SmartVideoCompositionProps {
  project: SmartVideoProject;
  videoSrc?: string;
  audioSrc?: string;
}

export const SmartVideoComposition: React.FC<SmartVideoCompositionProps> = React.memo(
  ({ project, videoSrc, audioSrc }) => {
    const frame = useCurrentFrame();
    const { fps, durationInFrames } = useVideoConfig();

    const normalizedProject = useMemo<SmartVideoProject>(
      () => ({
        ...project,
        subtitleSettings: project.subtitleSettings ?? DEFAULT_SUBTITLE_SETTINGS,
      }),
      [project]
    );

    const palette =
      COLOR_PALETTES[normalizedProject.colorPalette] ?? COLOR_PALETTES.champagne_midnight;

    const { slots } = useMemo(
      () => computeSmartVideoTimelineSlots(normalizedProject.scenes, fps),
      [normalizedProject.scenes, fps]
    );

    const totalRatio = Math.min(1, frame / Math.max(1, durationInFrames - 1));
    const activeSlotIdx = Math.max(
      0,
      slots.findIndex((sl) => frame >= sl.startFrame && frame < sl.startFrame + sl.durationInFrames)
    );
    const ringRadius = 21;
    const ringCircumference = 2 * Math.PI * ringRadius;
    const ringOffset = ringCircumference * (1 - totalRatio);

    const resolvedVideoSrc =
      videoSrc !== undefined ? videoSrc : normalizedProject.video?.mediaUrl ?? '';

    return (
      <AbsoluteFill
        dir="ltr"
        style={{
          direction: 'ltr',
          backgroundColor: '#070B14',
          overflow: 'hidden',
          fontFamily: '"Vazirmatn", "Noto Sans Arabic", sans-serif',
        }}
      >
        {audioSrc && <Audio src={audioSrc} />}

        {/* Pre-mount next scene 1.5s early so browser seeks video frames seamlessly before scene cuts */}
        {slots.map((slot) => (
          <Sequence
            key={slot.scene.id}
            from={slot.startFrame}
            durationInFrames={slot.durationInFrames}
            premountFor={45}
          >
            <SmartVideoSceneRenderer
              project={normalizedProject}
              scene={slot.scene}
              sceneIndex={slot.activeIndex}
              totalScenes={slots.length}
              videoSrc={resolvedVideoSrc}
            />
          </Sequence>
        ))}

        {/* Minimal Top-Right Circular Progress Ring */}
        <div
          style={{
            position: 'absolute',
            top: 52,
            right: 52,
            width: 60,
            height: 60,
            borderRadius: '50%',
            backgroundColor: 'rgba(7, 11, 20, 0.56)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 60,
          }}
        >
          <svg width={56} height={56} viewBox="0 0 56 56" style={{ transform: 'rotate(-90deg)' }}>
            <circle
              cx={28}
              cy={28}
              r={ringRadius}
              fill="none"
              stroke="rgba(255, 255, 255, 0.18)"
              strokeWidth={3.5}
            />
            <circle
              cx={28}
              cy={28}
              r={ringRadius}
              fill="none"
              stroke={palette.accent}
              strokeWidth={3.5}
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
            />
          </svg>
          <span
            style={{
              position: 'absolute',
              fontFamily: '"Vazirmatn", sans-serif',
              fontSize: 16,
              fontWeight: 700,
              color: '#F4EFE6',
            }}
          >
            {toPersianDigits(activeSlotIdx + 1)}
          </span>
        </div>
      </AbsoluteFill>
    );
  }
);
