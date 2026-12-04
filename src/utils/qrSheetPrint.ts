import {
  DEFAULT_FACILITIES,
  Facility,
  InventoryItem,
  Room,
  getFacility,
  getFacilityPrintName,
} from "../types/inventory";
import {
  generateBatchBarcode,
  generateEquipmentBarcode,
  generateQrDataUrl,
} from "./barcode";

export type QrSheetPaperSize = "letter" | "a4" | "legal" | "a5";

export interface PaperLayoutPreset {
  id: QrSheetPaperSize;
  label: string;
  cssSize: string;
  margin: string;
  cols: number;
  rows: number;
  perPage: number;
}

export const PAPER_LAYOUT_PRESETS: Record<QrSheetPaperSize, PaperLayoutPreset> =
  {
    letter: {
      id: "letter",
      label: 'Letter (8.5" × 11")',
      cssSize: "letter portrait",
      margin: "0.18in",
      cols: 4,
      rows: 10,
      perPage: 40,
    },
    a4: {
      id: "a4",
      label: "A4 (210 × 297 mm)",
      cssSize: "A4 portrait",
      margin: "0.1in",
      cols: 4,
      rows: 11,
      perPage: 44,
    },
    legal: {
      id: "legal",
      label: 'Legal (8.5" × 14")',
      cssSize: "legal portrait",
      margin: "0.18in",
      cols: 4,
      rows: 13,
      perPage: 52,
    },
    a5: {
      id: "a5",
      label: "A5 (148 × 210 mm)",
      cssSize: "A5 portrait",
      margin: "0.2in",
      cols: 2,
      rows: 8,
      perPage: 16,
    },
  };

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Generates QR codes for any untagged items in `selectedItems`,
 * opens a print-ready sheet that adapts label columns/rows to the selected paper size
 * (Letter: 40/page, A4: 33/page, Legal: 52/page, A5: 14/page),
 * and returns any items whose barcode was newly generated so the caller can persist them.
 */
export async function printQrLabelsSheet(
  selectedItems: InventoryItem[],
  rooms: Room[],
  facilities: Facility[] = DEFAULT_FACILITIES,
  defaultPaper: QrSheetPaperSize = "a4",
): Promise<InventoryItem[]> {
  if (selectedItems.length === 0) return [];

  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const newlyTagged: InventoryItem[] = [];
  const now = new Date().toISOString();

  const prepared = await Promise.all(
    selectedItems.map(async (item) => {
      let code = (item.barcode || item.batchCode || "").trim();
      if (!code) {
        code = item.isBatch
          ? generateBatchBarcode(item.name)
          : generateEquipmentBarcode(item.name);
        newlyTagged.push({
          ...item,
          barcode: code,
          updatedAt: now,
        });
      }

      const roomObj = roomMap.get(item.roomId);
      const fac = getFacility(roomObj?.facility || item.facility, facilities);
      const facilityName = getFacilityPrintName(fac);
      const qrDataUrl = await generateQrDataUrl(code, 180);

      return {
        code,
        itemName: item.name || "Inventory Asset",
        facilityName,
        isBatch: Boolean(item.isBatch),
        batchCode: item.batchCode,
        quantity: item.quantity,
        qrDataUrl,
      };
    }),
  );

  const win = window.open("", "_blank", "width=960,height=760");
  if (!win) return newlyTagged;

  const initialPreset = PAPER_LAYOUT_PRESETS[defaultPaper];

  const labelsHtml = prepared
    .map((entry) => {
      const hasQty =
        entry.isBatch &&
        entry.quantity !== undefined &&
        entry.quantity !== null;
      return `<div class="label">
  <img class="qr-img" src="${entry.qrDataUrl}" alt="QR ${escapeHtml(entry.code)}" />
  <div class="info">
    <div class="org">${escapeHtml(entry.facilityName)}</div>
    <div class="name">${escapeHtml(entry.itemName)}</div>
    <div class="code">${escapeHtml(entry.code)}</div>
    ${
      hasQty || (entry.isBatch && entry.batchCode)
        ? `<div class="meta-row">${
            hasQty ? `<span class="qty">QTY: ${entry.quantity}</span>` : ""
          }${
            entry.isBatch && entry.batchCode
              ? `<span class="lot">LOT: ${escapeHtml(entry.batchCode)}</span>`
              : ""
          }</div>`
        : ""
    }
  </div>
</div>`;
    })
    .join("\n");

  win.document.write(`<!doctype html>
<html>
<head>
  <title>Inventory QR Labels Sheet (${prepared.length} labels)</title>
  <style>
    @page { size: ${initialPreset.cssSize}; margin: ${initialPreset.margin}; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      font-family: Inter, system-ui, -apple-system, sans-serif;
    }
    .sheet {
      padding: 0;
      width: 100%;
      display: grid;
      grid-template-columns: repeat(auto-fill, 2in);
      gap: 2px;
      justify-content: center;
      align-content: start;
    }
    .label {
      border: 1px solid #d1d5db;
      border-radius: 2px;
      padding: 4px 6px;
      width: 2in;
      height: 1in;
      background: #ffffff;
      color: #000000;
      display: flex;
      flex-direction: row;
      align-items: center;
      justify-content: flex-start;
      gap: 7px;
      text-align: left;
      break-inside: avoid;
      page-break-inside: avoid;
      overflow: hidden;
    }
    .qr-img {
      width: 74px;
      height: 74px;
      display: block;
      flex-shrink: 0;
    }
    .info {
      min-width: 0;
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 1.5px;
    }
    .org {
      font-size: 6px;
      font-weight: 600;
      letter-spacing: 0.05em;
      color: #000000;
      text-transform: uppercase;
      line-height: 1.1;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .name {
      font-size: 9px;
      font-weight: 700;
      color: #000000;
      line-height: 1.15;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 7.5px;
      font-weight: 600;
      letter-spacing: 0.03em;
      color: #000000;
      line-height: 1.15;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .meta-row {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-wrap: wrap;
      margin-top: 1px;
    }
    .qty {
      font-size: 7.5px;
      font-weight: 700;
      color: #000000;
      line-height: 1.2;
    }
    .lot {
      font-size: 7px;
      color: #000000;
      line-height: 1.2;
    }
  </style>
</head>
<body>
  <div id="sheet-grid" class="sheet">
    ${labelsHtml}
  </div>
  <script>
    window.onload = function() { window.print(); };
  </script>
</body>
</html>`);
  win.document.close();

  return newlyTagged;
}
