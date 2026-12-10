import React, { useState } from "react";
import {
  FileSpreadsheet,
  X,
  Plus,
  Folder,
  Trash2,
  ArrowRight,
  AlertTriangle,
  Download,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { ColumnDefinition, Room } from "../types/inventory";
import {
  applyImportMappings,
  type ColumnMappingTarget,
  type ImportAnalysis,
} from "../utils/importParse";
import { ConditionBadge } from "./ConditionBadge";

interface Props {
  analysis: ImportAnalysis;
  columns: ColumnDefinition[];
  currentRoom?: Room;
  onUpdateAnalysis: (next: ImportAnalysis) => void;
  onDownloadTemplate?: () => void;
  onCancel: () => void;
  onImportDirect: () => void;
  onImportCurrentRoom: () => void;
  onReplaceAll: () => void;
}

export const ImportPreviewModal: React.FC<Props> = ({
  analysis,
  columns,
  currentRoom,
  onUpdateAnalysis,
  onDownloadTemplate,
  onCancel,
  onImportDirect,
  onImportCurrentRoom,
  onReplaceAll,
}) => {
  const hasNewOrUnmapped =
    analysis.totalItems === 0 ||
    (analysis.columnMappings || []).some((m) => m.target.kind === "new");
  const [showColumnMapping, setShowColumnMapping] = useState(hasNewOrUnmapped);

  const roomChipCount = analysis.roomsList.length;
  const targetLabel = currentRoom
    ? currentRoom.name.length > 18
      ? `${currentRoom.name.slice(0, 16)}...`
      : currentRoom.name
    : "First Room";

  const encodeTarget = (target: ColumnMappingTarget): string => {
    if (target.kind === "existing") return `existing:${target.columnId}`;
    if (target.kind === "new") return `new:${target.type}`;
    return "skip";
  };

  const handleMappingChange = (sourceKey: string, encoded: string) => {
    const nextMappings = (analysis.columnMappings || []).map((m) => {
      if (m.sourceKey !== sourceKey) return m;
      let target: ColumnMappingTarget;
      if (encoded === "skip") {
        target = { kind: "skip" };
      } else if (encoded.startsWith("existing:")) {
        target = {
          kind: "existing",
          columnId: encoded.slice("existing:".length),
        };
      } else {
        const type = encoded === "new:number" ? "number" : "text";
        let id =
          m.target.kind === "new" ? m.target.id : `custom_${m.sourceKey}`;
        const existingIds = new Set(columns.map((c) => c.id));
        if (m.target.kind !== "new" && existingIds.has(id)) {
          let suffix = 2;
          while (existingIds.has(`${id}_${suffix}`)) suffix++;
          id = `${id}_${suffix}`;
        }
        target = {
          kind: "new",
          id,
          label: m.sourceLabel,
          type,
        };
      }
      return { ...m, target };
    });

    onUpdateAnalysis(
      applyImportMappings(
        analysis,
        nextMappings,
        analysis.newDropdownValues || [],
        columns,
      ),
    );
  };

  const handleDropdownOverride = (
    columnId: string,
    value: string,
    mapTo: string,
  ) => {
    const nextValues = (analysis.newDropdownValues || []).map((dv) =>
      dv.columnId === columnId && dv.value === value ? { ...dv, mapTo } : dv,
    );

    onUpdateAnalysis(
      applyImportMappings(
        analysis,
        analysis.columnMappings || [],
        nextValues,
        columns,
      ),
    );
  };

  // Close modal on Escape key press
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-4 sm:space-y-5 max-h-[calc(100dvh-2rem)] flex flex-col">
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
              <FileSpreadsheet size={22} />
            </div>
            <div>
              <h3
                id="import-modal-title"
                className="text-base font-heading font-bold text-slate-900 dark:text-white flex items-center gap-2"
              >
                <span>Spreadsheet Converted</span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                  {analysis.totalItems} items ready
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                {analysis.fileName}
                {analysis.fileSize ? ` — ${analysis.fileSize}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close import preview"
            className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto pr-1 flex-1 text-xs">
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="flex items-center justify-between text-slate-700 dark:text-slate-200">
              <span className="font-semibold">Detected Facility Rooms:</span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {roomChipCount} facility(ies)
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {analysis.roomsList.length === 0 && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  No room column found — items will use the target room.
                </span>
              )}
              {analysis.roomsList.map((name) => (
                <span
                  key={name}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-sm"
                >
                  <span>{name}</span>
                  <strong className="px-1.5 py-0.5 rounded bg-primary-100 dark:bg-primary-950/60 text-primary-800 dark:text-primary-300 font-mono text-[10px]">
                    {(analysis.roomCounts[name] || 0).toLocaleString()}
                  </strong>
                </span>
              ))}
            </div>
          </div>

          {analysis.totalItems === 0 && (
            <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 flex items-start gap-2.5 text-rose-800 dark:text-rose-200">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  No column is mapped to ITEM NAME yet.
                </p>
                <p className="text-[11px] text-rose-700 dark:text-rose-300 mt-0.5">
                  Use the Column Mapping below to assign one spreadsheet column
                  to{" "}
                  <strong>
                    {columns.find((c) => c.id === "name")?.label || "ITEM NAME"}
                  </strong>
                  .
                </p>
              </div>
            </div>
          )}

          {analysis.columnMappings && analysis.columnMappings.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowColumnMapping((v) => !v)}
                className="w-full flex items-center justify-between px-3.5 py-2.5 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    Column Mapping
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    ({analysis.columnMappings.length} detected)
                  </span>
                  {analysis.discoveredColumns.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-primary-100 dark:bg-primary-950/60 text-primary-800 dark:text-primary-300 text-[10px] font-semibold">
                      +{analysis.discoveredColumns.length} new
                    </span>
                  )}
                </div>
                {showColumnMapping ? (
                  <ChevronUp
                    size={15}
                    className="text-slate-500 dark:text-slate-400"
                  />
                ) : (
                  <ChevronDown
                    size={15}
                    className="text-slate-500 dark:text-slate-400"
                  />
                )}
              </button>

              {showColumnMapping && (
                <div className="px-3.5 pb-3 pt-1 space-y-1.5 border-t border-slate-200/80 dark:border-slate-700/80 max-h-52 overflow-y-auto">
                  {analysis.columnMappings.map((m) => (
                    <div
                      key={m.sourceKey}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 py-1.5 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {m.sourceLabel}
                        </div>
                        {m.sampleValues.length > 0 && (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            e.g. {m.sampleValues.join(", ")}
                          </div>
                        )}
                      </div>
                      <ArrowRight
                        size={13}
                        className="hidden sm:block text-slate-500 dark:text-slate-400 shrink-0"
                      />
                      <select
                        value={encodeTarget(m.target)}
                        onChange={(e) =>
                          handleMappingChange(m.sourceKey, e.target.value)
                        }
                        aria-label={`Map column ${m.sourceLabel}`}
                        className="sm:w-56 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500/40"
                      >
                        <optgroup label="Match Existing Column">
                          {columns.map((col) => (
                            <option key={col.id} value={`existing:${col.id}`}>
                              {col.label}
                            </option>
                          ))}
                          {!columns.some((c) => c.id === "room") && (
                            <option value="existing:room">
                              Room / Facility Location
                            </option>
                          )}
                          {!columns.some((c) => c.id === "remarks") && (
                            <option value="existing:remarks">
                              Remarks / Notes
                            </option>
                          )}
                        </optgroup>
                        <optgroup label="Create New Column">
                          <option value="new:text">
                            + New Text Column ({m.sourceLabel})
                          </option>
                          <option value="new:number">
                            + New Number Column ({m.sourceLabel})
                          </option>
                        </optgroup>
                        <optgroup label="Other">
                          <option value="skip">Skip / Ignore Column</option>
                        </optgroup>
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {analysis.newDropdownValues &&
            analysis.newDropdownValues.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-caution-50/70 dark:bg-caution-950/20 border border-caution-200/80 dark:border-caution-900/50 space-y-2">
                <div className="flex items-center justify-between text-caution-900 dark:text-caution-200">
                  <span className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle size={14} className="text-caution-600" />
                    New Dropdown Values Detected (Typo Guard):
                  </span>
                  <span className="font-mono text-[11px] text-caution-700 dark:text-caution-400">
                    {analysis.newDropdownValues.length} value(s)
                  </span>
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {analysis.newDropdownValues.map((dv) => (
                    <div
                      key={`${dv.columnId}-${dv.value}`}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-caution-200/80 dark:border-caution-800/60"
                    >
                      <div className="text-[11px] text-slate-700 dark:text-slate-200 truncate">
                        <span className="font-semibold text-caution-800 dark:text-caution-300">
                          {dv.columnLabel}:
                        </span>{" "}
                        &ldquo;{dv.value}&rdquo;{" "}
                        <span className="text-slate-500 dark:text-slate-400">
                          ({dv.count} {dv.count === 1 ? "row" : "rows"})
                        </span>
                      </div>
                      <select
                        value={dv.mapTo}
                        onChange={(e) =>
                          handleDropdownOverride(
                            dv.columnId,
                            dv.value,
                            e.target.value,
                          )
                        }
                        aria-label={`Resolve ${dv.columnLabel} value ${dv.value}`}
                        className="sm:w-56 px-2 py-1 rounded-lg text-[11px] font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                      >
                        <option value="__new__">
                          + Add &ldquo;{dv.value}&rdquo; to Edit Columns
                        </option>
                        <optgroup label="Map to Existing Option">
                          {dv.existingOptions.map((opt) => (
                            <option key={opt} value={opt}>
                              Use existing: {opt}
                            </option>
                          ))}
                        </optgroup>
                        <option value="__ignore__">
                          Keep on items only (don&apos;t add option)
                        </option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Sample Converted Items:
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Showing top {analysis.samplePreview.length} of{" "}
                {analysis.totalItems.toLocaleString()}
              </span>
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                  <tr>
                    <th className="p-2">Item Name</th>
                    <th className="p-2">Category</th>
                    <th className="p-2">Qty</th>
                    <th className="p-2">Status</th>
                    <th className="p-2">Assigned Room</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {analysis.samplePreview.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <td className="p-2 font-medium text-slate-900 dark:text-slate-100 max-w-[170px] truncate">
                        {item.name}
                      </td>
                      <td className="p-2 text-slate-500 dark:text-slate-400">
                        {item.category}
                      </td>
                      <td className="p-2 font-semibold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {Number(item.quantity).toLocaleString()} {item.units}
                      </td>
                      <td className="p-2">
                        <ConditionBadge condition={item.status} />
                      </td>
                      <td className="p-2 text-slate-600 dark:text-slate-300 truncate max-w-[150px]">
                        {item.room || "Target room"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="pt-3.5 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={analysis.totalItems === 0}
              onClick={onImportDirect}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-xs font-bold bg-primary-700 hover:bg-primary-800 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-md shadow-primary-700/25 transition-all active:scale-[0.98] cursor-pointer"
            >
              <Plus size={16} />
              <span>
                Add Directly to Inventory (
                {analysis.totalItems.toLocaleString()})
              </span>
            </button>

            <button
              type="button"
              disabled={analysis.totalItems === 0}
              onClick={onImportCurrentRoom}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-xs font-semibold bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-950/60 disabled:opacity-50 disabled:cursor-not-allowed text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900/50 transition-all active:scale-[0.98] cursor-pointer"
            >
              <Folder size={16} />
              <span>Add All to {targetLabel}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={analysis.totalItems === 0}
                onClick={onReplaceAll}
                className="text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
              >
                <Trash2 size={13} />
                <span>Replace Entire Database Instead</span>
              </button>
              {onDownloadTemplate && (
                <button
                  type="button"
                  onClick={onDownloadTemplate}
                  className="text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-primary-700 dark:hover:text-primary-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Download size={13} />
                  <span>Download Template (.xlsx)</span>
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
