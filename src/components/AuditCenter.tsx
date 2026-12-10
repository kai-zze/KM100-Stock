import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Edit,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
} from "lucide-react";
import {
  AppUser,
  AuditItemEntry,
  AuditPhaseType,
  AuditSession,
  Facility,
  ITEM_STATUSES,
  InventoryItem,
  ItemStatus,
  Room,
  getFacility,
} from "../types/inventory";
import {
  calculatePostVsPreVariances,
  canUserConductPhase,
  getAuditPhaseStats,
  getOverallSessionStatus,
  getPhaseLabel,
} from "../utils/audit";
import { ConditionBadge } from "./ConditionBadge";
import { AuditScheduleModal } from "./AuditScheduleModal";

interface Props {
  audits: AuditSession[];
  facilities: Facility[];
  rooms: Room[];
  items: InventoryItem[];
  selectedFacilityId: string;
  currentUser: AppUser | null;
  onSaveAudit: (session: AuditSession) => Promise<void> | void;
  onDeleteAudit: (id: string) => Promise<void> | void;
  onBackToOverview: () => void;
}

type StatusFilter = "all" | "pre_pending" | "post_pending" | "completed";

function formatDateTime(value?: string): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function PhaseStatusPill({
  status,
}: {
  status: "pending" | "in_progress" | "completed";
}) {
  if (status === "completed") {
    return (
      <span className="inline-flex items-center rounded-full border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
        Completed
      </span>
    );
  }
  if (status === "in_progress") {
    return (
      <span className="inline-flex items-center rounded-full border border-caution-200 dark:border-caution-800 bg-caution-50 dark:bg-caution-950/50 px-2.5 py-0.5 text-[11px] font-semibold text-caution-700 dark:text-caution-300">
        In Progress
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
      Scheduled
    </span>
  );
}

export const AuditCenter: React.FC<Props> = ({
  audits,
  facilities,
  rooms,
  items,
  selectedFacilityId,
  currentUser,
  onSaveAudit,
  onDeleteAudit,
  onBackToOverview,
}) => {
  const isAdmin = currentUser?.role === "admin";
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<AuditSession | null>(
    null,
  );
  const [deletingSession, setDeletingSession] = useState<AuditSession | null>(
    null,
  );

  React.useEffect(() => {
    if (!deletingSession) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setDeletingSession(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [deletingSession]);

  // Active conduct/review state
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [activePhase, setActivePhase] = useState<AuditPhaseType | "variance">(
    "pre",
  );
  const [entrySearch, setEntrySearch] = useState("");

  const scopedAudits = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return audits.filter((session) => {
      if (
        selectedFacilityId !== "ALL" &&
        session.facilityId !== selectedFacilityId
      ) {
        return false;
      }
      if (statusFilter !== "all") {
        const overall = getOverallSessionStatus(session);
        if (
          statusFilter === "pre_pending" &&
          overall !== "pre_pending" &&
          overall !== "pre_in_progress"
        ) {
          return false;
        }
        if (
          statusFilter === "post_pending" &&
          overall !== "post_pending" &&
          overall !== "post_in_progress"
        ) {
          return false;
        }
        if (statusFilter === "completed" && overall !== "completed") {
          return false;
        }
      }
      if (!term) return true;
      return (
        session.title.toLowerCase().includes(term) ||
        session.roomName.toLowerCase().includes(term) ||
        session.preInventory.assignedStaffName.toLowerCase().includes(term) ||
        session.postInventory.assignedStaffName.toLowerCase().includes(term)
      );
    });
  }, [audits, selectedFacilityId, statusFilter, searchQuery]);

  const activeSession = useMemo(
    () => audits.find((a) => a.id === activeSessionId) || null,
    [audits, activeSessionId],
  );

  const summaryCounts = useMemo(() => {
    let prePending = 0;
    let postPending = 0;
    let completed = 0;
    for (const a of audits) {
      if (selectedFacilityId !== "ALL" && a.facilityId !== selectedFacilityId) {
        continue;
      }
      const overall = getOverallSessionStatus(a);
      if (overall === "completed") completed += 1;
      else if (overall === "post_pending" || overall === "post_in_progress")
        postPending += 1;
      else prePending += 1;
    }
    return {
      total: prePending + postPending + completed,
      prePending,
      postPending,
      completed,
    };
  }, [audits, selectedFacilityId]);

  const handleUpdatePhaseEntry = (
    session: AuditSession,
    phaseType: AuditPhaseType,
    itemId: string,
    patch: Partial<AuditItemEntry>,
  ) => {
    const phaseKey = phaseType === "pre" ? "preInventory" : "postInventory";
    const phase = session[phaseKey];
    const now = new Date().toISOString();

    const updatedEntries = phase.entries.map((entry) =>
      entry.itemId === itemId
        ? {
            ...entry,
            ...patch,
            verifiedAt: now,
          }
        : entry,
    );

    const updatedSession: AuditSession = {
      ...session,
      updatedAt: now,
      [phaseKey]: {
        ...phase,
        status: phase.status === "pending" ? "in_progress" : phase.status,
        startedAt: phase.startedAt || now,
        entries: updatedEntries,
      },
    };

    onSaveAudit(updatedSession);
  };

  const handleMarkAllMatchExpected = (
    session: AuditSession,
    phaseType: AuditPhaseType,
  ) => {
    const phaseKey = phaseType === "pre" ? "preInventory" : "postInventory";
    const phase = session[phaseKey];
    const now = new Date().toISOString();

    const preMap = new Map(
      session.preInventory.entries.map((e) => [e.itemId, e]),
    );

    const updatedEntries = phase.entries.map((entry) => {
      if (entry.countedQty !== null && entry.countedStatus !== null) {
        return entry;
      }
      const preEntry = phaseType === "post" ? preMap.get(entry.itemId) : null;
      return {
        ...entry,
        countedQty:
          preEntry && preEntry.countedQty !== null
            ? preEntry.countedQty
            : entry.expectedQty,
        countedStatus:
          preEntry && preEntry.countedStatus !== null
            ? preEntry.countedStatus
            : entry.expectedStatus,
        verifiedAt: now,
      };
    });

    onSaveAudit({
      ...session,
      updatedAt: now,
      [phaseKey]: {
        ...phase,
        status: phase.status === "pending" ? "in_progress" : phase.status,
        startedAt: phase.startedAt || now,
        entries: updatedEntries,
      },
    });
  };

  const handleCompletePhase = (
    session: AuditSession,
    phaseType: AuditPhaseType,
  ) => {
    const phaseKey = phaseType === "pre" ? "preInventory" : "postInventory";
    const phase = session[phaseKey];
    const now = new Date().toISOString();

    onSaveAudit({
      ...session,
      updatedAt: now,
      [phaseKey]: {
        ...phase,
        status: "completed",
        startedAt: phase.startedAt || now,
        completedAt: now,
      },
    });
  };

  // ── Detail / Conduct Audit View ──────────────────────────────────────
  if (activeSession) {
    const fac = getFacility(activeSession.facilityId, facilities);
    const variances = calculatePostVsPreVariances(activeSession);
    const varianceCount = variances.filter((v) => v.hasVariance).length;

    const currentPhaseObj =
      activePhase === "pre"
        ? activeSession.preInventory
        : activeSession.postInventory;
    const phaseStats = getAuditPhaseStats(currentPhaseObj);
    const canEditCurrentPhase =
      activePhase !== "variance" &&
      currentPhaseObj.status !== "completed" &&
      canUserConductPhase(currentUser, currentPhaseObj);

    const filteredEntries = currentPhaseObj.entries.filter((e) => {
      const q = entrySearch.trim().toLowerCase();
      if (!q) return true;
      return (
        e.itemName.toLowerCase().includes(q) ||
        e.roomName.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q)
      );
    });

    return (
      <div className="flex flex-col flex-1 min-h-full bg-slate-50 dark:bg-slate-950">
        {/* Top Detail Header */}
        <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <button
                type="button"
                onClick={() => {
                  setActiveSessionId(null);
                  setEntrySearch("");
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-700 dark:text-primary-400 hover:underline cursor-pointer mb-1.5"
              >
                <ArrowLeft size={14} /> Back to Audit Schedules
              </button>
              <h2 className="text-lg sm:text-xl font-heading font-extrabold tracking-tight text-slate-900 dark:text-white">
                {activeSession.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {fac.name} &bull; {activeSession.roomName} &bull; Training:{" "}
                {formatDateTime(activeSession.trainingStartDate)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingSession(activeSession);
                    setIsScheduleModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <Edit size={13} /> Edit Schedule
                </button>
              )}
            </div>
          </div>

          {/* Phase Switcher Tabs */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActivePhase("pre")}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activePhase === "pre"
                  ? "border-primary-700 bg-primary-700 text-white"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
              }`}
            >
              <span>1. Pre-Inventory</span>
              <span className="opacity-85 text-[11px]">
                ({activeSession.preInventory.assignedStaffName})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActivePhase("post")}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activePhase === "post"
                  ? "border-primary-700 bg-primary-700 text-white"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
              }`}
            >
              <span>2. Post-Inventory</span>
              <span className="opacity-85 text-[11px]">
                ({activeSession.postInventory.assignedStaffName})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActivePhase("variance")}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activePhase === "variance"
                  ? "border-primary-700 bg-primary-700 text-white"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
              }`}
            >
              <span>3. Pre vs. Post Comparison</span>
              {varianceCount > 0 && (
                <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                  {varianceCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Body */}
        {activePhase === "variance" ? (
          <div className="p-4 sm:p-6 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-heading font-bold text-slate-900 dark:text-white">
                  Independent Audit Comparison
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Pre-Inventory by{" "}
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {activeSession.preInventory.assignedStaffName}
                  </span>{" "}
                  vs. Post-Inventory by{" "}
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {activeSession.postInventory.assignedStaffName}
                  </span>
                </p>
              </div>
              <span
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold tabular-nums ${
                  varianceCount === 0
                    ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                    : "border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300"
                }`}
              >
                {varianceCount === 0
                  ? "No variances detected"
                  : `${varianceCount} item ${varianceCount === 1 ? "variance" : "variances"}`}
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-800/95 backdrop-blur z-10 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">
                      Item
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">
                      Room
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-600 dark:text-slate-300 text-right">
                      Pre Qty
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-600 dark:text-slate-300 text-right">
                      Post Qty
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-600 dark:text-slate-300 text-right">
                      Net Change
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">
                      Pre Condition
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">
                      Post Condition
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {variances.map((v) => (
                    <tr
                      key={v.itemId}
                      className={
                        v.hasVariance
                          ? "bg-rose-50/40 dark:bg-rose-950/20"
                          : "hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      }
                    >
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                        {v.itemName}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {v.roomName}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-200">
                        {v.preQty === null ? "—" : v.preQty}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-200">
                        {v.postQty === null ? "—" : v.postQty}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-bold tabular-nums ${
                          v.qtyDelta === null || v.qtyDelta === 0
                            ? "text-slate-500 dark:text-slate-400"
                            : v.qtyDelta < 0
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-emerald-700 dark:text-emerald-400"
                        }`}
                      >
                        {v.qtyDelta === null
                          ? "Pending"
                          : v.qtyDelta > 0
                            ? `+${v.qtyDelta}`
                            : v.qtyDelta}
                      </td>
                      <td className="px-4 py-3">
                        {v.preStatus ? (
                          <ConditionBadge condition={v.preStatus} />
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">
                            —
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {v.postStatus ? (
                          <ConditionBadge condition={v.postStatus} />
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="p-4 sm:p-6 space-y-4">
            {/* Phase Info & Actions Bar */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-heading font-bold text-slate-900 dark:text-white">
                    {getPhaseLabel(activePhase)}
                  </h3>
                  <PhaseStatusPill status={currentPhaseObj.status} />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Assigned to{" "}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {currentPhaseObj.assignedStaffName}
                  </span>{" "}
                  ({currentPhaseObj.assignedStaffEmail}) &bull; Scheduled:{" "}
                  {formatDateTime(currentPhaseObj.scheduledAt)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Verified{" "}
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {phaseStats.verifiedItems} / {phaseStats.totalItems}
                  </span>{" "}
                  items ({phaseStats.completionPercent}%) &bull;{" "}
                  <span
                    className={
                      phaseStats.discrepancyCount > 0
                        ? "font-semibold text-rose-600 dark:text-rose-400"
                        : "font-semibold text-emerald-700 dark:text-emerald-400"
                    }
                  >
                    {phaseStats.discrepancyCount} discrepancies
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                <div className="relative w-full sm:w-56">
                  <Search
                    size={14}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                  />
                  <input
                    type="search"
                    value={entrySearch}
                    onChange={(e) => setEntrySearch(e.target.value)}
                    placeholder="Filter audit items..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 py-1.5 pl-8 pr-3 text-xs text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none"
                  />
                </div>

                {canEditCurrentPhase && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        handleMarkAllMatchExpected(activeSession, activePhase)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <Check size={14} /> Mark Unchecked as Expected
                    </button>

                    <button
                      type="button"
                      disabled={
                        phaseStats.verifiedItems < phaseStats.totalItems
                      }
                      onClick={() =>
                        handleCompletePhase(activeSession, activePhase)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-primary-700 hover:bg-primary-800 disabled:opacity-50 disabled:cursor-not-allowed px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      <CheckCircle2 size={14} /> Complete{" "}
                      {activePhase === "pre"
                        ? "Pre-Inventory"
                        : "Post-Inventory"}
                    </button>
                  </>
                )}
              </div>
            </div>

            {!canEditCurrentPhase && currentPhaseObj.status !== "completed" && (
              <div className="flex items-center gap-2 rounded-xl border border-caution-200 dark:border-caution-900/60 bg-caution-50/70 dark:bg-caution-950/30 px-4 py-2.5 text-xs font-medium text-caution-800 dark:text-caution-300">
                <UserCheck size={15} className="shrink-0" />
                <span>
                  Read-only view: Only{" "}
                  <strong>{currentPhaseObj.assignedStaffName}</strong> or the
                  Property Custodian can submit counts for this phase.
                </span>
              </div>
            )}

            {/* Audit Checklist Table */}
            <p className="text-[11px] text-slate-500 dark:text-slate-400 sm:hidden">
              Swipe table horizontally to enter counts &amp; notes &rarr;
            </p>
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <table className="w-full min-w-[640px] text-left border-collapse text-xs sm:text-sm">
                <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-800/95 backdrop-blur z-10 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">
                      Item & Room
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-600 dark:text-slate-300 text-right">
                      Expected
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">
                      Actual Count
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">
                      Condition
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-600 dark:text-slate-300">
                      Audit Notes
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredEntries.map((entry) => {
                    const isVerified =
                      entry.countedQty !== null && entry.countedStatus !== null;
                    const hasMismatch =
                      isVerified &&
                      (entry.countedQty !== entry.expectedQty ||
                        entry.countedStatus !== entry.expectedStatus);
                    return (
                      <tr
                        key={entry.itemId}
                        className={
                          hasMismatch
                            ? "bg-rose-50/40 dark:bg-rose-950/20"
                            : "hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        }
                      >
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {entry.itemName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {entry.roomName} &bull; {entry.category}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {entry.expectedQty}
                          </span>{" "}
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {entry.units || "pcs"}
                          </span>
                          <div className="mt-1 flex justify-end">
                            <ConditionBadge condition={entry.expectedStatus} />
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            min={0}
                            inputMode="numeric"
                            disabled={!canEditCurrentPhase}
                            value={
                              entry.countedQty === null ? "" : entry.countedQty
                            }
                            placeholder={String(entry.expectedQty)}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const qty =
                                raw === "" ? null : Math.max(0, Number(raw));
                              handleUpdatePhaseEntry(
                                activeSession,
                                activePhase,
                                entry.itemId,
                                {
                                  countedQty: qty,
                                  countedStatus:
                                    entry.countedStatus || entry.expectedStatus,
                                },
                              );
                            }}
                            className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-sm font-semibold tabular-nums text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none disabled:opacity-60"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <select
                            disabled={!canEditCurrentPhase}
                            value={entry.countedStatus || ""}
                            onChange={(e) =>
                              handleUpdatePhaseEntry(
                                activeSession,
                                activePhase,
                                entry.itemId,
                                {
                                  countedStatus: (e.target.value ||
                                    null) as ItemStatus | null,
                                  countedQty:
                                    entry.countedQty !== null
                                      ? entry.countedQty
                                      : entry.expectedQty,
                                },
                              )
                            }
                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none disabled:opacity-60"
                          >
                            <option value="">Select condition...</option>
                            {ITEM_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="text"
                            disabled={!canEditCurrentPhase}
                            value={entry.notes || ""}
                            placeholder="Optional remarks..."
                            onChange={(e) =>
                              handleUpdatePhaseEntry(
                                activeSession,
                                activePhase,
                                entry.itemId,
                                { notes: e.target.value },
                              )
                            }
                            className="w-full min-w-[160px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none disabled:opacity-60"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <AuditScheduleModal
          isOpen={isScheduleModalOpen}
          onClose={() => {
            setIsScheduleModalOpen(false);
            setEditingSession(null);
          }}
          onSave={async (saved) => {
            await onSaveAudit(saved);
            setIsScheduleModalOpen(false);
            setEditingSession(null);
          }}
          facilities={facilities}
          rooms={rooms}
          items={items}
          selectedFacilityId={selectedFacilityId}
          currentUser={currentUser}
          editingSession={editingSession}
        />
      </div>
    );
  }

  // ── Main Audit Schedules List View ───────────────────────────────────
  return (
    <div className="flex flex-col flex-1 min-h-full bg-slate-50 dark:bg-slate-950">
      {/* Header */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-4 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={onBackToOverview}
              className="text-xs font-semibold text-primary-700 dark:text-primary-400 hover:underline cursor-pointer mb-1 inline-flex items-center gap-1"
            >
              <ArrowLeft size={13} /> Back to Inventory Overview
            </button>
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg sm:text-xl font-heading font-extrabold tracking-tight text-slate-900 dark:text-white">
                Pre & Post-Inventory Audits
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                {summaryCounts.total} Schedules
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Independent pre-training and post-training inventory checks
              assigned to different personnel.
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setEditingSession(null);
                setIsScheduleModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary-700 hover:bg-primary-800 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm cursor-pointer shrink-0"
            >
              <Plus size={16} /> Schedule Pre & Post Audit
            </button>
          )}
        </div>

        {/* Summary & Filters */}
        <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: `All (${summaryCounts.total})` },
                {
                  id: "pre_pending",
                  label: `Pre-Inventory (${summaryCounts.prePending})`,
                },
                {
                  id: "post_pending",
                  label: `Post-Inventory (${summaryCounts.postPending})`,
                },
                {
                  id: "completed",
                  label: `Completed (${summaryCounts.completed})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? "bg-primary-700 text-white"
                    : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search training or auditor..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 py-1.5 pl-8 pr-3 text-xs text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Audit List */}
      <div className="p-4 sm:p-6 space-y-3">
        {scopedAudits.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-12 text-center">
            <ClipboardCheck
              size={28}
              className="mx-auto mb-3 text-slate-300 dark:text-slate-600"
            />
            <h3 className="text-sm font-heading font-bold text-slate-900 dark:text-white">
              No audit schedules yet
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {isAdmin
                ? "Schedule a pre-inventory before training starts and assign a different staff member for post-inventory verification."
                : "No pre- or post-inventory audits have been scheduled for this facility yet."}
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setEditingSession(null);
                  setIsScheduleModalOpen(true);
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-primary-700 hover:bg-primary-800 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus size={15} /> Create First Audit Schedule
              </button>
            )}
          </div>
        ) : (
          scopedAudits.map((session) => {
            const fac = getFacility(session.facilityId, facilities);
            const preStats = getAuditPhaseStats(session.preInventory);
            const postStats = getAuditPhaseStats(session.postInventory);
            const variances = calculatePostVsPreVariances(session).filter(
              (v) => v.hasVariance,
            ).length;

            return (
              <div
                key={session.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 transition-colors hover:border-slate-300 dark:hover:border-slate-700"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                          fac.badgeClass ||
                          "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                        }`}
                      >
                        {fac.shortName}
                      </span>
                      <h3 className="text-sm sm:text-base font-heading font-bold text-slate-900 dark:text-white">
                        {session.title}
                      </h3>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                      <span>{session.roomName}</span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar size={12} /> Training:{" "}
                        {formatDateTime(session.trainingStartDate)}
                      </span>
                      <span>
                        {session.preInventory.entries.length} items in scope
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSessionId(session.id);
                        setActivePhase(
                          session.preInventory.status === "completed" &&
                            session.postInventory.status !== "completed"
                            ? "post"
                            : session.postInventory.status === "completed"
                              ? "variance"
                              : "pre",
                        );
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-primary-700 hover:bg-primary-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      <ShieldCheck size={14} /> Open Audit
                    </button>

                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSession(session);
                            setIsScheduleModalOpen(true);
                          }}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                          title="Edit schedule"
                          aria-label={`Edit ${session.title}`}
                        >
                          <Edit size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingSession(session)}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2 text-slate-500 dark:text-slate-400 hover:border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                          title="Delete schedule"
                          aria-label={`Delete ${session.title}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Phase Summary Strip */}
                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3 border-t border-slate-100 dark:border-slate-800 pt-3.5">
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Pre-Inventory (Before Training)
                      </p>
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate mt-0.5">
                        {session.preInventory.assignedStaffName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums flex items-center gap-1 mt-0.5">
                        <Clock size={11} />{" "}
                        {formatDateTime(session.preInventory.scheduledAt)}{" "}
                        &bull; {preStats.verifiedItems}/{preStats.totalItems}{" "}
                        verified
                      </p>
                    </div>
                    <PhaseStatusPill status={session.preInventory.status} />
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Post-Inventory (After Training)
                      </p>
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate mt-0.5">
                        {session.postInventory.assignedStaffName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums flex items-center gap-1 mt-0.5">
                        <Clock size={11} />{" "}
                        {formatDateTime(session.postInventory.scheduledAt)}{" "}
                        &bull; {postStats.verifiedItems}/{postStats.totalItems}{" "}
                        verified
                        {session.postInventory.status === "completed" &&
                          ` • ${variances} variances`}
                      </p>
                    </div>
                    <PhaseStatusPill status={session.postInventory.status} />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Schedule Modal */}
      <AuditScheduleModal
        isOpen={isScheduleModalOpen}
        onClose={() => {
          setIsScheduleModalOpen(false);
          setEditingSession(null);
        }}
        onSave={async (saved) => {
          await onSaveAudit(saved);
          setIsScheduleModalOpen(false);
          setEditingSession(null);
        }}
        facilities={facilities}
        rooms={rooms}
        items={items}
        selectedFacilityId={selectedFacilityId}
        currentUser={currentUser}
        editingSession={editingSession}
      />

      {/* Delete Confirmation Modal */}
      {deletingSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="text-sm font-heading font-bold text-slate-900 dark:text-white">
                  Delete Audit Schedule?
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Are you sure you want to delete{" "}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    "{deletingSession.title}"
                  </span>
                  ? All pre- and post-inventory verification records for this
                  session will be permanently removed.
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingSession(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = deletingSession.id;
                  setDeletingSession(null);
                  await onDeleteAudit(id);
                }}
                className="rounded-xl bg-rose-600 hover:bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Delete Schedule
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
