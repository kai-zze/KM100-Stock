import { describe, it, expect } from "vitest";
import {
  buildQrPayload,
  findItemByBarcode,
  generateBatchBarcode,
  generateEquipmentBarcode,
  generateQrDataUrl,
  generateQrSvgMarkup,
} from "../barcode";
import { InventoryItem } from "../../types/inventory";

describe("QR Code & Batch Tracking Utilities", () => {
  it("generates distinct equipment and batch QR IDs", () => {
    const eq = generateEquipmentBarcode("Oscilloscope");
    const batch = generateBatchBarcode("Resistors");

    expect(eq).toMatch(/^KM100-EQ-[A-Z0-9]+$/);
    expect(batch).toMatch(/^KM100-BCH-[A-Z0-9]+$/);

    const unique = generateEquipmentBarcode("Oscilloscope", [eq]);
    expect(unique).not.toBe(eq);
    expect(buildQrPayload(eq)).toBe(eq);
  });

  it("generates valid QR SVG markup and PNG Data URL", async () => {
    const svg = await generateQrSvgMarkup("KM100-EQ-001");
    expect(svg).toContain("<svg");
    expect(svg).toContain("</svg>");

    const dataUrl = await generateQrDataUrl("KM100-EQ-001");
    expect(dataUrl.startsWith("data:image/png;base64,")).toBe(true);
  });

  it("matches items by equipment QR ID, batchCode, or URL-encoded QR payload", () => {
    const items: InventoryItem[] = [
      {
        id: "1",
        roomId: "r1",
        name: "Torque Wrench",
        category: "Tools",
        quantity: 2,
        barcode: "KM100-EQ-WRN1",
        isBatch: false,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
      {
        id: "2",
        roomId: "r1",
        name: "10k Ohm Resistors",
        category: "Consumables",
        quantity: 200,
        barcode: "KM100-BCH-RES9",
        isBatch: true,
        batchCode: "LOT-2026-A",
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ];

    expect(findItemByBarcode(items, "km100-eq-wrn1")?.id).toBe("1");
    expect(findItemByBarcode(items, "LOT-2026-A")?.id).toBe("2");
    expect(
      findItemByBarcode(items, "https://km100.edu.ph/?qr=KM100-EQ-WRN1")?.id,
    ).toBe("1");
    expect(findItemByBarcode(items, "UNKNOWN")).toBeUndefined();
  });
});
