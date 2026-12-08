import type { StudioGalleryState } from '../types/studio.ts';
import { parseJsonSafely } from './safeFetchJson.ts';

const GALLERY_LOCAL_KEY = 'ravi_luxury_studio_gallery_v1';

export function createEmptyGallery(): StudioGalleryState {
  return {
    fiveStoryPacks: [],
    animatedStories: [],
    voiceStories: [],
    smartVideoProjects: [],
    recentTopics: [],
    recentAnimationStyles: [],
  };
}

export function loadLocalGallery(): StudioGalleryState | null {
  try {
    const raw = localStorage.getItem(GALLERY_LOCAL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StudioGalleryState>;
    if (
      Array.isArray(parsed.fiveStoryPacks) &&
      Array.isArray(parsed.animatedStories) &&
      Array.isArray(parsed.voiceStories)
    ) {
      return {
        fiveStoryPacks: parsed.fiveStoryPacks,
        animatedStories: parsed.animatedStories,
        voiceStories: parsed.voiceStories,
        smartVideoProjects: Array.isArray(parsed.smartVideoProjects)
          ? parsed.smartVideoProjects
          : [],
        recentTopics: Array.isArray(parsed.recentTopics) ? parsed.recentTopics : [],
        recentAnimationStyles: Array.isArray(parsed.recentAnimationStyles)
          ? parsed.recentAnimationStyles
          : [],
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLocalGallery(gallery: StudioGalleryState): void {
  try {
    localStorage.setItem(GALLERY_LOCAL_KEY, JSON.stringify(gallery));
  } catch {
    // ignore storage quota errors
  }
}

export async function loadInitialGallery(): Promise<StudioGalleryState> {
  const local = loadLocalGallery();
  try {
    const res = await fetch('/api/gallery');
    if (res.ok) {
      const data = await parseJsonSafely<{ gallery?: StudioGalleryState | null }>(
        res,
        'خطا در بارگذاری گالری.'
      );
      if (
        data.gallery &&
        Array.isArray(data.gallery.fiveStoryPacks) &&
        Array.isArray(data.gallery.animatedStories) &&
        Array.isArray(data.gallery.voiceStories)
      ) {
        const hydrated: StudioGalleryState = {
          ...data.gallery,
          smartVideoProjects: Array.isArray(data.gallery.smartVideoProjects)
            ? data.gallery.smartVideoProjects
            : [],
        };
        saveLocalGallery(hydrated);
        return hydrated;
      }
    }
  } catch {
    // fallback to local
  }
  return local ?? createEmptyGallery();
}

export async function saveGalleryToServer(gallery: StudioGalleryState): Promise<void> {
  saveLocalGallery(gallery);
  try {
    await fetch('/api/gallery', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(gallery),
    });
  } catch {
    // non-fatal
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
