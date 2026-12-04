import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  Clock,
  Plus,
  RotateCcw,
  Search,
  Ticket,
  X,
} from "lucide-react";
import {
  AppUser,
  BorrowTicket,
  BorrowTicketStatus,
  Facility,
  InventoryItem,
  Room,
} from "../types/inventory";
import { canApproveBorrowTicket } from "../utils/borrowing";
import { BorrowRequestModal } from "./BorrowRequestModal";

interface Props {
  tickets: BorrowTicket[];
  facilities: Facility[];
  rooms: Room[];
  items: InventoryItem[];
  selectedFacilityId: string;
  currentUser: AppUser | null;
  onCreateTicket: (
    ticket: BorrowTicket,
    issueImmediately?: boolean,
  ) => Promise<void> | void;
  onApproveTicket: (ticket: BorrowTicket) => Promise<void> | void;
  onApproveAndBorrow?: (ticket: BorrowTicket) => Promise<void> | void;
  onRejectTicket: (
    ticket: BorrowTicket,
    reason: string,
  ) => Promise<void> | void;
  onMarkBorrowed: (ticket: BorrowTicket) => Promise<void> | void;
  onMarkReturned: (ticket: BorrowTicket) => Promise<void> | void;
  onBackToOverview: () => void;
}

type TicketFilter =
  "all" | "pending_instructor" | "active" | "overdue" | "returned";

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

