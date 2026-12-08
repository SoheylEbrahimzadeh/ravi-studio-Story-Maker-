export type StudioSection =
  | 'five_stories'
  | 'animated_story'
  | 'voice_story'
  | 'smart_video_edit';

export type StoryLayoutVariant =
  | 'editorial_monolith'
  | 'split_blueprint'
  | 'spotlight_insight'
  | 'case_study_frame'
  | 'executive_cta';

export type CredibilityBadge =
  | 'اجرا و راستی‌آزمایی شده'
  | 'در حال توسعه'
  | 'تحلیل فنی'
  | 'مثال فرضی';

export interface StoryImageSlide {
  id: string;
  slideNumber: number;
  kicker: string;
  headline: string;
  body: string;
  highlightNote: string;
  diagramNodes: string[];
  cta: string;
  layoutVariant: StoryLayoutVariant;
  credibilityLabel: CredibilityBadge;
  customBackdropUrl?: string;
  renderedImageUrl?: string;
  typographyWarnings?: string[];
}

export interface FiveStoryPack {
  id: string;
  createdAt: string;
  narrativeTitle: string;
  topicAngle: string;
  slides: StoryImageSlide[];
  dedupNotice?: string;
  freshSources?: Array<{ title: string; uri: string }>;
}

export type ModernAnimationStyleId =
  | 'luxury_kinetic_typography'
  | 'cinematic_technology'
  | 'geometric_3d_motion'
  | 'minimalist_editorial'
  | 'futuristic_ai_interface'
  | 'animated_infographics'
  | 'isometric_business'
  | 'neon_digital_architecture'
  | 'premium_corporate_motion'
  | 'hand_drawn_motion'
  | 'glassmorphism_motion'
  | 'dynamic_emoji_storytelling';

export type LegacyAnimationStyleId =
  | 'kinetic_typography'
  | 'minimal_motion_graphics'
  | 'cinematic_tech'
  | 'geometric_architect'
  | 'animated_diagram'
  | 'editorial_transitions';

export type AnimationStyleId = ModernAnimationStyleId | LegacyAnimationStyleId;

export type StyleSelectionMode = 'auto' | 'random' | 'brand' | 'specific';

export type BackgroundStyleId =
  | 'midnight_luxury'
  | 'gradient_mesh'
  | 'architectural_grid'
  | 'photographic_depth'
  | 'glass_studio'
  | 'cyber_matrix';

export type ColorPaletteId =
  | 'champagne_midnight'
  | 'emerald_obsidian'
  | 'electric_cobalt'
  | 'ivory_editorial'
  | 'crimson_amber'
  | 'neon_violet';

export type EmojiUsageLevel = 'off' | 'minimal' | 'normal' | 'dynamic';
export type IconStyleType = 'minimal_line' | 'duotone_luxury' | 'isometric_3d' | 'neon_glow';
export type VisualDensityLevel = 'minimal' | 'balanced' | 'rich';

export type MotionIntensityLevel = 'subtle' | 'balanced' | 'dynamic' | 'cinematic';
export type SpeedLevel = 'slow' | 'normal' | 'fast';

export type CameraMovementType =
  | 'auto'
  | 'smooth_zoom_in'
  | 'smooth_zoom_out'
  | 'dolly_in'
  | 'dolly_out'
  | 'dynamic_push_in'
  | 'pull_back_reveal'
  | 'pan_left'
  | 'pan_right'
  | 'tilt_up'
  | 'tilt_down'
  | 'parallax_depth'
  | 'tracking_motion'
  | 'subtle_3d_rotation'
  | 'focus_pull'
  | 'perspective_shift'
  | 'dynamic_reframing';

export type VisualEffectType =
  | 'motion_blur'
  | 'light_sweep'
  | 'cinematic_glow'
  | 'soft_lens_flare'
  | 'depth_of_field'
  | 'mask_reveal'
  | 'shape_morphing'
  | 'particle_motion'
  | 'gradient_flow'
  | 'glitch_transition'
  | 'light_trails'
  | 'split_screen'
  | 'kinetic_typography'
  | 'liquid_fluid_transition'
  | 'animated_grid_network'
  | 'layered_25d_depth';

export type SceneTransitionType =
  | 'auto'
  | 'mask_reveal'
  | 'liquid_morph'
  | 'split_curtain'
  | 'zoom_through'
  | 'parallax_slide'
  | 'light_flash'
  | 'glitch_cut'
  | 'editorial_dissolve';

