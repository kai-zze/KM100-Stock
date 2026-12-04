import { describe, it, expect } from "vitest";
import {
  analyzeSpreadsheet,
  applyImportMappings,
  reconcileColumnsWithImport,
} from "../importParse";
import { ColumnDefinition } from "../../types/inventory";
import { DEFAULT_COLUMNS } from "../../data/defaultData";

function makeCsvFile(content: string, name = "inventory.csv"): File {
  return new File([content], name, { type: "text/csv" });
}

describe("analyzeSpreadsheet & reconcileColumnsWithImport", () => {
  it("matches imported headers against existing custom columns and normalizes dropdown casing", async () => {
    const existingColumns: ColumnDefinition[] = [
      ...DEFAULT_COLUMNS,
      {
        id: "custom_serial",
        label: "Serial Number",
        type: "text",
        order: 6,
      },
      {
        id: "custom_brand",
        label: "Brand",
        type: "dropdown",
        options: ["Logitech", "Dell"],
        order: 7,
      },
    ];

    const csv = [
      "ITEM NAME,CATEGORY,QUANTITY,UNITS,Status,Serial Number,Brand",
      "Mouse,tools,5,PCS,Working,SN-001,logitech",
    ].join("\n");

    const analysis = await analyzeSpreadsheet(
      makeCsvFile(csv),
      existingColumns,
    );

    expect(analysis.totalItems).toBe(1);
    expect(analysis.discoveredColumns).toHaveLength(0);
    const item = analysis.items[0];
    expect(item.category).toBe("Tools");
    expect(item.units).toBe("pcs");
    expect(item.custom_serial).toBe("SN-001");
    expect(item.custom_brand).toBe("Logitech");
  });

  it("discovers new columns and adds them plus new dropdown options in reconcileColumnsWithImport", async () => {
    const csv = [
      "ITEM NAME,CATEGORY,QUANTITY,UNITS,Status,Supplier,Asset Tag",
      "Blender,Kitchen Equipment,2,bottle,Working,Chef Depot,1001",
      "Toaster,Tools,1,pcs,Used,HomePro,1002",
    ].join("\n");

    const analysis = await analyzeSpreadsheet(
      makeCsvFile(csv),
      DEFAULT_COLUMNS,
    );

    expect(analysis.discoveredColumns).toEqual([
      { id: "custom_supplier", label: "Supplier", type: "text" },
      { id: "custom_assettag", label: "Asset Tag", type: "number" },
    ]);

    const reconciled = reconcileColumnsWithImport(DEFAULT_COLUMNS, analysis);
    expect(reconciled.changed).toBe(true);
    expect(reconciled.addedColumns).toBe(2);
    expect(reconciled.addedOptions).toBe(2);

    const catCol = reconciled.columns.find((c) => c.id === "category");
    expect(catCol?.options).toContain("Kitchen Equipment");

    const unitsCol = reconciled.columns.find((c) => c.id === "units");
    expect(unitsCol?.options).toContain("bottle");

    const supplierCol = reconciled.columns.find(
      (c) => c.id === "custom_supplier",
    );
    expect(supplierCol).toMatchObject({
      label: "Supplier",
      type: "text",
      isSystem: false,
    });

    const assetTagCol = reconciled.columns.find(
      (c) => c.id === "custom_assettag",
    );
    expect(assetTagCol).toMatchObject({
      label: "Asset Tag",
      type: "number",
      isSystem: false,
    });
  });

  it("does not mutate existing columns when everything already matches", async () => {
    const csv = [
      "ITEM NAME,CATEGORY,QUANTITY,UNITS,Status",
      "Keyboard,Tools,3,pcs,Working",
    ].join("\n");

    const analysis = await analyzeSpreadsheet(
      makeCsvFile(csv),
      DEFAULT_COLUMNS,
    );
    const reconciled = reconcileColumnsWithImport(DEFAULT_COLUMNS, analysis);

    expect(reconciled.changed).toBe(false);
    expect(reconciled.addedColumns).toBe(0);
    expect(reconciled.addedOptions).toBe(0);
    expect(reconciled.columns).toHaveLength(DEFAULT_COLUMNS.length);
  });

  it("skips row-number headers like No. and Item No. automatically", async () => {
    const csv = [
      "No.,Item No.,ITEM NAME,CATEGORY,QUANTITY,UNITS,Status",
      "1,101,Hammer,Tools,2,pcs,Working",
    ].join("\n");

    const analysis = await analyzeSpreadsheet(
      makeCsvFile(csv),
      DEFAULT_COLUMNS,
    );

    expect(analysis.discoveredColumns).toHaveLength(0);
    const noMapping = analysis.columnMappings.find((m) => m.sourceKey === "no");
    expect(noMapping?.target.kind).toBe("skip");
  });

  it("supports interactive remapping when name header is unrecognized and resolves dropdown typos", async () => {
    const csv = [
      "Particulars,CATEGORY,QUANTITY,UNITS,Status",
      "Screwdriver,Tool,4,pcs,Working",
    ].join("\n");

    const initial = await analyzeSpreadsheet(makeCsvFile(csv), DEFAULT_COLUMNS);
    expect(initial.totalItems).toBe(0);
    expect(initial.columnMappings.length).toBeGreaterThan(0);

    const remappedCols = initial.columnMappings.map((m) =>
      m.sourceKey === "particulars"
        ? { ...m, target: { kind: "existing" as const, columnId: "name" } }
        : m,
    );
    const afterColMap = applyImportMappings(
      initial,
      remappedCols,
      initial.newDropdownValues,
      DEFAULT_COLUMNS,
    );
    expect(afterColMap.totalItems).toBe(1);
    expect(afterColMap.items[0].name).toBe("Screwdriver");
    expect(afterColMap.newDropdownValues).toHaveLength(1);
    expect(afterColMap.newDropdownValues[0].value).toBe("Tool");

    const fixedDropdowns = afterColMap.newDropdownValues.map((dv) => ({
      ...dv,
      mapTo: "Tools",
    }));
    const finalAnalysis = applyImportMappings(
      afterColMap,
      afterColMap.columnMappings,
      fixedDropdowns,
      DEFAULT_COLUMNS,
    );
    expect(finalAnalysis.items[0].category).toBe("Tools");
    expect(finalAnalysis.newDropdownValues).toHaveLength(0);

    const reconciled = reconcileColumnsWithImport(
      DEFAULT_COLUMNS,
      finalAnalysis,
    );
    expect(reconciled.changed).toBe(false);
  });
});
