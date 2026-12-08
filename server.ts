import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  AnimatedStoryProject,
  ContentBankEntry,
  SmartVideoAudioSettings,
  SmartVideoMetadata,
  SmartVideoProject,
  SmartVideoScene,
  StoryImageSlide,
  StoryLayoutVariant,
  StudioSection,
} from './src/types/studio.ts';
import {
  DATA_DIR,
  appendContentBankEntry,
  assertInsideDir,
  buildBankExclusionsPromptBlock,
  bulkAddManualBankEntries,
  discoverFreshTopicWithGrounding,
  findMatchingBankEntry,
  markBankEntryExecuted,
  pickReplacementAngleOnDuplicate,
  readContentBank,
  readGallery,
  writeContentBank,
  writeGallery,
} from './src/server/contentBank.ts';
import {
  cleanupRenderJob,
  getRenderJob,
  getRenderJobWavPath,
  startAnimatedMp4RenderJob,
} from './src/server/remotionRenderer.ts';
import {
  getStoryImageFilePath,
  renderFiveStorySlidesPngs,
  renderStorySlidePngToFile,
  validateAndRepairStorySlide,
} from './src/server/storySlideRenderer.ts';
import {
  analyzeSmartVideoWithGemini,
  appendChunkToVideoUpload,
  autoCleanSmartVideoScenes,
  buildEditedSmartVideoAudio,
  cleanupSmartExportJob,
  finishChunkedVideoUpload,
  getChunkedVideoUploadStatus,
  getEditedAudioPath,
  getOrExtractThumbnail,
  getSmartAnalyzeJob,
  getSmartExportJob,
  getVideoMediaPath,
  handleRawVideoUpload,
  initChunkedVideoUpload,
  serveFileWithHttpRange,
  startSmartVideoAnalyzeJob,
  startSmartVideoMp4RenderJob,
  waitForChunkedVideoUploadUpdate,
  waitForSmartAnalyzeUpdate,
  waitForSmartExportUpdate,
} from './src/server/smartVideoEngine.ts';
import {
  SAMPLE_RATE,
  computeWaveformPeaks,
  decodeWavBufferToStereo,
  ensureSoundLibraryReady,
  getSoundLibraryWithPeaks,
  getSoundWavPath,
} from './src/server/soundLibrary.ts';
import {
  VOICE_OVER_DIR,
  mixAnimatedStoryAudioWav,
  resolveVoiceOverPath,
} from './src/server/soundMixer.ts';
import { normalizeAnimatedProject } from './src/utils/motionPresets.ts';
import {
  SOUND_ASSET_MAP,
  SOUND_CATEGORY_LABELS,
  SOUND_LIBRARY_CATALOG,
  STYLE_SOUND_IDENTITIES,
  buildDefaultAudioTimeline,
  getSoundAssetMeta,
  getStyleSoundIdentity,
} from './src/utils/soundCatalog.ts';
import { normalizeAndRepairPersianText } from './src/utils/persianTypography.ts';

const execFileAsync = promisify(execFile);

const PORT = 3000;
const TMP_VIDEO_DIR = path.resolve(DATA_DIR, 'tmp-video');

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}



function isRetryableModelError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('ECONNRESET') ||
    msg.includes('ETIMEDOUT')
  );
}

async function generateContentWithRetry(
  params: Parameters<GoogleGenAI['models']['generateContent']>[0]
) {
  const ai = getGeminiClient();
  const attempts: Array<{ model: string; delayMs: number }> = [
    { model: params.model, delayMs: 0 },
    { model: 'gemini-3.1-flash-lite', delayMs: 350 },
    { model: 'gemini-3.1-flash-lite', delayMs: 1200 },
  ];

  let lastErr: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    if (attempt.delayMs > 0) {
      await new Promise((r) => setTimeout(r, attempt.delayMs));
    }
    try {
      return await ai.models.generateContent({
        ...params,
        model: attempt.model,
      });
    } catch (err) {
      lastErr = err;
      if (!isRetryableModelError(err) || i === attempts.length - 1) {
        throw err;
      }
    }
  }
  throw lastErr;
}



function extractGeminiError(err: unknown): { status: number; message: string } {
  const raw =
    err instanceof Error ? err.message : 'خطای نامشخص در ارتباط با سرویس هوش مصنوعی';

  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'کلید API معتبر نیست یا دسترسی ندارد. لطفاً بخش Settings > Secrets را بررسی کنید.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'محدودیت نرخ درخواست سرویس هوش مصنوعی فعال شده است. لطفاً کمی بعد تلاش کنید.',
    };
  }
  if (
    raw.includes('503') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('high demand')
  ) {
    return {
      status: 503,
      message:
        'سرویس هوش مصنوعی در این لحظه با ترافیک بالا روبه‌روست (۵۰۳). چند ثانیه صبر کرده و دوباره کلیک کنید.',
    };
  }
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 500,
      message: 'کلید GEMINI_API_KEY روی سرور تنظیم نشده است.',
    };
  }
  return { status: 500, message: 'خطا در ارتباط با سرویس هوش مصنوعی. لطفاً دوباره تلاش کنید.' };
}