export type VisualStoryArchetype =
  | 'chaos_requests'
  | 'ai_collector'
  | 'connected_network'
  | 'workflow_automation'
  | 'infographic_bars'
  | 'growth_curve'
  | 'isometric_stack'
  | 'split_contrast'
  | 'spotlight_statement';

export type SemanticIconId =
  | 'ai_agent'
  | 'automation'
  | 'integration'
  | 'analytics'
  | 'intelligence'
  | 'growth'
  | 'workflow'
  | 'idea'
  | 'business'
  | 'speed'
  | 'pos'
  | 'cloud'
  | 'shield'
  | 'layers';

export type HeadlineSizeLevel = 'sm' | 'md' | 'lg' | 'xl';
export type SupportingTextSizeLevel = 'sm' | 'md' | 'lg';
export type TextPositionType = 'top' | 'center' | 'bottom' | 'split';
export type TextAnimationStyleType =
  | 'word_rise'
  | 'mask_wipe'
  | 'kinetic_pop'
  | 'editorial_fade'
  | 'blur_focus';
export type TextAlignmentType = 'right' | 'center';

export type SceneVisualPosition = 'top' | 'middle' | 'bottom' | 'floating';
export type SceneSoundEvent =
  | 'auto'
  | 'whoosh'
  | 'chime'
  | 'pop'
  | 'connection'
  | 'thock'
  | 'signature'
  | 'none';

export interface SceneEmojiElement {
  id: string;
  emoji: string;
  svgIconId: SemanticIconId;
  label: string;
  motionBehavior: 'float' | 'orbit' | 'pulse' | 'path_flow' | 'interact';
  xPct?: number;
  yPct?: number;
  scale?: number;
}

export interface ChartDataPoint {
  label: string;
  value: number;
}

export type SoundCategoryId =
  | 'cinematic'
  | 'digital_tech'
  | 'business'
  | 'ui_interface'
  | 'mechanical'
  | 'transitions'
  | 'impacts'
  | 'ambient'
  | 'success_notifications'
  | 'background_music';

export type SoundTrackType = 'music' | 'sfx' | 'voice' | 'ambient';

export interface SoundCueItem {
  id: string;
  track: SoundTrackType;
  assetId: string;
  startFrame: number;
  durationFrames: number;
  volumeDb: number;
  fadeInFrames: number;
  fadeOutFrames: number;
  trigger: string;
  labelFa?: string;
  trimStartSec?: number;
  playbackRate?: number;
  beatIndex?: number;
}

export interface AudioTrackState {
  muted: boolean;
  solo: boolean;
  volumeDb: number;
  fadeInFrames: number;
  fadeOutFrames: number;
  assetId?: string;
  trimStartSec?: number;
  trimEndSec?: number;
  startOffsetFrame?: number;
  playbackRate?: number;
  duckUnderVoice?: boolean;
  duckDb?: number;
}

export interface VoiceOverAsset {
  id: string;
  titleFa: string;
  audioUrl: string;
  durationSec: number;
  peaks?: number[];
  sourceType: 'recorded' | 'uploaded';
}

export interface AudioTimelineData {
  tracks: {
    music: AudioTrackState;
    sfx: AudioTrackState;
    voice: AudioTrackState;
    ambient: AudioTrackState;
  };
  cues: SoundCueItem[];
  voiceOver?: VoiceOverAsset | null;
  autoDucking: boolean;
  endingCadenceFrames?: number;
}

export interface AnimatedBeat {
  id?: string;
  beatNumber: number;
  durationSec: number;
  kicker: string;
  headline: string;
  subline: string;
  diagramNodes: string[];
  accentMetricLabel: string;
  highlightKeywords?: string[];
  stageVariant?: string;
  visualArchetype?: VisualStoryArchetype;
  styleOverride?: ModernAnimationStyleId;
  cameraMovement?: CameraMovementType;
  transitionType?: SceneTransitionType;
  visualEffects?: VisualEffectType[];
  visualPosition?: SceneVisualPosition;
  emojis?: SceneEmojiElement[];
  svgIconId?: SemanticIconId;
  chartValues?: ChartDataPoint[];
  soundEvent?: SceneSoundEvent;
  soundCues?: SoundCueItem[];
  calmPause?: boolean;
}

