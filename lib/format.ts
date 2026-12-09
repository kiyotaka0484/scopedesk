const currencyFormatters = new Map<string, Intl.NumberFormat>();

/** Formats a monetary amount, e.g. formatCurrency(4800, "USD") → "$4,800.00". */
export function formatCurrency(
  amount: number | string | null | undefined,
  currency = "USD",
  options: { compact?: boolean } = {},
) {
  const value = typeof amount === "string" ? Number(amount) : (amount ?? 0);
  const key = `${currency}:${options.compact ? "c" : "f"}`;
  let fmt = currencyFormatters.get(key);
  if (!fmt) {
    try {
      fmt = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        ...(options.compact
          ? { maximumFractionDigits: 0, minimumFractionDigits: 0 }
          : { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      });
    } catch {
      fmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
    }
    currencyFormatters.set(key, fmt);
  }
  return fmt.format(Number.isFinite(value) ? value : 0);
}

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});

/** Formats an ISO timestamp or a `YYYY-MM-DD` date (treated as a calendar date). */
export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormatter.format(date);
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateTimeFormatter.format(date);
}

/** Formats an ISO timestamp strictly in UTC, e.g. `2026-12-09 09:45:12 UTC`. */
export function formatUtcTimestamp(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${date.toISOString().slice(0, 19).replace("T", " ")} UTC`;
}

export function initials(name: string | null | undefined) {
  if (!name) return "?";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}
