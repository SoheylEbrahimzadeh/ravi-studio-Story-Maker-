import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { GoogleGenAI } from '@google/genai';
import type { ContentBankEntry, StudioSection } from '../types/studio.ts';
import { normalizeAndRepairPersianText } from '../utils/persianTypography.ts';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const GALLERY_FILE = path.resolve(DATA_DIR, 'luxury-studio-gallery.json');
export const CONTENT_BANK_FILE = path.resolve(DATA_DIR, 'content-memory-bank.json');
const MAX_BANK_ENTRIES = 400;

export function assertInsideDir(baseDir: string, targetPath: string): void {
  const normalizedBase = baseDir.endsWith(path.sep) ? baseDir : `${baseDir}${path.sep}`;
  if (!targetPath.startsWith(normalizedBase)) {
    throw new Error('Invalid file path boundary.');
  }
}

export interface FreshTopicBrief {
  angle: string;
  briefInstruction: string;
  sources: Array<{ title: string; uri: string }>;
  discoveryMethod: 'live_search' | 'curated_pool' | 'user_hint';
}

export interface FreshPoolItem {
  id: string;
  category:
    | 'ai_agents'
    | 'workflow_automation'
    | 'software_sync'
    | 'laavin_retail'
    | 'dach_strategy'
    | 'it_ops';
  angle: string;
}

