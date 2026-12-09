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
  timeZone: "UTC",
});

const dateTimeUtcFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "UTC",
});

/** Formats an ISO timestamp or a `YYYY-MM-DD` date strictly in UTC. */
export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00Z`) : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormatter.format(date);
}

/**
 * Formats an ISO timestamp consistently in UTC with an explicit `UTC` label,
 * e.g. `Dec 9, 2026, 09:45 UTC`.
 */
export function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${dateTimeUtcFormatter.format(date)} UTC`;
}

/** Formats an ISO timestamp strictly in UTC, e.g. `2026-12-09 09:45:12 UTC`. */
export function formatUtcTimestamp(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${date.toISOString().slice(0, 19).replace("T", " ")} UTC`;
}

/**
 * Formats a count + noun with guaranteed spacing and proper singular/plural form.
 * Example: `pluralize(1, "milestone")` → `"1 milestone"`, `pluralize(3, "milestone")` → `"3 milestones"`.
 */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  const safe = Number.isFinite(count) ? count : 0;
  return `${safe} ${Math.abs(safe) === 1 ? singular : plural}`;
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
