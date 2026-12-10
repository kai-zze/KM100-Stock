import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  FileSpreadsheet,
  Sliders,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers,
  Building,
  Printer,
  Download,
  LogOut,
  Menu,
  Shield,
  User,
} from "lucide-react";
import {
  Room,
  AppUser,
  CustodianNotification,
  Facility,
  DEFAULT_FACILITIES,
  facilitySupportsBorrowing,
  getFacility,
  getFacilityLogo,
} from "../types/inventory";
import { getRoleDisplayLabel } from "../utils/auth";

// ── Brand logo (company/facility logo with initials fallback) ─────────
const FacilityBrandLogo: React.FC<{ facility: Facility | null }> = ({
  facility,
}) => {
  const src = getFacilityLogo(facility);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!facility) return null;

  const initials =
    (facility.code || facility.shortName || "INV")
      .replace(/[^A-Za-z0-9]/g, "")
      .slice(0, 4)
      .toUpperCase() || "INV";

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={`${facility.name} logo`}
        title={facility.name}
        className="flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 select-none items-center justify-center rounded-xl bg-slate-200 text-[10px] sm:text-xs font-heading font-extrabold text-slate-700 dark:bg-slate-700 dark:text-slate-100"
      >
        {initials}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`${facility.name} logo`}
      title={facility.name}
      width={40}
      height={40}
      onError={() => setFailed(true)}
      className="h-8 w-auto max-w-[110px] sm:h-10 sm:max-w-[176px] shrink-0 select-none object-contain"
    />
  );
};

interface Props {
  onOpenColumnsModal: () => void;
  onExportExcel: (mode: "multi" | "current") => void;
  onExportCsv?: () => void;
  onDownloadTemplate?: () => void;
  onTriggerUploadExcel?: () => void;
  onOpenMobileMenu?: () => void;
  onToggleSidebar?: () => void;
  isSidebarCollapsed?: boolean;
  onOpenProfile?: () => void;
  selectedRoomId: string;
  selectedFacilityId?: string;
  facilities?: Facility[];
  currentRoom?: Room;
  currentUser?: AppUser | null;
  onSignOut?: () => void;
  notifications?: CustodianNotification[];
  onMarkNotificationsRead?: () => void;
  onOpenBorrowCenter?: () => void;
}