// 30 distinct, non-overlapping topic angles written in casual conversational Persian with joined می/نمی verbs
export const FRESH_TOPIC_POOL: FreshPoolItem[] = [
  {
    id: 'pool-01',
    category: 'ai_agents',
    angle: 'ایجنت‌های هوش مصنوعی با دسترسی محدود و تایید انسانی (Human-in-the-Loop) موقع تغییر قیمت و موجودی',
  },
  {
    id: 'pool-02',
    category: 'laavin_retail',
    angle: 'چالش واقعی اتصال پرینتر فیش، بارکدخوان و پنل وب توی فروش حضوری لاوین گالری',
  },
  {
    id: 'pool-03',
    category: 'software_sync',
    angle: 'جلوگیری از Overselling با رزرو لحظه‌ای موجودی سبد خرید بین سایت و صندوق فروشگاه',
  },
  {
    id: 'pool-04',
    category: 'workflow_automation',
    angle: 'اتصال مدل‌های زبانی به نرم‌افزارهای حسابداری و انبار قدیمی بدون اینکه کل سیستم رو از نو بسازیم',
  },
  {
    id: 'pool-05',
    category: 'software_sync',
    angle: 'ثبت رویدادمحور (Event-Driven) فروش و مرجوعی بین سایت، POS و داشبورد مدیریت',
  },
  {
    id: 'pool-06',
    category: 'dach_strategy',
    angle: 'حاکمیت داده و حریم خصوصی توی پروژه‌های هوش مصنوعی سازمانی برای بازار ایران و اروپا (DACH)',
  },
  {
    id: 'pool-07',
    category: 'it_ops',
    angle: 'طراحی داشبورد مدیریتی خلوت و کاربردی: فقط ۳ تا شاخصی که صاحب کسب‌وکار هر روز لازم داره',
  },
  {
    id: 'pool-08',
    category: 'it_ops',
    angle: 'پایش خودکار خطاهای همگام‌سازی موجودی و گزارش شفاف برای تیم فروش و انبار',
  },
  {
    id: 'pool-09',
    category: 'workflow_automation',
    angle: 'هزینه پنهان جزیره‌ای کار کردن نرم‌افزارها و اینکه چطور یه لایه Integration جلوی دوباره کاری رو میگیره',
  },
  {
    id: 'pool-10',
    category: 'ai_agents',
    angle: 'مدیریت هزینه توکن و کشینگ هوشمند توی ایجنت‌های پاسخگویی به مشتری تا هزینه ماهانه بالا نره',
  },
  {
    id: 'pool-11',
    category: 'ai_agents',
    angle: 'چرا یک ایجنت هوش مصنوعی بدون لاگ دقیق (Audit Trail) برای تصمیم‌های مالی خطرناکه',
  },
  {
    id: 'pool-12',
    category: 'laavin_retail',
    angle: 'مدیریت مرجوعی و تعویض کالای حضوری وقتی مشتری سفارش رو آنلاین ثبت کرده اما توی شعبه تحویل میده',
  },
  {
    id: 'pool-13',
    category: 'software_sync',
    angle: 'روش Idempotency توی وب‌هوک‌های پرداخت و سفارش تا با قطع و وصل اینترنت دو بار فاکتور ثبت نشه',
  },
  {
    id: 'pool-14',
    category: 'dach_strategy',
    angle: 'استانداردهای قراردادی و SLA توی تحویل پروژه‌های تحول دیجیتال به مدیران B2B',
  },
  {
    id: 'pool-15',
    category: 'workflow_automation',
    angle: 'اتوماسیون گزارش‌های روزانه انبار و ارسال هشدار کسری کالا فقط وقتی آستانه واقعی رد میشه',
  },
  {
    id: 'pool-16',
    category: 'ai_agents',
    angle: 'نقش حافظه کوتاه‌مدت و بلندمدت توی ایجنت‌های پشتیبانی و اینکه چی نباید ذخیره بشه',
  },
  {
    id: 'pool-17',
    category: 'laavin_retail',
    angle: 'چطور توی لاوین گالری تخفیف‌های فصلی همزمان روی قیمت سایت و بارکد صندوق اعمال میشه',
  },
  {
    id: 'pool-18',
    category: 'it_ops',
    angle: 'مهاجرت تدریجی از اکسل‌های پراکنده به سیستم مرکزی بدون اینکه کار تیم متوقف بشه',
  },
  {
    id: 'pool-19',
    category: 'software_sync',
    angle: 'مقایسه سینک زمان‌بندی‌شده (Polling) و لحظه‌ای (Webhook) برای موجودی فروشگاه‌های چندکاناله',
  },
  {
    id: 'pool-20',
    category: 'dach_strategy',
    angle: 'چرا مدیرهای فنی به جای ابزارهای شلوغ دنبال معماری ساده و قابل نگهداری میگردن',
  },
  {
    id: 'pool-21',
    category: 'workflow_automation',
    angle: 'دسته‌بندی خودکار تیکت‌ها و پیام‌های دایرکت مشتری قبل از اینکه به کارشناس ارجاع بشه',
  },
  {
    id: 'pool-22',
    category: 'ai_agents',
    angle: 'استفاده از مدل‌های سبک برای کارهای روتین و مدل‌های قوی فقط برای استدلال پیچیده (Model Routing)',
  },
  {
    id: 'pool-23',
    category: 'laavin_retail',
    angle: 'تفکیک موجودی انبار مرکزی، ویترین فروشگاه و سفارش‌های در حال بسته‌بندی توی داشبورد عملیات',
  },
  {
    id: 'pool-24',
    category: 'it_ops',
    angle: 'تست استرس و شبیه‌سازی ترافیک قبل از کمپین‌های فروش تا سایت و صندوق با هم قفل نکنن',
  },
  {
    id: 'pool-25',
    category: 'software_sync',
    angle: 'قفل خوش‌بینانه (Optimistic Locking) موقع ویرایش همزمان کالا توسط دوتا ادمین',
  },
  {
    id: 'pool-26',
    category: 'workflow_automation',
    angle: 'اتصال فرم‌های ورودی مشتریان B2B به CRM و ساخت خودکار پیش‌نویس پروپوزال فنی',
  },
  {
    id: 'pool-27',
    category: 'dach_strategy',
    angle: 'چطور بازگشت سرمایه (ROI) یه پروژه اتوماسیون رو قبل از کدنویسی دقیق محاسبه میکنیم',
  },
  {
    id: 'pool-28',
    category: 'ai_agents',
    angle: 'ارزیابی خروجی هوش مصنوعی (LLM Evals) قبل از اینکه مستقیم جلوی مشتری واقعی بره',
  },
  {
    id: 'pool-29',
    category: 'laavin_retail',
    angle: 'تحربه طراحی رابط کاربری سریع برای صندوقدار توی شلوغی آخر هفته با کمترین کلیک ممکن',
  },
  {
    id: 'pool-30',
    category: 'it_ops',
    angle: 'مستندسازی زنده معماری سیستم تا با تغییر برنامه‌نویس دانش فنی پروژه از بین نره',
  },
];

