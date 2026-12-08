/**
 * Safely reads a Fetch Response as text and parses JSON without ever throwing
 * cryptic `Unexpected token '<', "<!doctype "... is not valid JSON` errors when
 * a reverse proxy / gateway returns an HTML error page (e.g., 502/504/413/404).
 */
export async function parseJsonSafely<T = Record<string, unknown>>(
  res: Response,
  fallbackError = 'پاسخ نامعتبر از سرور دریافت شد.'
): Promise<T> {
  const rawText = await res.text();
  const trimmed = rawText.trim();

  if (!trimmed) {
    if (!res.ok) {
      throw new Error(`${fallbackError} (کد ${res.status})`);
    }
    return {} as T;
  }

  if (trimmed.startsWith('<')) {
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      throw new Error(
        'ارتباط موقتاً با سرور دچار وقفه شد (در حال پردازش یا راه‌اندازی مجدد). لطفاً چند ثانیه صبر کرده و دوباره تلاش کنید.'
      );
    }
    if (res.status === 413) {
      throw new Error('حجم داده ارسالی بیش از سقف مجاز شبکه است.');
    }
    if (res.status === 429) {
      throw new Error('تعداد درخواست‌های همزمان زیاد بود؛ لطفاً چند ثانیه بعد دوباره امتحان کنید.');
    }
    throw new Error(`${fallbackError} (پاسخ HTML با کد ${res.status})`);
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(`${fallbackError} (کد ${res.status})`);
  }
}
