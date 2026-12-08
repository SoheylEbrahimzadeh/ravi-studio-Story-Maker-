export type PersianTypographyIssueCode =
  | 'BROKEN_MI_PREFIX'
  | 'BROKEN_NEMI_PREFIX'
  | 'MISSING_ZWNJ'
  | 'BROKEN_RTL_PUNCTUATION'
  | 'BIDI_CONTROL_CHAR'
  | 'TEXT_OVERFLOW'
  | 'SPLIT_PREFIX_ON_WRAP';

export interface PersianTypographyIssue {
  code: PersianTypographyIssueCode;
  message: string;
  sample?: string;
}

export interface PersianTypographyValidationResult {
  originalText: string;
  repairedText: string;
  isValid: boolean;
  wasRepaired: boolean;
  issues: PersianTypographyIssue[];
}

const ZWNJ = '\u200C';
const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

// Standalone non-verb words that can legitimately follow «می» in rare literary contexts
// (never join «می» with ZWNJ before these words).
const NON_VERB_AFTER_MI = new Set([
  'و',
  'یا',
  'را',
  'از',
  'به',
  'در',
  'با',
  'تا',
  'که',
  'است',
  'بود',
  'نیست',
  'هست',
  'هم',
  'این',
  'آن',
  'من',
  'تو',
  'او',
  'ما',
  'شما',
  'ایشان',
  'یک',
  'دو',
  'سه',
  'هر',
  'چه',
  'اگر',
  'اما',
  'ولی',
  'پس',
  'چون',
  'بر',
  'بی',
  'ناب',
  'کهنه',
  'سرخ',
  'گوارا',
  'فروش',
  'خور',
  'خانه',
]);

// Common Persian compound words whose ZWNJ is frequently dropped by LLMs
const COMPOUND_ZWNJ_RULES: Array<[RegExp, string]> = [
  [/(^|[\s،؛«(])جمع\s+آوری(?=[\s،؛.»)!؟]|$)/g, `$1جمع${ZWNJ}آوری`],
  [/(^|[\s،؛«(])تصمیم\s+گیری(?=[\s،؛.»)!؟]|$)/g, `$1تصمیم${ZWNJ}گیری`],
  [/(^|[\s،؛«(])برنامه\s+ریزی(?=[\s،؛.»)!؟]|$)/g, `$1برنامه${ZWNJ}ریزی`],
  [/(^|[\s،؛«(])بروز\s+رسانی(?=[\s،؛.»)!؟]|$)/g, `$1به${ZWNJ}روزرسانی`],
  [/(^|[\s،؛«(])به\s+روز\s+رسانی(?=[\s،؛.»)!؟]|$)/g, `$1به${ZWNJ}روزرسانی`],
  [/(^|[\s،؛«(])راه\s+اندازی(?=[\s،؛.»)!؟]|$)/g, `$1راه${ZWNJ}اندازی`],
  [/(^|[\s،؛«(])همگام\s+سازی(?=[\s،؛.»)!؟]|$)/g, `$1همگام${ZWNJ}سازی`],
  [/(^|[\s،؛«(])یکپارچه\s+سازی(?=[\s،؛.»)!؟]|$)/g, `$1یکپارچه${ZWNJ}سازی`],
  [/(^|[\s،؛«(])بهینه\s+سازی(?=[\s،؛.»)!؟]|$)/g, `$1بهینه${ZWNJ}سازی`],
  [/(^|[\s،؛«(])خودکار\s+سازی(?=[\s،؛.»)!؟]|$)/g, `$1خودکار${ZWNJ}سازی`],
  [/(^|[\s،؛«(])آن\s+(ها|های|هایی|هاست)(?=[\s،؛.»)!؟]|$)/g, `$1آن${ZWNJ}$2`],
  [/(^|[\s،؛«(])این\s+(ها|های|هایی|هاست)(?=[\s،؛.»)!؟]|$)/g, `$1این${ZWNJ}$2`],
];

// Standalone plural suffixes accidentally separated by a space
const PLURAL_SUFFIX_SPACE_RE =
  /([\u0621-\u06CC\u067E\u0686\u0698\u06AF\u06A9\u06CC]) +(هایش|هایتان|هایمان|هایی|های|ها)(?=[\s،؛.»)!؟:\-]|$)/g;

