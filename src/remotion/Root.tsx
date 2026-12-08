import '@fontsource/vazirmatn/400.css';
import '@fontsource/vazirmatn/500.css';
import '@fontsource/vazirmatn/600.css';
import '@fontsource/vazirmatn/700.css';
import '@fontsource/vazirmatn/800.css';
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import type {
  AnimatedStoryProject,
  SmartVideoProject,
  StoryImageSlide,
} from '../types/studio.ts';
import { DEFAULT_ANIMATION_SETTINGS } from '../utils/motionPresets.ts';
import {
  computeSmartVideoTimelineSlots,
  DEFAULT_SMART_AUDIO_SETTINGS,
  DEFAULT_SUBTITLE_SETTINGS,
} from '../utils/smartVideoPresets.ts';
import {
  AnimatedStoryComposition,
  type AnimatedStoryCompositionProps,
} from './AnimatedStoryComposition.tsx';
import {
  SmartVideoComposition,
  type SmartVideoCompositionProps,
} from './SmartVideoComposition.tsx';
import {
  StorySlideComposition,
  type StorySlideCompositionProps,
} from './StorySlideComposition.tsx';

const FALLBACK_SLIDE: StoryImageSlide = {
  id: 'slide-default',
  slideNumber: 1,
  kicker: 'تحلیل فنی',
  headline: 'این سیستم درخواست‌ها رو جمع‌آوری میکنه و به گردش کار وصل میسازه.',
  body: 'هوش مصنوعی نمیتونه جای تصمیم مدیر رو بگیره، اما میتونه کارهای تکراری رو خودکار کنه.',
  highlightNote: 'اگه سیستم‌ها به هم وصل نباشن، اتوماسیون واقعی اتفاق نمیافته.',
  diagramNodes: ['فروشگاه آنلاین', 'صندوق حضوری', 'داشبورد'],
  cta: 'معماری یکپارچه رو با تجربه واقعی بسنج.',
  layoutVariant: 'editorial_monolith',
  credibilityLabel: 'تحلیل فنی',
};

const FALLBACK_PROJECT: AnimatedStoryProject = {
  id: 'preview-default',
  createdAt: new Date().toISOString(),
  title: 'معماری هوشمند کسب‌وکار',
  topicAngle: 'اتوماسیون فرآیندها با ایجنت‌های هوش مصنوعی',
  style: 'luxury_kinetic_typography',
  credibilityLabel: 'تحلیل فنی',
  totalDurationSec: 15,
  settings: DEFAULT_ANIMATION_SETTINGS,
  beats: [
    {
      id: 'beat-1',
      beatNumber: 1,
      durationSec: 3.75,
      kicker: 'نقطه شروع',
      headline: 'این سیستم همه‌چیز رو یکپارچه میسازه',
      subline: 'وقتی سفارش‌ها از چند کانال میان، خطای دستی دیگه تکرار نمیشه.',
      diagramNodes: ['فروشگاه آنلاین', 'صندوق حضوری', 'داشبورد'],
      accentMetricLabel: 'هماهنگی لحظه‌ای',
      visualArchetype: 'chaos_requests',
    },
  ],
};

const FALLBACK_SMART_VIDEO: SmartVideoProject = {
  id: 'sv-default',
  createdAt: new Date().toISOString(),
  title: 'تدوین هوشمند ویدیو',
  topicAngle: 'یکپارچه‌سازی سیستم‌ها',
  credibilityLabel: 'تحلیل فنی',
  fullTranscript: 'وقتی سیستم‌ها به هم وصل نباشن، هماهنگی تیم سخت میشه.',
  style: 'luxury_kinetic_typography',
  colorPalette: 'champagne_midnight',
  subtitleSettings: DEFAULT_SUBTITLE_SETTINGS,
  audioSettings: DEFAULT_SMART_AUDIO_SETTINGS,
  stepCompleted: 6,
  scenes: [
    {
      id: 'sv-s1',
      index: 1,
      sourceStartSec: 0,
      sourceEndSec: 5,
      speed: 1,
      visualMode: 'user_with_overlay',
      spokenText: 'وقتی سیستم‌ها به هم وصل نباشن، هماهنگی تیم سخت میشه.',
      words: [],
      keywords: ['سیستم‌ها', 'هماهنگی'],
      conceptNote: 'نمایش ناهماهنگی ابزارها',
      visualArchetype: 'connected_network',
      graphicPosition: 'bottom',
      animationStartOffsetSec: 0.2,
      kicker: 'یکپارچه‌سازی',
      headline: 'اتصال مستقیم سیستم‌ها',
      subline: 'حذف کار تکراری بین سایت و صندوق',
      diagramNodes: ['سایت', 'صندوق', 'انبار'],
      accentMetricLabel: 'هماهنگی لحظه‌ای',
      svgIconId: 'integration',
      emojis: [],
      soundEvent: 'auto',
      sfxGain: 0.7,
    },
  ],
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="AnimatedStory"
        component={AnimatedStoryComposition as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={450}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          project: FALLBACK_PROJECT,
        }}
        calculateMetadata={({ props }) => {
          const typed = props as unknown as AnimatedStoryCompositionProps;
          const proj = typed?.project ?? FALLBACK_PROJECT;
          const beatsDur = (proj.beats ?? []).reduce(
            (sum, b) => sum + Math.max(1.5, Number(b.durationSec) || 3),
            0
          );
          const totalSec = Math.max(4, beatsDur || proj.totalDurationSec || 15);
          return {
            durationInFrames: Math.max(60, Math.round(totalSec * 30)),
            fps: 30,
            width: 1080,
            height: 1920,
          };
        }}
      />
      <Composition
        id="StorySlide"
        component={StorySlideComposition as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={1}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          slide: FALLBACK_SLIDE,
        } satisfies StorySlideCompositionProps}
      />
      <Composition
        id="SmartVideoEdit"
        component={SmartVideoComposition as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={300}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          project: FALLBACK_SMART_VIDEO,
        } satisfies SmartVideoCompositionProps}
        calculateMetadata={({ props }) => {
          const typed = props as unknown as SmartVideoCompositionProps;
          const proj = typed?.project ?? FALLBACK_SMART_VIDEO;
          const { totalDurationInFrames } = computeSmartVideoTimelineSlots(proj.scenes ?? [], 30);
          return {
            durationInFrames: Math.max(30, totalDurationInFrames),
            fps: 30,
            width: 1080,
            height: 1920,
          };
        }}
      />
    </>
  );
};

registerRoot(RemotionRoot);
