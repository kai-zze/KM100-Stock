import { TenantAccent } from "../types/inventory";

type RGB = [number, number, number];

function parseHex(hex: string): RGB {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

const BLACK: RGB = [0, 0, 0];

export function buildPrimaryScale(accent: TenantAccent): Record<string, RGB> {
  const base = parseHex(accent.accent);
  const strong = parseHex(accent.strong);
  const soft = parseHex(accent.soft);

  return {
    50: soft,
    100: mix(soft, base, 0.15),
    200: mix(soft, base, 0.38),
    300: mix(soft, base, 0.62),
    400: mix(soft, base, 0.82),
    500: base,
    600: mix(base, BLACK, 0.1),
    700: strong,
    800: mix(strong, BLACK, 0.14),
    900: mix(strong, BLACK, 0.28),
    950: mix(strong, BLACK, 0.48),
  };
}

export function applyTenantTheme(accent: TenantAccent): void {
  if (typeof document === "undefined") return;
  const scale = buildPrimaryScale(accent);
  const root = document.documentElement;
  Object.entries(scale).forEach(([shade, rgb]) => {
    root.style.setProperty(`--primary-${shade}`, rgb.join(" "));
  });
}