const BRAND_CORE_INSTRUCTION = `
شما کارگردان محتوای ارشد و طراح روایت استوری اینستاگرام برای یک «مشاور تحول دیجیتال و هوش مصنوعی (Digital Transformation & AI Consultant)» با پیشینه مهندسی نرم‌افزار و مدیریت پروژه IT هستید.

حوزه‌های تخصصی و محتوایی:
- هوش مصنوعی کاربردی و AI Agents
- تحول دیجیتال و بهینه‌سازی گردش‌کار کسب‌وکار
- اتوماسیون فرآیندهای سازمانی
- معماری نرم‌افزار و یکپارچه‌سازی سیستم‌ها
- پروژه‌های واقعی فناوری و Build in Public
- حل مسائل واقعی کسب‌وکار از طریق فناوری

پروژه محوری Build in Public — Laavin Gallery (لاوین گالری):
- پروژه واقعی فناوری خرده‌فروشی با ۳ بخش به‌هم‌پیوسته:
  1) Online Store (فروشگاه آنلاین)
  2) POS (صندوق فروش حضوری شامل حالت آفلاین)
  3) Management Dashboard (داشبورد مدیریت کالا، انبار، پرسنل و عملیات)
- مسئله محوری: همگام‌سازی موجودی مشترک بین فروش آنلاین و حضوری و جلوگیری از Overselling.
- هرگز لاوین گالری را فقط به عنوان یک فروشگاه اینترنتی معرفی نکنید.

قانون دقت و اعتبار (اجباری):
- بین قابلیت‌های «اجرا و راستی‌آزمایی شده»، «در حال توسعه»، «تحلیل فنی» و «مثال فرضی» تفکیک شفاف قائل شوید.
- هرگز آمار ساختگی، درصد رشد درآمد تخیلی، بنچمارک اختراعی یا ادعای تکمیل ویژگی‌های در حال توسعه ننویسید. اگر موردی در دست توسعه است، صراحتاً با عباراتی مثل «در حال توسعه»، «در حال بررسی» یا «در یک سناریوی فرضی» بنویسید.

لحن و زبان (بسیار مهم — حتماً رعایت کن):
- متن‌ها در هر سه بخش (استوری‌های تصویری، استوری انیمیشنی و روایت صوتی) باید کاملاً خودمونی، محاوره‌ای، امروزی و زنده نوشته بشن — اصلاً کتابی، رسمی و اداری ننویس!
- جای واژه‌ها و فعل‌های کتابی، همیشه معادل خودمونی و گفتاری‌شون رو بنویس:
  - به جای «می‌شود / می‌شود» بنویس «میشه» و به جای «نمی‌شود» بنویس «نمیشه»
  - به جای «می‌کند / می‌کند» بنویس «میکنه» و به جای «نمی‌کند» بنویس «نمیکنه»
  - به جای «می‌تواند / می‌تواند» بنویس «میتونه»، «می‌توانیم» -> «میتونیم»، «می‌توانم» -> «میتونم»
  - به جای «می‌سازد» بنویس «میسازه»، به جای «نمی‌خواهیم» بنویس «نمیخوایم»، به جای «نمی‌دانیم» بنویس «نمیدونیم»
  - به جای «است» در آخر جمله از لحن گفتاری استفاده کن (مثلاً «این شکلیه»، «خیلی مهمه»، «جواب نمیده»)
  - به جای «را» بنویس «رو» (مثلاً «سفارش رو ثبت میکنه»، «کارها رو راحت میکنه»)
  - به جای «آن‌ها / این‌ها» بنویس «اونا / اینا»، به جای «بسیار» بنویس «خیلی»، به جای «یک» در جای محاوره‌ای بنویس «یه»
  - کلمات کتابی مثل «می‌باشد»، «جهت انجام»، «به‌منظور»، «لذا»، «بدین ترتیب»، «در راستای»، «موجب»، «رویکرد»، «بهره‌گیری» به هیچ وجه مجاز نیستند!
- قانون چسبیده نوشتن فعل‌های «می» و «نمی» (بسیار مهم):
  هر فعلی که اولش «می» یا «نمی» داره رو حتماً کاملاً چسبیده به ادامه کلمه بنویس (بدون فاصله و بدون نیم‌فاصله): مثلاً «میتونم»، «میتونه»، «میتونیم»، «میشه»، «نمیشه»، «میکنه»، «نمیکنه»، «میسازه»، «نمیخوایم»، «نمیدونیم»، «میگیره». هرگز به صورت «می‌تونم» یا «می تونم» ننویس!
- لحن هم‌زمان حرفه‌ای، باهوش و محترمانه باشه؛ مثل صحبت خودمونی اما دقیق یک مشاور کاربلد تحول دیجیتال با یه مدیر یا صاحب کسب‌وکار.
- تمام اعداد داخل متن‌های فارسی رو حتماً با رقم فارسی بنویس (۰ ۱ ۲ ۳ ۴ ۵ ۶ ۷ ۸ ۹) و از ارقام انگلیسی وسط جمله فارسی استفاده نکن.
- اصطلاحات فنی انگلیسی (مثل AI Agent، POS، Sync، Workflow، Overselling) رو طبیعی توی جمله بیار.
- مطلقاً از جملات انگیزشی کلیشه‌ای، ایموجی‌های پراکنده و شعارهای تبلیغاتی ارزان پرهیز کن.
`.trim();

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '15mb' }));
  void ensureSoundLibraryReady().catch((err) => {
    console.error('Sound library init error:', err);
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/gallery', async (_req: Request, res: Response) => {
    try {
      const gallery = await readGallery();
      res.json({ gallery });
    } catch (err) {
      console.error('Failed to read gallery:', err);
      res.status(500).json({ error: 'خطا در خواندن گالری ذخیره‌شده.' });
    }
  });

  app.put('/api/gallery', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (
        !body ||
        !Array.isArray(body.fiveStoryPacks) ||
        !Array.isArray(body.animatedStories) ||
        !Array.isArray(body.voiceStories)
      ) {
        res.status(400).json({ error: 'ساختار داده گالری معتبر نیست.' });
        return;
      }
      await writeGallery(body);
      res.json({ ok: true });
    } catch (err) {
      console.error('Failed to write gallery:', err);
      res.status(500).json({ error: 'خطا در ذخیره‌سازی گالری.' });
    }
  });

  // Persistent Content Memory Bank APIs across all 3 sections
  app.get('/api/content-bank', async (_req: Request, res: Response) => {
    try {
      const entries = await readContentBank();
      res.json({ entries });
    } catch (err) {
      console.error('Failed to read content bank:', err);
      res.status(500).json({ error: 'خطا در خواندن بانک محتوا.' });
    }
  });

  app.post('/api/content-bank', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        title?: string;
        topicAngle?: string;
        summary?: string;
        bulkText?: string;
        titles?: string[];
        section?: ContentBankEntry['section'];
      };

      const validSections = new Set<ContentBankEntry['section']>([
        'five_stories',
        'animated_story',
        'voice_story',
        'smart_video_edit',
        'manual',
      ]);
      const section: ContentBankEntry['section'] =
        body?.section && validSections.has(body.section) ? body.section : 'manual';

      const bulkLines = Array.isArray(body?.titles)
        ? body.titles.map(String)
        : typeof body?.bulkText === 'string'
        ? body.bulkText.split(/\r?\n/)
        : null;

      if (bulkLines && bulkLines.length > 0) {
        const result = await bulkAddManualBankEntries(bulkLines, section);
        if (result.addedCount === 0 && result.skippedCount === 0) {
          res.status(400).json({ error: 'حداقل یک موضوع معتبر وارد کنید.' });
          return;
        }
        res.json(result);
        return;
      }

      const title = typeof body?.title === 'string' ? body.title.trim() : '';
      const topicAngle = typeof body?.topicAngle === 'string' ? body.topicAngle.trim() : title;
      if (!title && !topicAngle) {
        res.status(400).json({ error: 'لطفاً عنوان یا متن موضوع را وارد کنید.' });
        return;
      }

      const existing = await readContentBank();
      const dup = findMatchingBankEntry(`${title} ${topicAngle}`, existing);
      if (dup) {
        res.json({
          entries: existing,
          addedCount: 0,
          skippedCount: 1,
          duplicateOf: dup.title,
        });
        return;
      }

      const entries = await appendContentBankEntry({
        section,
        source: 'user_input',
        title: title || topicAngle,
        topicAngle: topicAngle || title,
        summary: typeof body?.summary === 'string' ? body.summary.trim() : topicAngle,
        executed: true,
        executedCount: 1,
      });
      res.json({ entries, addedCount: 1, skippedCount: 0 });
    } catch (err) {
      console.error('Failed to add content bank entry:', err);
      res.status(500).json({ error: 'خطا در ثبت موضوع در بانک محتوا.' });
    }
  });

  app.post('/api/content-bank/mark-executed', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        id?: string;
        section?: StudioSection;
        title?: string;
        topicAngle?: string;
        summary?: string;
      };
      const allowedSections = new Set<StudioSection>([
        'five_stories',
        'animated_story',
        'voice_story',
        'smart_video_edit',
      ]);
      const section: StudioSection =
        body?.section && allowedSections.has(body.section) ? body.section : 'five_stories';
      const title = typeof body?.title === 'string' ? body.title.trim() : '';
      if (!title && !body?.id) {
        res.status(400).json({ error: 'اطلاعات مورد اجراشده ناقص است.' });
        return;
      }
      const entries = await markBankEntryExecuted({
        id: typeof body?.id === 'string' ? body.id.trim() : undefined,
        section,
        title,
        topicAngle: typeof body?.topicAngle === 'string' ? body.topicAngle.trim() : title,
        summary: typeof body?.summary === 'string' ? body.summary.trim() : undefined,
      });
      res.json({ ok: true, entries });
    } catch (err) {
      console.error('mark-executed error:', err);
      res.status(500).json({ error: 'خطا در ثبت اجرای محتوا در بانک.' });
    }
  });

  app.delete('/api/content-bank/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id || '').trim();
      if (!id) {
        res.status(400).json({ error: 'شناسه معتبر نیست.' });
        return;
      }
      const entries = await readContentBank();
      const remaining = entries.filter((e) => e.id !== id);
      await writeContentBank(remaining);
      res.json({ entries: remaining });
    } catch (err) {
      console.error('Failed to delete content bank entry:', err);
      res.status(500).json({ error: 'خطا در حذف مورد از بانک محتوا.' });
    }
  });

  // Section 1: Generate 5 connected luxury Instagram story slides
  app.post('/api/studio/generate-five-stories', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        topicHint?: string;
        recentTopics?: string[];
      };

      const userHint = typeof body?.topicHint === 'string' ? body.topicHint.trim() : '';
      const bankEntries = await readContentBank();
      const matchedExisting = userHint
        ? findMatchingBankEntry(userHint, bankEntries)
        : null;

      let aiClient: GoogleGenAI | null = null;
      try {
        aiClient = getGeminiClient();
      } catch {
        aiClient = null;
      }

      const freshBrief = await discoverFreshTopicWithGrounding({
        ai: aiClient,
        bankEntries,
        section: 'five_stories',
        userHint,
        matchedExisting,
      });

      const combinedExclusions = buildBankExclusionsPromptBlock(
        bankEntries,
        body?.recentTopics ?? []
      );

      const buildFiveStoriesPrompt = (angleBrief: string, extraBan = ''): string => `
یک مجموعه ۵ اسلایدی پیوسته و منسجم برای استوری اینستاگرام (فرمت عمودی 9:16) طراحی کن.
${angleBrief}
${extraBan ? `\nتاکید خیلی مهم: موضوع پیشنهادی قبلی تکراری بود (${extraBan}). به هیچ وجه سراغش نرو و کاملاً روی زاویه جدید بالا بنویس!` : ''}

بانک محتوای قبلی (این موضوعات و ایده‌ها قبلاً تولید یا اجرا شدن و نباید دوباره تکرار بشن):
${combinedExclusions}

ساختار روایت ۵ اسلاید:
- اسلاید ۱ (layoutVariant: "editorial_monolith"): یه قلاب فکری قوی و طرح مسئله به زبان خودمونی (چرا خیلی از مدیرها با این چالش درگیر میشن).
- اسلاید ۲ (layoutVariant: "split_blueprint"): باز کردن ماجرا و نمایش روند واقعی کار (همراه با ۲ یا ۳ گره کوتاه توی diagramNodes).
- اسلاید ۳ (layoutVariant: "spotlight_insight"): تحلیل خودمونی و تخصصی، تجربه واقعی پروژه یا تصمیم فنی کلیدی.
- اسلاید ۴ (layoutVariant: "case_study_frame"): مثال کاربردی یا تجربه لاوین گالری (با تفکیک شفاف وضعیت واقعی بدون اغراق) + گره‌های سیستم توی diagramNodes.
- اسلاید ۵ (layoutVariant: "executive_cta"): جمع‌بندی خودمونی، یه سوال تامل‌برانگیز و یه CTA محترمانه و حرفه‌ای (مناسب مدیران و تصمیم‌گیرها).

قانون متن فارسی برای تصویر ۱۰۸۰×۱۹۲۰:
- متن تمام اسلایدها (headline، body، kicker، highlightNote، cta) باید کاملاً خودمونی، محاوره‌ای و روون باشه — اصلاً کتابی ننویس! (مثلاً: «این سیستم درخواست‌ها رو جمع میکنه»، «بدون این هماهنگی همیشه خطا پیش میاد»، «توی عمل خیلی فرق میکنه»).
- هر فعلی که اولش «می» یا «نمی» داره (مثل «میتونم»، «میتونه»، «میشه»، «نمیشه»، «میکنه»، «نمیکنه»، «میسازه»، «نمیخوایم»، «میتونیم»، «نمیدونیم») رو حتماً کاملاً چسبیده به ادامه کلمه بنویس (بدون فاصله و بدون نیم‌فاصله). هرگز «می‌تونم» یا «می تونم» ننویس!
- تمام اعداد با ارقام فارسی (۰۱۲۳۴۵۶۷۸۹) نوشته بشن.
- روی متن اسلایدها شماره نگذار (۱، ۲، ۳، ۴، ۵ ننویس).
- headline توی هر اسلاید کوتاه، خودمونی و حداکثر ۸ تا ۱۱ کلمه باشه.
- body توی هر اسلاید ۲ تا ۳ جمله خودمونی، موجز و دقیق (حداکثر ۳۵ کلمه) باشه تا فضای خالی لوکس حفظ بشه.
- kicker کوتاه (۲ تا ۴ کلمه) باشه.
- highlightNote یه نکته طلایی ۱ خطی یا سوال تامل‌برانگیز به زبان خودمونی باشه.
- ایموجی به کار نبر.
`.trim();

      const fiveStorySchema = {
        type: Type.OBJECT,
        properties: {
          narrativeTitle: { type: Type.STRING },
          topicAngle: { type: Type.STRING },
          credibilityLabel: {
            type: Type.STRING,
            description: 'اجرا و راستی‌آزمایی شده | در حال توسعه | تحلیل فنی | مثال فرضی',
          },
          slides: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                slideNumber: { type: Type.INTEGER },
                kicker: { type: Type.STRING },
                headline: { type: Type.STRING },
                body: { type: Type.STRING },
                highlightNote: { type: Type.STRING },
                diagramNodes: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                cta: { type: Type.STRING },
                layoutVariant: {
                  type: Type.STRING,
                  description:
                    'editorial_monolith | split_blueprint | spotlight_insight | case_study_frame | executive_cta',
                },
                credibilityLabel: {
                  type: Type.STRING,
                  description: 'اجرا و راستی‌آزمایی شده | در حال توسعه | تحلیل فنی | مثال فرضی',
                },
              },
              required: [
                'slideNumber',
                'kicker',
                'headline',
                'body',
                'highlightNote',
                'diagramNodes',
                'cta',
                'layoutVariant',
                'credibilityLabel',
              ],
            },
          },
        },
        required: ['narrativeTitle', 'topicAngle', 'credibilityLabel', 'slides'],
      };

      const callFiveStories = (p: string) =>
        generateContentWithRetry({
          model: 'gemini-4-hydrogen',
          contents: p,
          config: {
            systemInstruction: BRAND_CORE_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: fiveStorySchema,
          },
        });

      let response = await callFiveStories(buildFiveStoriesPrompt(freshBrief.briefInstruction));
      let parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      let normalizedTitle = normalizeAndRepairPersianText(
        String(parsed.narrativeTitle || 'مجموعه استوری برند شخصی')
      );
      let normalizedAngle = normalizeAndRepairPersianText(
        String(parsed.topicAngle || normalizedTitle)
      );

      // Post-generation duplicate guard: verify the generated topic does not repeat an existing bank entry
      const generatedOverlap = findMatchingBankEntry(
        `${normalizedTitle} ${normalizedAngle}`,
        bankEntries
      );
      let postGenMatched = matchedExisting;
      if (generatedOverlap) {
        const replacement = pickReplacementAngleOnDuplicate(
          bankEntries,
          `${normalizedTitle} ${normalizedAngle}`
        );
        const retryBrief = `زاویه کاملاً تازه و متفاوت انتخابی برای امروز: ${replacement.angle}`;
        response = await callFiveStories(
          buildFiveStoriesPrompt(retryBrief, generatedOverlap.title)
        );
        parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
        normalizedTitle = normalizeAndRepairPersianText(
          String(parsed.narrativeTitle || 'مجموعه استوری برند شخصی')
        );
        normalizedAngle = normalizeAndRepairPersianText(
          String(parsed.topicAngle || normalizedTitle)
        );
        if (!postGenMatched) postGenMatched = generatedOverlap;
      }

      const rawSlides = (Array.isArray(parsed.slides) ? parsed.slides : []).slice(0, 5);
      const normalizedCredibility = normalizeAndRepairPersianText(
        String(parsed.credibilityLabel || 'تحلیل فنی')
      ) as StoryImageSlide['credibilityLabel'];

      const preparedSlides: StoryImageSlide[] = rawSlides.map((raw, idx) => {
        const item = raw as Partial<StoryImageSlide>;
        const rawSlide: StoryImageSlide = {
          id: `slide-${Date.now()}-${idx + 1}`,
          slideNumber: typeof item.slideNumber === 'number' ? item.slideNumber : idx + 1,
          kicker: String(item.kicker || 'تحلیل تخصصی'),
          headline: String(item.headline || ''),
          body: String(item.body || ''),
          highlightNote: String(item.highlightNote || ''),
          diagramNodes: Array.isArray(item.diagramNodes) ? item.diagramNodes.map(String) : [],
          cta: String(item.cta || ''),
          layoutVariant: (item.layoutVariant || 'editorial_monolith') as StoryLayoutVariant,
          credibilityLabel: (item.credibilityLabel ||
            normalizedCredibility) as StoryImageSlide['credibilityLabel'],
        };
        return validateAndRepairStorySlide(rawSlide).slide;
      });

      // Stage 3-5: Render each validated slide using the Chromium HTML/CSS Persian typography compositor at 1080x1920
      const renderedSlides = await renderFiveStorySlidesPngs(
        preparedSlides,
        `pack-${Date.now()}`
      );

      const slideHeadlines = renderedSlides.map((s) => s.headline).join(' · ');

      await appendContentBankEntry({
        section: 'five_stories',
        source: userHint && !postGenMatched ? 'user_input' : 'auto_generated',
        title: normalizedTitle || 'مجموعه ۵ استوری',
        topicAngle: normalizedAngle || normalizedTitle,
        summary: slideHeadlines,
        extraText: userHint,
        executed: true,
        executedCount: 1,
        freshSources: freshBrief.sources,
      });

      res.json({
        narrativeTitle: normalizedTitle,
        topicAngle: normalizedAngle,
        credibilityLabel: normalizedCredibility,
        slides: renderedSlides,
        freshSources: freshBrief.sources,
        dedupNotice: postGenMatched
          ? `موضوع «${postGenMatched.title}» قبلاً توی بانک محتوا ثبت و اجرا شده بود؛ یه موضوع تازه و به‌روز جایگزین شد.`
          : undefined,
      });
    } catch (err) {
      console.error('generate-five-stories error:', err);
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Regenerate one individual slide within a 5-story narrative
  app.post('/api/studio/regenerate-slide', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        narrativeTitle: string;
        targetSlideNumber: number;
        currentSlides: Array<{ slideNumber: number; headline: string; body: string }>;
        layoutVariant: string;
      };

      if (!body || typeof body.targetSlideNumber !== 'number') {
        res.status(400).json({ error: 'اطلاعات اسلاید هدف ارسال نشده است.' });
        return;
      }

      const contextText = (body.currentSlides ?? [])
        .map((s) => `اسلاید ${s.slideNumber}: ${s.headline} — ${s.body}`)
        .join('\n');

      const prompt = `
در روایت «${body.narrativeTitle}» اسلاید شماره ${body.targetSlideNumber} را با زاویه دید و تیتر تازه‌تر بازنویسی کن تا با سایر اسلایدها پیوسته بماند.
اسلایدهای فعلی مجموعه:
${contextText}

الزامات:
- layoutVariant پیشنهادی: ${body.layoutVariant}
- لحن کاملاً خودمونی و محاوره‌ای حرفه‌ای باشه (اصلاً کتابی ننویس؛ از فعل‌هایی مثل «میشه»، «میکنه»، «میتونه»، «نمیشه» استفاده کن) و تمام اعداد با رقم فارسی (۰۱۲۳۴۵۶۷۸۹) باشه.
- تمام فعل‌هایی که اولشون «می» یا «نمی» دارن رو بدون فاصله و بدون نیم‌فاصله، کاملاً چسبیده بنویس (مثل: «میتونم»، «میشه»، «نمیکنه»، «میسازه»).
- headline کوتاه (حداکثر ۱۰ کلمه) و بدون شماره‌گذاری ۱ تا ۵.
- body موجز و خودمونی (حداکثر ۳۵ کلمه).
- بدون ایموجی و بدون آمار ساختگی.
`.trim();

      const response = await generateContentWithRetry({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction: BRAND_CORE_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              kicker: { type: Type.STRING },
              headline: { type: Type.STRING },
              body: { type: Type.STRING },
              highlightNote: { type: Type.STRING },
              diagramNodes: { type: Type.ARRAY, items: { type: Type.STRING } },
              cta: { type: Type.STRING },
              credibilityLabel: { type: Type.STRING },
            },
            required: [
              'kicker',
              'headline',
              'body',
              'highlightNote',
              'diagramNodes',
              'cta',
              'credibilityLabel',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<StoryImageSlide>;
      const candidateSlide: StoryImageSlide = {
        id: `slide-${Date.now()}-${body.targetSlideNumber}`,
        slideNumber: body.targetSlideNumber,
        kicker: String(parsed.kicker || 'تحلیل تخصصی'),
        headline: String(parsed.headline || ''),
        body: String(parsed.body || ''),
        highlightNote: String(parsed.highlightNote || ''),
        diagramNodes: Array.isArray(parsed.diagramNodes) ? parsed.diagramNodes.map(String) : [],
        cta: String(parsed.cta || ''),
        layoutVariant: (body.layoutVariant || 'editorial_monolith') as StoryLayoutVariant,
        credibilityLabel: (parsed.credibilityLabel || 'تحلیل فنی') as StoryImageSlide['credibilityLabel'],
      };
      const rendered = await renderStorySlidePngToFile(candidateSlide, `regen-${Date.now()}`);
      res.json(rendered.slide);
    } catch (err) {
      console.error('regenerate-slide error:', err);
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Render or re-render any edited Story Slide at 1080x1920 via Chromium Persian typography compositor
  app.post('/api/studio/render-story-slide', async (req: Request, res: Response) => {
    try {
      const body = req.body as { slide?: StoryImageSlide };
      if (!body?.slide || typeof body.slide.headline !== 'string') {
        res.status(400).json({ error: 'اطلاعات اسلاید برای رندر تصویر کامل نیست.' });
        return;
      }
      const rendered = await renderStorySlidePngToFile(body.slide, `edit-${Date.now()}`);
      res.json({
        slide: rendered.slide,
        imageUrl: rendered.imageUrl,
      });
    } catch (err) {
      console.error('render-story-slide error:', err);
      res.status(500).json({ error: 'خطا در رندر تصویر ۱۰۸۰×۱۹۲۰ با فونت فارسی.' });
    }
  });

  // Serve rendered 1080x1920 Story PNG files with strict path confinement
  app.get('/api/studio/story-images/:filename', async (req: Request, res: Response) => {
    try {
      const filename = String(req.params.filename || '');
      const fullPath = await getStoryImageFilePath(filename);
      if (!fullPath) {
        res.status(404).end();
        return;
      }
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(fullPath);
    } catch {
      res.status(500).end();
    }
  });

  // Section 2: Intelligent Multi-Layered Motion Graphics Storyboard Generator
  app.post('/api/studio/generate-animated-story', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        style: string;
        topicHint?: string;
        recentTopics?: string[];
        targetDurationSec?: number;
        targetSceneCount?: number;
        emojiUsage?: string;
      };

      const userHint = typeof body?.topicHint === 'string' ? body.topicHint.trim() : '';
      const targetDuration = Math.max(10, Math.min(30, Number(body?.targetDurationSec) || 15));
      const sceneCount = Math.max(3, Math.min(6, Math.round(Number(body?.targetSceneCount) || 4)));
      const emojiUsage = typeof body?.emojiUsage === 'string' ? body.emojiUsage : 'normal';

      const bankEntries = await readContentBank();
      const matchedExisting = userHint
        ? findMatchingBankEntry(userHint, bankEntries)
        : null;

      let aiClient: GoogleGenAI | null = null;
      try {
        aiClient = getGeminiClient();
      } catch {
        aiClient = null;
      }

      const freshBrief = await discoverFreshTopicWithGrounding({
        ai: aiClient,
        bankEntries,
        section: 'animated_story',
        userHint,
        matchedExisting,
      });

      const combinedExclusions = buildBankExclusionsPromptBlock(
        bankEntries,
        body?.recentTopics ?? []
      );

      const perBeatSec = Number((targetDuration / sceneCount).toFixed(1));

      const buildAnimatedPrompt = (angleBrief: string, extraBan = ''): string => `
شما کارگردان ارشد موشن‌گرافیک و استوری‌بورد هستید. یک استوری ویدیویی عمودی (${targetDuration} ثانیه، ${sceneCount} صحنه پیوسته) با سبک بصری «${body?.style || 'luxury_kinetic_typography'}» طراحی کن.
${angleBrief}
${extraBan ? `\nتاکید خیلی مهم: موضوع قبلی («${extraBan}») تکراری بود. اصلاً سراغش نرو و کاملاً موضوع جدید بالا رو بساز!` : ''}

موضوعات ثبت‌شده و اجراشده در بانک محتوا که نباید تکرار بشن:
${combinedExclusions}

قوانین کارگردانی استوری‌بورد بصری (بسیار مهم):
1) به جای نوشتن پاراگراف، هر صحنه باید یک «داستان بصری متحرک» بسازد تا حتی بدون صدا هم پیام منتقل شود.
2) دقیقاً ${sceneCount} صحنه (beats) بساز که مجموع durationSec آن‌ها حدود ${targetDuration} ثانیه (هر صحنه حدود ${perBeatSec} ثانیه) باشد.
3) برای هر صحنه یک visualArchetype متناسب با معنا انتخاب کن و در دو صحنه متوالی از یک archetype تکراری استفاده نکن:
   - chaos_requests: پراکندگی درخواست‌ها، نوتیفیکیشن‌ها و سندهای شلوغ
   - ai_collector: ورود ایجنت هوش مصنوعی و نظم‌دهی خودکار داده‌ها
   - connected_network: اتصال خطوط و داده‌ها بین سیستم‌ها (مثلاً CRM، حسابداری، POS، فروشگاه آنلاین)
   - workflow_automation: فرآیند خودکار در پس‌زمینه و نمایش استثناهای مهم برای مدیر
   - infographic_bars یا growth_curve: نمودار میله‌ای یا منحنی رشد و پایش
   - isometric_stack: لایه‌های سه‌بعدی ایزومتریک سیستم (فروشگاه آنلاین، POS، داشبورد)
   - split_contrast: مقایسه قبل و بعد
   - spotlight_statement: جمله کلیدی و تمرکز نهایی
4) برای هر صحنه یک cameraMovement متنوع انتخاب کن (در دو صحنه متوالی یک حرکت تکراری نگذار) از میان:
   smooth_zoom_in, pull_back_reveal, tracking_motion, parallax_depth, dolly_in, pan_left, pan_right, subtle_3d_rotation, focus_pull, perspective_shift, dynamic_reframing, tilt_up
5) ایموجی‌های هوشمند (emojiUsage: "${emojiUsage}"):
   - اگر off نیست، فقط ایموجی‌های معنادار متناسب با متن صحنه انتخاب کن (مثل 🤖، ⚙️، 🔗، 📊، 🧠، 🚀، 🔄، 💡، 🏢، ⚡) و برای هر ایموجی motionBehavior را از ['float','orbit','pulse','path_flow','interact'] تعیین کن.
6) کارگردانی صدای استودیویی (AI Sound Director):
   - در بخش soundDirection یک موسیقی متن پیوسته (musicAssetId) و یک فضای پس‌زمینه (ambientAssetId) از کتابخانه استودیو پیشنهاد بده.
   - برای هر صحنه (beat)، در آرایه highlightKeywords حداکثر ۲ کلمه کلیدی مهم از headline را بگذار تا انیمیشن تاکید بگیرد.
   - برای هر صحنه، ۱ تا ۳ رویداد صوتی دقیق در soundCues انتخاب کن (به هیچ وجه در دو صحنه متوالی از یک assetId تکراری استفاده نکن و از صدای حباب یا whoosh تکراری پرهیز کن):
     * لیست افکت‌های مجاز: impact-sub-boom-01, impact-punch-tight-01, impact-soft-thump-01, low-bass-drop-01, mechanical-lock-01, mechanical-latch-02, mechanical-gear-turn-01, mechanical-switch-01, digital-alert-01, digital-sync-pulse-01, digital-tick-cluster-01, digital-data-flow-01, digital-scan-01, business-bell-warm, business-cash-sync, business-executive-tone, ui-soft-tap-01, ui-modal-open-01, ui-toggle-crisp-01, ui-hover-tick-01, trans-sweep-air-01, trans-reverse-cymbal-01, trans-glass-slide-01, trans-glitch-burst-01, cinematic-riser-01, cinematic-braam-01, cinematic-swell-01, success-chime-warm-01, success-resolve-chord-01, notify-subtle-ping-01
     * لیست موسیقی‌های مجاز: music-corporate-pulse-110bpm, music-tech-momentum-118bpm, music-luxury-editorial-92bpm, music-minimal-focus-96bpm, music-ai-cinematic-104bpm
     * لیست صدای محیط مجاز: ambient-studio-hum, ambient-server-room, ambient-warm-air, ambient-luxury-hall
7) قوانین حیاتی زبان فارسی و لحن انیمیشن:
   - تمام متن‌های صحنه‌ها (headline، subline، kicker، accentMetricLabel) رو کاملاً خودمونی، محاوره‌ای و امروزی بنویس — اصلاً کتابی و اداری نباشه! (مثلاً به جای «هماهنگ می‌ماند و رشد می‌کند» بنویس «خودشون هماهنگ میمونن و کارت جلو میره»).
   - هر فعلی که اولش «می» یا «نمی» داره رو حتماً کاملاً چسبیده به ادامه کلمه بنویس (بدون فاصله و بدون نیم‌فاصله): مثلاً «میتونم»، «میتونه»، «میشه»، «نمیشه»، «میکنه»، «نمیکنه»، «میسازه»، «نمیخوایم»، «میتونیم»، «نمیدونیم». هرگز به صورت «می‌تونم» یا «می تونم» ننویس!
   - تمام اعداد با رقم فارسی (۰۱۲۳۴۵۶۷۸۹) باشه.
   - headline کوتاه، خودمونی و کوبنده (۴ تا ۷ کلمه) و subline موجز و گفتاری (حداکثر ۱۴ کلمه).
   - از آمار تخیلی و درصدهای ساختگی پرهیز کن.
`.trim();

      const animatedSchema = {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          topicAngle: { type: Type.STRING },
          credibilityLabel: {
            type: Type.STRING,
            description: 'اجرا و راستی‌آزمایی شده | در حال توسعه | تحلیل فنی | مثال فرضی',
          },
          soundDirection: {
            type: Type.OBJECT,
            properties: {
              musicAssetId: { type: Type.STRING },
              ambientAssetId: { type: Type.STRING },
              summaryFa: { type: Type.STRING },
            },
            required: ['musicAssetId', 'ambientAssetId', 'summaryFa'],
          },
          beats: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                beatNumber: { type: Type.INTEGER },
                durationSec: { type: Type.NUMBER },
                kicker: { type: Type.STRING },
                headline: { type: Type.STRING },
                subline: { type: Type.STRING },
                highlightKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                diagramNodes: { type: Type.ARRAY, items: { type: Type.STRING } },
                accentMetricLabel: { type: Type.STRING },
                visualArchetype: {
                  type: Type.STRING,
                  description:
                    'chaos_requests | ai_collector | connected_network | workflow_automation | infographic_bars | growth_curve | isometric_stack | split_contrast | spotlight_statement',
                },
                cameraMovement: {
                  type: Type.STRING,
                  description:
                    'smooth_zoom_in | pull_back_reveal | tracking_motion | parallax_depth | dolly_in | pan_left | pan_right | subtle_3d_rotation | focus_pull | perspective_shift | dynamic_reframing | tilt_up',
                },
                transitionType: {
                  type: Type.STRING,
                  description:
                    'mask_reveal | liquid_morph | split_curtain | zoom_through | parallax_slide | light_flash | editorial_dissolve',
                },
                svgIconId: {
                  type: Type.STRING,
                  description:
                    'ai_agent | automation | integration | analytics | intelligence | growth | workflow | idea | business | speed | pos | cloud | shield | layers',
                },
                soundCues: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      assetId: { type: Type.STRING },
                      offsetRatio: { type: Type.NUMBER },
                      trigger: { type: Type.STRING },
                      volumeDb: { type: Type.NUMBER },
                    },
                    required: ['assetId', 'offsetRatio', 'trigger'],
                  },
                },
                emojis: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      emoji: { type: Type.STRING },
                      svgIconId: { type: Type.STRING },
                      label: { type: Type.STRING },
                      motionBehavior: {
                        type: Type.STRING,
                        description: 'float | orbit | pulse | path_flow | interact',
                      },
                    },
                    required: ['emoji', 'svgIconId', 'label', 'motionBehavior'],
                  },
                },
              },
              required: [
                'beatNumber',
                'durationSec',
                'kicker',
                'headline',
                'subline',
                'highlightKeywords',
                'diagramNodes',
                'accentMetricLabel',
                'visualArchetype',
                'cameraMovement',
                'transitionType',
                'svgIconId',
                'soundCues',
                'emojis',
              ],
            },
          },
        },
        required: ['title', 'topicAngle', 'credibilityLabel', 'soundDirection', 'beats'],
      };

      const callAnimated = (p: string) =>
        generateContentWithRetry({
          model: 'gemini-4-hydrogen',
          contents: p,
          config: {
            systemInstruction: BRAND_CORE_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: animatedSchema,
          },
        });

      let response = await callAnimated(buildAnimatedPrompt(freshBrief.briefInstruction));
      let parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      let repairedTitle = normalizeAndRepairPersianText(String(parsed.title || 'استوری انیمیشنی'));
      let repairedAngle = normalizeAndRepairPersianText(String(parsed.topicAngle || repairedTitle));

      const generatedOverlap = findMatchingBankEntry(
        `${repairedTitle} ${repairedAngle}`,
        bankEntries
      );
      let postGenMatched = matchedExisting;
      if (generatedOverlap) {
        const replacement = pickReplacementAngleOnDuplicate(
          bankEntries,
          `${repairedTitle} ${repairedAngle}`
        );
        const retryBrief = `زاویه کاملاً تازه و متفاوت انتخابی برای امروز: ${replacement.angle}`;
        response = await callAnimated(buildAnimatedPrompt(retryBrief, generatedOverlap.title));
        parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
        repairedTitle = normalizeAndRepairPersianText(String(parsed.title || 'استوری انیمیشنی'));
        repairedAngle = normalizeAndRepairPersianText(String(parsed.topicAngle || repairedTitle));
        if (!postGenMatched) postGenMatched = generatedOverlap;
      }

      const repairedCredibility = normalizeAndRepairPersianText(
        String(parsed.credibilityLabel || 'تحلیل فنی')
      );
      const styleIdentity = getStyleSoundIdentity(
        (body?.style || 'luxury_kinetic_typography') as Parameters<typeof getStyleSoundIdentity>[0]
      );
      let cursorFrame = 0;
      let prevCueAsset = '';

      const repairedBeats = (Array.isArray(parsed.beats) ? parsed.beats : []).map((raw, beatIdx) => {
        const b = raw as Record<string, unknown>;
        const beatId = String(b.id || `beat-${Date.now()}-${beatIdx + 1}`);
        const durSec = Math.max(1.8, Math.min(10, Number(b.durationSec) || perBeatSec));
        const durFrames = Math.round(durSec * 30);

        const emojis = Array.isArray(b.emojis)
          ? b.emojis.map((emoRaw, emoIdx) => {
              const emo = emoRaw as Record<string, unknown>;
              return {
                ...emo,
                id: String(emo.id || `emo-${beatId}-${emoIdx}-${String(emo.svgIconId || 'icon')}`),
                label: normalizeAndRepairPersianText(String(emo.label || '')),
              };
            })
          : [];

        const rawCues = Array.isArray(b.soundCues) ? b.soundCues : [];
        const validatedCues = rawCues.slice(0, 3).map((rc, cIdx) => {
          const item = rc as Record<string, unknown>;
          let assetId = String(item.assetId || '');
          if (!SOUND_ASSET_MAP[assetId] || SOUND_ASSET_MAP[assetId].category === 'background_music' || SOUND_ASSET_MAP[assetId].category === 'ambient') {
            const fallbackPool = cIdx === 0 ? styleIdentity.impactPool : styleIdentity.accentPool;
            assetId = fallbackPool[beatIdx % fallbackPool.length];
          }
          if (assetId === prevCueAsset) {
            const altPool = [...styleIdentity.accentPool, ...styleIdentity.transitionPool].filter((id) => id !== prevCueAsset);
            if (altPool.length > 0) assetId = altPool[(beatIdx + cIdx) % altPool.length];
          }
          prevCueAsset = assetId;
          const meta = getSoundAssetMeta(assetId);
          const ratio = Math.max(0, Math.min(0.88, Number(item.offsetRatio) || (cIdx === 0 ? 0.02 : 0.42)));
          return {
            id: `ai-cue-${beatIdx}-${cIdx}-${Date.now()}`,
            track: 'sfx' as const,
            assetId,
            startFrame: cursorFrame + Math.round(ratio * durFrames),
            durationFrames: Math.max(6, Math.round(meta.durationSec * 30)),
            volumeDb: typeof item.volumeDb === 'number' ? Math.max(-18, Math.min(2, item.volumeDb)) : meta.defaultVolumeDb,
            fadeInFrames: meta.fadeInFrames,
            fadeOutFrames: meta.fadeOutFrames,
            trigger: String(item.trigger || (cIdx === 0 ? 'scene_enter' : 'visual_event')),
            labelFa: meta.titleFa,
            beatIndex: beatIdx,
          };
        });

        cursorFrame += durFrames;

        return {
          ...b,
          id: beatId,
          durationSec: durSec,
          kicker: normalizeAndRepairPersianText(String(b.kicker || '')),
          headline: normalizeAndRepairPersianText(String(b.headline || '')),
          subline: normalizeAndRepairPersianText(String(b.subline || '')),
          highlightKeywords: Array.isArray(b.highlightKeywords)
            ? b.highlightKeywords.map((kw) => normalizeAndRepairPersianText(String(kw))).slice(0, 3)
            : [],
          accentMetricLabel: normalizeAndRepairPersianText(String(b.accentMetricLabel || '')),
          diagramNodes: Array.isArray(b.diagramNodes)
            ? b.diagramNodes.map((n) => normalizeAndRepairPersianText(String(n)))
            : [],
          soundCues: validatedCues,
          emojis,
        };
      });

      const rawSoundDir = (parsed.soundDirection ?? {}) as Record<string, unknown>;
      const chosenMusic =
        typeof rawSoundDir.musicAssetId === 'string' &&
        SOUND_ASSET_MAP[rawSoundDir.musicAssetId]?.category === 'background_music'
          ? rawSoundDir.musicAssetId
          : styleIdentity.musicAssetId;
      const chosenAmbient =
        typeof rawSoundDir.ambientAssetId === 'string' &&
        SOUND_ASSET_MAP[rawSoundDir.ambientAssetId]?.category === 'ambient'
          ? rawSoundDir.ambientAssetId
          : styleIdentity.ambientAssetId;

      const audioTimeline = buildDefaultAudioTimeline(repairedBeats as never, styleIdentity.styleId, {
        sfxEnabled: true,
        musicEnabled: true,
        sfxVolume: 0.74,
        musicVolume: 0.34,
      });
      audioTimeline.tracks.music.assetId = chosenMusic;
      audioTimeline.tracks.ambient.assetId = chosenAmbient;

      const beatHeadlines = repairedBeats.map((b) => b.headline).join(' · ');

      await appendContentBankEntry({
        section: 'animated_story',
        source: userHint && !postGenMatched ? 'user_input' : 'auto_generated',
        title: repairedTitle,
        topicAngle: repairedAngle,
        summary: beatHeadlines,
        extraText: userHint,
        executed: true,
        executedCount: 1,
        freshSources: freshBrief.sources,
      });

      res.json({
        ...parsed,
        title: repairedTitle,
        topicAngle: repairedAngle,
        credibilityLabel: repairedCredibility,
        soundDirectionFa: normalizeAndRepairPersianText(
          String(rawSoundDir.summaryFa || styleIdentity.soundIdentityFa)
        ),
        audioTimeline,
        beats: repairedBeats,
        freshSources: freshBrief.sources,
        dedupNotice: postGenMatched
          ? `موضوع «${postGenMatched.title}» قبلاً توی بانک محتوا ثبت و اجرا شده بود؛ یه موضوع تازه و به‌روز جایگزین شد.`
          : undefined,
      });
    } catch (err) {
      console.error('generate-animated-story error:', err);
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Regenerate ONE single scene in an Animated Story without touching the remaining scenes
  app.post('/api/studio/regenerate-animated-scene', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        title: string;
        style: string;
        targetBeatNumber: number;
        currentBeats: Array<{
          beatNumber: number;
          kicker: string;
          headline: string;
          subline: string;
          visualArchetype?: string;
        }>;
      };

      if (!body || typeof body.targetBeatNumber !== 'number') {
        res.status(400).json({ error: 'شماره صحنه هدف مشخص نشده است.' });
        return;
      }

      const contextText = (body.currentBeats ?? [])
        .map(
          (b) =>
            `صحنه ${b.beatNumber} (${b.visualArchetype || 'auto'}): ${b.headline} — ${b.subline}`
        )
        .join('\n');

      const prompt = `
در استوری ویدیویی «${body.title}» (سبک: ${body.style})، فقط صحنه شماره ${body.targetBeatNumber} را با یک ایده بصری تازه، کوبنده‌تر و هماهنگ با بقیه صحنه‌ها بازسازی کن.
صحنه‌های فعلی کل ویدیو:
${contextText}

الزامات:
- سایر صحنه‌ها تغییر نمیکنن، پس این صحنه باید از نظر روایی کاملاً به صحنه قبل و بعد وصل باشه.
- متن کاملاً خودمونی، طبیعی و امروزی باشه (اصلاً کتابی نباشه) و هر فعلی که اولش «می» یا «نمی» داره رو بدون فاصله و بدون نیم‌فاصله، کاملاً چسبیده بنویس (مثل: «میتونم»، «میشه»، «نمیشه»، «میکنه»، «میسازه») و اعداد رو فارسی (۰۱۲۳۴۵۶۷۸۹) بذار.
- یک visualArchetype متفاوت از صحنه‌های کناری انتخاب کن.
- یک cameraMovement و transitionType متناسب پیشنهاد بده و حداکثر ۱ تا ۲ ایموجی معنادار قرار بده.
`.trim();

      const response = await generateContentWithRetry({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction: BRAND_CORE_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              kicker: { type: Type.STRING },
              headline: { type: Type.STRING },
              subline: { type: Type.STRING },
              diagramNodes: { type: Type.ARRAY, items: { type: Type.STRING } },
              accentMetricLabel: { type: Type.STRING },
              visualArchetype: { type: Type.STRING },
              cameraMovement: { type: Type.STRING },
              transitionType: { type: Type.STRING },
              svgIconId: { type: Type.STRING },
              emojis: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    emoji: { type: Type.STRING },
                    svgIconId: { type: Type.STRING },
                    label: { type: Type.STRING },
                    motionBehavior: { type: Type.STRING },
                  },
                  required: ['emoji', 'svgIconId', 'label', 'motionBehavior'],
                },
              },
            },
            required: [
              'kicker',
              'headline',
              'subline',
              'diagramNodes',
              'accentMetricLabel',
              'visualArchetype',
              'cameraMovement',
              'transitionType',
              'svgIconId',
              'emojis',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      const regenEmojis = Array.isArray(parsed.emojis)
        ? parsed.emojis.map((emoRaw, emoIdx) => {
            const emo = emoRaw as Record<string, unknown>;
            return {
              ...emo,
              id: String(emo.id || `emo-regen-${Date.now()}-${emoIdx}`),
              label: normalizeAndRepairPersianText(String(emo.label || '')),
            };
          })
        : [];
      res.json({
        ...parsed,
        kicker: normalizeAndRepairPersianText(String(parsed.kicker || '')),
        headline: normalizeAndRepairPersianText(String(parsed.headline || '')),
        subline: normalizeAndRepairPersianText(String(parsed.subline || '')),
        accentMetricLabel: normalizeAndRepairPersianText(String(parsed.accentMetricLabel || '')),
        diagramNodes: Array.isArray(parsed.diagramNodes)
          ? parsed.diagramNodes.map((n) => normalizeAndRepairPersianText(String(n)))
          : [],
        emojis: regenEmojis,
      });
    } catch (err) {
      console.error('regenerate-animated-scene error:', err);
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Section 3: Generate natural Persian speaking script segmented for synced visuals
  app.post('/api/studio/generate-voice-script', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        topicHint?: string;
        recentTopics?: string[];
      };

      const userHint = typeof body?.topicHint === 'string' ? body.topicHint.trim() : '';
      const bankEntries = await readContentBank();
      const matchedExisting = userHint
        ? findMatchingBankEntry(userHint, bankEntries)
        : null;

      let aiClient: GoogleGenAI | null = null;
      try {
        aiClient = getGeminiClient();
      } catch {
        aiClient = null;
      }

      const freshBrief = await discoverFreshTopicWithGrounding({
        ai: aiClient,
        bankEntries,
        section: 'voice_story',
        userHint,
        matchedExisting,
      });

      const combinedExclusions = buildBankExclusionsPromptBlock(
        bankEntries,
        body?.recentTopics ?? []
      );

      const buildVoicePrompt = (angleBrief: string, extraBan = ''): string => `
یک متن گفتاری طبیعی، صمیمی اما حرفه‌ای و آماده خواندن با صدای خود کاربر (۲۰ تا ۳۲ ثانیه، حدود ۵۵ تا ۸۵ کلمه) بنویس.
${angleBrief}
${extraBan ? `\nتاکید خیلی مهم: موضوع قبلی («${extraBan}») تکراری بود. اصلاً سراغش نرو و کاملاً موضوع جدید بالا رو بنویس!` : ''}

بانک محتوای قبلی که نباید تکرار بشن:
${combinedExclusions}

متن را به ۴ تا ۵ سکانس پیوسته (segments) تقسیم کن تا هم‌زمان با صحبت کاربر، صحنه بصری متناسب با معنای همان جمله عوض بشه:
- spokenText: جمله کاملاً خودمونی، طبیعی و آماده خوندن جلوی میکروفون (مکث‌ها و لحن محاوره‌ای روزمره اما حرفه‌ای رعایت بشه؛ اصلاً کتابی نباشه و فعل‌های «می» و «نمی» مثل «میتونم»، «میشه»، «نمیشه»، «میکنه»، «میسازه» بدون فاصله و بدون نیم‌فاصله چسبیده نوشته بشن).
- تمام اعداد داخل متن با ارقام فارسی (۰۱۲۳۴۵۶۷۸۹) نوشته بشن.
- sceneTitle: تیتر کوتاه روی صفحه برای آن سکانس (۳ تا ۵ کلمه، خودمونی).
- visualKeyword: مفهوم بصری آن بخش (مثلاً "همگام‌سازی موجودی" یا "ایجنت هوشمند").
- diagramNodes: ۲ تا ۳ کلیدواژه کوتاه برای دیاگرام بصری صحنه.
- visualType: یکی از ['kinetic_statement', 'architecture_flow', 'spotlight_metric', 'system_sync', 'closing_signature'].
- بدون ایموجی و بدون آمار ساختگی.
`.trim();

      const voiceSchema = {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          topicAngle: { type: Type.STRING },
          credibilityLabel: { type: Type.STRING },
          segments: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                index: { type: Type.INTEGER },
                spokenText: { type: Type.STRING },
                sceneTitle: { type: Type.STRING },
                visualKeyword: { type: Type.STRING },
                diagramNodes: { type: Type.ARRAY, items: { type: Type.STRING } },
                visualType: {
                  type: Type.STRING,
                  description:
                    'kinetic_statement | architecture_flow | spotlight_metric | system_sync | closing_signature',
                },
              },
              required: [
                'index',
                'spokenText',
                'sceneTitle',
                'visualKeyword',
                'diagramNodes',
                'visualType',
              ],
            },
          },
        },
        required: ['title', 'topicAngle', 'credibilityLabel', 'segments'],
      };

      const callVoice = (p: string) =>
        generateContentWithRetry({
          model: 'gemini-4-hydrogen',
          contents: p,
          config: {
            systemInstruction: BRAND_CORE_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: voiceSchema,
          },
        });

      let response = await callVoice(buildVoicePrompt(freshBrief.briefInstruction));
      let parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      let repairedTitle = normalizeAndRepairPersianText(String(parsed.title || 'استوری با صدای من'));
      let repairedAngle = normalizeAndRepairPersianText(String(parsed.topicAngle || repairedTitle));

      const generatedOverlap = findMatchingBankEntry(
        `${repairedTitle} ${repairedAngle}`,
        bankEntries
      );
      let postGenMatched = matchedExisting;
      if (generatedOverlap) {
        const replacement = pickReplacementAngleOnDuplicate(
          bankEntries,
          `${repairedTitle} ${repairedAngle}`
        );
        const retryBrief = `زاویه کاملاً تازه و متفاوت انتخابی برای امروز: ${replacement.angle}`;
        response = await callVoice(buildVoicePrompt(retryBrief, generatedOverlap.title));
        parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
        repairedTitle = normalizeAndRepairPersianText(String(parsed.title || 'استوری با صدای من'));
        repairedAngle = normalizeAndRepairPersianText(String(parsed.topicAngle || repairedTitle));
        if (!postGenMatched) postGenMatched = generatedOverlap;
      }

      const repairedCredibility = normalizeAndRepairPersianText(
        String(parsed.credibilityLabel || 'تحلیل فنی')
      );
      const repairedSegments = (Array.isArray(parsed.segments) ? parsed.segments : []).map((raw) => {
        const s = raw as Record<string, unknown>;
        return {
          ...s,
          spokenText: normalizeAndRepairPersianText(String(s.spokenText || '')),
          sceneTitle: normalizeAndRepairPersianText(String(s.sceneTitle || '')),
          visualKeyword: normalizeAndRepairPersianText(String(s.visualKeyword || '')),
          diagramNodes: Array.isArray(s.diagramNodes)
            ? s.diagramNodes.map((n) => normalizeAndRepairPersianText(String(n)))
            : [],
        };
      });

      const segTitles = repairedSegments.map((s) => s.sceneTitle).join(' · ');

      await appendContentBankEntry({
        section: 'voice_story',
        source: userHint && !postGenMatched ? 'user_input' : 'auto_generated',
        title: repairedTitle,
        topicAngle: repairedAngle,
        summary: segTitles,
        extraText: userHint,
        executed: true,
        executedCount: 1,
        freshSources: freshBrief.sources,
      });

      res.json({
        ...parsed,
        title: repairedTitle,
        topicAngle: repairedAngle,
        credibilityLabel: repairedCredibility,
        segments: repairedSegments,
        freshSources: freshBrief.sources,
        dedupNotice: postGenMatched
          ? `موضوع «${postGenMatched.title}» قبلاً توی بانک محتوا ثبت و اجرا شده بود؛ یه موضوع تازه و به‌روز جایگزین شد.`
          : undefined,
      });
    } catch (err) {
      console.error('generate-voice-script error:', err);
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Optional Gemini audio timing alignment for user's real voice recording
  app.post('/api/studio/align-voice-audio', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        audioBase64?: string;
        mimeType?: string;
        totalDurationSec?: number;
        segments?: Array<{ index: number; spokenText: string }>;
      };

      if (!body?.audioBase64 || !body?.mimeType || !Array.isArray(body.segments)) {
        res.status(400).json({ error: 'داده صوتی یا سکانس‌ها ناقص است.' });
        return;
      }

      const allowedMimes = ['audio/webm', 'audio/mp3', 'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4', 'audio/x-m4a'];
      const cleanMime = body.mimeType.split(';')[0].trim().toLowerCase();
      if (!allowedMimes.includes(cleanMime)) {
        res.status(400).json({ error: 'فرمت فایل صوتی پشتیبانی نمی‌شود.' });
        return;
      }

      const totalDur = Math.max(2, Number(body.totalDurationSec) || 15);
      const segmentsList = body.segments
        .map((s) => `بخش ${s.index}: "${s.spokenText}"`)
        .join('\n');

      const response = await generateContentWithRetry({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: cleanMime === 'audio/x-m4a' ? 'audio/mp4' : cleanMime,
                data: body.audioBase64,
              },
            },
            {
              text: `این فایل صوتی به طول تقریبی ${totalDur.toFixed(1)} ثانیه، صدای واقعی گوینده روی بخش‌های زیر است. لطفاً زمان شروع (startSec) و پایان (endSec) هر بخش را بر حسب ثانیه برآورد کن تا زیرنویس و صحنه بصری دقیقاً با صدای گوینده هماهنگ شوند.\n\n${segmentsList}`,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              timings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    index: { type: Type.INTEGER },
                    startSec: { type: Type.NUMBER },
                    endSec: { type: Type.NUMBER },
                  },
                  required: ['index', 'startSec', 'endSec'],
                },
              },
            },
            required: ['timings'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      console.error('align-voice-audio error:', err);
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Sound Library API (38 categorized stereo WAV assets, license metadata, and waveform peaks)
  app.get('/api/sound-library', async (_req: Request, res: Response) => {
    try {
      const assets = await getSoundLibraryWithPeaks();
      res.json({
        categories: SOUND_CATEGORY_LABELS,
        assets,
        styleIdentities: STYLE_SOUND_IDENTITIES,
        catalogCount: SOUND_LIBRARY_CATALOG.length,
      });
    } catch (err) {
      console.error('sound-library list error:', err);
      res.status(500).json({ error: 'خطا در بارگذاری کتابخانه صدا.' });
    }
  });

  app.get('/api/sound-library/file/:assetId', async (req: Request, res: Response) => {
    try {
      const assetId = String(req.params.assetId || '');
      const wavPath = await getSoundWavPath(assetId);
      if (!wavPath) {
        res.status(404).json({ error: 'فایل صوتی در کتابخانه یافت نشد.' });
        return;
      }
      await serveFileWithHttpRange(req, res, wavPath, 'audio/wav');
    } catch (err) {
      console.error('sound-library file error:', err);
      res.status(500).end();
    }
  });

  // Voice Over upload / mic recording normalization -> Stereo 44.1kHz WAV + waveform peaks
  app.post(
    '/api/studio/voice-over/upload',
    express.raw({
      type: [
        'audio/webm',
        'audio/wav',
        'audio/x-wav',
        'audio/mpeg',
        'audio/mp3',
        'audio/ogg',
        'audio/mp4',
        'audio/x-m4a',
        'application/octet-stream',
      ],
      limit: '45mb',
    }),
    async (req: Request, res: Response) => {
      const voId = `vo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const rawPath = path.resolve(VOICE_OVER_DIR, `${voId}.raw`);
      const wavPath = path.resolve(VOICE_OVER_DIR, `${voId}.wav`);

      try {
        const buffer = req.body as Buffer;
        if (!Buffer.isBuffer(buffer) || buffer.length < 128) {
          res.status(400).json({ error: 'فایل یا ضبط صدای گوینده معتبر نیست.' });
          return;
        }

        await fs.mkdir(VOICE_OVER_DIR, { recursive: true });
        assertInsideDir(VOICE_OVER_DIR, rawPath);
        assertInsideDir(VOICE_OVER_DIR, wavPath);
        await fs.writeFile(rawPath, buffer);

        // Normalize to crisp 44.1kHz Stereo PCM WAV cleanly without artificial reverb/echo
        await execFileAsync(
          'ffmpeg',
          [
            '-y',
            '-i',
            rawPath,
            '-vn',
            '-af',
            'highpass=f=75,acompressor=threshold=-20dB:ratio=2.5:attack=12:release=140,alimiter=limit=0.92',
            '-ar',
            String(SAMPLE_RATE),
            '-ac',
            '2',
            '-c:a',
            'pcm_s16le',
            wavPath,
          ],
          { timeout: 60000 }
        );
        await fs.unlink(rawPath).catch(() => {});

        const wavBuf = await fs.readFile(wavPath);
        const stereo = decodeWavBufferToStereo(wavBuf);
        const durationSec = Number((stereo.left.length / stereo.sampleRate).toFixed(2));
        const peaks = computeWaveformPeaks(stereo.left, stereo.right, 96);

        const rawTitle = req.header('x-voice-title');
        const sourceType = req.header('x-voice-source') === 'recorded' ? 'recorded' : 'uploaded';
        const titleFa = rawTitle
          ? decodeURIComponent(rawTitle)
          : sourceType === 'recorded'
          ? 'ضبط مستقیم میکروفون'
          : 'فایل نریشن آپلودشده';

        res.json({
          id: voId,
          titleFa,
          audioUrl: `/api/studio/voice-over/file/${voId}.wav`,
          durationSec,
          peaks,
          sourceType,
        });
      } catch (err) {
        await fs.unlink(rawPath).catch(() => {});
        await fs.unlink(wavPath).catch(() => {});
        console.error('voice-over upload error:', err);
        res.status(500).json({ error: 'خطا در پردازش صدای گوینده.' });
      }
    }
  );

  app.get('/api/studio/voice-over/file/:filename', async (req: Request, res: Response) => {
    try {
      const voPath = await resolveVoiceOverPath(String(req.params.filename || ''));
      if (!voPath) {
        res.status(404).end();
        return;
      }
      await serveFileWithHttpRange(req, res, voPath, 'audio/wav');
    } catch {
      res.status(500).end();
    }
  });

  // Live 4-Track Stereo WAV Mixer endpoint (guarantees Browser Preview === Final MP4 Audio)
  app.post('/api/studio/animated-mix-audio', async (req: Request, res: Response) => {
    try {
      const body = req.body as { project?: AnimatedStoryProject };
      if (!body?.project || !Array.isArray(body.project.beats) || body.project.beats.length === 0) {
        res.status(400).json({ error: 'اطلاعات پروژه برای میکس صدا ناقص است.' });
        return;
      }
      const normalized = normalizeAnimatedProject(body.project);
      const { wavBuffer, metrics, waveformPeaks } = await mixAnimatedStoryAudioWav(normalized);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('X-Mix-Metrics', JSON.stringify(metrics));
      res.setHeader('X-Master-Peaks', JSON.stringify(waveformPeaks));
      res.send(wavBuffer);
    } catch (err) {
      console.error('animated-mix-audio error:', err);
      res.status(500).json({ error: 'خطا در میکس چهار لایه صدا.' });
    }
  });

  // Serve synchronized temporary WAV soundtrack strictly for Remotion headless rendering
  app.get('/api/studio/render-audio/:filename', async (req: Request, res: Response) => {
    try {
      const filename = String(req.params.filename || '');
      if (!filename.endsWith('.wav')) {
        res.status(400).end();
        return;
      }
      const jobId = filename.slice(0, -4);
      const wavPath = await getRenderJobWavPath(jobId);
      if (!wavPath) {
        res.status(404).end();
        return;
      }
      res.setHeader('Content-Type', 'audio/wav');
      res.sendFile(wavPath);
    } catch {
      res.status(500).end();
    }
  });

  // Remotion + FFmpeg MP4 Render Job Endpoints (1080x1920 H.264 30FPS + AAC)
  app.post('/api/studio/export-animated-mp4', async (req: Request, res: Response) => {
    try {
      const body = req.body as { project?: AnimatedStoryProject };
      const project = body?.project;
      if (!project || !Array.isArray(project.beats) || project.beats.length === 0) {
        res.status(400).json({ error: 'اطلاعات صحنه‌های انیمیشن معتبر نیست.' });
        return;
      }
      const job = await startAnimatedMp4RenderJob(project, PORT);
      void markBankEntryExecuted({
        id: project.id,
        section: 'animated_story',
        title: project.title,
        topicAngle: project.topicAngle || project.title,
        summary: project.beats.map((b) => b.headline).join(' · '),
      }).catch(() => {});
      res.json({
        jobId: job.id,
        status: job.status,
        progressPct: job.progressPct,
        stageLabel: job.stageLabel,
      });
    } catch (err) {
      console.error('export-animated-mp4 start error:', err);
      res.status(500).json({ error: 'خطا در شروع رندر MP4 با موتور موشن گرافیک.' });
    }
  });

  app.get('/api/studio/export-animated-mp4/:jobId', (req: Request, res: Response) => {
    const jobId = String(req.params.jobId || '');
    const job = getRenderJob(jobId);
    if (!job) {
      res.status(404).json({ error: 'شناسه رندر یافت نشد.' });
      return;
    }
    res.json({
      jobId: job.id,
      status: job.status,
      progressPct: job.progressPct,
      stageLabel: job.stageLabel,
      error: job.error,
    });
  });

  app.get('/api/studio/export-animated-mp4/:jobId/download', async (req: Request, res: Response) => {
    const jobId = String(req.params.jobId || '');
    const job = getRenderJob(jobId);
    if (!job || job.status !== 'done' || !job.outputPath) {
      res.status(404).json({ error: 'فایل خروجی هنوز آماده نیست.' });
      return;
    }
    try {
      const mp4Buffer = await fs.readFile(job.outputPath);
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Content-Disposition', 'attachment; filename="ravi-motion-1080x1920.mp4"');
      res.send(mp4Buffer);
      void cleanupRenderJob(jobId);
    } catch (err) {
      console.error('export-animated-mp4 download error:', err);
      res.status(500).json({ error: 'خطا در ارسال فایل MP4.' });
    }
  });

  // Free local MP4 transcoder using /usr/bin/ffmpeg (H.264 1080x1920 + AAC) for Voice Story
  app.post(
    '/api/export-mp4',
    express.raw({ type: ['video/webm', 'video/mp4', 'application/octet-stream'], limit: '90mb' }),
    async (req: Request, res: Response) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const inputPath = path.resolve(TMP_VIDEO_DIR, `${id}.webm`);
      const outputPath = path.resolve(TMP_VIDEO_DIR, `${id}.mp4`);

      try {
        const buffer = req.body as Buffer;
        if (!Buffer.isBuffer(buffer) || buffer.length < 100) {
          res.status(400).json({ error: 'داده ویدیویی ارسالی معتبر نیست.' });
          return;
        }

        await fs.mkdir(TMP_VIDEO_DIR, { recursive: true });
        assertInsideDir(TMP_VIDEO_DIR, inputPath);
        assertInsideDir(TMP_VIDEO_DIR, outputPath);

        await fs.writeFile(inputPath, buffer);

        await execFileAsync(
          'ffmpeg',
          [
            '-y',
            '-i',
            inputPath,
            '-vf',
            'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=#070B14',
            '-c:v',
            'libx264',
            '-preset',
            'fast',
            '-crf',
            '20',
            '-pix_fmt',
            'yuv420p',
            '-c:a',
            'aac',
            '-b:a',
            '192k',
            '-movflags',
            '+faststart',
            outputPath,
          ],
          { shell: false, timeout: 120000 }
        );

        const mp4Buffer = await fs.readFile(outputPath);
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Disposition', 'attachment; filename="ravi-story-1080x1920.mp4"');
        res.send(mp4Buffer);
      } catch (err) {
        console.error('export-mp4 error:', err);
        res.status(500).json({ error: 'خطا در تبدیل ویدیو به MP4 با FFmpeg.' });
      } finally {
        await fs.unlink(inputPath).catch(() => {});
        await fs.unlink(outputPath).catch(() => {});
      }
    }
  );

  // =========================================================================
  // Section 4: Smart Video Editing & Motion Graphics Studio (/api/smart-video)
  // =========================================================================

  // 4.1 Generate structured spoken Persian script (Hook -> Problem -> Solution -> Closing)
  app.post('/api/smart-video/generate-script', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        topicHint?: string;
        targetDurationSec?: number;
        recentTopics?: string[];
      };

      const userHint = typeof body?.topicHint === 'string' ? body.topicHint.trim() : '';
      const targetDuration = Math.max(20, Math.min(90, Number(body?.targetDurationSec) || 35));
      const wordBudget = Math.round(targetDuration * 2.3);

      const bankEntries = await readContentBank();
      const matchedExisting = userHint
        ? findMatchingBankEntry(userHint, bankEntries)
        : null;

      let aiClient: GoogleGenAI | null = null;
      try {
        aiClient = getGeminiClient();
      } catch {
        aiClient = null;
      }

      const freshBrief = await discoverFreshTopicWithGrounding({
        ai: aiClient,
        bankEntries,
        section: 'smart_video_edit',
        userHint,
        matchedExisting,
      });

      const combinedExclusions = buildBankExclusionsPromptBlock(
        bankEntries,
        body?.recentTopics ?? []
      );

      const buildScriptPrompt = (angleBrief: string, extraBan = ''): string => `
یک سناریوی گفتاری حرفه‌ای اما کاملاً خودمونی و طبیعی برای ضبط ویدیوی عمودی جلوی دوربین (حدود ${targetDuration} ثانیه، معادل حدود ${wordBudget} کلمه فارسی) بنویس.
${angleBrief}
${extraBan ? `\nتاکید مهم: موضوع قبلی («${extraBan}») تکراری بود. سراغش نرو و زاویه جدید بالا رو بنویس.` : ''}

موضوعات تکراری بانک محتوا که نباید تکرار بشن:
${combinedExclusions}

ساختار ۴ بخشی متن گفتاری (برای اینکه هنگام تدوین هوشمند هر بخش موشن‌گرافیک متناسب خودش را بگیرد):
۱) hook (قلاب ۳ تا ۵ ثانیه اول): یه سوال چالشی یا نکته واقعی که مخاطب نگه داره.
۲) problem (مسئله): توضیح خودمونی درد واقعی کسب‌وکار یا گلوگاه فنی بدون اغراق.
۳) solution (راهکار / تجربه واقعی مثل معماری ایجنت‌ها، اتوماسیون، یا تجربه لاوین گالری با تفکیک شفاف وضعیت واقعی): چطور حل میشه و چی رو باید به هم وصل کرد.
۴) closing (جمع‌بندی): یه جمله ماندگار و دعوت محترمانه به گفتگو یا بررسی.