export interface AnimationAdvancedSettings {
  // Visual style
  styleMode: StyleSelectionMode;
  animationStyle: ModernAnimationStyleId;
  backgroundStyle: BackgroundStyleId;
  colorPalette: ColorPaletteId;
  emojiUsage: EmojiUsageLevel;
  iconStyle: IconStyleType;
  visualDensity: VisualDensityLevel;

  // Motion
  motionIntensity: MotionIntensityLevel;
  animationSpeed: SpeedLevel;
  transitionStyle: SceneTransitionType;
  cameraMovement: CameraMovementType;
  depthParallax: number; // 0..100
  objectMovementIntensity: number; // 0..100

  // Typography
  headlineSize: HeadlineSizeLevel;
  supportingTextSize: SupportingTextSizeLevel;
  textPosition: TextPositionType;
  textAnimationStyle: TextAnimationStyleType;
  textEntranceSpeed: SpeedLevel;
  textAlignment: TextAlignmentType;

  // Video
  targetDurationSec: 10 | 15 | 20 | 30;
  targetSceneCount: 3 | 4 | 5 | 6;
  fps: 30;
  width: 1080;
  height: 1920;
  format: 'mp4_h264';

  // Sound
  sfxEnabled: boolean;
  sfxType: TransitionSfxType;
  musicEnabled: boolean;
  sfxVolume: number;
  musicVolume: number;
  syncSfxWithVisualEvents: boolean;
}

export type TransitionSfxType =
  | 'auto'
  | 'smart_minimal'
  | 'cinematic_whoosh'
  | 'digital_precision'
  | 'tactile_ui'
  | 'click'
  | 'whoosh'
  | 'drop'
  | 'shatter'
  | 'none';

export interface AudioCutRange {
  id: string;
  startSec: number;
  endSec: number;
}

export interface AnimatedStoryProject {
  id: string;
  createdAt: string;
  title: string;
  topicAngle: string;
  style: AnimationStyleId;
  styleMode?: StyleSelectionMode;
  credibilityLabel: CredibilityBadge;
  totalDurationSec: number;
  sfxType?: TransitionSfxType;
  sfxEnabled?: boolean;
  sfxVolume?: number;
  musicVolume?: number;
  settings?: AnimationAdvancedSettings;
  openingSignature?: string;
  endingSignature?: string;
  beats: AnimatedBeat[];
  audioTimeline?: AudioTimelineData;
  soundDirectionFa?: string;
  dedupNotice?: string;
  freshSources?: Array<{ title: string; uri: string }>;
}

export type VoiceVisualType =
  | 'architecture_flow'
  | 'kinetic_statement'
  | 'spotlight_metric'
  | 'system_sync'
  | 'closing_signature';

export interface VoiceScriptSegment {
  id: string;
  index: number;
  spokenText: string;
  sceneTitle: string;
  visualKeyword: string;
  diagramNodes: string[];
  visualType: VoiceVisualType;
  startSec?: number;
  endSec?: number;
}

export interface VoiceStoryProject {
  id: string;
  createdAt: string;
  title: string;
  topicAngle: string;
  credibilityLabel: CredibilityBadge;
  sfxType?: TransitionSfxType;
  sfxEnabled?: boolean;
  sfxVolume?: number;
  musicVolume?: number;
  segments: VoiceScriptSegment[];
  dedupNotice?: string;
  freshSources?: Array<{ title: string; uri: string }>;
}

export interface ContentBankEntry {
  id: string;
  section: StudioSection | 'manual';
  source: 'auto_generated' | 'user_input' | 'executed_export';
  title: string;
  topicAngle: string;
  summary: string;
  keywords: string[];
  createdAt: string;
  executed?: boolean;
  lastExecutedAt?: string;
  executedCount?: number;
  contentFingerprint?: string;
  freshSources?: Array<{ title: string; uri: string }>;
}

export type SmartVideoVisualMode =
  | 'user_full'
  | 'pip_corner'
  | 'split_focus'
  | 'motion_full'
  | 'user_with_overlay';

export type SubtitleStyleMode =
  | 'auto'
  | 'full_synced'
  | 'word_by_word'
  | 'keyword_highlight';

export type SubtitleFontFamily =
  | 'Vazirmatn'
  | 'Lalezar'
  | 'Readex Pro'
  | 'Noto Naskh Arabic';

export type SubtitleWordImportance = 'critical' | 'key' | 'normal';

export type SpeechIssueType =
  | 'stumble'
  | 'sentence_restart'
  | 'unwanted_repeat'
  | 'long_silence'
  | 'incomplete_retake';

