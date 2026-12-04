import * as XLSX from "xlsx";
import {
  ColumnDefinition,
  InventoryItem,
  ItemStatus,
} from "../types/inventory";
import { generateItemId } from "./ids";
import { normalizeStatus } from "./status";
import { normalizeCategory, getCategoryCanonical } from "./category";
import { parseCsvMatrix } from "./csvImport";

export interface ParsedImportItem extends InventoryItem {
  /** Facility name discovered in the sheet. Resolved to a room id on import. */
  room: string;
}

export interface SheetBreakdown {
  sheetName: string;
  count: number;
}

export interface DiscoveredColumn {
  id: string;
  label: string;
  type: "text" | "number";
}

export type ColumnMappingTarget =
  | { kind: "existing"; columnId: string }
  | {
      kind: "new";
      id: string;
      label: string;
      type: "text" | "number";
    }
  | { kind: "skip" };

export interface DetectedHeaderColumn {
  sourceKey: string;
  sourceLabel: string;
  sampleValues: string[];
  target: ColumnMappingTarget;
}

export interface NewDropdownValueEntry {
  columnId: string;
  columnLabel: string;
  value: string;
  count: number;
  existingOptions: string[];
  mapTo: string; // "__new__" | existing option | "__ignore__"
}

export interface RawSheetMatrix {
  sheetName: string;
  matrix: unknown[][];
}

export interface ImportAnalysis {
  fileName: string;
  fileSize: string;
  totalItems: number;
  items: ParsedImportItem[];
  roomsList: string[];
  roomCounts: Record<string, number>;
  sheetBreakdown: SheetBreakdown[];
  samplePreview: ParsedImportItem[];
  discoveredColumns: DiscoveredColumn[];
  columnMappings: DetectedHeaderColumn[];
  newDropdownValues: NewDropdownValueEntry[];
  rawSheets?: RawSheetMatrix[];
}

type CanonicalField =
  "name" | "category" | "quantity" | "units" | "status" | "remarks" | "room";

const FIELD_ALIASES: Record<string, CanonicalField> = {
  itemname: "name",
  name: "name",
  item: "name",
  itemdescription: "name",
  description: "name",
  article: "name",
  equipment: "name",
  asset: "name",

  category: "category",
  type: "category",
  classification: "category",
  group: "category",

  quantity: "quantity",
  qty: "quantity",
  count: "quantity",
  stock: "quantity",
  onhand: "quantity",
  pieces: "quantity",

  units: "units",
  unit: "units",
  uom: "units",
  measure: "units",

  status: "status",
  condition: "status",
  state: "status",
  conditionstatus: "status",
  statuscondition: "status",

  remarks: "remarks",
  remark: "remarks",
  notes: "remarks",
  note: "remarks",
  comment: "remarks",
  comments: "remarks",

  room: "room",
  roomname: "room",
  roomlocation: "room",
  location: "room",
  facility: "room",
  facilityroom: "room",
  area: "room",
  assignedroom: "room",
  roomfacility: "room",
};

const normalizeKey = (value: unknown): string =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const HEADER_SCAN_ROWS = 25;

/** Sheet names that are report scaffolding rather than a facility name. */
function isGenericSheetName(name: string): boolean {
  const s = name.toLowerCase();
  return (
    /^sheet\s*\d*$/.test(s) ||
    s.includes("master") ||
    s.includes("inventory") ||
    s.includes("summary") ||
    s.includes("template") ||
    s.includes("report") ||
    s.includes("catalog")
  );
}

interface HeaderMap {
  rowIndex: number;
  columns: Partial<Record<CanonicalField, number>>;
  customColumns: Record<string, number>;
  score: number;
}

const CANONICAL_SET = new Set<string>([
  "name",
  "category",
  "quantity",
  "units",
  "status",
  "remarks",
  "room",
]);

/** Common row-number / index headers that should be skipped by default. */
const IGNORED_INDEX_HEADERS = new Set<string>([
  "no",
  "itemno",
  "srno",
  "sno",
  "seq",
  "seqno",
  "row",
  "rowno",
  "index",
]);

