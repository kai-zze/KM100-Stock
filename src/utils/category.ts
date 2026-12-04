import { DEFAULT_CATEGORY_OPTIONS } from "../data/defaultData";

const CANONICAL_CATEGORIES = new Set<string>(DEFAULT_CATEGORY_OPTIONS);

const CATEGORY_ALIASES: Record<string, string> = {
  tools: "Tools & Workshop Equipment",
  "tool & workshop": "Tools & Workshop Equipment",
  "workshop equipment": "Tools & Workshop Equipment",
  "kitchen & food": "Kitchen & Food Service Equipment",
  "food service": "Kitchen & Food Service Equipment",
  "it equipment": "IT & Computing Equipment",
  "computing equipment": "IT & Computing Equipment",
  "it & computing": "IT & Computing Equipment",
  networking: "Networking & Communications",
  communications: "Networking & Communications",
  "networking & comm": "Networking & Communications",
  peripherals: "Peripherals & Storage",
  storage: "Peripherals & Storage",
  "peripherals & storage": "Peripherals & Storage",
  software: "Software & Licenses",
  licenses: "Software & Licenses",
  "software & licenses": "Software & Licenses",
  "audio visual": "Audio/Visual & Events",
  "av equipment": "Audio/Visual & Events",
  events: "Audio/Visual & Events",
  "furniture & fixtures": "Furniture & Fixtures",
  furniture: "Furniture & Fixtures",
  fixtures: "Furniture & Fixtures",
  "test equipment": "Test, Measurement & Calibration",
  measurement: "Test, Measurement & Calibration",
  calibration: "Test, Measurement & Calibration",
  "test & measurement": "Test, Measurement & Calibration",
  consumables: "Consumables & Spare Parts",
  "spare parts": "Consumables & Spare Parts",
  "consumables & spares": "Consumables & Spare Parts",
  safety: "Safety & Compliance",
  compliance: "Safety & Compliance",
  "safety & compliance": "Safety & Compliance",
  books: "Books & Training Materials",
  training: "Books & Training Materials",
  "training materials": "Books & Training Materials",
};

const SHORT_FORMS: Record<string, string> = {
  "Tools & Workshop Equipment": "Tools",
  "Kitchen & Food Service Equipment": "Kitchen Equipment",
  "IT & Computing Equipment": "IT Equipment",
  "Networking & Communications": "Networking",
  "Peripherals & Storage": "Peripherals",
  "Software & Licenses": "Software",
  "Audio/Visual & Events": "AV & Events",
  "Furniture & Fixtures": "Furniture",
  "Test, Measurement & Calibration": "Test Equipment",
  "Consumables & Spare Parts": "Consumables",
  "Safety & Compliance": "Safety",
  "Books & Training Materials": "Books",
};

export function normalizeCategory(raw: unknown): string {
  const value = String(raw ?? "").trim();
  if (!value) return "General";

  if (CANONICAL_CATEGORIES.has(value)) {
    return SHORT_FORMS[value] || value;
  }

  const titleCased = toTitleCase(value);
  const lower = titleCased.toLowerCase();

  if (CATEGORY_ALIASES[lower]) {
    const canonical = CATEGORY_ALIASES[lower];
    return SHORT_FORMS[canonical] || canonical;
  }

  for (const [alias, canonical] of Object.entries(CATEGORY_ALIASES)) {
    if (lower.includes(alias)) {
      return SHORT_FORMS[canonical] || canonical;
    }
  }

  return titleCased;
}

function toTitleCase(str: string): string {
  return str
    .toLowerCase()
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function getCategoryShortForm(canonical: string): string {
  return SHORT_FORMS[canonical] || canonical;
}

export function getCategoryCanonical(shortOrAlias: string): string {
  const lower = shortOrAlias.toLowerCase().trim();
  if (CATEGORY_ALIASES[lower]) return CATEGORY_ALIASES[lower];
  for (const [alias, canonical] of Object.entries(CATEGORY_ALIASES)) {
    if (lower.includes(alias)) return canonical;
  }
  for (const canonical of DEFAULT_CATEGORY_OPTIONS) {
    if (canonical.toLowerCase() === lower) return canonical;
  }
  return shortOrAlias;
}
