export type ColumnType = "text" | "number" | "dropdown";

export interface ColumnDefinition {
  id: string;
  label: string;
  type: ColumnType;
  options?: string[];
  required?: boolean;
  isSystem?: boolean;
  order: number;
}

export type ItemStatus =
  | "Working"
  | "Deployed"
  | "Empty"
  | "Defective"
  | "Used"
  | "Incomplete"
  | (string & {});
export type ItemCondition = ItemStatus;

// ── Multi-Facility Governance ────────────────────────────────────────────────
export type FacilityId = string;

export interface Facility {
  id: string;
  code: string;
  name: string;
  shortName: string;
  fullName: string;
  description?: string;
  badgeClass?: string;
  isSystem?: boolean;
  // Per-tenant brand identity
  logo?: string;
  accent?: string;
  accentStrong?: string;
  accentSoft?: string;
  accentInk?: string;
}

export interface TenantAccent {
  accent: string;
  strong: string;
  soft: string;
  ink: string;
}

export const PLATFORM_ACCENT: TenantAccent = {
  accent: "#f58220",
  strong: "#b45309",
  soft: "#fdf0e3",
  ink: "#7a3a06",
};

// Distinct accent for the Property Custodian when viewing all facilities.
// Kept separate from every facility palette so the cross-facility scope is
// immediately recognizable.
export const CUSTODIAN_ALL_FACILITIES_ACCENT: TenantAccent = {
  accent: "#334155",
  strong: "#1e293b",
  soft: "#f1f5f9",
  ink: "#0f172a",
};

export function getFacilityPrintName(facility?: Facility | null): string {
  if (!facility) return "";
  const key = `${facility.id} ${facility.code}`.toLowerCase();
  if (key.includes("fac-km100-stc") || key.includes("km100"))
    return "KM100 Skills and Training Center, Inc.";
  if (key.includes("petc")) return "KM100 Private Emission Training Center";
  if (key.includes("knoah") || facility.code.toLowerCase() === "km")
    return "Knoah Mari";
  if (key.includes("red-goose") || facility.code.toLowerCase() === "rg")
    return "Red Goose";
  return facility.fullName || facility.name;
}
export function getFacilityLogo(facility?: Facility | null): string {
  if (!facility) return "";
  // Cloud-loaded facilities may not carry a logo, so fall back to the known
  // default logo by id/code. Facilities without any logo show an initials
  // fallback instead of the legacy platform logo.
  const known =
    DEFAULT_FACILITIES.find((f) => f.id === facility.id) ||
    DEFAULT_FACILITIES.find((f) => f.code === facility.code);
  return facility.logo || known?.logo || "";
}

export function getFacilityAccent(facility?: Facility | null): TenantAccent {
  if (!facility) return PLATFORM_ACCENT;
  // Cloud-loaded facilities may not carry accent fields, so fall back to the
  // known default palette by id/code before using the platform accent.
  const known =
    DEFAULT_FACILITIES.find((f) => f.id === facility.id) ||
    DEFAULT_FACILITIES.find((f) => f.code === facility.code);
  return {
    accent: facility.accent || known?.accent || PLATFORM_ACCENT.accent,
    strong:
      facility.accentStrong || known?.accentStrong || PLATFORM_ACCENT.strong,
    soft: facility.accentSoft || known?.accentSoft || PLATFORM_ACCENT.soft,
    ink: facility.accentInk || known?.accentInk || PLATFORM_ACCENT.ink,
  };
}