const FA_STOP_WORDS = new Set([
  'در', 'به', 'از', 'که', 'با', 'برای', 'این', 'یک', 'یه', 'و', 'را', 'رو', 'است', 'توی',
  'روی', 'های', 'ها', 'می', 'شد', 'شده', 'شود', 'میشه', 'نمیشه', 'میکنه', 'نمیکنه',
  'میتونه', 'میتونم', 'میتونیم', 'نمیدونیم', 'نمیخوایم', 'یا', 'اما', 'تا', 'اگر', 'هم',
  'خود', 'ما', 'شما', 'آن', 'اون', 'اونا', 'اینا', 'چند', 'کار', 'باید', 'وقتی', 'بعد',
  'قبل', 'چرا', 'چطور', 'کجا', 'فقط', 'خیلی', 'بدون', 'بین', 'تایید', 'استفاده', 'درباره',
  'اینکه', 'همه', 'هر', 'چه', 'دیگه', 'داره', 'دارن', 'باشه', 'نیست', 'هست', 'کرد', 'کردن',
  'کننده', 'شده', 'کنه', 'بشه', 'بده', 'بره', 'بیاد', 'گیری', 'سازی',
]);

// High-frequency brand/domain words that appear in almost every entry and should NOT trigger duplicate matches alone
const GENERIC_DOMAIN_WORDS = new Set([
  'هوش', 'مصنوعی', 'هوشمند', 'هوشمندسازی', 'لاوین', 'گالری', 'سیستم', 'سیستمهای',
  'کسب', 'وکار', 'کسبوکار', 'فناوری', 'دیجیتال', 'تحول', 'مدیریت', 'پروژه', 'محتوا',
  'استوری', 'واقعی', 'عملیات', 'فروش', 'فروشگاه', 'خرده', 'فروشی', 'خرده‌فروشی',
  'نرم', 'افزار', 'نرمافزار', 'فرآیند', 'فرآیندهای', 'ai', 'agent', 'agents',
  'build', 'public', 'in', 'laavin', 'gallery', 'story',
]);

// Canonicalize casual <-> formal verb forms and attached/spaced prefixes for similarity matching
const FORMAL_TO_CASUAL_CANONICAL: Array<[RegExp, string]> = [
  [/می‌?شود/g, 'میشه'],
  [/نمی‌?شود/g, 'نمیشه'],
  [/می‌?کند/g, 'میکنه'],
  [/نمی‌?کند/g, 'نمیکنه'],
  [/می‌?کنند/g, 'میکنن'],
  [/نمی‌?کنند/g, 'نمیکنن'],
  [/می‌?تواند/g, 'میتونه'],
  [/نمی‌?تواند/g, 'نمیتونه'],
  [/می‌?توانیم/g, 'میتونیم'],
  [/می‌?توانم/g, 'میتونم'],
  [/می‌?سازد/g, 'میسازه'],
  [/می‌?دهد/g, 'میده'],
  [/می‌?گیرد/g, 'میگیره'],
  [/می‌?خورد/g, 'میخوره'],
  [/می‌?ماند/g, 'میمونه'],
  [/نمی‌?خواهیم/g, 'نمیخوایم'],
  [/نمی‌?دانیم/g, 'نمیدونیم'],
  [/هستند/g, 'هستن'],
  [/است/g, 'هست'],
];

export function normalizeTextForMatch(input: string): string {
  let out = (input || '')
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/[\u200c\u200f]/g, '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [pattern, replacement] of FORMAL_TO_CASUAL_CANONICAL) {
    out = out.replace(pattern, replacement);
  }
  return out.replace(/\s+/g, ' ').trim();
}

export function extractKeywords(input: string, includeGeneric = false): string[] {
  const norm = normalizeTextForMatch(input);
  const tokens = norm.split(' ').filter((w) => {
    if (w.length < 2) return false;
    if (FA_STOP_WORDS.has(w)) return false;
    if (!includeGeneric && GENERIC_DOMAIN_WORDS.has(w)) return false;
    return true;
  });
  const unique = Array.from(new Set(tokens));
  if (!includeGeneric && unique.length < 2) {
    return extractKeywords(input, true).slice(0, 18);
  }
  return unique.slice(0, 18);
}

