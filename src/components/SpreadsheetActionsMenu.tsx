import React, { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Download,
  FileSpreadsheet,
  Layers,
  Printer,
  Upload,
} from "lucide-react";

interface SpreadsheetActionsMenuProps {
  isAdmin: boolean;
  selectedRoomName?: string;
  onExportExcel: (mode: "multi" | "current") => void;
  onExportCsv?: () => void;
  onDownloadTemplate?: () => void;
  onTriggerUploadExcel?: () => void;
}

export const SpreadsheetActionsMenu: React.FC<SpreadsheetActionsMenuProps> = ({
  isAdmin,
  selectedRoomName,
  onExportExcel,
  onExportCsv,
  onDownloadTemplate,
  onTriggerUploadExcel,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handlePrint = () => {
    window.dispatchEvent(new Event("beforeprint"));
    setTimeout(() => {
      window.print();
    }, 50);
  };

  return (
    <div id="tour-header-tools" className="flex items-center gap-2 shrink-0">
      <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-haspopup="menu"
          aria-expanded={isOpen}
          aria-label="Spreadsheet import and export menu"
          className="flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          title="Import or Export Inventory Spreadsheets"
        >
          <FileSpreadsheet
            size={15}
            className="text-emerald-700 dark:text-emerald-400 shrink-0"
          />
          <span>Excel</span>
          <ChevronDown
            size={13}
            className="text-slate-500 dark:text-slate-400"
          />
        </button>

        {isOpen && (
          <>
            <div
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[1px] sm:hidden"
              aria-hidden="true"
            />
            <div
              role="menu"
              aria-label="Spreadsheet options"
              className="fixed inset-x-3 top-20 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 max-w-sm max-h-[calc(100dvh-6rem)] overflow-y-auto mx-auto bg-white dark:bg-slate-900 rounded-xl shadow-xl shadow-slate-900/10 dark:shadow-black/50 border border-slate-200/90 dark:border-slate-800 ring-1 ring-slate-900/5 dark:ring-white/5 p-1.5 z-50 animate-modal text-xs"
            >
              {isAdmin && onTriggerUploadExcel && (
                <>
                  <div className="px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 mb-1">
                    Import Data
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onTriggerUploadExcel();
                    }}
                    role="menuitem"
                    className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer mb-1"
                  >
                    <Upload
                      size={15}
                      className="text-primary-700 dark:text-primary-400 shrink-0 mt-0.5"
                    />
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        Import Excel / CSV
                        <span className="text-[11px] font-bold text-primary-700 dark:text-primary-400 bg-primary-50 dark:bg-primary-950/60 px-1 rounded">
                          .xlsx / .csv
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Upload or update inventory from a spreadsheet
                      </div>
                    </div>
                  </button>
                </>
              )}

              <div className="px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 mb-1">
                Export Options
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onExportExcel("multi");
                }}
                role="menuitem"
                className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
              >
                <Layers
                  size={15}
                  className="text-primary-700 dark:text-primary-400 shrink-0 mt-0.5"
                />
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    Master Inventory Workbook
                    <span className="text-[11px] font-bold text-primary-700 dark:text-primary-400 bg-primary-50 dark:bg-primary-950/60 px-1 rounded">
                      .xlsx
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Multi-sheet: Overview dashboard + one tab per room
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onExportExcel("current");
                }}
                role="menuitem"
                className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer mt-0.5"
              >
                <FileSpreadsheet
                  size={15}
                  className="text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5"
                />
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    Current View Sheet
                    <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-1 rounded">
                      .xlsx
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Single styled sheet for {selectedRoomName || "current view"}
                  </div>
                </div>
              </button>

              {onExportCsv && (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onExportCsv();
                  }}
                  role="menuitem"
                  className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer mt-0.5"
                >
                  <Download
                    size={15}
                    className="text-slate-600 dark:text-slate-400 shrink-0 mt-0.5"
                  />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      Plain CSV Data
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-1 rounded">
                        .csv
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Raw comma-separated values for data systems
                    </div>
                  </div>
                </button>
              )}

              {onDownloadTemplate && (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onDownloadTemplate();
                  }}
                  role="menuitem"
                  className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer mt-0.5 border-t border-slate-100 dark:border-slate-800 pt-2"
                >
                  <Download
                    size={15}
                    className="text-sky-600 dark:text-sky-400 shrink-0 mt-0.5"
                  />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      Blank Import Template
                      <span className="text-[11px] font-bold text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60 px-1 rounded">
                        .xlsx
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Empty formatted sheet with headers for staff encoding
                    </div>
                  </div>
                </button>
              )}
            </div>
          </>
        )}
      </div>

      <button
        type="button"
        onClick={handlePrint}
        className="flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
        title="Print Official Physical Inventory Sheet (Letter/A4)"
        aria-label="Print Official Physical Inventory Sheet"
      >
        <Printer size={15} className="shrink-0" />
        <span className="hidden sm:inline">Print</span>
      </button>
    </div>
  );
};