function TicketStatusBadge({ status }: { status: BorrowTicketStatus }) {
  const styles: Record<
    BorrowTicketStatus,
    { label: string; cls: string; dot: string }
  > = {
    pending_instructor: {
      label: "Pending Instructor",
      cls: "border-caution-200 dark:border-caution-800 bg-caution-50 dark:bg-caution-950/50 text-caution-800 dark:text-caution-300",
      dot: "bg-caution-500",
    },
    approved: {
      label: "Approved (Custodian Notified)",
      cls: "border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300",
      dot: "bg-blue-500",
    },
    borrowed: {
      label: "Borrowed (Not Yet Returned)",
      cls: "border-caution-200 dark:border-caution-800 bg-caution-50 dark:bg-caution-950/50 text-caution-800 dark:text-caution-300",
      dot: "bg-caution-600",
    },
    returned: {
      label: "Returned",
      cls: "border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300",
      dot: "bg-emerald-500",
    },
    overdue: {
      label: "Overdue (Unreturned)",
      cls: "border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300",
      dot: "bg-rose-500",
    },
    rejected: {
      label: "Declined",
      cls: "border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300",
      dot: "bg-slate-400",
    },
  };
  const cfg = styles[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cfg.cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}

export const BorrowCenter: React.FC<Props> = ({
  tickets,
  facilities,
  rooms,
  items,
  selectedFacilityId,
  currentUser,
  onCreateTicket,
  onApproveTicket,
  onApproveAndBorrow,
  onRejectTicket,
  onMarkBorrowed,
  onMarkReturned,
  onBackToOverview,
}) => {
  const [filter, setFilter] = useState<TicketFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);

  const scopedTickets = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (selectedFacilityId !== "ALL" && t.facilityId !== selectedFacilityId) {
        return false;
      }
      if (
        filter === "pending_instructor" &&
        t.status !== "pending_instructor"
      ) {
        return false;
      }
      if (
        filter === "active" &&
        t.status !== "approved" &&
        t.status !== "borrowed"
      ) {
        return false;
      }
      if (filter === "overdue" && t.status !== "overdue") {
        return false;
      }
      if (filter === "returned" && t.status !== "returned") {
        return false;
      }
      if (!term) return true;
      return (
        t.ticketNumber.toLowerCase().includes(term) ||
        t.itemName.toLowerCase().includes(term) ||
        t.studentName.toLowerCase().includes(term) ||
        t.instructorName.toLowerCase().includes(term) ||
        t.roomName.toLowerCase().includes(term)
      );
    });
  }, [tickets, selectedFacilityId, filter, searchQuery]);

  const counts = useMemo(() => {
    const facTickets =
      selectedFacilityId === "ALL"
        ? tickets
        : tickets.filter((t) => t.facilityId === selectedFacilityId);
    return {
      all: facTickets.length,
      pending: facTickets.filter((t) => t.status === "pending_instructor")
        .length,
      active: facTickets.filter(
        (t) => t.status === "approved" || t.status === "borrowed",
      ).length,
      overdue: facTickets.filter((t) => t.status === "overdue").length,
      returned: facTickets.filter((t) => t.status === "returned").length,
    };
  }, [tickets, selectedFacilityId]);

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
                Equipment Borrowing & Tickets
              </h2>
              <span className="rounded-full border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                {counts.all} Tickets
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Student equipment requests approved by training instructors, with
              live return tracking for the Property Custodian.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary-700 hover:bg-primary-800 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm cursor-pointer shrink-0"
          >
            <Plus size={16} /> Request Equipment
          </button>
        </div>

        {/* Filters */}
        <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: `All (${counts.all})` },
                {
                  id: "pending_instructor",
                  label: `Pending Approval (${counts.pending})`,
                },
                {
                  id: "active",
                  label: `Approved / Borrowed (${counts.active})`,
                },
                { id: "overdue", label: `Overdue (${counts.overdue})` },
                { id: "returned", label: `Returned (${counts.returned})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                  filter === tab.id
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
              placeholder="Search ticket, student, item..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 py-1.5 pl-8 pr-3 text-xs text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Ticket List */}
      <div className="p-4 sm:p-6 space-y-3">
        {scopedTickets.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-12 text-center">
            <Ticket
              size={28}
              className="mx-auto mb-3 text-slate-300 dark:text-slate-600"
            />
            <h3 className="text-sm font-heading font-bold text-slate-900 dark:text-white">
              No borrow tickets found
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Submit a new equipment borrow request to route it through training
              instructor approval and notify the Property Custodian.
            </p>
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-primary-700 hover:bg-primary-800 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <Plus size={15} /> Create Borrow Ticket
            </button>
          </div>
        ) : (
          scopedTickets.map((ticket) => {
            const canApprove = canApproveBorrowTicket(currentUser, ticket);
            const canManageReturn =
              currentUser?.role === "admin" ||
              currentUser?.role === "instructor" ||
              currentUser?.role === "staff";

            return (
              <div
                key={ticket.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 text-[11px] font-bold tabular-nums text-blue-800 dark:text-blue-300">
                        {ticket.ticketNumber}
                      </span>
                      <TicketStatusBadge status={ticket.status} />
                    </div>

                    <h3 className="text-sm sm:text-base font-heading font-bold text-slate-900 dark:text-white">
                      {ticket.itemName}{" "}
                      <span className="font-semibold text-primary-700 dark:text-primary-400 tabular-nums">
                        &times; {ticket.quantity} {ticket.units || "pcs"}
                      </span>
                    </h3>

                    <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                      <span>
                        Student:{" "}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {ticket.studentName}
                        </strong>
                        {ticket.studentIdNumber
                          ? ` (${ticket.studentIdNumber})`
                          : ""}
                      </span>
                      <span>
                        Instructor:{" "}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {ticket.instructorName}
                        </strong>
                      </span>
                      <span>Room: {ticket.roomName}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock size={11} /> Due:{" "}
                        {formatDateTime(ticket.expectedReturnAt)}
                      </span>
                    </p>

                    {ticket.purpose && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Purpose: {ticket.purpose}
                      </p>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {ticket.status === "pending_instructor" && canApprove && (
                      <>
                        {onApproveAndBorrow && (
                          <button
                            type="button"
                            onClick={() => onApproveAndBorrow(ticket)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-primary-700 hover:bg-primary-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                          >
                            <Check size={14} /> Let Student Borrow & Notify
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onApproveTicket(ticket)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                        >
                          <Check size={14} /> Approve Only
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onRejectTicket(
                              ticket,
                              "Declined by training instructor",
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 cursor-pointer"
                        >
                          <X size={14} /> Decline
                        </button>
                      </>
                    )}

                    {ticket.status === "approved" && canManageReturn && (
                      <button
                        type="button"
                        onClick={() => onMarkBorrowed(ticket)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-primary-700 hover:bg-primary-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        Mark Handed Over (Borrowed)
                      </button>
                    )}

                    {(ticket.status === "borrowed" ||
                      ticket.status === "overdue") &&
                      canManageReturn && (
                        <button
                          type="button"
                          onClick={() => onMarkReturned(ticket)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                        >
                          <RotateCcw size={14} /> Mark Returned
                        </button>
                      )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <BorrowRequestModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmitTicket={async (ticket, issueImmediately) => {
          await onCreateTicket(ticket, issueImmediately);
          setIsModalOpen(false);
        }}
        facilities={facilities}
        rooms={rooms}
        items={items}
        existingTickets={tickets}
        selectedFacilityId={selectedFacilityId}
        currentUser={currentUser}
      />
    </div>
  );
};