function extractBigrams(tokens: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < tokens.length - 1; i++) {
    out.push(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return Array.from(new Set(out));
}

export function computeContentFingerprint(title: string, topicAngle: string): string {
  const canonical = normalizeTextForMatch(`${title} ${topicAngle}`);
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex').slice(0, 24);
}

export function sanitizeExternalUrl(rawUri: unknown): string | null {
  if (typeof rawUri !== 'string') return null;
  const trimmed = rawUri.trim();
  if (!trimmed || trimmed.length > 800) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export async function readGallery(): Promise<Record<string, unknown> | null> {
  assertInsideDir(DATA_DIR, GALLERY_FILE);
  try {
    const raw = await fs.readFile(GALLERY_FILE, 'utf8');
    return JSON.parse(raw) as Record<string, unknown>;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'ENOENT') return null;
    throw err;
  }
}

export async function writeGallery(payload: unknown): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  assertInsideDir(DATA_DIR, GALLERY_FILE);
  const tmpFile = path.resolve(
    DATA_DIR,
    `gallery.${Date.now()}-${Math.random().toString(36).slice(2, 6)}.tmp`
  );
  assertInsideDir(DATA_DIR, tmpFile);
  await fs.writeFile(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
  await fs.rename(tmpFile, GALLERY_FILE);
}

export async function writeContentBank(entries: ContentBankEntry[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  assertInsideDir(DATA_DIR, CONTENT_BANK_FILE);
  const tmpFile = path.resolve(
    DATA_DIR,
    `bank.${Date.now()}-${Math.random().toString(36).slice(2, 6)}.tmp`
  );
  assertInsideDir(DATA_DIR, tmpFile);
  await fs.writeFile(tmpFile, JSON.stringify({ entries }, null, 2), 'utf8');
  await fs.rename(tmpFile, CONTENT_BANK_FILE);
}

function hydrateEntryDefaults(raw: ContentBankEntry): ContentBankEntry {
  const title = raw.title || '';
  const topicAngle = raw.topicAngle || title;
  return {
    ...raw,
    title,
    topicAngle,
    summary: raw.summary || topicAngle,
    keywords: extractKeywords(`${title} ${topicAngle} ${raw.summary || ''}`),
    executed: raw.executed ?? (raw.source === 'auto_generated' || raw.source === 'executed_export'),
    executedCount: typeof raw.executedCount === 'number' ? raw.executedCount : raw.executed === false ? 0 : 1,
    lastExecutedAt: raw.lastExecutedAt || raw.createdAt,
    contentFingerprint: raw.contentFingerprint || computeContentFingerprint(title, topicAngle),
  };
}

export async function readContentBank(): Promise<ContentBankEntry[]> {
  assertInsideDir(DATA_DIR, CONTENT_BANK_FILE);
  let entries: ContentBankEntry[] = [];
  let fileExists = false;

  try {
    const raw = await fs.readFile(CONTENT_BANK_FILE, 'utf8');
    const parsed = JSON.parse(raw) as { entries?: ContentBankEntry[] };
    if (Array.isArray(parsed?.entries)) {
      entries = parsed.entries.map(hydrateEntryDefaults);
      fileExists = true;
    }
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code !== 'ENOENT') throw err;
  }

  // Backfill any items saved in gallery that might be missing from content bank
  const gallery = await readGallery();
  if (gallery) {
    const seenIds = new Set(entries.map((e) => e.id));
    let added = false;

    const packs = Array.isArray(gallery.fiveStoryPacks)
      ? (gallery.fiveStoryPacks as Array<Record<string, unknown>>)
      : [];
    for (const p of packs) {
      const id = String(p.id || '');
      if (id && !seenIds.has(id)) {
        seenIds.add(id);
        const title = String(p.narrativeTitle || '');
        const topicAngle = String(p.topicAngle || title);
        entries.push(
          hydrateEntryDefaults({
            id,
            section: 'five_stories',
            source: 'auto_generated',
            title,
            topicAngle,
            summary: topicAngle,
            keywords: extractKeywords(`${title} ${topicAngle}`),
            createdAt: String(p.createdAt || new Date().toISOString()),
            executed: true,
          })
        );
        added = true;
      }
    }

    const anims = Array.isArray(gallery.animatedStories)
      ? (gallery.animatedStories as Array<Record<string, unknown>>)
      : [];
    for (const a of anims) {
      const id = String(a.id || '');
      if (id && !seenIds.has(id)) {
        seenIds.add(id);
        const title = String(a.title || '');
        const topicAngle = String(a.topicAngle || title);
        entries.push(
          hydrateEntryDefaults({
            id,
            section: 'animated_story',
            source: 'auto_generated',
            title,
            topicAngle,
            summary: topicAngle,
            keywords: extractKeywords(`${title} ${topicAngle}`),
            createdAt: String(a.createdAt || new Date().toISOString()),
            executed: true,
          })
        );
        added = true;
      }
    }

    const voices = Array.isArray(gallery.voiceStories)
      ? (gallery.voiceStories as Array<Record<string, unknown>>)
      : [];
    for (const v of voices) {
      const id = String(v.id || '');
      if (id && !seenIds.has(id)) {
        seenIds.add(id);
        const title = String(v.title || '');
        const topicAngle = String(v.topicAngle || title);
        entries.push(
          hydrateEntryDefaults({
            id,
            section: 'voice_story',
            source: 'auto_generated',
            title,
            topicAngle,
            summary: topicAngle,
            keywords: extractKeywords(`${title} ${topicAngle}`),
            createdAt: String(v.createdAt || new Date().toISOString()),
            executed: true,
          })
        );
        added = true;
      }
    }

    const smartVideos = Array.isArray(gallery.smartVideoProjects)
      ? (gallery.smartVideoProjects as Array<Record<string, unknown>>)
      : [];
    for (const sv of smartVideos) {
      const id = String(sv.id || '');
      if (id && !seenIds.has(id)) {
        seenIds.add(id);
        const title = String(sv.title || '');
        const topicAngle = String(sv.topicAngle || title);
        entries.push(
          hydrateEntryDefaults({
            id,
            section: 'smart_video_edit',
            source: 'auto_generated',
            title,
            topicAngle,
            summary: topicAngle,
            keywords: extractKeywords(`${title} ${topicAngle}`),
            createdAt: String(sv.createdAt || new Date().toISOString()),
            executed: true,
          })
        );
        added = true;
      }
    }

    if (added || !fileExists) {
      entries.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      await writeContentBank(entries.slice(0, MAX_BANK_ENTRIES));
    }
  }

  return entries;
}

export function findMatchingBankEntry(
  candidateText: string,
  entries: ContentBankEntry[]
): ContentBankEntry | null {
  const clean = normalizeTextForMatch(candidateText);
  if (!clean || clean.length < 4) return null;

  const candidateFingerprint = crypto
    .createHash('sha256')
    .update(clean, 'utf8')
    .digest('hex')
    .slice(0, 24);
  const candidateSpecific = extractKeywords(candidateText, false);
  const candidateBigrams = extractBigrams(candidateSpecific);

  for (const entry of entries) {
    if (entry.contentFingerprint && entry.contentFingerprint === candidateFingerprint) {
      return entry;
    }

    const entryTitleNorm = normalizeTextForMatch(entry.title);
    const entryAngleNorm = normalizeTextForMatch(entry.topicAngle);
    const entryCombinedNorm = normalizeTextForMatch(`${entry.title} ${entry.topicAngle}`);

    if (!entryCombinedNorm) continue;

    if (
      entryTitleNorm === clean ||
      entryAngleNorm === clean ||
      entryCombinedNorm === clean ||
      (clean.length >= 14 &&
        (entryCombinedNorm.includes(clean) ||
          (entryTitleNorm.length >= 12 && clean.includes(entryTitleNorm)) ||
          (entryAngleNorm.length >= 14 && clean.includes(entryAngleNorm))))
    ) {
      return entry;
    }

    const entrySpecific = extractKeywords(
      `${entry.title} ${entry.topicAngle} ${entry.summary || ''}`,
      false
    );

    if (candidateSpecific.length >= 2 && entrySpecific.length >= 2) {
      const entrySet = new Set(entrySpecific);
      let hits = 0;
      for (const tok of candidateSpecific) {
        if (entrySet.has(tok)) hits++;
      }
      const minLen = Math.min(candidateSpecific.length, entrySpecific.length);
      const overlap = hits / minLen;

      // Strong phrase / bigram check + high distinctive keyword overlap
      const entryBigrams = new Set(extractBigrams(entrySpecific));
      let bigramHits = 0;
      for (const bg of candidateBigrams) {
        if (entryBigrams.has(bg)) bigramHits++;
      }

      if ((overlap >= 0.55 && hits >= 3) || (hits >= 2 && minLen <= 3 && overlap >= 0.65) || (bigramHits >= 2 && hits >= 2)) {
        return entry;
      }
    }
  }
  return null;
}

export async function appendContentBankEntry(
  entry: Omit<ContentBankEntry, 'id' | 'createdAt' | 'keywords'> & {
    id?: string;
    extraText?: string;
  }
): Promise<ContentBankEntry[]> {
  const existing = await readContentBank();
  const now = new Date().toISOString();
  const cleanTitle = entry.title.trim().slice(0, 200);
  const cleanAngle = (entry.topicAngle || cleanTitle).trim().slice(0, 300);
  const cleanSummary = (entry.summary || cleanAngle).trim().slice(0, 500);
  const fingerprint = computeContentFingerprint(cleanTitle, cleanAngle);

  const nextEntry: ContentBankEntry = {
    id: entry.id || `bank-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    section: entry.section,
    source: entry.source,
    title: cleanTitle,
    topicAngle: cleanAngle,
    summary: cleanSummary,
    keywords: extractKeywords(`${cleanTitle} ${cleanAngle} ${cleanSummary} ${entry.extraText ?? ''}`),
    createdAt: now,
    executed: entry.executed ?? true,
    lastExecutedAt: entry.lastExecutedAt || now,
    executedCount: typeof entry.executedCount === 'number' ? entry.executedCount : 1,
    contentFingerprint: fingerprint,
    freshSources: entry.freshSources,
  };

  const normNew = normalizeTextForMatch(`${nextEntry.title} ${nextEntry.topicAngle}`);
  const deduped = existing.filter((e) => {
    if (e.id === nextEntry.id) return false;
    if (e.contentFingerprint === fingerprint) return false;
    const normOld = normalizeTextForMatch(`${e.title} ${e.topicAngle}`);
    return normOld !== normNew;
  });

  const updated = [nextEntry, ...deduped].slice(0, MAX_BANK_ENTRIES);
  await writeContentBank(updated);
  return updated;
}

export async function bulkAddManualBankEntries(
  rawLines: string[],
  section: StudioSection | 'manual' = 'manual'
): Promise<{ entries: ContentBankEntry[]; addedCount: number; skippedCount: number }> {
  const existing = await readContentBank();
  const currentList = [...existing];
  let addedCount = 0;
  let skippedCount = 0;

  for (const raw of rawLines) {
    const cleaned = raw.replace(/^[-•*\d۰-۹.)\s]+/, '').trim().slice(0, 220);
    if (cleaned.length < 3) continue;

    const dup = findMatchingBankEntry(cleaned, currentList);
    if (dup) {
      skippedCount++;
      continue;
    }

    const now = new Date().toISOString();
    const newEntry: ContentBankEntry = {
      id: `bank-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      section,
      source: 'user_input',
      title: cleaned,
      topicAngle: cleaned,
      summary: cleaned,
      keywords: extractKeywords(cleaned),
      createdAt: now,
      executed: true,
      lastExecutedAt: now,
      executedCount: 1,
      contentFingerprint: computeContentFingerprint(cleaned, cleaned),
    };
    currentList.unshift(newEntry);
    addedCount++;
  }

  const trimmed = currentList.slice(0, MAX_BANK_ENTRIES);
  if (addedCount > 0) {
    await writeContentBank(trimmed);
  }
  return { entries: trimmed, addedCount, skippedCount };
}