function buildColumnLookup(existingColumns: ColumnDefinition[]) {
  const byKey = new Map<string, ColumnDefinition>();
  existingColumns.forEach((col) => {
    const idKey = normalizeKey(col.id);
    const labelKey = normalizeKey(col.label);
    if (idKey && !byKey.has(idKey)) byKey.set(idKey, col);
    if (labelKey && !byKey.has(labelKey)) byKey.set(labelKey, col);
  });
  return byKey;
}

function matchDropdownOption(value: string, options?: string[]): string {
  if (!value || !options || options.length === 0) return value;
  const lower = value.trim().toLowerCase();
  const matched = options.find((opt) => opt.trim().toLowerCase() === lower);
  return matched ?? value;
}

function findHeaderRow(
  matrix: unknown[][],
  existingColumns: ColumnDefinition[] = [],
): HeaderMap | null {
  let best: HeaderMap | null = null;
  let fallback: HeaderMap | null = null;
  const colLookup = buildColumnLookup(existingColumns);

  const limit = Math.min(matrix.length, HEADER_SCAN_ROWS);
  for (let r = 0; r < limit; r++) {
    const row = matrix[r] || [];
    const columns: Partial<Record<CanonicalField, number>> = {};
    const customColumns: Record<string, number> = {};
    let matches = 0;
    let nonEmptyCount = 0;

    row.forEach((cell, index) => {
      if (String(cell ?? "").trim().length > 0) nonEmptyCount += 1;
      const key = normalizeKey(cell);
      if (!key) return;

      const matchedCol = colLookup.get(key);
      if (matchedCol) {
        if (CANONICAL_SET.has(matchedCol.id)) {
          const field = matchedCol.id as CanonicalField;
          if (columns[field] === undefined) {
            columns[field] = index;
            matches += 1;
          }
          return;
        }
        if (customColumns[matchedCol.id] === undefined) {
          customColumns[matchedCol.id] = index;
          matches += 1;
        }
        return;
      }

      const field = FIELD_ALIASES[key];
      if (field && columns[field] === undefined) {
        columns[field] = index;
        matches += 1;
      }
    });

    if (columns.name === undefined) {
      if (nonEmptyCount >= 2 && (!fallback || matches > fallback.score)) {
        fallback = { rowIndex: r, columns, customColumns, score: matches };
      }
      continue;
    }

    const score = matches + 2;
    if (!best || score > best.score) {
      best = { rowIndex: r, columns, customColumns, score };
    }
  }

  return best || fallback;
}

function parseQuantity(raw: unknown): number {
  const str = String(raw ?? "")
    .replace(/,/g, "")
    .trim();
  if (!str) return 0;
  const match = str.match(/-?\d+(?:\.\d+)?/);
  if (!match) return 0;
  const parsed = parseFloat(match[0]);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, parsed);
}