export interface SpeechIssueCandidate {
  id: string;
  sceneId: string;
  type: SpeechIssueType;
  labelFa: string;
  sourceStartSec: number;
  sourceEndSec: number;
  spokenText: string;
  keptAlternativeText?: string;
  reason: string;
  confidence: 'high' | 'medium' | 'low';
  intentionalRepeatRisk?: boolean;
  status: 'auto_cut' | 'pending_review' | 'approved_cut' | 'kept';
}

export interface SubtitleSettings {
  mode: SubtitleStyleMode;
  wordsPerChunk: 1 | 2 | 3 | 4 | 5;
  fontFamily: SubtitleFontFamily;
  fontSizePx: number;
  primaryColor: string;
  highlightColor: string;
  criticalColor: string;
  backdropStyle: 'dark_glass' | 'solid' | 'none';
  position: 'bottom' | 'middle' | 'top';
  animationStyle: 'rise' | 'pop' | 'fade';
}

export interface SmartVideoWordTiming {
  id: string;
  text: string;
  startSec: number;
  endSec: number;
  emphasis?: boolean;
  importance?: SubtitleWordImportance;
}

export interface SmartVideoScene {
  id: string;
  index: number;
  sourceStartSec: number;
  sourceEndSec: number;
  speed: number;
  excluded?: boolean;
  cutReason?: string;
  suggestedCutReason?: string;
  showPipInMotionFull?: boolean;
  pipCorner?: 'top_left' | 'top_right' | 'bottom_left' | 'bottom_right';
  speakerScale?: number;
  speakerPosX?: number;
  speakerPosY?: number;
  visualMode: SmartVideoVisualMode;
  spokenText: string;
  words: SmartVideoWordTiming[];
  keywords: string[];
  conceptNote: string;
  visualArchetype: VisualStoryArchetype;
  styleOverride?: ModernAnimationStyleId;
  cameraMovement?: CameraMovementType;
  graphicPosition: SceneVisualPosition;
  animationStartOffsetSec: number;
  animationDurationSec?: number;
  kicker: string;
  headline: string;
  subline: string;
  diagramNodes: string[];
  accentMetricLabel: string;
  svgIconId: SemanticIconId;
  emojis: SceneEmojiElement[];
  chartValues?: ChartDataPoint[];
  soundEvent: SceneSoundEvent;
  sfxGain: number;
  subtitleStyleOverride?: SubtitleStyleMode;
}

export interface SmartVideoScript {
  title: string;
  topicAngle: string;
  hook: string;
  problem: string;
  solution: string;
  closing: string;
  fullScript: string;
  estimatedDurationSec: number;
  dedupNotice?: string;
  freshSources?: Array<{ title: string; uri: string }>;
}

export interface SmartVideoMetadata {
  videoId: string;
  originalFilename: string;
  mediaUrl: string;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  fileSizeBytes: number;
}

export interface SmartVideoAudioSettings {
  noiseReduction: boolean;
  noiseReductionLevel?: 'gentle' | 'moderate';
  voiceClarity: boolean;
  bypassFilters?: boolean;
  sfxEnabled: boolean;
  sfxVolume: number;
  musicEnabled: boolean;
  musicVolume: number;
}

export interface SmartVideoProject {
  id: string;
  createdAt: string;
  title: string;
  topicAngle: string;
  credibilityLabel: CredibilityBadge;
  script?: SmartVideoScript;
  video?: SmartVideoMetadata;
  fullTranscript: string;
  transcriptWords?: SmartVideoWordTiming[];
  speechIssues?: SpeechIssueCandidate[];
  originalScenesSnapshot?: SmartVideoScene[];
  previewQuality?: 'fast' | 'balanced' | 'high';
  style: ModernAnimationStyleId;
  colorPalette: ColorPaletteId;
  subtitleSettings: SubtitleSettings;
  audioSettings: SmartVideoAudioSettings;
  scenes: SmartVideoScene[];
  editedAudioUrl?: string;
  rawEditedAudioUrl?: string;
  totalEditedDurationSec?: number;
  stepCompleted: number;
  dedupNotice?: string;
  freshSources?: Array<{ title: string; uri: string }>;
}

export interface StudioGalleryState {
  fiveStoryPacks: FiveStoryPack[];
  animatedStories: AnimatedStoryProject[];
  voiceStories: VoiceStoryProject[];
  smartVideoProjects?: SmartVideoProject[];
  recentTopics: string[];
  recentAnimationStyles: AnimationStyleId[];
}