export async function markBankEntryExecuted(params: {
  id?: string;
  section: StudioSection;
  title: string;
  topicAngle?: string;
  summary?: string;
}): Promise<ContentBankEntry[]> {
  const existing = await readContentBank();
  const now = new Date().toISOString();
  const title = (params.title || '').trim().slice(0, 200);
  const topicAngle = (params.topicAngle || title).trim().slice(0, 300);

  let matchedIdx = params.id ? existing.findIndex((e) => e.id === params.id) : -1;
  if (matchedIdx === -1 && title) {
    const matched = findMatchingBankEntry(`${title} ${topicAngle}`, existing);
    if (matched) {
      matchedIdx = existing.findIndex((e) => e.id === matched.id);
    }
  }

  if (matchedIdx >= 0) {
    const target = existing[matchedIdx];
    const updatedEntry: ContentBankEntry = {
      ...target,
      executed: true,
      lastExecutedAt: now,
      executedCount: (target.executedCount ?? 0) + 1,
      summary: params.summary ? params.summary.slice(0, 500) : target.summary,
    };
    const next = [updatedEntry, ...existing.filter((_, i) => i !== matchedIdx)];
    await writeContentBank(next);
    return next;
  }

  if (!title) return existing;

  return appendContentBankEntry({
    id: params.id,
    section: params.section,
    source: 'executed_export',
    title,
    topicAngle,
    summary: params.summary || topicAngle,
    executed: true,
    lastExecutedAt: now,
    executedCount: 1,
  });
}