function cellAt(row: unknown[], index: number | undefined): string {
  if (index === undefined) return "";
  const value = row[index];
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function buildItemsFromMatrix(
  matrix: unknown[][],
  sheetName: string,
  existingColumns: ColumnDefinition[] = [],
  overrideMap?: Map<string, ColumnMappingTarget>,
  dropdownOverrideMap?: Map<string, string>,
): {
  items: ParsedImportItem[];
  discoveredColumns: DiscoveredColumn[];
  detectedHeaders: DetectedHeaderColumn[];
} {
  const header = findHeaderRow(matrix, existingColumns);
  if (!header) {
    return { items: [], discoveredColumns: [], detectedHeaders: [] };
  }

  const headerRow = matrix[header.rowIndex] || [];
  const colById = new Map(existingColumns.map((c) => [c.id, c]));

  const seenExtraIds = new Set<string>(existingColumns.map((c) => c.id));
  const detectedHeaders: DetectedHeaderColumn[] = [];
  const indexToTarget = new Map<number, ColumnMappingTarget>();

  headerRow.forEach((cell, idx) => {
    const rawHeader = String(cell ?? "").trim();
    const key = normalizeKey(rawHeader);
    if (!rawHeader || !key) return;

    let target: ColumnMappingTarget | undefined = overrideMap?.get(key);

    if (!target) {
      const canonicalHit = (
        Object.entries(header.columns) as Array<[CanonicalField, number]>
      ).find(([, colIdx]) => colIdx === idx);

      if (canonicalHit) {
        target = { kind: "existing", columnId: canonicalHit[0] };
      } else {
        const customHit = Object.entries(header.customColumns).find(
          ([, colIdx]) => colIdx === idx,
        );
        if (customHit) {
          target = { kind: "existing", columnId: customHit[0] };
        } else if (IGNORED_INDEX_HEADERS.has(key)) {
          target = { kind: "skip" };
        } else {
          const baseId = `custom_${key}`;
          let id = baseId;
          let suffix = 2;
          while (seenExtraIds.has(id)) {
            id = `${baseId}_${suffix++}`;
          }
          seenExtraIds.add(id);
          target = {
            kind: "new",
            id,
            label: rawHeader,
            type: "number",
          };
        }
      }
    }

    indexToTarget.set(idx, target);

    const sampleValues: string[] = [];
    for (
      let r = header.rowIndex + 1;
      r < matrix.length && sampleValues.length < 3;
      r++
    ) {
      const val = cellAt(matrix[r] || [], idx);
      if (val && !sampleValues.includes(val)) sampleValues.push(val);
    }

    detectedHeaders.push({
      sourceKey: key,
      sourceLabel: rawHeader,
      sampleValues,
      target,
    });
  });

  let nameIdx: number | undefined;
  let qtyIdx: number | undefined;
  indexToTarget.forEach((t, idx) => {
    if (t.kind === "existing" && t.columnId === "name" && nameIdx === undefined)
      nameIdx = idx;
    if (
      t.kind === "existing" &&
      t.columnId === "quantity" &&
      qtyIdx === undefined
    )
      qtyIdx = idx;
  });

  if (nameIdx === undefined) {
    return { items: [], discoveredColumns: [], detectedHeaders };
  }

  const headerNameKey = normalizeKey(cellAt(headerRow, nameIdx));
  const categoryOptions = colById.get("category")?.options;
  const unitOptions = colById.get("units")?.options;

  const newColStats = new Map<
    string,
    { id: string; label: string; hasNonNumeric: boolean; hasValue: boolean }
  >();

  const items: ParsedImportItem[] = [];
  const fallbackRoom = isGenericSheetName(sheetName) ? "" : sheetName.trim();

  for (let r = header.rowIndex + 1; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const name = cellAt(row, nameIdx);

    if (!name) continue;
    const nameKey = normalizeKey(name);
    if (nameKey === headerNameKey && qtyIdx !== undefined) {
      const qtyRaw = normalizeKey(cellAt(row, qtyIdx));
      const expectedQtyKey = normalizeKey(cellAt(headerRow, qtyIdx));
      if (qtyRaw === expectedQtyKey) continue;
    }
    if (
      nameKey === "total" ||
      nameKey === "totalinventorysummary" ||
      nameKey === "totals"
    ) {
      continue;
    }

    let category = "General";
    let quantity = 0;
    let units = "pcs";
    let status: ItemStatus = "Working";
    let remarks = "";
    let room = fallbackRoom;
    const extraFields: Record<string, string | number> = {};

    indexToTarget.forEach((target, idx) => {
      if (target.kind === "skip") return;
      const rawVal = cellAt(row, idx);

      if (target.kind === "existing") {
        const colId = target.columnId;
        if (colId === "name") return;
        if (colId === "category") {
          const normalized = normalizeCategory(rawVal || "General");
          const override = dropdownOverrideMap?.get(
            `category::${normalized.toLowerCase()}`,
          );
          category =
            override && override !== "__new__" && override !== "__ignore__"
              ? override
              : normalized;
          return;
        }
        if (colId === "quantity") {
          quantity = parseQuantity(rawVal);
          return;
        }
        if (colId === "units") {
          const matched = matchDropdownOption(rawVal || "pcs", unitOptions);
          const override = dropdownOverrideMap?.get(
            `units::${matched.toLowerCase()}`,
          );
          units =
            override && override !== "__new__" && override !== "__ignore__"
              ? override
              : matched;
          return;
        }
        if (colId === "status" || colId === "condition") {
          status = normalizeStatus(rawVal || "Working") as ItemStatus;
          return;
        }
        if (colId === "remarks") {
          remarks = rawVal;
          return;
        }
        if (colId === "room") {
          if (rawVal) room = rawVal;
          return;
        }

        if (!rawVal) return;
        const colDef = colById.get(colId);
        if (colDef?.type === "dropdown") {
          const matched = matchDropdownOption(rawVal, colDef.options);
          const override = dropdownOverrideMap?.get(
            `${colId}::${matched.toLowerCase()}`,
          );
          extraFields[colId] =
            override && override !== "__new__" && override !== "__ignore__"
              ? override
              : matched;
        } else if (colDef?.type === "number") {
          const num = Number(rawVal.replace(/,/g, ""));
          extraFields[colId] = Number.isFinite(num) ? num : rawVal;
        } else {
          extraFields[colId] = rawVal;
        }
        return;
      }

      if (!rawVal) return;
      let stat = newColStats.get(target.id);
      if (!stat) {
        stat = {
          id: target.id,
          label: target.label,
          hasNonNumeric: false,
          hasValue: false,
        };
        newColStats.set(target.id, stat);
      }
      stat.hasValue = true;
      const num = Number(rawVal.replace(/,/g, ""));
      if (!Number.isFinite(num)) {
        stat.hasNonNumeric = true;
        extraFields[target.id] = rawVal;
      } else {
        extraFields[target.id] = target.type === "number" ? num : rawVal;
      }
    });

    const now = new Date().toISOString();
    items.push({
      ...extraFields,
      id: generateItemId(),
      roomId: "",
      name,
      category,
      quantity,
      units,
      status,
      condition: status,
      remarks,
      room,
      createdAt: now,
      updatedAt: now,
    });
  }

  const discoveredColumns: DiscoveredColumn[] = [];
  detectedHeaders.forEach((dh) => {
    if (dh.target.kind === "new") {
      const stat = newColStats.get(dh.target.id);
      if (stat && stat.hasValue) {
        const inferredType: "text" | "number" = stat.hasNonNumeric
          ? "text"
          : "number";
        if (!overrideMap?.has(dh.sourceKey)) {
          dh.target = { ...dh.target, type: inferredType };
        }
        discoveredColumns.push({
          id: dh.target.id,
          label: dh.target.label,
          type: dh.target.type,
        });
      }
    }
  });

  return { items, discoveredColumns, detectedHeaders };
}

function computeNewDropdownValues(
  items: ParsedImportItem[],
  existingColumns: ColumnDefinition[],
  prevOverrides?: Map<string, string>,
): NewDropdownValueEntry[] {
  const entries: NewDropdownValueEntry[] = [];

  existingColumns.forEach((col) => {
    if (col.type !== "dropdown") return;
    if (col.id === "status" || col.id === "condition") return; // handled by normalizeStatus
    const opts = col.options || [];
    const seenExisting = new Set(opts.map((o) => o.trim().toLowerCase()));
    const counts = new Map<string, { value: string; count: number }>();

    items.forEach((item) => {
      const raw = item[col.id];
      if (raw === undefined || raw === null) return;
      let val = String(raw).trim();
      if (!val) return;
      if (col.id === "category") {
        val = normalizeCategory(val);
        const canonical = getCategoryCanonical(val);
        const canonicalLower = canonical.toLowerCase();
        if (seenExisting.has(canonicalLower)) return;
        const existing = counts.get(canonicalLower);
        if (existing) {
          existing.count += 1;
        } else {
          counts.set(canonicalLower, { value: val, count: 1 });
        }
        return;
      }
      const lower = val.toLowerCase();
      if (seenExisting.has(lower)) return;
      const existing = counts.get(lower);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(lower, { value: val, count: 1 });
      }
    });

    counts.forEach(({ value, count }, lower) => {
      const overrideKey = `${col.id}::${lower}`;
      entries.push({
        columnId: col.id,
        columnLabel: col.label,
        value,
        count,
        existingOptions: opts,
        mapTo: prevOverrides?.get(overrideKey) || "__new__",
      });
    });
  });

  return entries;
}