export const DEFAULT_FACILITIES: Facility[] = [
  {
    id: "fac-km100-stc",
    code: "KM100",
    name: "KM100 Skills and Training Center, Inc.",
    shortName: "KM100",
    fullName: "KM100 Skills and Training Center, Inc.",
    description:
      "Vocational labs, computer rooms & technical training workshops",
    badgeClass:
      "text-primary-800 bg-primary-50 border-primary-200 dark:text-primary-300 dark:bg-primary-950/60 dark:border-primary-800",
    isSystem: true,
    logo: "/logos/km100.png",
    accent: "#f58220",
    accentStrong: "#b45309",
    accentSoft: "#fdf0e3",
    accentInk: "#7a3a06",
  },
  {
    id: "fac-petc",
    code: "PETC",
    name: "PETC",
    shortName: "PETC",
    fullName: "Private Emission Testing Center",
    description:
      "Emission testing lanes, diagnostic calibration & LTO compliance",
    badgeClass:
      "text-blue-800 bg-blue-50 border-blue-200 dark:text-blue-300 dark:bg-blue-950/60 dark:border-blue-800",
    logo: "/logos/petc.png",
    accent: "#1e3a8a",
    accentStrong: "#172554",
    accentSoft: "#eff6ff",
    accentInk: "#1e3a8a",
  },
  {
    id: "fac-knoah-mari",
    code: "KM",
    name: "Knoah Mari",
    shortName: "Knoah Mari",
    fullName: "Knoah Mari Café & Events",
    description: "Heritage café, espresso bar, artisan baking & event venue",
    badgeClass:
      "text-emerald-800 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/60 dark:border-emerald-800",
    logo: "/logos/knoah-mari.png",
    accent: "#3e8b94",
    accentStrong: "#2f6e76",
    accentSoft: "#e6f4f1",
    accentInk: "#24545a",
  },
  {
    id: "fac-red-goose",
    code: "RG",
    name: "Red Goose",
    shortName: "Red Goose",
    fullName: "Red Goose Resto & Café",
    description:
      "Restaurant dining floor, commercial grill, bar & cold storage",
    badgeClass:
      "text-rose-800 bg-rose-50 border-rose-200 dark:text-rose-300 dark:bg-rose-950/60 dark:border-rose-800",
    logo: "/logos/red-goose.png",
    accent: "#e02b2b",
    accentStrong: "#b91c1c",
    accentSoft: "#fef2f2",
    accentInk: "#991b1b",
  },
];

export const FACILITIES: Facility[] = DEFAULT_FACILITIES;

export const DEFAULT_FACILITY_ID: FacilityId = "fac-km100-stc";

function findMatchingFacility(
  val: string,
  facilitiesList: Facility[],
): Facility | undefined {
  const clean = val.trim();
  const lower = clean.toLowerCase();

  // Pass 1: exact ID, code, name, or shortName matches take precedence over
  // loose substring aliases so custom facilities (e.g. "fac-petc-2", "EastCoast")
  // are never hijacked by DEFAULT_FACILITIES.
  const exactMatch = facilitiesList.find(
    (f) =>
      f &&
      (f.id === clean ||
        (f.id && f.id.toLowerCase() === lower) ||
        (f.code && f.code.toLowerCase() === lower) ||
        (f.name && f.name.toLowerCase() === lower) ||
        (f.shortName && f.shortName.toLowerCase() === lower)),
  );
  if (exactMatch) return exactMatch;

  // Pass 2: legacy / abbreviation aliases
  return facilitiesList.find(
    (f) =>
      f &&
      ((f.id === "fac-km100-stc" &&
        (clean === "STC" ||
          lower.includes("stc") ||
          lower.includes("km100") ||
          lower.includes("training"))) ||
        (f.id === "fac-petc" && lower.includes("petc")) ||
        (f.id === "fac-knoah-mari" &&
          (lower.includes("knoah") || lower === "km")) ||
        (f.id === "fac-red-goose" &&
          (lower.includes("goose") || lower === "rg"))),
  );
}

export function normalizeFacilityId(
  val?: string | null,
  customFacilities: Facility[] = DEFAULT_FACILITIES,
): FacilityId {
  if (!val) return DEFAULT_FACILITY_ID;
  const clean = val.trim();
  if (!clean) return DEFAULT_FACILITY_ID;

  const facilitiesList =
    Array.isArray(customFacilities) && customFacilities.length > 0
      ? customFacilities
      : DEFAULT_FACILITIES;

  const match = findMatchingFacility(clean, facilitiesList);
  return match ? match.id : clean;
}

export function getFacility(
  val?: string | null,
  customFacilities: Facility[] = DEFAULT_FACILITIES,
): Facility {
  const fallback =
    (Array.isArray(customFacilities) && customFacilities[0]) ||
    DEFAULT_FACILITIES[0];
  if (!val) return fallback;
  const clean = val.trim();
  if (!clean) return fallback;

  const facilitiesList =
    Array.isArray(customFacilities) && customFacilities.length > 0
      ? customFacilities
      : DEFAULT_FACILITIES;

  const match = findMatchingFacility(clean, facilitiesList);
  if (match) return match;

  return {
    id: clean,
    code: clean.slice(0, 4).toUpperCase(),
    name: clean,
    shortName: clean.slice(0, 10),
    fullName: clean,
    description: "Facility location",
    badgeClass:
      "text-slate-800 bg-slate-50 border-slate-200 dark:text-slate-300 dark:bg-slate-900 dark:border-slate-800",
  };
}

export function isKm100Facility(facility?: Facility | null): boolean {
  if (!facility) return false;
  return (
    facility.id === DEFAULT_FACILITY_ID ||
    (facility.code || "").trim().toUpperCase() === "KM100" ||
    /km100/i.test(facility.name || "")
  );
}

