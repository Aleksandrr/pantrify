/** Locale-aware formatting helpers (RULES.md 6.4: Intl only). BCP-47 locale strings. */

export function formatAmount(value: number, locale: string = "ru"): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(value);
}

export function formatSignedAmount(value: number, locale: string = "ru"): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${formatAmount(Math.abs(value), locale)}`;
}

export function formatPrice(value: number, currency: string, locale: string = "ru"): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${formatAmount(value, locale)} ${currency}`;
  }
}

export function formatShortDate(iso: string, locale: string = "ru"): string {
  const date = new Date(`${iso}T00:00:00`);
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(date);
}

export function formatDateTime(value: string, locale: string = "ru"): string {
  // Grocy timestamps: "YYYY-MM-DD HH:MM:SS" (server local time)
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  const date = new Date(`${normalized}`);
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatRelativeDays(days: number, locale: string = "ru"): string {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (Math.abs(days) >= 30) {
    return rtf.format(Math.round(days / 30), "month");
  }
  return rtf.format(days, "day");
}
