import QRCode from "qrcode";
import { InventoryItem } from "../types/inventory";

/**
 * Generates a unique equipment QR code ID (per unit/asset).
 */
export function generateEquipmentBarcode(seed?: string): string {
  const cleanSeed = (seed || "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()
    .slice(-4);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const suffix = cleanSeed ? `${cleanSeed}${rand.slice(0, 2)}` : rand;
  return `KM100-EQ-${suffix}`;
}

/**
 * Generates a batch QR code ID for small consumable/bulk items.
 */
export function generateBatchBarcode(seed?: string): string {
  const cleanSeed = (seed || "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()
    .slice(-4);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const suffix = cleanSeed ? `${cleanSeed}${rand.slice(0, 2)}` : rand;
  return `KM100-BCH-${suffix}`;
}

/**
 * Generates a crisp SVG string for a QR code.
 */
export async function generateQrSvgMarkup(
  text: string,
  width: number = 140,
): Promise<string> {
  const clean = text.trim() || "KM100";
  return QRCode.toString(clean, {
    type: "svg",
    width,
    margin: 1,
    errorCorrectionLevel: "M",
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });
}

/**
 * Generates a PNG Data URL for a QR code (for display and printable sticker labels).
 */
export async function generateQrDataUrl(
  text: string,
  width: number = 180,
): Promise<string> {
  const clean = text.trim() || "KM100";
  return QRCode.toDataURL(clean, {
    width,
    margin: 1,
    errorCorrectionLevel: "M",
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });
}

/**
 * Finds an inventory item matching a scanned QR code or batch code.
 */
export function findItemByBarcode(
  items: InventoryItem[],
  rawCode: string,
): InventoryItem | undefined {
  let target = rawCode.trim();
  if (!target) return undefined;

  // Support URL-encoded QR payloads like https://.../ ?qr=KM100-EQ-1234
  if (target.includes("qr=") || target.includes("barcode=")) {
    try {
      const url = new URL(target);
      target =
        url.searchParams.get("qr") || url.searchParams.get("barcode") || target;
    } catch {
      const match = target.match(/(?:qr|barcode)=([^&]+)/i);
      if (match?.[1]) target = decodeURIComponent(match[1]);
    }
  }

  const normalized = target.trim().toLowerCase();
  return items.find(
    (item) =>
      (item.barcode && item.barcode.trim().toLowerCase() === normalized) ||
      (item.batchCode && item.batchCode.trim().toLowerCase() === normalized),
  );
}