export const Header: React.FC<Props> = ({
  onOpenColumnsModal,
  onExportExcel,
  onExportCsv,
  onDownloadTemplate,
  onTriggerUploadExcel,
  onOpenMobileMenu,
  onToggleSidebar,
  isSidebarCollapsed,
  onOpenProfile,
  selectedRoomId,
  selectedFacilityId = "ALL",
  facilities = DEFAULT_FACILITIES,
  currentRoom,
  currentUser,
  onSignOut,
  notifications = [],
  onMarkNotificationsRead,
  onOpenBorrowCenter,
}) => {
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const unreadCount = notifications.filter((n) => !n.read).length;

  // Active tenant identity — the header name/logo follows the selected facility.
  const activeFacility =
    selectedFacilityId && selectedFacilityId !== "ALL"
      ? getFacility(selectedFacilityId, facilities)
      : null;
  const supportsBorrowing = facilitySupportsBorrowing(
    selectedFacilityId,
    facilities,
  );
  const headerTitle = activeFacility
    ? activeFacility.name
    : "Inventory Management System";
  const headerShortTitle = activeFacility
    ? activeFacility.shortName || activeFacility.name
    : "Inventory";

  useEffect(() => {
    if (!isNotifOpen) return;
    const handleDown = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setIsNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handleDown);
    return () => document.removeEventListener("mousedown", handleDown);
  }, [isNotifOpen]);

  useEffect(() => {
    if (!isExportDropdownOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (exportRef.current && !exportRef.current.contains(target))
        setIsExportDropdownOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsExportDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isExportDropdownOpen]);

  return (
    <header className="relative z-30 shrink-0 border-b border-slate-200 bg-white/95 px-2.5 py-2.5 backdrop-blur sm:px-4 sm:py-3.5 lg:px-6 no-print dark:border-slate-800 dark:bg-slate-900/95">
      <div className="flex w-full items-center justify-between gap-1.5 sm:gap-4">
        {/* Navigation / Sidebar Menu Toggle */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
          {(onOpenMobileMenu || onToggleSidebar) && (
            <button
              id="tour-mobile-menu-btn"
              type="button"
              onClick={() => {
                if (window.innerWidth < 768) {
                  onOpenMobileMenu?.();
                } else {
                  onToggleSidebar?.();
                }
              }}
              aria-label={
                isSidebarCollapsed
                  ? "Expand sidebar (Ctrl+B)"
                  : "Collapse sidebar (Ctrl+B)"
              }
              title={
                isSidebarCollapsed
                  ? "Expand sidebar (Ctrl+B)"
                  : "Collapse sidebar (Ctrl+B)"
              }
              className="p-1.5 sm:p-2 rounded-xl bg-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <Menu size={18} className="md:hidden" />
              {isSidebarCollapsed ? (
                <ChevronRight size={18} className="hidden md:block" />
              ) : (
                <ChevronLeft size={18} className="hidden md:block" />
              )}
            </button>
          )}

          <div className="flex min-w-0 items-center gap-2 sm:gap-3.5">
            <FacilityBrandLogo facility={activeFacility} />

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1
                  title={headerTitle}
                  className="text-sm sm:text-base md:text-lg font-heading font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight truncate"
                >
                  <span className="sm:hidden">{headerShortTitle}</span>
                  <span className="hidden sm:inline">{headerTitle}</span>
                </h1>
              </div>
            </div>
          </div>
        </div>

        {/* Global Actions Toolbar */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Audit Export & Reporting Tools (Targeted by Product Tour) */}
          <div
            id="tour-header-tools"
            className="flex items-center gap-1 sm:gap-1.5 shrink-0"
          >
            {/* Import Excel Spreadsheet Button (Desktop only; on mobile accessible via Export & Actions menu) */}
            {onTriggerUploadExcel && currentUser?.role === "admin" && (
              <button
                onClick={onTriggerUploadExcel}
                className="hidden sm:flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-primary-700 hover:bg-primary-800 text-white shadow-sm transition-all active:scale-[0.98] shrink-0"
                title="Import Inventory from Excel (.xlsx, .xls, .csv)"
              >
                <FileSpreadsheet size={15} />
                <span className="hidden lg:inline">Import Excel</span>
              </button>
            )}

            {/* Excel Spreadsheet Export Dropdown */}
            <div className="relative shrink-0" ref={exportRef}>
              <button
                onClick={() => setIsExportDropdownOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={isExportDropdownOpen}
                aria-label="Export inventory spreadsheet menu"
                className="flex items-center gap-1 sm:gap-1.5 px-2 py-1.5 sm:px-3 sm:py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors shrink-0"
                title="Export Inventory to Excel Spreadsheet"
              >
                <FileSpreadsheet
                  size={15}
                  className="text-emerald-700 dark:text-emerald-400"
                />
                <span className="hidden sm:inline">Export</span>
                <ChevronDown
                  size={12}
                  className="text-slate-500 dark:text-slate-400"
                />
              </button>

              {isExportDropdownOpen && (
                <>
                  <div
                    onClick={() => setIsExportDropdownOpen(false)}
                    className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[1px] sm:hidden"
                    aria-hidden="true"
                  />
                  <div
                    role="menu"
                    aria-label="Spreadsheet export options"
                    className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 max-w-sm max-h-[calc(100dvh-5rem)] overflow-y-auto mx-auto bg-white dark:bg-slate-900 rounded-2xl shadow-xl shadow-slate-900/10 dark:shadow-black/50 border border-slate-200/90 dark:border-slate-800 ring-1 ring-slate-900/5 dark:ring-white/5 p-1.5 z-50 animate-modal text-xs"
                  >
                    <div className="px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 mb-1">
                      Export Options
                    </div>

                    {/* Multi-Tab Master Excel */}
                    <button
                      onClick={() => {
                        setIsExportDropdownOpen(false);
                        onExportExcel("multi");
                      }}
                      role="menuitem"
                      className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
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
                          Multi-sheet: Overview dashboard tab + dedicated sheet
                          per room
                        </div>
                      </div>
                    </button>

                    {/* Current Room / Filtered View Excel */}
                    <button
                      onClick={() => {
                        setIsExportDropdownOpen(false);
                        onExportExcel("current");
                      }}
                      role="menuitem"
                      className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer mt-0.5"
                    >
                      <Building
                        size={15}
                        className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5"
                      />
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          {selectedRoomId === "ALL"
                            ? "Current View Catalog"
                            : `${currentRoom?.name || "Current Room"} Only`}
                          <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-1 rounded">
                            .xlsx
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Single sheet with active filters &amp; current room
                          items
                        </div>
                      </div>
                    </button>

                    {/* CSV Export */}
                    {onExportCsv && (
                      <button
                        onClick={() => {
                          setIsExportDropdownOpen(false);
                          onExportCsv();
                        }}
                        role="menuitem"
                        className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer mt-0.5"
                      >
                        <Download
                          size={15}
                          className="text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5"
                        />
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                            Export Current View CSV
                            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-1 rounded">
                              .csv
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Comma-separated table for active filters
                          </div>
                        </div>
                      </button>
                    )}

                    {/* Download Import Template (Admin Only) */}
                    {onDownloadTemplate && currentUser?.role === "admin" && (
                      <button
                        onClick={() => {
                          setIsExportDropdownOpen(false);
                          onDownloadTemplate();
                        }}
                        role="menuitem"
                        className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer mt-0.5 border-t border-slate-100 dark:border-slate-800 pt-2"
                      >
                        <FileSpreadsheet
                          size={15}
                          className="text-slate-600 dark:text-slate-300 shrink-0 mt-0.5"
                        />
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                            Download Import Template
                            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-1 rounded">
                              .xlsx
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Blank spreadsheet matching your Edit Columns schema
                          </div>
                        </div>
                      </button>
                    )}

                    {/* Mobile Print Option */}
                    <button
                      onClick={() => {
                        setIsExportDropdownOpen(false);
                        window.dispatchEvent(new Event("beforeprint"));
                        setTimeout(() => {
                          window.print();
                        }, 50);
                      }}
                      role="menuitem"
                      className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer sm:hidden mt-0.5 border-t border-slate-100 dark:border-slate-800 pt-2"
                    >
                      <Printer
                        size={15}
                        className="text-slate-600 dark:text-slate-300 shrink-0 mt-0.5"
                      />
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          Print Inventory Sheet
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Official physical audit sign-off sheet
                        </div>
                      </div>
                    </button>

                    {/* Mobile Admin Options: Import & Schema */}
                    {currentUser?.role === "admin" &&
                      (onTriggerUploadExcel || supportsBorrowing) && (
                        <div className="sm:hidden px-2.5 pt-2 pb-1 mt-1 border-t border-slate-100 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Admin &amp; Schema
                        </div>
                      )}
                    {onTriggerUploadExcel && currentUser?.role === "admin" && (
                      <button
                        onClick={() => {
                          setIsExportDropdownOpen(false);
                          onTriggerUploadExcel();
                        }}
                        role="menuitem"
                        className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer sm:hidden"
                      >
                        <FileSpreadsheet
                          size={15}
                          className="text-primary-700 dark:text-primary-400 shrink-0 mt-0.5"
                        />
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                            Import Spreadsheet
                            <span className="text-[11px] font-bold text-primary-700 dark:text-primary-400 bg-primary-50 dark:bg-primary-950/60 px-1 rounded">
                              .xlsx / .csv
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Upload or replace inventory data
                          </div>
                        </div>
                      </button>
                    )}

                    {currentUser?.role === "admin" && supportsBorrowing && (
                      <button
                        onClick={() => {
                          setIsExportDropdownOpen(false);
                          onOpenColumnsModal();
                        }}
                        role="menuitem"
                        className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer sm:hidden mt-0.5"
                      >
                        <Sliders
                          size={15}
                          className="text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5"
                        />
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                            Customize Columns (Schema)
                            <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-1 rounded">
                              Admin
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Add, reorder, or rename table columns
                          </div>
                        </div>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Print Official Physical Inventory Sheet */}
            <button
              onClick={() => {
                window.dispatchEvent(new Event("beforeprint"));
                setTimeout(() => {
                  window.print();
                }, 50);
              }}
              className="hidden sm:flex items-center gap-1.5 px-2 py-1.5 sm:px-3 sm:py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors shrink-0 cursor-pointer"
              title="Print Official Physical Inventory Sheet (Letter/A4)"
              aria-label="Print Official Physical Inventory Sheet"
            >
              <Printer size={15} />
              <span className="hidden lg:inline">Print Sheet</span>
            </button>
          </div>

          {/* Custodian Notifications Bell (Property Custodian Only) */}
          {currentUser?.role === "admin" && (
            <div className="relative shrink-0" ref={notifRef}>
              <button
                type="button"
                onClick={() => setIsNotifOpen((prev) => !prev)}
                aria-label="Borrowing notifications"
                title="Property Custodian Borrowing Notifications"
                className="relative flex p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white tabular-nums">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {isNotifOpen && (
                <div className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-1.5rem))] sm:w-96 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl z-50 overflow-hidden">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 py-3">
                    <div>
                      <p className="text-xs font-heading font-bold text-slate-900 dark:text-white">
                        Custodian Borrow Alerts
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Approvals, returns & overdue equipment
                      </p>
                    </div>
                    {unreadCount > 0 && onMarkNotificationsRead && (
                      <button
                        type="button"
                        onClick={onMarkNotificationsRead}
                        className="text-[11px] font-semibold text-primary-700 dark:text-primary-400 hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                        No borrowing alerts yet.
                      </div>
                    ) : (
                      notifications.slice(0, 15).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setIsNotifOpen(false);
                            onOpenBorrowCenter?.();
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer ${
                            !n.read
                              ? "bg-primary-50/40 dark:bg-primary-950/20"
                              : ""
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[11px] font-bold ${
                                n.type === "item_overdue"
                                  ? "text-rose-600 dark:text-rose-400"
                                  : n.type === "item_returned"
                                    ? "text-emerald-700 dark:text-emerald-400"
                                    : "text-primary-700 dark:text-primary-400"
                              }`}
                            >
                              {n.title}
                            </span>
                            <span className="text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                              {n.ticketNumber}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300 leading-snug">
                            {n.message}
                          </p>
                        </button>
                      ))
                    )}
                  </div>

                  {onOpenBorrowCenter && (
                    <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900 px-4 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setIsNotifOpen(false);
                          onOpenBorrowCenter();
                        }}
                        className="text-xs font-semibold text-primary-700 dark:text-primary-400 hover:underline cursor-pointer"
                      >
                        Open Borrowing & Tickets Center
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Schema Columns Config (Admin Only, Desktop only; on mobile accessible via dropdown) */}
          {currentUser?.role === "admin" && (
            <button
              id="tour-schema-columns-btn"
              onClick={onOpenColumnsModal}
              aria-label="Configure inventory schema columns"
              className="hidden sm:flex p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors shrink-0"
              title="Configure Inventory Schema Columns (Admin Only)"
            >
              <Sliders size={16} />
            </button>
          )}

          {/* User Profile & Sign Out */}
          {currentUser && (
            <div
              id="tour-header-profile"
              className="flex items-center gap-1 sm:gap-1.5 pl-0.5 sm:pl-2 shrink-0"
            >
              <button
                type="button"
                onClick={onOpenProfile}
                className="flex items-center gap-1 sm:gap-2 px-1.5 py-1.5 sm:px-3 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer shadow-sm group shrink-0"
                title="Account Settings - Click to change name or password"
                aria-label="Account Settings"
              >
                <span className="flex h-5 w-5 sm:h-6 sm:w-6 shrink-0 items-center justify-center rounded-lg bg-primary-100 dark:bg-primary-950/60 text-primary-800 dark:text-primary-300">
                  {currentUser.role === "admin" ? (
                    <Shield size={13} />
                  ) : (
                    <User size={13} />
                  )}
                </span>
                <span className="hidden md:inline whitespace-nowrap font-semibold truncate max-w-[120px] lg:max-w-[200px]">
                  {currentUser.fullName
                    ?.replace(/\s*\((?:Admin|Staff)\)/i, "")
                    .trim() || currentUser.email}
                </span>
                <span className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-primary-100/90 dark:bg-primary-950/90 text-primary-800 dark:text-primary-300 border border-primary-200 dark:border-primary-800">
                  {getRoleDisplayLabel(currentUser.role)}
                </span>
              </button>

              {onSignOut && (
                <button
                  onClick={onSignOut}
                  aria-label="Sign out of KM100 System"
                  title="Sign Out"
                  className="p-1.5 sm:p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors shrink-0"
                >
                  <LogOut size={15} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
