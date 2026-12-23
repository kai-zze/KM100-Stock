import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  ChevronLeft,
  ChevronRight,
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
  getFacility,
  getFacilityLogo,
} from "../types/inventory";
import { getRoleDisplayLabel } from "../utils/auth";

// ── Brand logo (company/facility logo with initials fallback) ─────────
const FacilityBrandLogo: React.FC<{
  facility: Facility | null;
  onImageError?: () => void;
}> = ({ facility, onImageError }) => {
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
      onError={() => {
        setFailed(true);
        onImageError?.();
      }}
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
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const unreadCount = notifications.filter((n) => !n.read).length;

  // Active tenant identity — the header name/logo follows the selected facility.
  const activeFacility =
    selectedFacilityId && selectedFacilityId !== "ALL"
      ? getFacility(selectedFacilityId, facilities)
      : null;
  const activeFacilityLogo = getFacilityLogo(activeFacility);

  useEffect(() => {
    setLogoFailed(false);
  }, [activeFacilityLogo]);

  const showOnlyFacilityLogo = Boolean(
    activeFacility && activeFacilityLogo && !logoFailed,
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
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handleDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isNotifOpen]);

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
            <FacilityBrandLogo
              facility={activeFacility}
              onImageError={() => setLogoFailed(true)}
            />

            <div className={showOnlyFacilityLogo ? "sr-only" : "min-w-0"}>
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

        {/* Global Actions Toolbar (Notifications, Profile, Sign Out) */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Custodian Notifications Bell (Property Custodian Only) */}
          {currentUser?.role === "admin" && (
            <div className="relative shrink-0" ref={notifRef}>
              <button
                type="button"
                onClick={() => setIsNotifOpen((prev) => !prev)}
                aria-label="Borrowing notifications"
                aria-expanded={isNotifOpen}
                title="Property Custodian Borrowing Notifications"
                className="relative flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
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

          {/* User Profile & Sign Out */}
          {currentUser && (
            <div
              id="tour-header-profile"
              className="flex items-center gap-1 sm:gap-1.5 pl-1.5 sm:pl-2.5 ml-0.5 sm:ml-1 border-l border-slate-200 dark:border-slate-800 shrink-0"
            >
              <button
                type="button"
                onClick={onOpenProfile}
                className="flex h-8 sm:h-9 items-center gap-2 px-1.5 sm:px-2.5 rounded-md text-xs sm:text-sm hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 transition-colors cursor-pointer shrink-0"
                title="Account Settings - Click to change name or password"
                aria-label="Account Settings"
              >
                <span className="flex h-6 w-6 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  {currentUser.role === "admin" ? (
                    <Shield size={13} />
                  ) : (
                    <User size={13} />
                  )}
                </span>
                <span className="hidden md:flex flex-col items-start text-left leading-none">
                  <span className="font-semibold text-xs text-slate-900 dark:text-white truncate max-w-[120px] lg:max-w-[180px]">
                    {currentUser.fullName
                      ?.replace(/\s*\((?:Admin|Staff)\)/i, "")
                      .trim() || currentUser.email}
                  </span>
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                    {getRoleDisplayLabel(currentUser.role)}
                  </span>
                </span>
              </button>

              {onSignOut && (
                <button
                  onClick={onSignOut}
                  aria-label="Sign out of KM100 System"
                  title="Sign Out"
                  className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-md text-slate-500 dark:text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400 transition-colors shrink-0 cursor-pointer"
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