function summarize(
  fileName: string,
  fileSize: string,
  items: ParsedImportItem[],
  sheetBreakdown: SheetBreakdown[],
  discoveredColumns: DiscoveredColumn[],
  columnMappings: DetectedHeaderColumn[],
  existingColumns: ColumnDefinition[],
  rawSheets?: RawSheetMatrix[],
  dropdownOverrides?: Map<string, string>,
): ImportAnalysis {
  const roomCounts: Record<string, number> = {};
  items.forEach((item) => {
    const key = item.room || "Unassigned";
    roomCounts[key] = (roomCounts[key] || 0) + 1;
  });

  return {
    fileName,
    fileSize,
    totalItems: items.length,
    items,
    roomsList: Object.keys(roomCounts).filter((name) => name !== "Unassigned"),
    roomCounts,
    sheetBreakdown,
    samplePreview: items.slice(0, 5),
    discoveredColumns,
    columnMappings,
    newDropdownValues: computeNewDropdownValues(
      items,
      existingColumns,
      dropdownOverrides,
    ),
    rawSheets,
  };
}

function readAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => resolve(event.target?.result as ArrayBuffer);
    reader.onerror = () =>
      reject(reader.error ?? new Error("Failed to read file."));
    reader.readAsArrayBuffer(file);
  });
}

function readAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => resolve(String(event.target?.result ?? ""));
    reader.onerror = () =>
      reject(reader.error ?? new Error("Failed to read file."));
    reader.readAsText(file);
  });
}

function runMatricesAnalysis(
  fileName: string,
  fileSize: string,
  rawSheets: RawSheetMatrix[],
  existingColumns: ColumnDefinition[],
  overrideMap?: Map<string, ColumnMappingTarget>,
  dropdownOverrideMap?: Map<string, string>,
): ImportAnalysis {
  const items: ParsedImportItem[] = [];
  const sheetBreakdown: SheetBreakdown[] = [];
  const discoveredMap = new Map<string, DiscoveredColumn>();
  const mappingsMap = new Map<string, DetectedHeaderColumn>();

  const collectDiscovered = (cols: DiscoveredColumn[]) => {
    cols.forEach((col) => {
      const existing = discoveredMap.get(col.id);
      if (!existing) {
        discoveredMap.set(col.id, { ...col });
      } else if (col.type === "text" && existing.type === "number") {
        existing.type = "text";
      }
    });
  };

  const collectMappings = (headers: DetectedHeaderColumn[]) => {
    headers.forEach((h) => {
      const existing = mappingsMap.get(h.sourceKey);
      if (!existing) {
        mappingsMap.set(h.sourceKey, {
          ...h,
          sampleValues: [...h.sampleValues],
        });
      } else {
        h.sampleValues.forEach((sv) => {
          if (
            existing.sampleValues.length < 3 &&
            !existing.sampleValues.includes(sv)
          ) {
            existing.sampleValues.push(sv);
          }
        });
      }
    });
  };

  rawSheets.forEach(({ sheetName, matrix }) => {
    const {
      items: parsed,
      discoveredColumns,
      detectedHeaders,
    } = buildItemsFromMatrix(
      matrix,
      sheetName,
      existingColumns,
      overrideMap,
      dropdownOverrideMap,
    );
    collectMappings(detectedHeaders);
    if (parsed.length > 0) {
      items.push(...parsed);
      collectDiscovered(discoveredColumns);
      sheetBreakdown.push({ sheetName, count: parsed.length });
    }
  });

  return summarize(
    fileName,
    fileSize,
    items,
    sheetBreakdown,
    Array.from(discoveredMap.values()),
    Array.from(mappingsMap.values()),
    existingColumns,
    rawSheets,
    dropdownOverrideMap,
  );
}

