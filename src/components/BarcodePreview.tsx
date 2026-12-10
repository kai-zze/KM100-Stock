import React, { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { generateQrDataUrl } from "../utils/barcode";
import { escapeHtml, printHtmlViaIframe } from "../utils/htmlSafety";

interface Props {
  code: string;
  itemName?: string;
  facilityName?: string;
  isBatch?: boolean;
  batchCode?: string;
  batchQuantity?: number | string;
  compact?: boolean;
}

export const BarcodePreview: React.FC<Props> = ({
  code,
  itemName,
  facilityName,
  isBatch,
  batchCode,
  batchQuantity,
  compact = false,
}) => {
  const cleanCode = code.trim();
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  useEffect(() => {
    if (!cleanCode) {
      setQrDataUrl("");
      return;
    }
    let active = true;
    generateQrDataUrl(cleanCode, 180, { deepLink: true })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [cleanCode]);

  if (!cleanCode) return null;

  const hasBatchQty =
    isBatch &&
    batchQuantity !== undefined &&
    batchQuantity !== null &&
    String(batchQuantity).trim() !== "";

  const handlePrintLabel = () => {
    if (!qrDataUrl) return;

    const safeCode = escapeHtml(cleanCode);
    const safeFacility = escapeHtml(
      facilityName?.trim() || "KM100 Skills & Training Center",
    );
    const safeItemName = escapeHtml(itemName || "Inventory Asset");
    const safeBatchQty = escapeHtml(String(batchQuantity ?? ""));
    const safeBatchCode = escapeHtml(batchCode || "");

    const html = `<!doctype html>
<html>
<head>
  <title>KM100 QR Label - ${safeCode}</title>
  <style>
    @page { size: 2in 1in; margin: 0; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      font-family: Inter, system-ui, -apple-system, sans-serif;
    }
    @media print {
      html, body { margin: 0; padding: 0; }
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
  <div class="label">
    <img class="qr-img" src="${qrDataUrl}" alt="QR Code ${safeCode}" />
    <div class="info">
      <div class="org">${safeFacility}</div>
      <div class="name">${safeItemName}</div>
      <div class="code">${safeCode}</div>
      ${
        hasBatchQty || (isBatch && batchCode)
          ? `<div class="meta-row">${
              hasBatchQty ? `<span class="qty">QTY: ${safeBatchQty}</span>` : ""
            }${isBatch && batchCode ? `<span class="lot">LOT: ${safeBatchCode}</span>` : ""}</div>`
          : ""
      }
    </div>
  </div>
</body>
</html>`;

    printHtmlViaIframe(html);
  };

  return (
    <div className="rounded-md border border-slate-300 dark:border-slate-700 bg-white p-3 text-center">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
          {isBatch ? 'BATCH QR CODE (2" × 1")' : 'EQUIPMENT QR CODE (2" × 1")'}
        </span>

        {!compact && qrDataUrl && (
          <button
            type="button"
            onClick={handlePrintLabel}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-200 cursor-pointer"
          >
            <Printer size={11} /> Print QR Label
          </button>
        )}
      </div>

      {/* On-screen preview matching exact 2" x 1" printable label */}
      <div className="overflow-x-auto py-1">
        <div className="mx-auto flex items-center gap-[7px] w-[2in] h-[1in] rounded-[2px] border border-slate-300 bg-white px-1.5 py-1 text-left overflow-hidden">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`QR Code for ${cleanCode}`}
              className="w-[74px] h-[74px] shrink-0"
            />
          ) : (
            <div className="w-[74px] h-[74px] shrink-0 bg-slate-100 animate-pulse" />
          )}

          <div className="min-w-0 flex-1 flex flex-col items-start gap-[1.5px]">
            <p className="text-[6px] font-semibold uppercase tracking-[0.05em] text-black leading-tight truncate max-w-full">
              {facilityName?.trim() || "KM100 Skills & Training Center"}
            </p>
            <p className="text-[9px] font-bold text-black leading-tight truncate max-w-full">
              {itemName?.trim() || "Inventory Asset"}
            </p>
            <p className="font-mono text-[7.5px] font-semibold tracking-[0.03em] text-black leading-tight truncate max-w-full">
              {cleanCode}
            </p>
            {(hasBatchQty || (isBatch && batchCode)) && (
              <div className="flex items-center gap-1.5 flex-wrap mt-[1px]">
                {hasBatchQty && (
                  <span className="text-[7.5px] font-bold tabular-nums text-black leading-tight">
                    QTY: {batchQuantity}
                  </span>
                )}
                {isBatch && batchCode && (
                  <span className="text-[7px] text-black leading-tight">
                    LOT: {batchCode}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