/**
 * The equipment borrowing workflow belongs exclusively to KM100 Skills and
 * Training Center, Inc. "All Facilities" is the KM100-centric default view,
 * so it keeps access; selecting any other company hides the feature.
 */
export function facilitySupportsBorrowing(
  selectedFacilityId?: string | null,
  facilities: Facility[] = DEFAULT_FACILITIES,
): boolean {
  if (!selectedFacilityId || selectedFacilityId === "ALL") return true;
  return isKm100Facility(getFacility(selectedFacilityId, facilities));
}

// Canonical statuses used across seed data, default columns, badges, and dashboard.
// 'Deffective' (misspelling) is accepted in legacy data but normalized to 'Defective'.
export const ITEM_STATUSES: ItemStatus[] = [
  "Working",
  "Deployed",
  "Empty",
  "Defective",
  "Used",
  "Incomplete",
];

export interface InventoryItem {
  id: string;
  roomId: string;
  facility?: FacilityId | string;
  name: string;
  category: string;
  quantity: number;
  units?: string;
  status?: ItemStatus;
  condition?: ItemCondition;
  room?: string;
  remarks?: string;
  deployedTo?: string;
  deployedLocation?: string;
  barcode?: string;
  isBatch?: boolean;
  batchCode?: string;
  batchQuantity?: number;
  expirationDate?: string;
  serialNumber?: string;
  [key: string]: any;
  createdAt: string;
  updatedAt: string;
}

export interface Room {
  id: string;
  name: string;
  description?: string;
  facility?: FacilityId | string;
}

export type UserRole = "admin" | "staff" | "instructor" | "student";

export interface AppUser {
  id: string;
  email: string;
  role: UserRole;
  fullName?: string;
  facilityId?: FacilityId;
}

export interface AppBackup {
  version: string;
  organization: string;
  exportedAt: string;
  rooms: Room[];
  columns: ColumnDefinition[];
  items: InventoryItem[];
}

// ── Pre- and Post-Inventory Audits ───────────────────────────────────────────
export type AuditPhaseType = "pre" | "post";
export type AuditPhaseStatus = "pending" | "in_progress" | "completed";

export interface AuditStaffMember {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
}

export interface AuditItemEntry {
  itemId: string;
  itemName: string;
  category: string;
  roomId: string;
  roomName: string;
  units?: string;
  expectedQty: number;
  expectedStatus: ItemStatus;
  countedQty: number | null;
  countedStatus: ItemStatus | null;
  notes?: string;
  verifiedAt?: string;
}

export interface AuditPhaseRecord {
  status: AuditPhaseStatus;
  assignedStaffId: string;
  assignedStaffName: string;
  assignedStaffEmail: string;
  scheduledAt: string;
  startedAt?: string;
  completedAt?: string;
  entries: AuditItemEntry[];
  remarks?: string;
}

export interface AuditSession {
  id: string;
  title: string;
  facilityId: string;
  roomId: string;
  roomName: string;
  trainingStartDate: string;
  trainingEndDate?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  preInventory: AuditPhaseRecord;
  postInventory: AuditPhaseRecord;
}

// ── Inventory History Logs & Analytics ──────────────────────────────────────
export type InventoryLogAction = "created" | "updated" | "deleted";

export interface InventoryLogEntry {
  id: string;
  itemId: string;
  itemName: string;
  facilityId: string;
  roomId: string;
  action: InventoryLogAction;
  previousQty: number;
  newQty: number;
  qtyDelta: number;
  timestamp: string;
}

// ── Equipment Borrowing & Ticket System ─────────────────────────────────────
export type BorrowTicketStatus =
  | "pending_instructor"
  | "approved"
  | "borrowed"
  | "returned"
  | "overdue"
  | "rejected";

export interface BorrowTicket {
  id: string;
  ticketNumber: string;
  itemId: string;
  itemName: string;
  facilityId: string;
  roomId: string;
  roomName: string;
  quantity: number;
  units?: string;
  studentName: string;
  studentIdNumber?: string;
  studentEmail?: string;
  instructorName: string;
  instructorEmail: string;
  purpose: string;
  expectedReturnAt: string;
  status: BorrowTicketStatus;
  requestedAt: string;
  approvedAt?: string;
  approvedBy?: string;
  borrowedAt?: string;
  returnedAt?: string;
  rejectedReason?: string;
  updatedAt: string;
}

export type CustodianNotificationType =
  "approved_borrow" | "item_returned" | "item_overdue";

export interface CustodianNotification {
  id: string;
  ticketId: string;
  ticketNumber: string;
  type: CustodianNotificationType;
  title: string;
  message: string;
  itemName: string;
  studentName: string;
  roomName: string;
  createdAt: string;
  read: boolean;
}
