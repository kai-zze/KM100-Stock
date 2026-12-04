import { InventoryItem, InventoryLogEntry } from "../types/inventory";

export type ChartGranularity = "monthly" | "yearly";

export interface InventoryChartPoint {
  key: string;
  label: string;
  totalQty: number;
  itemCount: number;
  addedQty: number;
  isCurrentOrPast: boolean;
}

const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function parseDateSafe(iso?: string): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function getAvailableYears(
  items: InventoryItem[],
  logs: InventoryLogEntry[],
  referenceDate: Date = new Date(),
): number[] {
  const years = new Set<number>([referenceDate.getFullYear()]);
  for (const item of items) {
    const d = parseDateSafe(item.createdAt) || parseDateSafe(item.updatedAt);
    if (d) years.add(d.getFullYear());
  }
  for (const log of logs) {
    const d = parseDateSafe(log.timestamp);
    if (d) years.add(d.getFullYear());
  }
  return Array.from(years).sort((a, b) => b - a);
}

/**
 * Computes historical stock quantity and catalog item count at a given cutoff timestamp
 * by starting from current items and reversing any logged quantity changes that occurred
 * after the cutoff.
 */
function computeSnapshotAtCutoff(
  items: InventoryItem[],
  logs: InventoryLogEntry[],
  cutoffMs: number,
): { totalQty: number; itemCount: number } {
  const itemIds = new Set(items.map((i) => i.id));
  const deltaAfterCutoffByItem = new Map<string, number>();
  const deletedAfterCutoff = new Map<string, number>();

  for (const log of logs) {
    const logDate = parseDateSafe(log.timestamp);
    if (!logDate || logDate.getTime() <= cutoffMs) continue;

    if (itemIds.has(log.itemId)) {
      deltaAfterCutoffByItem.set(
        log.itemId,
        (deltaAfterCutoffByItem.get(log.itemId) || 0) + log.qtyDelta,
      );
    } else if (
      log.action === "deleted" &&
      !deletedAfterCutoff.has(log.itemId)
    ) {
      // Item was deleted after cutoff; approximate its pre-deletion qty
      deletedAfterCutoff.set(log.itemId, Math.max(0, log.previousQty));
    }
  }

  let totalQty = 0;
  let itemCount = 0;

  for (const item of items) {
    const created = parseDateSafe(item.createdAt);
    if (created && created.getTime() > cutoffMs) {
      continue;
    }
    const deltaAfter = deltaAfterCutoffByItem.get(item.id) || 0;
    const historicalQty = Math.max(
      0,
      (Number(item.quantity) || 0) - deltaAfter,
    );
    totalQty += historicalQty;
    itemCount += 1;
  }

  for (const qty of deletedAfterCutoff.values()) {
    totalQty += qty;
    itemCount += 1;
  }

  return { totalQty, itemCount };
}

/**
 * Builds monthly (12-month) or yearly bar chart series for the Overview Dashboard.
 */
export function buildInventoryChartData(
  items: InventoryItem[],
  logs: InventoryLogEntry[],
  granularity: ChartGranularity,
  selectedYear?: number,
  referenceDate: Date = new Date(),
): InventoryChartPoint[] {
  const currentYear = referenceDate.getFullYear();
  const currentMonth = referenceDate.getMonth();

  if (granularity === "monthly") {
    const targetYear = selectedYear ?? currentYear;

    return MONTH_LABELS.map((label, monthIdx) => {
      const monthStartMs = new Date(
        targetYear,
        monthIdx,
        1,
        0,
        0,
        0,
        0,
      ).getTime();
      const monthEndMs = new Date(
        targetYear,
        monthIdx + 1,
        0,
        23,
        59,
        59,
        999,
      ).getTime();

      const isCurrentOrPast =
        targetYear < currentYear ||
        (targetYear === currentYear && monthIdx <= currentMonth);

      if (!isCurrentOrPast) {
        return {
          key: `${targetYear}-${String(monthIdx + 1).padStart(2, "0")}`,
          label,
          totalQty: 0,
          itemCount: 0,
          addedQty: 0,
          isCurrentOrPast: false,
        };
      }

      const effectiveCutoff =
        targetYear === currentYear && monthIdx === currentMonth
          ? referenceDate.getTime()
          : monthEndMs;

      const snapshot = computeSnapshotAtCutoff(items, logs, effectiveCutoff);

      let addedQty = 0;
      for (const log of logs) {
        const d = parseDateSafe(log.timestamp);
        if (!d) continue;
        const ms = d.getTime();
        if (ms >= monthStartMs && ms <= monthEndMs && log.qtyDelta > 0) {
          addedQty += log.qtyDelta;
        }
      }

      return {
        key: `${targetYear}-${String(monthIdx + 1).padStart(2, "0")}`,
        label,
        totalQty: snapshot.totalQty,
        itemCount: snapshot.itemCount,
        addedQty,
        isCurrentOrPast: true,
      };
    });
  }

  // Yearly mode
  const years = getAvailableYears(items, logs, referenceDate).sort(
    (a, b) => a - b,
  );

  return years.map((year) => {
    const yearStartMs = new Date(year, 0, 1, 0, 0, 0, 0).getTime();
    const yearEndMs = new Date(year, 11, 31, 23, 59, 59, 999).getTime();
    const isCurrentOrPast = year <= currentYear;
    const effectiveCutoff =
      year === currentYear ? referenceDate.getTime() : yearEndMs;

    const snapshot = computeSnapshotAtCutoff(items, logs, effectiveCutoff);

    let addedQty = 0;
    for (const log of logs) {
      const d = parseDateSafe(log.timestamp);
      if (!d) continue;
      const ms = d.getTime();
      if (ms >= yearStartMs && ms <= yearEndMs && log.qtyDelta > 0) {
        addedQty += log.qtyDelta;
      }
    }

    return {
      key: String(year),
      label: String(year),
      totalQty: snapshot.totalQty,
      itemCount: snapshot.itemCount,
      addedQty,
      isCurrentOrPast,
    };
  });
}