قوانین متن:
- کاملاً گفتاری، محاوره‌ای و قابل خوندن جلوی دوربین باشه؛ فعل‌های «می» و «نمی» کاملاً چسبیده باشن (مثل «میتونم»، «میشه»، «نمیکنه»، «میسازه») و اعداد فارسی (۰۱۲۳۴۵۶۷۸۹) باشن.
- هیچ آمار تخیلی یا ادعای ساختگی نداشته باشه.
`.trim();

      const scriptSchema = {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          topicAngle: { type: Type.STRING },
          hook: { type: Type.STRING },
          problem: { type: Type.STRING },
          solution: { type: Type.STRING },
          closing: { type: Type.STRING },
          estimatedDurationSec: { type: Type.NUMBER },
        },
        required: ['title', 'topicAngle', 'hook', 'problem', 'solution', 'closing', 'estimatedDurationSec'],
      };

      const callScript = (p: string) =>
        generateContentWithRetry({
          model: 'gemini-4-hydrogen',
          contents: p,
          config: {
            systemInstruction: BRAND_CORE_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: scriptSchema,
          },
        });

      let response = await callScript(buildScriptPrompt(freshBrief.briefInstruction));
      let parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      let title = normalizeAndRepairPersianText(String(parsed.title || 'سناریوی ویدیوی آموزشی'));
      let topicAngle = normalizeAndRepairPersianText(String(parsed.topicAngle || title));

      const overlap = findMatchingBankEntry(`${title} ${topicAngle}`, bankEntries);
      let postGenMatched = matchedExisting;
      if (overlap) {
        const replacement = pickReplacementAngleOnDuplicate(bankEntries, `${title} ${topicAngle}`);
        response = await callScript(
          buildScriptPrompt(`زاویه تازه و متفاوت: ${replacement.angle}`, overlap.title)
        );
        parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
        title = normalizeAndRepairPersianText(String(parsed.title || 'سناریوی ویدیوی آموزشی'));
        topicAngle = normalizeAndRepairPersianText(String(parsed.topicAngle || title));
        if (!postGenMatched) postGenMatched = overlap;
      }

      const hook = normalizeAndRepairPersianText(String(parsed.hook || ''));
      const problem = normalizeAndRepairPersianText(String(parsed.problem || ''));
      const solution = normalizeAndRepairPersianText(String(parsed.solution || ''));
      const closing = normalizeAndRepairPersianText(String(parsed.closing || ''));
      const fullScript = [hook, problem, solution, closing].filter(Boolean).join('\n\n');

      res.json({
        title,
        topicAngle,
        hook,
        problem,
        solution,
        closing,
        fullScript,
        estimatedDurationSec: Math.max(15, Number(parsed.estimatedDurationSec) || targetDuration),
        freshSources: freshBrief.sources,
        dedupNotice: postGenMatched
          ? `موضوع «${postGenMatched.title}» قبلاً توی بانک محتوا ثبت شده بود؛ یه زاویه جدید آماده شد.`
          : undefined,
      });
    } catch (err) {
      console.error('smart-video generate-script error:', err);
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 4.2 Chunked Upload + Background Normalization (supports >32MB files on Cloud Run without HTTP 413/504)
  app.post('/api/smart-video/upload-init', async (req: Request, res: Response) => {
    try {
      const body = req.body as { filename?: string; sizeBytes?: number };
      const init = await initChunkedVideoUpload(
        String(body?.filename || 'recorded-video.mp4'),
        typeof body?.sizeBytes === 'number' ? body.sizeBytes : undefined
      );
      res.json(init);
    } catch (err) {
      console.error('smart-video upload-init error:', err);
      const msg = err instanceof Error ? err.message : 'خطا در آماده‌سازی بارگذاری ویدیو.';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/smart-video/upload-chunk/:uploadId', async (req: Request, res: Response) => {
    try {
      const result = await appendChunkToVideoUpload(String(req.params.uploadId || ''), req);
      res.json(result);
    } catch (err) {
      console.error('smart-video upload-chunk error:', err);
      const msg = err instanceof Error ? err.message : 'خطا در دریافت تکه ویدیو.';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/smart-video/upload-finish/:uploadId', async (req: Request, res: Response) => {
    try {
      const job = await finishChunkedVideoUpload(String(req.params.uploadId || ''));
      res.json(job);
    } catch (err) {
      console.error('smart-video upload-finish error:', err);
      const msg = err instanceof Error ? err.message : 'خطا در شروع پردازش ویدیو.';
      res.status(400).json({ error: msg });
    }
  });

  app.get('/api/smart-video/upload-status/:uploadId', async (req: Request, res: Response) => {
    const uploadId = String(req.params.uploadId || '');
    const waitMs = Number(req.query.wait) || 0;
    const lastPct =
      req.query.lastPct !== undefined && Number.isFinite(Number(req.query.lastPct))
        ? Number(req.query.lastPct)
        : undefined;
    const job =
      waitMs > 0
        ? await waitForChunkedVideoUploadUpdate(uploadId, lastPct, waitMs)
        : getChunkedVideoUploadStatus(uploadId);
    if (!job) {
      res.status(404).json({ error: 'شناسه پردازش ویدیو یافت نشد.' });
      return;
    }
    res.json({
      jobId: job.id,
      status: job.status,
      progressPct: job.progressPct,
      stageLabel: job.stageLabel,
      video: job.video,
      error: job.error,
    });
  });

  // Legacy single-shot stream-to-disk upload (for smaller files / internal tests)
  app.post('/api/smart-video/upload', async (req: Request, res: Response) => {
    try {
      const meta = await handleRawVideoUpload(req);
      res.json({ video: meta });
    } catch (err) {
      console.error('smart-video upload error:', err);
      const msg = err instanceof Error ? err.message : 'خطا در بارگذاری یا پردازش ویدیو.';
      res.status(400).json({ error: msg });
    }
  });

  // 4.3 Range-capable Video & Master Audio Streaming + Frame Thumbnails + Non-404 Status Probe
  app.get('/api/smart-video/media-status', async (req: Request, res: Response) => {
    const videoId = String(req.query.videoId || '').trim();
    const audioUrl = String(req.query.audioUrl || '').trim();
    let videoExists = false;
    let audioExists = false;

    if (videoId && /^[a-zA-Z0-9_-]+$/.test(videoId)) {
      try {
        await fs.access(getVideoMediaPath(videoId));
        videoExists = true;
      } catch {
        videoExists = false;
      }
    }

    if (audioUrl) {
      const audioKey = audioUrl.split('/').pop()?.split('?')[0] || '';
      if (audioKey && /^[a-zA-Z0-9_-]+$/.test(audioKey)) {
        try {
          await fs.access(getEditedAudioPath(audioKey));
          audioExists = true;
        } catch {
          audioExists = false;
        }
      }
    }

    res.json({ videoExists, audioExists });
  });

  app.get('/api/smart-video/media/:videoId', async (req: Request, res: Response) => {
    try {
      const mediaPath = getVideoMediaPath(String(req.params.videoId || ''));
      await fs.access(mediaPath);
      await serveFileWithHttpRange(req, res, mediaPath, 'video/mp4');
    } catch {
      res.status(404).json({ error: 'فایل ویدیوی اصلی روی سرور یافت نشد.' });
    }
  });

  app.get('/api/smart-video/audio/:audioKey', async (req: Request, res: Response) => {
    try {
      const audioPath = getEditedAudioPath(String(req.params.audioKey || ''));
      await fs.access(audioPath);
      await serveFileWithHttpRange(req, res, audioPath, 'audio/wav');
    } catch {
      res.status(404).end();
    }
  });

  app.get('/api/smart-video/thumb/:videoId', async (req: Request, res: Response) => {
    try {
      const videoId = String(req.params.videoId || '');
      const sec = Math.max(0, Number(req.query.t) || 0);
      const thumbPath = await getOrExtractThumbnail(videoId, sec);
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(thumbPath);
    } catch {
      res.status(404).end();
    }
  });

  // 4.4 Analyze real video/audio via Gemini (verbatim speech + concepts + layered storyboard)
  app.post('/api/smart-video/analyze', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        video?: SmartVideoMetadata;
        scriptContext?: string;
      };
      if (!body?.video?.videoId || !body.video.durationSec) {
        res.status(400).json({ error: 'اطلاعات ویدیوی بارگذاری‌شده کامل نیست.' });
        return;
      }

      const ai = getGeminiClient();
      const result = await analyzeSmartVideoWithGemini({
        ai,
        videoMeta: body.video,
        scriptContext: body.scriptContext,
      });

      await appendContentBankEntry({
        section: 'smart_video_edit',
        source: 'auto_generated',
        title: result.title,
        topicAngle: result.topicAngle || result.title,
        summary: result.scenes.map((s) => s.headline || s.spokenText).slice(0, 4).join(' · '),
        executed: false,
      }).catch(() => {});

      res.json(result);
    } catch (err) {
      console.error('smart-video analyze error:', err);
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 4.4b Async long-poll speech & scene analysis (504-proof on Cloud Run for long videos)
  app.post('/api/smart-video/analyze-start', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        video?: SmartVideoMetadata;
        scriptContext?: string;
      };
      if (!body?.video?.videoId || !body.video.durationSec) {
        res.status(400).json({ error: 'اطلاعات ویدیوی بارگذاری‌شده کامل نیست.' });
        return;
      }
      const ai = getGeminiClient();
      const job = startSmartVideoAnalyzeJob({
        ai,
        videoMeta: body.video,
        scriptContext: body.scriptContext,
        onComplete: async (result) => {
          await appendContentBankEntry({
            section: 'smart_video_edit',
            source: 'auto_generated',
            title: result.title,
            topicAngle: result.topicAngle || result.title,
            summary: result.scenes.map((s) => s.headline || s.spokenText).slice(0, 4).join(' · '),
            executed: false,
          }).catch(() => {});
        },
        formatError: (err) => extractGeminiError(err).message,
      });

      res.json({
        jobId: job.id,
        status: job.status,
        progressPct: job.progressPct,
        stageLabel: job.stageLabel,
      });
    } catch (err) {
      console.error('smart-video analyze-start error:', err);
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.get('/api/smart-video/analyze-status/:jobId', async (req: Request, res: Response) => {
    const jobId = String(req.params.jobId || '');
    const waitMs = Number(req.query.wait) || 0;
    const lastPct =
      req.query.lastPct !== undefined && Number.isFinite(Number(req.query.lastPct))
        ? Number(req.query.lastPct)
        : undefined;
    const job =
      waitMs > 0
        ? await waitForSmartAnalyzeUpdate(jobId, lastPct, waitMs)
        : getSmartAnalyzeJob(jobId);
    if (!job) {
      res.status(404).json({ error: 'شناسه تحلیل ویدیو یافت نشد.' });
      return;
    }
    res.json({
      jobId: job.id,
      status: job.status,
      progressPct: job.progressPct,
      stageLabel: job.stageLabel,
      result: job.result,
      error: job.error,
    });
  });

  // 4.5 Regenerate visual direction & motion layers for ONE single scene (preserving exact spoken words!)
  app.post('/api/smart-video/regenerate-scene', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        projectTitle: string;
        targetScene: SmartVideoScene;
      };
      const target = body?.targetScene;
      if (!target || !target.id) {
        res.status(400).json({ error: 'اطلاعات صحنه هدف برای بازتولید ناقص است.' });
        return;
      }

      const prompt = `
