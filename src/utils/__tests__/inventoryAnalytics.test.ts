import { describe, it, expect } from "vitest";
import {
  buildInventoryChartData,
  getAvailableYears,
} from "../inventoryAnalytics";
import { InventoryItem, InventoryLogEntry } from "../../types/inventory";

describe("Inventory Analytics (Monthly & Yearly Bar Graph)", () => {
  const refDate = new Date(2026, 5, 15, 12, 0, 0); // June 15, 2026

  const items: InventoryItem[] = [
    {
      id: "i1",
      roomId: "r1",
      name: "Oscilloscope",
      category: "Equipment",
      quantity: 12, // started at 10 in Jan, +2 added in March
      createdAt: "2026-01-10T08:00:00Z",
      updatedAt: "2026-03-05T08:00:00Z",
    },
    {
      id: "i2",
      roomId: "r1",
      name: "Multimeter",
      category: "Tools",
      quantity: 5,
      createdAt: "2025-11-01T08:00:00Z",
      updatedAt: "2025-11-01T08:00:00Z",
    },
  ];

  const logs: InventoryLogEntry[] = [
    {
      id: "log-1",
      itemId: "i1",
      itemName: "Oscilloscope",
      facilityId: "fac-km100-stc",
      roomId: "r1",
      action: "updated",
      previousQty: 10,
      newQty: 12,
      qtyDelta: 2,
      timestamp: "2026-03-05T08:00:00Z",
    },
  ];

  it("extracts sorted available years from items and logs", () => {
    const years = getAvailableYears(items, logs, refDate);
    expect(years).toEqual([2026, 2025]);
  });

  it("reconstructs monthly stock levels and added units accurately", () => {
    const monthly = buildInventoryChartData(
      items,
      logs,
      "monthly",
      2026,
      refDate,
    );
    expect(monthly).toHaveLength(12);

    // Jan 2026: Multimeter (5) + Oscilloscope before March +2 (10) = 15
    expect(monthly[0].label).toBe("Jan");
    expect(monthly[0].totalQty).toBe(15);
    expect(monthly[0].itemCount).toBe(2);
    expect(monthly[0].isCurrentOrPast).toBe(true);

    // Mar 2026: +2 Oscilloscopes added -> 17
    expect(monthly[2].label).toBe("Mar");
    expect(monthly[2].totalQty).toBe(17);
    expect(monthly[2].addedQty).toBe(2);

    // Jul 2026 (future relative to refDate): marked not current/past with 0
    expect(monthly[6].label).toBe("Jul");
    expect(monthly[6].isCurrentOrPast).toBe(false);
    expect(monthly[6].totalQty).toBe(0);
  });

  it("aggregates yearly stock levels across available years", () => {
    const yearly = buildInventoryChartData(
      items,
      logs,
      "yearly",
      undefined,
      refDate,
    );
    expect(yearly.map((y) => y.label)).toEqual(["2025", "2026"]);
    // End of 2025: only Multimeter (5)
    expect(yearly[0].totalQty).toBe(5);
    expect(yearly[0].itemCount).toBe(1);
    // Current 2026: Multimeter (5) + Oscilloscope (12) = 17
    expect(yearly[1].totalQty).toBe(17);
    expect(yearly[1].itemCount).toBe(2);
  });
});
