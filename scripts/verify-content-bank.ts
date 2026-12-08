import assert from 'node:assert/strict';
import {
  assertInsideDir,
  DATA_DIR,
  discoverFreshTopicWithGrounding,
  extractKeywords,
  findMatchingBankEntry,
  pickReplacementAngleOnDuplicate,
  readContentBank,
  sanitizeExternalUrl,
} from '../src/server/contentBank.ts';

async function main() {
  // 1. Load real persisted bank cleanly
  const entries = await readContentBank();
  assert.ok(entries.length >= 8, `Expected at least 8 bank entries, got ${entries.length}`);
  assert.ok(entries.every((e) => Boolean(e.contentFingerprint)), 'Every entry should have contentFingerprint');
  assert.ok(entries.every((e) => e.executed === true), 'Existing generated entries should hydrate as executed: true');
  console.log(`PASS [1/6]: Loaded & hydrated ${entries.length} real bank entries cleanly.`);

  // 2. Cross-section & formal/casual/ZWNJ duplicate detection
  const posRepeat = findMatchingBankEntry(
    'مدیریت حالت آفلاین POS و جلوگیری از تداخل موجودی توی لاوین گالری',
    entries
  );
  assert.ok(posRepeat, 'Should catch POS offline duplicate even with casual wording (توی vs در)');

  const dataCleanRepeat = findMatchingBankEntry(
    'چرا هوش مصنوعی قبل از پاکسازی داده ها توی خرده فروشی شکست میخوره',
    entries
  );
  assert.ok(dataCleanRepeat, 'Should catch formal->casual verb match (می‌خورد vs میخوره)');
  console.log('PASS [2/6]: Cross-section & casual/formal duplicate catching verified.');

  // 3. Non-false-positive check for distinct topics sharing generic brand terms
  const brandNewTopic =
    'روش Idempotency توی وب‌هوک‌های پرداخت و سفارش توی لاوین گالری تا با قطع اینترنت دو بار فاکتور ثبت نشه';
  const falseHit = findMatchingBankEntry(brandNewTopic, entries);
  assert.equal(falseHit, null, `Distinct topic should not false-match: matched ${falseHit?.title}`);
  const kws = extractKeywords(brandNewTopic);
  assert.ok(!kws.includes('هوش') && !kws.includes('لاوین'), 'Generic domain terms should be filtered from primary keywords');
  console.log('PASS [3/6]: No false-positive matches on shared generic domain words.');

  // 4. Curated fresh discovery & post-gen duplicate replacement
  const fresh = await discoverFreshTopicWithGrounding({
    ai: null,
    bankEntries: entries,
    section: 'animated_story',
    userHint: '',
    matchedExisting: null,
  });
  assert.ok(fresh.angle.length >= 15, 'Fresh discovery angle must be non-empty');
  assert.equal(findMatchingBankEntry(fresh.angle, entries), null, 'Discovered angle must not match bank');

  const replacement = pickReplacementAngleOnDuplicate(entries, posRepeat!.title);
  assert.equal(findMatchingBankEntry(replacement.angle, entries), null, 'Replacement angle must not match bank');
  console.log('PASS [4/6]: Fresh discovery & post-generation duplicate replacement verified.');

  // 5. URL sanitization & path boundary checks
  assert.equal(sanitizeExternalUrl('https://example.com/article?a=1'), 'https://example.com/article?a=1');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('http://127.0.0.1:3000/secret'), null);
  assert.equal(sanitizeExternalUrl('http://169.254.169.254/latest/meta-data'), null);
  assert.throws(() => assertInsideDir(DATA_DIR, '/etc/passwd'));
  console.log('PASS [5/6]: URL allowlist and path boundary security checks passed.');

  console.log('PASS [6/6]: All Content Memory Bank verification assertions passed.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