/**
 * Parse any supported spreadsheet into a previewable import analysis.
 * Matches headers against existing system columns (and canonical aliases),
 * normalizes dropdown values, skips row-number headers, and discovers any new columns.
 */
export async function analyzeSpreadsheet(
  file: File,
  existingColumns: ColumnDefinition[] = [],
): Promise<ImportAnalysis> {
  const fileSize = `${(file.size / 1024).toFixed(1)} KB`;
  const isCsv = file.name.toLowerCase().endsWith(".csv");
  const rawSheets: RawSheetMatrix[] = [];

  if (isCsv) {
    const text = await readAsText(file);
    rawSheets.push({
      sheetName: file.name.replace(/\.csv$/i, ""),
      matrix: parseCsvMatrix(text),
    });
  } else {
    const buffer = await readAsArrayBuffer(file);
    const workbook = XLSX.read(new Uint8Array(buffer), { type: "array" });

    workbook.SheetNames.forEach((sheetName) => {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) return;
      const matrix = (XLSX.utils.sheet_to_json as any)(sheet, {
        header: 1,
        defval: "",
        blankrows: false,
      }) as unknown[][];
      rawSheets.push({ sheetName, matrix });
    });
  }

  return runMatricesAnalysis(file.name, fileSize, rawSheets, existingColumns);
}

/**
 * Rebuild an ImportAnalysis after the admin adjusts column mappings or
 * resolves new dropdown values in ImportPreviewModal.
 */
export function applyImportMappings(
  analysis: ImportAnalysis,
  columnMappings: DetectedHeaderColumn[],
  dropdownValues: NewDropdownValueEntry[],
  existingColumns: ColumnDefinition[],
): ImportAnalysis {
  if (!analysis.rawSheets || analysis.rawSheets.length === 0) {
    return analysis;
  }

  const overrideMap = new Map<string, ColumnMappingTarget>();
  columnMappings.forEach((m) => {
    overrideMap.set(m.sourceKey, m.target);
  });

  const dropdownOverrideMap = new Map<string, string>();
  dropdownValues.forEach((dv) => {
    dropdownOverrideMap.set(
      `${dv.columnId}::${dv.value.toLowerCase()}`,
      dv.mapTo,
    );
  });

  return runMatricesAnalysis(
    analysis.fileName,
    analysis.fileSize,
    analysis.rawSheets,
    existingColumns,
    overrideMap,
    dropdownOverrideMap,
  );
}

export interface ReconcileColumnsResult {
  columns: ColumnDefinition[];
  changed: boolean;
  addedColumns: number;
  addedOptions: number;
}

/**
 * Reconcile existing system columns with an import analysis:
 * 1. Appends any newly discovered columns so they appear in the table and Edit Columns modal.
 * 2. Syncs any newly imported values for dropdown columns (category, units, status, custom)
 *    into each column's `options` list (case-insensitive dedup).
 */