const SEPARATED_NEMI_RE =
  /(^|[\s،؛«("'\u200C])نمی[ \t\u00A0\u200C]+([آابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی][\u0621-\u06CC\u067E\u0686\u0698\u06AF\u06A9\u06CC\u200C]*)/g;

const SEPARATED_MI_RE =
  /(^|[\s،؛«("'\u200C])می[ \t\u00A0\u200C]+([آابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی][\u0621-\u06CC\u067E\u0686\u0698\u06AF\u06A9\u06CC\u200C]*)/g;

const COMPOUND_VERB_MI_RE =
  /(^|[\s،؛«("'\u200C])(بر|در|فرو|ور|وا)(نمی|می)[ \t\u00A0\u200C]+([آابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی][\u0621-\u06CC\u067E\u0686\u0698\u06AF\u06A9\u06CC\u200C]*)/g;

const UNSAFE_BIDI_CONTROLS_RE = /[\u202A-\u202E\u2066-\u2069]/g;

export function toPersianDigitsSafe(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

/**
 * Normalizes Arabic variants (ي/ك -> ی/ک), attaches Persian «می» / «نمی» verb prefixes
 * directly to the verb stem without spaces or ZWNJ (e.g. «میتونم», «نمیشه», «میکنه»),
 * and keeps compound/plural ZWNJs clean without altering the user's meaning.
 */
export function normalizeAndRepairPersianText(input: string): string {
  if (!input) return '';

  let text = String(input)
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/[\u200B\uFEFF]/g, '')
    .replace(UNSAFE_BIDI_CONTROLS_RE, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\u200C{2,}/g, ZWNJ)
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  // Convert ASCII digits to Persian digits cleanly (preserve URLs if any)
  if (!/^https?:\/\//i.test(text)) {
    text = toPersianDigitsSafe(text);
  }

  // Join compound-prefix verbs like «برمی‌گرده» / «برمی گرده» -> «برمیگرده»
  text = text.replace(
    COMPOUND_VERB_MI_RE,
    (_full, lead: string, preverb: string, prefix: string, stem: string) => {
      return `${lead}${preverb}${prefix}${stem}`;
    }
  );

  // Join «نمی <verb>» / «نمی‌<verb>» -> «نمی<verb>» (no space and no ZWNJ)
  text = text.replace(SEPARATED_NEMI_RE, (_full, lead: string, stem: string) => {
    return `${lead}نمی${stem}`;
  });

  // Join «می <verb>» / «می‌<verb>» -> «می<verb>» when the stem is a Persian verb/continuation
  text = text.replace(SEPARATED_MI_RE, (full, lead: string, stem: string) => {
    const cleanStem = stem.replace(/\u200C/g, '');
    if (NON_VERB_AFTER_MI.has(cleanStem)) {
      return full;
    }
    return `${lead}می${stem}`;
  });

  // Repair separated plural suffixes like «درخواست ها» -> «درخواست‌ها»
  text = text.replace(PLURAL_SUFFIX_SPACE_RE, (_full, prevChar: string, suffix: string) => {
    return `${prevChar}${ZWNJ}${suffix}`;
  });

  // Repair known missing compound ZWNJs without altering wording
  for (const [pattern, replacement] of COMPOUND_ZWNJ_RULES) {
    text = text.replace(pattern, replacement);
  }

  // Clean stray spaces immediately before/after ZWNJ
  text = text.replace(/[ \t]+\u200C/g, ZWNJ).replace(/\u200C[ \t]+/g, ZWNJ);
  text = text.replace(/\u200C{2,}/g, ZWNJ);

  return text.trim();
}

/**
 * Splits a Persian sentence into intact word tokens ONLY on whitespace,
 * strictly keeping joined verbs («میتونم», «نمیخوایم») and ZWNJ words intact.
 */
export function tokenizePersianWordsPreservingZwnj(input: string): string[] {
  const repaired = normalizeAndRepairPersianText(input);
  if (!repaired) return [];
  return repaired.split(/[ \t\n\r]+/).filter(Boolean);
}

/**
 * Checks whether a single Persian text string has typography defects prior to repair,
 * or structural/punctuation/overflow issues after repair.
 */
export function validatePersianTypography(
  rawInput: string,
  options?: { maxChars?: number; maxLines?: number; estimatedCharsPerLine?: number }
): PersianTypographyValidationResult {
  const originalText = String(rawInput ?? '');
  const issues: PersianTypographyIssue[] = [];

  // 1. Check raw text for separated «نمی» before verbs (space or ZWNJ)
  const nemiMatches = originalText.match(SEPARATED_NEMI_RE);
  if (nemiMatches && nemiMatches.length > 0) {
    issues.push({
      code: 'BROKEN_NEMI_PREFIX',
      message: 'فاصله یا نیم‌فاصله بین پیشوند «نمی» و فعل تشخیص داده شد و چسبیده اصلاح شد.',
      sample: nemiMatches[0].trim(),
    });
  }

  // 2. Check raw text for separated «می» before verbs (space or ZWNJ)
  const miMatches = [...originalText.matchAll(SEPARATED_MI_RE)].filter(
    (m) => !NON_VERB_AFTER_MI.has((m[2] || '').replace(/\u200C/g, ''))
  );
  const compoundMiMatches = [...originalText.matchAll(COMPOUND_VERB_MI_RE)];
  if (miMatches.length > 0 || compoundMiMatches.length > 0) {
    issues.push({
      code: 'BROKEN_MI_PREFIX',
      message: 'فاصله یا نیم‌فاصله بین پیشوند «می» و فعل تشخیص داده شد و چسبیده اصلاح شد.',
      sample: (miMatches[0]?.[0] ?? compoundMiMatches[0]?.[0] ?? '').trim(),
    });
  }

  // 3. Check for missing ZWNJ in common compound forms
  for (const [pattern] of COMPOUND_ZWNJ_RULES) {
    pattern.lastIndex = 0;
    const m = pattern.exec(originalText);
    if (m) {
      issues.push({
        code: 'MISSING_ZWNJ',
        message: 'نیم‌فاصله (U+200C) در واژه ترکیبی یا جمع جا افتاده بود و اصلاح شد.',
        sample: m[0].trim(),
      });
      break;
    }
  }

  // 4. Check for unsafe explicit bidi control overrides
  if (UNSAFE_BIDI_CONTROLS_RE.test(originalText)) {
    issues.push({
      code: 'BIDI_CONTROL_CHAR',
      message: 'کاراکترهای کنترل جهت ناامن پاک‌سازی شدند تا ترتیب حروف و کلمات به هم نریزد.',
    });
  }

  const repairedText = normalizeAndRepairPersianText(originalText);

  // 5. Check RTL punctuation pairing (« », ( ))
  const openGuillemets = (repairedText.match(/«/g) || []).length;
  const closeGuillemets = (repairedText.match(/»/g) || []).length;
  const openParens = (repairedText.match(/\(/g) || []).length;
  const closeParens = (repairedText.match(/\)/g) || []).length;
  if (openGuillemets !== closeGuillemets || openParens !== closeParens) {
    issues.push({
      code: 'BROKEN_RTL_PUNCTUATION',
      message: 'تعداد گیومه‌ها یا پرانتزهای باز و بسته متقارن نیست.',
      sample: repairedText.slice(0, 60),
    });
  }

  // 6. Check word tokens to guarantee zero isolated prefixes remain
  const tokens = repairedText.split(/[ \t\n\r]+/).filter(Boolean);
  const isolatedPrefix = tokens.find(
    (tok) => tok === 'می' || tok === 'نمی' || tok === `می${ZWNJ}` || tok === `نمی${ZWNJ}`
  );
  if (isolatedPrefix) {
    issues.push({
      code: 'SPLIT_PREFIX_ON_WRAP',
      message: 'پیشوند «می» یا «نمی» به صورت مجزا باقی مانده است.',
      sample: isolatedPrefix,
    });
  }

  // 7. Check text overflow budget if provided
  if (options?.maxChars && repairedText.length > options.maxChars) {
    issues.push({
      code: 'TEXT_OVERFLOW',
      message: `طول متن (${repairedText.length} کاراکتر) از سقف مجاز (${options.maxChars}) بیشتر است.`,
      sample: repairedText.slice(0, 50),
    });
  }
  if (options?.maxLines && options?.estimatedCharsPerLine) {
    const estLines = Math.ceil(repairedText.length / Math.max(10, options.estimatedCharsPerLine));
    if (estLines > options.maxLines) {
      issues.push({
        code: 'TEXT_OVERFLOW',
        message: `متن حدود ${estLines} خط اشغال می‌کند و ممکن است از کادر بیرون بزند.`,
      });
    }
  }

  // Valid if repaired text has zero remaining structural/prefix/overflow errors
  const remainingCritical = issues.filter(
    (i) =>
      i.code === 'SPLIT_PREFIX_ON_WRAP' ||
      i.code === 'TEXT_OVERFLOW' ||
      i.code === 'BROKEN_RTL_PUNCTUATION'
  );

  return {
    originalText,
    repairedText,
    isValid: remainingCritical.length === 0,
    wasRepaired: repairedText !== originalText,
    issues,
  };
}

/**
 * Wraps RTL lines cleanly by width callback, guaranteeing complete ZWNJ words stay intact
 * and prefix-verb pairs never split across lines.
 */
export function wrapPersianLinesIntact(
  text: string,
  maxWidth: number,
  measureWidth: (candidate: string) => number
): string[] {
  const repaired = normalizeAndRepairPersianText(text);
  if (!repaired) return [];
  const paragraphs = repaired.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/[ \t]+/).filter(Boolean);
    let currentLine = '';
    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (measureWidth(candidate) <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) lines.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) lines.push(currentLine);
  }
  return lines;
}
