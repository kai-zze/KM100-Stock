import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, Ticket, X } from "lucide-react";
import {
  AppUser,
  AuditStaffMember,
  BorrowTicket,
  Facility,
  InventoryItem,
  Room,
  normalizeFacilityId,
} from "../types/inventory";
import { listInstitutionalStaff } from "../utils/auth";
import { createBorrowTicket } from "../utils/borrowing";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSubmitTicket: (
    ticket: BorrowTicket,
    issueImmediately?: boolean,
  ) => Promise<void> | void;
  facilities: Facility[];
  rooms: Room[];
  items: InventoryItem[];
  existingTickets: BorrowTicket[];
  selectedFacilityId: string;
  currentUser: AppUser | null;
}

function defaultReturnInput(): string {
  const d = new Date();
  d.setHours(d.getHours() + 4);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export const BorrowRequestModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onSubmitTicket,
  facilities,
  rooms,
  items,
  existingTickets,
  selectedFacilityId,
  currentUser,
}) => {
  const [staffList, setStaffList] = useState<AuditStaffMember[]>([]);
  const [roomId, setRoomId] = useState("");
  const [itemId, setItemId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [studentName, setStudentName] = useState("");
  const [studentIdNumber, setStudentIdNumber] = useState("");
  const [studentEmail, setStudentEmail] = useState("");
  const [instructorEmail, setInstructorEmail] = useState("");
  const [customInstructorName, setCustomInstructorName] = useState("");
  const [customInstructorEmail, setCustomInstructorEmail] = useState("");
  const [expectedReturnAt, setExpectedReturnAt] = useState("");
  const [purpose, setPurpose] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    listInstitutionalStaff().then((members) => {
      if (active) setStaffList(members);
    });
    return () => {
      active = false;
    };
  }, [isOpen]);

  const scopedRooms = useMemo(() => {
    if (selectedFacilityId === "ALL") return rooms;
    return rooms.filter(
      (r) => normalizeFacilityId(r.facility, facilities) === selectedFacilityId,
    );
  }, [rooms, selectedFacilityId, facilities]);

  const roomItems = useMemo(() => {
    return items.filter(
      (i) => (!roomId || i.roomId === roomId) && (Number(i.quantity) || 0) > 0,
    );
  }, [items, roomId]);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === itemId) || null,
    [items, itemId],
  );

  const instructors = useMemo(() => {
    const preferred = staffList.filter(
      (m) =>
        m.role === "instructor" || m.role === "staff" || m.role === "admin",
    );
    return preferred;
  }, [staffList]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    const firstRoom = scopedRooms[0]?.id || "";
    setRoomId(firstRoom);
    setItemId("");
    setQuantity(1);
    setStudentName(
      currentUser?.role === "student" ? currentUser.fullName || "" : "",
    );
    setStudentIdNumber("");
    setStudentEmail(
      currentUser?.role === "student" ? currentUser.email || "" : "",
    );
    setInstructorEmail(
      currentUser?.role === "instructor" ? currentUser.email : "",
    );
    setCustomInstructorName("");
    setCustomInstructorEmail("");
    setExpectedReturnAt(defaultReturnInput());
    setPurpose("");
  }, [isOpen, scopedRooms, currentUser]);

  if (!isOpen) return null;

  const canIssueDirectly =
    currentUser?.role === "instructor" || currentUser?.role === "admin";

  const submitWithMode = async (issueImmediately: boolean) => {
    setError(null);

    if (!selectedItem) {
      setError("Please select an equipment item to borrow.");
      return;
    }
    if (!studentName.trim()) {
      setError("Please enter the student borrower's name.");
      return;
    }
    if (quantity < 1 || quantity > (Number(selectedItem.quantity) || 0)) {
      setError(
        `Quantity must be between 1 and ${Number(selectedItem.quantity) || 0}.`,
      );
      return;
    }

    let instName = "";
    let instEmail = "";
    if (instructorEmail === "__CUSTOM__") {
      if (!customInstructorEmail.trim()) {
        setError("Please enter the training instructor's email.");
        return;
      }
      instEmail = customInstructorEmail.trim();
      instName = customInstructorName.trim() || instEmail;
    } else if (instructorEmail) {
      const found = instructors.find(
        (m) => m.email.toLowerCase() === instructorEmail.toLowerCase(),
      );
      instEmail = instructorEmail;
      instName = found?.fullName || instructorEmail;
    } else {
      setError("Please select the approving training instructor.");
      return;
    }

    if (!expectedReturnAt) {
      setError("Please specify the expected return date and time.");
      return;
    }

    const roomObj = rooms.find((r) => r.id === selectedItem.roomId);
    const ticket = createBorrowTicket(
      {
        item: selectedItem,
        room: roomObj,
        facilities,
        quantity,
        studentName,
        studentIdNumber,
        studentEmail,
        instructorName: instName,
        instructorEmail: instEmail,
        purpose: purpose || "Training laboratory use",
        expectedReturnAt,
      },
      existingTickets,
    );

    await onSubmitTicket(ticket, issueImmediately);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitWithMode(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="borrow-modal-title"
    >
      <div className="w-full max-w-xl max-h-[92vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-primary-200 dark:border-primary-800 bg-primary-50 dark:bg-primary-950/50 text-primary-700 dark:text-primary-400">
              <Ticket size={18} />
            </div>
            <div>
              <h2
                id="borrow-modal-title"
                className="text-base font-heading font-extrabold tracking-tight text-slate-900 dark:text-white"
              >
                New Equipment Borrow Ticket
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Requires training instructor approval before notifying the
                Property Custodian.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-5 space-y-4"
        >
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Training Room
              </label>
              <select
                value={roomId}
                onChange={(e) => {
                  setRoomId(e.target.value);
                  setItemId("");
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none"
              >
                <option value="">All Rooms</option>
                {scopedRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Equipment Item
              </label>
              <select
                value={itemId}
                onChange={(e) => setItemId(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none"
              >
                <option value="">Select equipment...</option>
                {roomItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} ({it.quantity} {it.units || "pcs"} avail.)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Quantity
              </label>
              <input
                type="number"
                min={1}
                max={
                  selectedItem
                    ? Math.max(1, Number(selectedItem.quantity))
                    : 999
                }
                inputMode="numeric"
                value={quantity}
                onChange={(e) =>
                  setQuantity(Math.max(1, Number(e.target.value) || 1))
                }
                required
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-semibold tabular-nums text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Expected Return Date & Time
              </label>
              <input
                type="datetime-local"
                value={expectedReturnAt}
                onChange={(e) => setExpectedReturnAt(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm tabular-nums text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Student Name
              </label>
              <input
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="e.g., Juan Dela Cruz"
                required
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Student ID / Batch (Optional)
              </label>
              <input
                type="text"
                value={studentIdNumber}
                onChange={(e) => setStudentIdNumber(e.target.value)}
                placeholder="e.g., KM100-2026-042"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Training Instructor (Approver)
            </label>
            <select
              value={instructorEmail}
              onChange={(e) => setInstructorEmail(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none"
            >
              <option value="">Select training instructor...</option>
              {instructors.map((inst) => (
                <option key={inst.email} value={inst.email}>
                  {inst.fullName} ({inst.email})
                </option>
              ))}
              <option value="__CUSTOM__">+ Enter custom instructor...</option>
            </select>
          </div>

          {instructorEmail === "__CUSTOM__" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={customInstructorName}
                onChange={(e) => setCustomInstructorName(e.target.value)}
                placeholder="Instructor Name"
                required
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="email"
                value={customInstructorEmail}
                onChange={(e) => setCustomInstructorEmail(e.target.value)}
                placeholder="instructor@km100.edu.ph"
                required
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Purpose / Training Activity
            </label>
            <input
              type="text"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="e.g., Engine diagnostics practical assessment"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`rounded-xl px-4 py-2 text-xs font-semibold shadow-sm cursor-pointer ${
                canIssueDirectly
                  ? "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50"
                  : "bg-primary-700 hover:bg-primary-800 text-white"
              }`}
            >
              Submit Pending Ticket
            </button>
            {canIssueDirectly && (
              <button
                type="button"
                onClick={() => submitWithMode(true)}
                className="rounded-xl bg-primary-700 hover:bg-primary-800 px-4 py-2 text-xs font-semibold text-white shadow-sm cursor-pointer"
              >
                Let Student Borrow Now & Notify Custodian
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