function selectPoolAngleAvoidingBank(
  bankEntries: ContentBankEntry[],
  extraExcludedTexts: string[] = []
): FreshPoolItem {
  const tempExclusions: ContentBankEntry[] = [
    ...bankEntries,
    ...extraExcludedTexts.map((t, i) => ({
      id: `tmp-ex-${i}`,
      section: 'manual' as const,
      source: 'user_input' as const,
      title: t,
      topicAngle: t,
      summary: t,
      keywords: extractKeywords(t),
      createdAt: '',
    })),
  ];

  const unused = FRESH_TOPIC_POOL.filter(
    (item) => findMatchingBankEntry(item.angle, tempExclusions) === null
  );

  const pool = unused.length > 0 ? unused : FRESH_TOPIC_POOL;
  // Prefer variety: pick randomly among the top unused items
  return pool[Math.floor(Math.random() * pool.length)];
}

let groundingQuotaCooldownUntil = 0;

export async function discoverFreshTopicWithGrounding(params: {
  ai: GoogleGenAI | null;
  bankEntries: ContentBankEntry[];
  section: StudioSection;
  userHint: string;
  matchedExisting: ContentBankEntry | null;
}): Promise<FreshTopicBrief> {
  const { ai, bankEntries, section, userHint, matchedExisting } = params;
  const todayStr = new Date().toISOString().slice(0, 10);

  // If the user gave a genuinely fresh non-duplicate hint, keep it as primary
  if (userHint && !matchedExisting) {
    return {
      angle: userHint,
      briefInstruction: `تمرکز درخواستی کاربر: ${userHint}`,
      sources: [],
      discoveryMethod: 'user_hint',
    };
  }

  const recentBanned = bankEntries
    .slice(0, 28)
    .map((e) => `«${e.title}»`)
    .join('، ');

  // Try live Google Search grounding first for genuinely up-to-date 2025/2026 trends
  if (ai && Date.now() >= groundingQuotaCooldownUntil) {
    try {
      const sectionFocusFa =
        section === 'five_stories'
          ? '۵ اسلاید آموزشی اینستاگرام'
          : section === 'animated_story'
          ? 'ویدیوی موشن گرافیک کوتاه'
          : section === 'smart_video_edit'
          ? 'ویدیوی آموزشی جلوی دوربین همراه با موشن گرافیک'
          : 'روایت صوتی خودمونی برای کارآفرین‌ها';

      const searchPrompt = `
تاریخ امروز ${todayStr} است. با جستجوی وب، فقط یک ایده و زاویه کاربردی و جدید (ترند ۲۰۲۵ یا ۲۰۲۶) برای یک ${sectionFocusFa} درباره هوش مصنوعی کاربردی، AI Agents، اتوماسیون کسب‌وکار، یکپارچه‌سازی سیستم‌های فروش (Online Store + POS + داشبورد مدیریت مثل لاوین گالری) یا مهندسی نرم‌افزار B2B پیدا کن.
${matchedExisting ? `موضوع تکراری کاربر که اصلاً نباید انتخاب بشه: «${matchedExisting.title}». یه موضوع کاملاً متمایز بیار.` : ''}
این موضوعات قبلاً ساخته شدن و کاملاً ممنوع هستن: ${recentBanned || 'نداره'}.

خروجی رو فقط در ۱ تا ۲ خط کوتاه به فارسی خودمونی بنویس (بدون مقدمه‌چینی، بدون بولت و بدون فعل جدا مثل می‌تونم — بنویس میتونم، میشه، میکنه).
`.trim();

      let searchResponse;
      try {
        searchResponse = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: searchPrompt,
          config: {
            tools: [{ googleSearch: {} }],
          },
        });
      } catch (primaryErr) {
        const primaryMsg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        if (
          primaryMsg.includes('429') ||
          primaryMsg.includes('RESOURCE_EXHAUSTED') ||
          primaryMsg.toLowerCase().includes('quota')
        ) {
          throw primaryErr;
        }
        searchResponse = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: searchPrompt,
          config: {
            tools: [{ googleSearch: {} }],
          },
        });
      }

      const rawAngle = normalizeAndRepairPersianText((searchResponse.text ?? '').trim())
        .replace(/^[-•*\d۰-۹.)\s]+/, '')
        .split('\n')[0]
        .trim();

      if (rawAngle.length >= 16 && rawAngle.length <= 280) {
        const overlapsBank = findMatchingBankEntry(rawAngle, bankEntries);
        if (!overlapsBank) {
          const chunks =
            searchResponse.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
          const sourcesMap = new Map<string, { title: string; uri: string }>();
          for (const chunk of chunks) {
            const web = (chunk as { web?: { uri?: string; title?: string } })?.web;
            const safeUri = sanitizeExternalUrl(web?.uri);
            if (safeUri && !sourcesMap.has(safeUri)) {
              const title = String(web?.title || 'منبع وب').trim().slice(0, 90);
              sourcesMap.set(safeUri, { title, uri: safeUri });
            }
            if (sourcesMap.size >= 4) break;
          }

          return {
            angle: rawAngle,
            briefInstruction: matchedExisting
              ? `تاریخ روز: ${todayStr}. موضوع قبلی «${matchedExisting.title}» توی بانک محتوا ثبت شده و نباید تکرار بشه؛ به جایش این موضوع جدید و به‌روز پیدا شده از وب رو بساز: ${rawAngle}`
              : `تاریخ روز: ${todayStr}. موضوع تازه و به‌روز پیدا شده برای امروز: ${rawAngle}`,
            sources: Array.from(sourcesMap.values()),
            discoveryMethod: 'live_search',
          };
        }
      }
    } catch (err) {
      // Gracefully fall back to curated pool if rate-limited (429) or transient error
      const msg = err instanceof Error ? err.message : String(err);
      const isQuota =
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.toLowerCase().includes('quota');
      if (isQuota) {
        groundingQuotaCooldownUntil = Date.now() + 5 * 60_000;
      } else {
        console.warn('Live search grounding fallback:', msg.slice(0, 180));
      }
    }
  }

  const picked = selectPoolAngleAvoidingBank(bankEntries);
  return {
    angle: picked.angle,
    briefInstruction: matchedExisting
      ? `تاریخ روز: ${todayStr}. موضوع قبلی «${matchedExisting.title}» قبلاً ساخته شده و نباید تکرار بشه؛ به جایش روی این زاویه جدید و به‌روز کار کن: ${picked.angle}`
      : `تاریخ روز: ${todayStr}. زاویه تازه و غیرتکراری پیشنهادی: ${picked.angle}`,
    sources: [],
    discoveryMethod: 'curated_pool',
  };
}

export function buildBankExclusionsPromptBlock(
  bankEntries: ContentBankEntry[],
  recentTopics: string[] = []
): string {
  const combined = Array.from(
    new Set([
      ...bankEntries.slice(0, 50).map((e) => {
        const tag = e.executed ? ' [تولید و اجرا شده]' : '';
        return `${e.title} (${e.topicAngle})${tag}`;
      }),
      ...recentTopics.slice(0, 15),
    ])
  ).slice(0, 55);

  return combined.join(' | ') || 'ندارد';
}

export function pickReplacementAngleOnDuplicate(
  bankEntries: ContentBankEntry[],
  generatedText: string
): FreshPoolItem {
  return selectPoolAngleAvoidingBank(bankEntries, [generatedText]);
}