برای ویدیوی آموزشی «${body.projectTitle || 'تدوین هوشمند'}»، فقط طراحی بصری و موشن‌گرافیک این صحنه را با یک زاویه بصری جدید، واضح‌تر و جذاب‌تر بازطراحی کن (بدون تغییر صحبت واقعی کاربر):
صحبت واقعی کاربر در این صحنه: «${target.spokenText}»
حالت فعلی صحنه: visualMode=${target.visualMode}, visualArchetype=${target.visualArchetype}

الزامات:
- متن صحبت کاربر تغییر نمیکنه؛ فقط نوع نمایش (visualMode از بین user_full | pip_corner | split_focus | motion_full | user_with_overlay)، آرکتایپ بصری (visualArchetype)، موقعیت گرافیک (graphicPosition)، تیتر کوتاه، توضیح تکمیلی، گره‌های دیاگرام و افکت صوتی جدید بده.
- تمام متن‌های گرافیکی فارسی خودمونی و کوتاه با فعل چسبیده («میشه»، «میکنه»، «میتونه») و اعداد فارسی باشن.
`.trim();

      const response = await generateContentWithRetry({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction: BRAND_CORE_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              conceptNote: { type: Type.STRING },
              visualMode: {
                type: Type.STRING,
                description: 'user_full | pip_corner | split_focus | motion_full | user_with_overlay',
              },
              visualArchetype: { type: Type.STRING },
              graphicPosition: { type: Type.STRING },
              kicker: { type: Type.STRING },
              headline: { type: Type.STRING },
              subline: { type: Type.STRING },
              diagramNodes: { type: Type.ARRAY, items: { type: Type.STRING } },
              accentMetricLabel: { type: Type.STRING },
              svgIconId: { type: Type.STRING },
              soundEvent: { type: Type.STRING },
            },
            required: [
              'conceptNote',
              'visualMode',
              'visualArchetype',
              'graphicPosition',
              'kicker',
              'headline',
              'subline',
              'diagramNodes',
              'svgIconId',
              'soundEvent',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      const validModes = ['user_full', 'pip_corner', 'split_focus', 'motion_full', 'user_with_overlay'];
      const chosenVisualMode = validModes.includes(String(parsed.visualMode || ''))
        ? String(parsed.visualMode)
        : target.visualMode;

      res.json({
        conceptNote: normalizeAndRepairPersianText(String(parsed.conceptNote || target.conceptNote)),
        visualMode: chosenVisualMode,
        visualArchetype: String(parsed.visualArchetype || target.visualArchetype),
        graphicPosition: String(parsed.graphicPosition || target.graphicPosition),
        kicker: normalizeAndRepairPersianText(String(parsed.kicker || target.kicker)),
        headline: normalizeAndRepairPersianText(String(parsed.headline || target.headline)),
        subline: normalizeAndRepairPersianText(String(parsed.subline || target.subline)),
        diagramNodes: Array.isArray(parsed.diagramNodes)
          ? parsed.diagramNodes.slice(0, 4).map((n) => normalizeAndRepairPersianText(String(n)))
          : target.diagramNodes,
        accentMetricLabel: normalizeAndRepairPersianText(
          String(parsed.accentMetricLabel || target.accentMetricLabel)
        ),
        svgIconId: String(parsed.svgIconId || target.svgIconId),
        soundEvent: String(parsed.soundEvent || target.soundEvent),
      });
    } catch (err) {
      console.error('smart-video regenerate-scene error:', err);
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 4.55 Smart clean: preview or apply non-destructive cuts for high-confidence stumbles, restarts & dead-air pauses
  app.post('/api/smart-video/auto-clean', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        videoId?: string;
        scenes?: SmartVideoScene[];
        existingIssues?: import('./src/types/studio.ts').SpeechIssueCandidate[];
        audioSettings?: SmartVideoAudioSettings;
        mode?: 'preview' | 'apply';
      };
      if (!body?.videoId || !Array.isArray(body.scenes) || body.scenes.length === 0) {
        res.status(400).json({ error: 'اطلاعات ویدیو یا صحنه‌ها برای تمیزکاری هوشمند کامل نیست.' });
        return;
      }

      const prevExcludedIds = new Set(
        body.scenes.filter((s) => Boolean(s.excluded)).map((s) => s.id)
      );

      const cleaned = await autoCleanSmartVideoScenes({
        videoId: body.videoId,
        scenes: body.scenes,
        existingIssues: body.existingIssues,
      });

      const proposedCuts = cleaned.scenes
        .filter((s) => Boolean(s.excluded) && !prevExcludedIds.has(s.id))
        .map((s) => ({
          sceneId: s.id,
          index: s.index,
          sourceStartSec: s.sourceStartSec,
          sourceEndSec: s.sourceEndSec,
          spokenText: s.spokenText,
          cutReason: s.cutReason || 'مکث یا تکرار احتمالی',
        }));

      const nextAudioSettings: SmartVideoAudioSettings = {
        noiseReduction: body.audioSettings?.noiseReduction ?? false,
        noiseReductionLevel: body.audioSettings?.noiseReductionLevel ?? 'gentle',
        voiceClarity: body.audioSettings?.voiceClarity ?? false,
        bypassFilters: body.audioSettings?.bypassFilters ?? false,
        sfxEnabled: body.audioSettings?.sfxEnabled ?? true,
        sfxVolume: body.audioSettings?.sfxVolume ?? 0.25,
        musicEnabled: body.audioSettings?.musicEnabled ?? false,
        musicVolume: body.audioSettings?.musicVolume ?? 0.08,
      };

      if (body.mode === 'preview') {
        res.json({
          mode: 'preview',
          scenes: cleaned.scenes,
          speechIssues: cleaned.speechIssues,
          proposedCuts,
          removedSec: cleaned.removedSec,
          cutCount: proposedCuts.length,
          audioSettings: nextAudioSettings,
        });
        return;
      }

      const built = await buildEditedSmartVideoAudio({
        videoId: body.videoId,
        scenes: cleaned.scenes,
        audioSettings: nextAudioSettings,
      });

      res.json({
        mode: 'apply',
        scenes: cleaned.scenes,
        speechIssues: cleaned.speechIssues,
        proposedCuts,
        removedSec: cleaned.removedSec,
        cutCount: cleaned.cutCount,
        audioSettings: nextAudioSettings,
        audioKey: built.audioKey,
        audioUrl: built.audioUrl,
        rawAudioUrl: built.rawAudioUrl,
        totalDurationSec: built.totalDurationSec,
      });
    } catch (err) {
      console.error('smart-video auto-clean error:', err);
      const msg = err instanceof Error ? err.message : 'خطا در تحلیل تپق‌ها و سکوت‌های اضافه.';
      res.status(500).json({ error: msg });
    }
  });

  // 4.6 Build synchronized edited master audio WAV (from untouched master WAV + optional gentle non-echo denoise)
  app.post('/api/smart-video/build-audio', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        videoId?: string;
        scenes?: SmartVideoScene[];
        audioSettings?: SmartVideoAudioSettings;
      };
      if (!body?.videoId || !Array.isArray(body.scenes) || body.scenes.length === 0) {
        res.status(400).json({ error: 'اطلاعات صدا یا صحنه‌ها کامل نیست.' });
        return;
      }
      const built = await buildEditedSmartVideoAudio({
        videoId: body.videoId,
        scenes: body.scenes,
        audioSettings: {
          noiseReduction: body.audioSettings?.noiseReduction ?? false,
          noiseReductionLevel: body.audioSettings?.noiseReductionLevel ?? 'gentle',
          voiceClarity: body.audioSettings?.voiceClarity ?? false,
          bypassFilters: body.audioSettings?.bypassFilters ?? false,
          sfxEnabled: body.audioSettings?.sfxEnabled ?? true,
          sfxVolume: body.audioSettings?.sfxVolume ?? 0.25,
          musicEnabled: body.audioSettings?.musicEnabled ?? false,
          musicVolume: body.audioSettings?.musicVolume ?? 0.08,
        },
      });
      res.json(built);
    } catch (err) {
      console.error('smart-video build-audio error:', err);
      const msg = err instanceof Error ? err.message : 'خطا در ساخت مسیر صوتی تدوین‌شده.';
      res.status(500).json({ error: msg });
    }
  });

  // 4.7 Final 1080x1920 30fps H.264 MP4 Render via Remotion + FFmpeg
  app.post('/api/smart-video/export-mp4', async (req: Request, res: Response) => {
    try {
      const body = req.body as { project?: SmartVideoProject };
      const project = body?.project;
      if (!project || !project.video?.videoId || !Array.isArray(project.scenes) || project.scenes.length === 0) {
        res.status(400).json({ error: 'پروژه برای خروجی نهایی ناقص است.' });
        return;
      }
      const job = await startSmartVideoMp4RenderJob(project, PORT);
      void markBankEntryExecuted({
        id: project.id,
        section: 'smart_video_edit',
        title: project.title,
        topicAngle: project.topicAngle || project.title,
        summary: project.scenes.map((s) => s.headline || s.spokenText).slice(0, 4).join(' · '),
      }).catch(() => {});

      res.json({
        jobId: job.id,
        status: job.status,
        progressPct: job.progressPct,
        stageLabel: job.stageLabel,
      });
    } catch (err) {
      console.error('smart-video export start error:', err);
      const msg = err instanceof Error ? err.message : 'خطا در شروع خروجی MP4.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/smart-video/export-mp4/:jobId', async (req: Request, res: Response) => {
    const jobId = String(req.params.jobId || '');
    const waitMs = Number(req.query.wait) || 0;
    const lastPct =
      req.query.lastPct !== undefined && Number.isFinite(Number(req.query.lastPct))
        ? Number(req.query.lastPct)
        : undefined;
    const job =
      waitMs > 0
        ? await waitForSmartExportUpdate(jobId, lastPct, waitMs)
        : getSmartExportJob(jobId);
    if (!job) {
      res.status(404).json({ error: 'شناسه رندر یافت نشد.' });
      return;
    }
    res.json({
      jobId: job.id,
      status: job.status,
      progressPct: job.progressPct,
      stageLabel: job.stageLabel,
      error: job.error,
    });
  });

  app.get('/api/smart-video/export-mp4/:jobId/download', async (req: Request, res: Response) => {
    const jobId = String(req.params.jobId || '');
    const job = getSmartExportJob(jobId);
    if (!job || job.status !== 'done' || !job.outputPath) {
      res.status(404).json({ error: 'فایل خروجی هنوز آماده نیست.' });
      return;
    }
    try {
      const mp4Buffer = await fs.readFile(job.outputPath);
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="ravi-smart-video-1080x1920.mp4"'
      );
      res.send(mp4Buffer);
      void cleanupSmartExportJob(jobId);
    } catch (err) {
      console.error('smart-video download error:', err);
      res.status(500).json({ error: 'خطا در ارسال فایل MP4.' });
    }
  });

  // Guarantee /api/* routes ALWAYS return JSON (never fall through to Vite SPA HTML fallback)
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'مسیر سرویس درخواستی یافت نشد.' });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (req.path.startsWith('/api')) {
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : typeof (err as { statusCode?: unknown })?.statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : 500;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'خطای داخلی سرور هنگام پردازش درخواست.';
      res.status(status).json({ error: msg });
      return;
    }
    next(err);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
