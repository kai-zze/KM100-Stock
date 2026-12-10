import QRCode from "qrcode";
import { InventoryItem } from "../types/inventory";

const CODE_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function randomCodeChars(length: number): string {
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    return Array.from(
      bytes,
      (b) => CODE_ALPHABET[b % CODE_ALPHABET.length],
    ).join("");
  }
  let out = "";
  while (out.length < length) {
    out += Math.random().toString(36).slice(2).toUpperCase();
  }
  return out.replace(/[^A-Z0-9]/g, "").slice(0, length);
}

function generateUniqueCode(
  prefix: string,
  seed?: string,
  existingCodes?: Iterable<string>,
): string {
  const existing = existingCodes
    ? new Set(
        Array.from(existingCodes, (c) => (c || "").trim().toUpperCase()).filter(
          Boolean,
        ),
      )
    : null;

  const cleanSeed = (seed || "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()
    .slice(-4);

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const rand = randomCodeChars(cleanSeed ? 4 : 6);
    const candidate = `${prefix}-${cleanSeed}${rand}`;
    if (!existing || !existing.has(candidate)) {
      return candidate;
    }
  }
  return `${prefix}-${randomCodeChars(8)}`;
}

/**
 * Generates a collision-resistant equipment QR code ID (per unit/asset).
 */
export function generateEquipmentBarcode(
  seed?: string,
  existingCodes?: Iterable<string>,
): string {
  return generateUniqueCode("KM100-EQ", seed, existingCodes);
}

/**
 * Generates a collision-resistant batch QR code ID for small consumable/bulk items.
 */
export function generateBatchBarcode(
  seed?: string,
  existingCodes?: Iterable<string>,
): string {
  return generateUniqueCode("KM100-BCH", seed, existingCodes);
}

/**
 * Builds the QR payload string. When `deepLink` is enabled in an HTTP(S)
 * browser context, encodes a `?qr=` URL so native phone cameras can open
 * the item directly while remaining compatible with `findItemByBarcode`.
 */
export function buildQrPayload(
  code: string,
  options?: { deepLink?: boolean },
): string {
  const clean = code.trim() || "KM100";
  if (
    options?.deepLink &&
    typeof window !== "undefined" &&
    window.location?.origin &&
    window.location.protocol.startsWith("http")
  ) {
    return `${window.location.origin}/?qr=${encodeURIComponent(clean)}`;
  }
  return clean;
}

/**
 * Generates a crisp SVG string for a QR code.
 */
export async function generateQrSvgMarkup(
  text: string,
  width: number = 140,
  options?: { deepLink?: boolean },
): Promise<string> {
  const payload = buildQrPayload(text, options);
  return QRCode.toString(payload, {
    type: "svg",
    width,
    margin: 1,
    errorCorrectionLevel: "Q",
    color: {
      dark: "#000000",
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
  options?: { deepLink?: boolean },
): Promise<string> {
  const payload = buildQrPayload(text, options);
  return QRCode.toDataURL(payload, {
    width,
    margin: 1,
    errorCorrectionLevel: "Q",
    color: {
      dark: "#000000",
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