export function reconcileColumnsWithImport(
  existingColumns: ColumnDefinition[],
  analysis: ImportAnalysis,
): ReconcileColumnsResult {
  let changed = false;
  let addedColumns = 0;
  let addedOptions = 0;

  const nextColumns: ColumnDefinition[] = existingColumns.map((col) => ({
    ...col,
    options: col.options ? [...col.options] : undefined,
  }));

  const knownIds = new Set(nextColumns.map((c) => normalizeKey(c.id)));
  const knownLabels = new Set(nextColumns.map((c) => normalizeKey(c.label)));

  (analysis.discoveredColumns || []).forEach((disc) => {
    const idKey = normalizeKey(disc.id);
    const labelKey = normalizeKey(disc.label);
    if (knownIds.has(idKey) || knownLabels.has(labelKey)) return;

    knownIds.add(idKey);
    knownLabels.add(labelKey);
    nextColumns.push({
      id: disc.id,
      label: disc.label,
      type: disc.type,
      required: false,
      isSystem: false,
      order: nextColumns.length + 1,
    });
    addedColumns += 1;
    changed = true;
  });

  const ignoredDropdownKeys = new Set<string>(
    (analysis.newDropdownValues || [])
      .filter((dv) => dv.mapTo === "__ignore__")
      .map((dv) => `${dv.columnId}::${dv.value.trim().toLowerCase()}`),
  );

  // Sync dropdown options with imported values so Edit Columns & Edit Item stay in sync
  nextColumns.forEach((col) => {
    if (col.type !== "dropdown") return;
    const opts = col.options ? [...col.options] : [];
    const seenOpts = new Set(opts.map((o) => o.trim().toLowerCase()));

    analysis.items.forEach((item) => {
      const raw = item[col.id];
      if (raw === undefined || raw === null) return;
      let val = String(raw).trim();
      if (!val) return;
      if (col.id === "category") {
        val = normalizeCategory(val);
        const canonical = getCategoryCanonical(val);
        const canonicalLower = canonical.toLowerCase();
        if (ignoredDropdownKeys.has(`${col.id}::${canonicalLower}`)) return;
        if (seenOpts.has(canonicalLower)) return;
        seenOpts.add(canonicalLower);
        opts.push(val);
        addedOptions += 1;
        changed = true;
        return;
      }
      const lower = val.toLowerCase();
      if (ignoredDropdownKeys.has(`${col.id}::${lower}`)) return;
      if (!seenOpts.has(lower)) {
        seenOpts.add(lower);
        opts.push(val);
        addedOptions += 1;
        changed = true;
      }
    });

    col.options = opts;
  });

  return { columns: nextColumns, changed, addedColumns, addedOptions };
}

/**
 * Generate and download an official Excel import template (.xlsx) matching the
 * current system column schema, plus an "Allowed Values" reference sheet.
 */
export function downloadImportTemplate(columns: ColumnDefinition[]): void {
  const orderedCols = [...columns].sort((a, b) => a.order - b.order);
  const hasRoomCol = orderedCols.some((c) => c.id === "room");
  const hasRemarksCol = orderedCols.some((c) => c.id === "remarks");
  const headers = [
    ...orderedCols.map((c) => c.label),
    ...(hasRoomCol ? [] : ["Room"]),
    ...(hasRemarksCol ? [] : ["Remarks"]),
  ];

  const exampleRow: Array<string | number> = orderedCols.map((col) => {
    if (col.id === "name") return "Sample Equipment";
    if (col.id === "quantity") return 1;
    if (col.id === "room") return "Computer System Servicing";
    if (col.id === "remarks") return "Example row - replace or delete";
    if (col.type === "dropdown" && col.options && col.options.length > 0) {
      return col.options[0];
    }
    if (col.type === "number") return 0;
    return "";
  });
  if (!hasRoomCol) exampleRow.push("Computer System Servicing");
  if (!hasRemarksCol) exampleRow.push("Example row - replace or delete");

  const templateSheet = XLSX.utils.aoa_to_sheet([headers, exampleRow]);
  templateSheet["!cols"] = headers.map((h) => ({
    wch: Math.max(16, h.length + 4),
  }));

  const dropdownCols = orderedCols.filter(
    (c) => c.type === "dropdown" && c.options && c.options.length > 0,
  );
  const maxOptions = dropdownCols.reduce(
    (max, c) => Math.max(max, c.options?.length || 0),
    0,
  );
  const allowedRows: string[][] = [dropdownCols.map((c) => c.label)];
  for (let i = 0; i < maxOptions; i++) {
    allowedRows.push(dropdownCols.map((c) => c.options?.[i] || ""));
  }
  const allowedSheet = XLSX.utils.aoa_to_sheet(allowedRows);
  allowedSheet["!cols"] = dropdownCols.map((c) => ({
    wch: Math.max(20, c.label.length + 4),
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, templateSheet, "Inventory Template");
  if (dropdownCols.length > 0) {
    XLSX.utils.book_append_sheet(wb, allowedSheet, "Allowed Values");
  }

  XLSX.writeFile(wb, "KM100_Import_Template.xlsx");
}
