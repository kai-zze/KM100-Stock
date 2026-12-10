import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, Calendar, ShieldCheck, UserCheck, X } from "lucide-react";
import {
  AppUser,
  AuditSession,
  AuditStaffMember,
  DEFAULT_FACILITY_ID,
  Facility,
  InventoryItem,
  Room,
  normalizeFacilityId,
} from "../types/inventory";
import {
  createAuditBaselineEntries,
  validateAuditAssignment,
} from "../utils/audit";
import { listInstitutionalStaff } from "../utils/auth";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSave: (session: AuditSession) => void;
  facilities: Facility[];
  rooms: Room[];
  items: InventoryItem[];
  selectedFacilityId: string;
  currentUser: AppUser | null;
  editingSession?: AuditSession | null;
}

function toLocalDateTimeInput(iso?: string): string {
  if (!iso) {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  }
  return iso.slice(0, 16);
}

export const AuditScheduleModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onSave,
  facilities,
  rooms,
  items,
  selectedFacilityId,
  currentUser,
  editingSession,
}) => {
  const [staffList, setStaffList] = useState<AuditStaffMember[]>([]);
  const [title, setTitle] = useState("");
  const [facilityId, setFacilityId] = useState(
    selectedFacilityId !== "ALL"
      ? selectedFacilityId
      : facilities[0]?.id || DEFAULT_FACILITY_ID,
  );
  const [roomId, setRoomId] = useState("ALL");
  const [trainingStartDate, setTrainingStartDate] = useState("");
  const [trainingEndDate, setTrainingEndDate] = useState("");
  const [preScheduledAt, setPreScheduledAt] = useState("");
  const [postScheduledAt, setPostScheduledAt] = useState("");
  const [preStaffEmail, setPreStaffEmail] = useState("");
  const [postStaffEmail, setPostStaffEmail] = useState("");
  const [customPreName, setCustomPreName] = useState("");
  const [customPreEmail, setCustomPreEmail] = useState("");
  const [customPostName, setCustomPostName] = useState("");
  const [customPostEmail, setCustomPostEmail] = useState("");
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

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingSession) {
      setTitle(editingSession.title);
      setFacilityId(editingSession.facilityId);
      setRoomId(editingSession.roomId);
      setTrainingStartDate(
        toLocalDateTimeInput(editingSession.trainingStartDate),
      );
      setTrainingEndDate(
        editingSession.trainingEndDate
          ? toLocalDateTimeInput(editingSession.trainingEndDate)
          : "",
      );
      setPreScheduledAt(
        toLocalDateTimeInput(editingSession.preInventory.scheduledAt),
      );
      setPostScheduledAt(
        toLocalDateTimeInput(editingSession.postInventory.scheduledAt),
      );
      setPreStaffEmail(editingSession.preInventory.assignedStaffEmail);
      setPostStaffEmail(editingSession.postInventory.assignedStaffEmail);
    } else {
      const nowStr = toLocalDateTimeInput();
      setTitle("");
      setFacilityId(
        selectedFacilityId !== "ALL"
          ? selectedFacilityId
          : facilities[0]?.id || DEFAULT_FACILITY_ID,
      );
      setRoomId("ALL");
      setTrainingStartDate(nowStr);
      setTrainingEndDate("");
      setPreScheduledAt(nowStr);
      setPostScheduledAt(nowStr);
      setPreStaffEmail("");
      setPostStaffEmail("");
      setCustomPreName("");
      setCustomPreEmail("");
      setCustomPostName("");
      setCustomPostEmail("");
    }
  }, [isOpen, editingSession, selectedFacilityId, facilities]);

  const scopedRooms = useMemo(
    () =>
      rooms.filter(
        (r) => normalizeFacilityId(r.facility, facilities) === facilityId,
      ),
    [rooms, facilityId, facilities],
  );

  const previewItemCount = useMemo(() => {
    return createAuditBaselineEntries(
      items,
      rooms,
      facilityId,
      roomId,
      facilities,
    ).length;
  }, [items, rooms, facilityId, roomId, facilities]);

  if (!isOpen) return null;

  const resolveAssignee = (
    selectedEmail: string,
    cName: string,
    cEmail: string,
  ): AuditStaffMember | null => {
    if (selectedEmail === "__CUSTOM__") {
      if (!cEmail.trim()) return null;
      return {
        id: `custom-${cEmail.trim().toLowerCase()}`,
        email: cEmail.trim(),
        fullName: cName.trim() || cEmail.trim(),
        role: "staff",
      };
    }
    return (
      staffList.find(
        (s) => s.email.toLowerCase() === selectedEmail.toLowerCase(),
      ) ||
      (selectedEmail
        ? {
            id: `staff-${selectedEmail.toLowerCase()}`,
            email: selectedEmail,
            fullName: selectedEmail,
            role: "staff",
          }
        : null)
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError("Please enter a training or audit session title.");
      return;
    }
    if (!trainingStartDate) {
      setError("Please set the training start date and time.");
      return;
    }

    const preAssignee = resolveAssignee(
      preStaffEmail,
      customPreName,
      customPreEmail,
    );
    const postAssignee = resolveAssignee(
      postStaffEmail,
      customPostName,
      customPostEmail,
    );

    const assignmentCheck = validateAuditAssignment(preAssignee, postAssignee);
    if (!assignmentCheck.valid || !preAssignee || !postAssignee) {
      setError(assignmentCheck.error || "Invalid staff assignment.");
      return;
    }

    const selectedRoomObj = rooms.find((r) => r.id === roomId);
    const roomName =
      roomId === "ALL"
        ? "All Facility Rooms"
        : selectedRoomObj?.name || "Selected Room";

    const now = new Date().toISOString();
    const baselineEntries = editingSession
      ? editingSession.preInventory.entries
      : createAuditBaselineEntries(
          items,
          rooms,
          facilityId,
          roomId,
          facilities,
        );

    if (baselineEntries.length === 0) {
      setError(
        "The selected facility/room has no inventory items to audit. Choose a room with items first.",
      );
      return;
    }

    const session: AuditSession = {
      id: editingSession?.id || `audit-${Date.now().toString(36)}`,
      title: title.trim(),
      facilityId,
      roomId,
      roomName,
      trainingStartDate,
      trainingEndDate: trainingEndDate || undefined,
      createdBy:
        editingSession?.createdBy ||
        currentUser?.fullName ||
        currentUser?.email ||
        "Property Custodian",
      createdAt: editingSession?.createdAt || now,
      updatedAt: now,
      preInventory: {
        status: editingSession?.preInventory.status || "pending",
        assignedStaffId: preAssignee.id,
        assignedStaffName: preAssignee.fullName,
        assignedStaffEmail: preAssignee.email,
        scheduledAt: preScheduledAt || trainingStartDate,
        startedAt: editingSession?.preInventory.startedAt,
        completedAt: editingSession?.preInventory.completedAt,
        entries: editingSession
          ? editingSession.preInventory.entries
          : baselineEntries.map((entry) => ({ ...entry })),
        remarks: editingSession?.preInventory.remarks,
      },
      postInventory: {
        status: editingSession?.postInventory.status || "pending",
        assignedStaffId: postAssignee.id,
        assignedStaffName: postAssignee.fullName,
        assignedStaffEmail: postAssignee.email,
        scheduledAt: postScheduledAt || trainingEndDate || trainingStartDate,
        startedAt: editingSession?.postInventory.startedAt,
        completedAt: editingSession?.postInventory.completedAt,
        entries: editingSession
          ? editingSession.postInventory.entries
          : baselineEntries.map((entry) => ({ ...entry })),
        remarks: editingSession?.postInventory.remarks,
      },
    };

    onSave(session);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="audit-schedule-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-50 dark:bg-primary-950/50 border border-primary-200 dark:border-primary-800 text-primary-700 dark:text-primary-400">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h2
                id="audit-schedule-modal-title"
                className="text-base font-heading font-extrabold tracking-tight text-slate-900 dark:text-white"
              >
                {editingSession
                  ? "Update Pre & Post-Inventory Schedule"
                  : "Schedule Pre & Post-Inventory Audit"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Assign two different personnel for pre-training and
                post-training verification.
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

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-5 space-y-5"
        >
          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Training Details */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              1. Training & Facility Scope
            </h3>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Training / Session Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Automotive Servicing NC II — Batch 14"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Facility
                </label>
                <select
                  value={facilityId}
                  disabled={Boolean(editingSession)}
                  onChange={(e) => {
                    setFacilityId(e.target.value);
                    setRoomId("ALL");
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none disabled:opacity-60"
                >
                  {facilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Training Room
                </label>
                <select
                  value={roomId}
                  disabled={Boolean(editingSession)}
                  onChange={(e) => setRoomId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none disabled:opacity-60"
                >
                  <option value="ALL">All Facility Rooms</option>
                  {scopedRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!editingSession && (
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Scope includes{" "}
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {previewItemCount}
                </span>{" "}
                inventory items to be verified before and after training.
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Training Start Date & Time
                </label>
                <input
                  type="datetime-local"
                  value={trainingStartDate}
                  onChange={(e) => setTrainingStartDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Training End Date & Time (Optional)
                </label>
                <input
                  type="datetime-local"
                  value={trainingEndDate}
                  onChange={(e) => setTrainingEndDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Separation of Duties Assignments */}
          <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                2. Independent Auditor Assignment
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full border border-caution-200 dark:border-caution-800 bg-caution-50 dark:bg-caution-950/40 px-2.5 py-0.5 text-[11px] font-semibold text-caution-700 dark:text-caution-300">
                <UserCheck size={12} /> Must be different people
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Pre-Inventory Box */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    Pre-Inventory Auditor
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Before training
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Assigned Staff
                  </label>
                  <select
                    value={preStaffEmail}
                    onChange={(e) => setPreStaffEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none"
                    required
                  >
                    <option value="">Select staff member...</option>
                    {staffList.map((m) => (
                      <option key={m.email} value={m.email}>
                        {m.fullName} ({m.email})
                      </option>
                    ))}
                    <option value="__CUSTOM__">+ Enter custom staff...</option>
                  </select>
                </div>

                {preStaffEmail === "__CUSTOM__" && (
                  <div className="space-y-2 pt-1">
                    <input
                      type="text"
                      value={customPreName}
                      onChange={(e) => setCustomPreName(e.target.value)}
                      placeholder="Staff Full Name"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                      required
                    />
                    <input
                      type="email"
                      value={customPreEmail}
                      onChange={(e) => setCustomPreEmail(e.target.value)}
                      placeholder="staff@km100.edu.ph"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                      required
                    />
                  </div>
                )}

                <div>
                  <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    <Calendar size={11} /> Pre-Audit Schedule
                  </label>
                  <input
                    type="datetime-local"
                    value={preScheduledAt}
                    onChange={(e) => setPreScheduledAt(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums text-slate-900 dark:text-white"
                    required
                  />
                </div>
              </div>

              {/* Post-Inventory Box */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    Post-Inventory Auditor
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    After training
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Assigned Staff
                  </label>
                  <select
                    value={postStaffEmail}
                    onChange={(e) => setPostStaffEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:border-primary-500 focus:outline-none"
                    required
                  >
                    <option value="">Select different staff member...</option>
                    {staffList.map((m) => (
                      <option key={m.email} value={m.email}>
                        {m.fullName} ({m.email})
                      </option>
                    ))}
                    <option value="__CUSTOM__">+ Enter custom staff...</option>
                  </select>
                </div>

                {postStaffEmail === "__CUSTOM__" && (
                  <div className="space-y-2 pt-1">
                    <input
                      type="text"
                      value={customPostName}
                      onChange={(e) => setCustomPostName(e.target.value)}
                      placeholder="Staff Full Name"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                      required
                    />
                    <input
                      type="email"
                      value={customPostEmail}
                      onChange={(e) => setCustomPostEmail(e.target.value)}
                      placeholder="staff2@km100.edu.ph"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                      required
                    />
                  </div>
                )}

                <div>
                  <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    <Calendar size={11} /> Post-Audit Schedule
                  </label>
                  <input
                    type="datetime-local"
                    value={postScheduledAt}
                    onChange={(e) => setPostScheduledAt(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums text-slate-900 dark:text-white"
                    required
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 dark:border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-primary-700 hover:bg-primary-800 px-4 py-2 text-xs font-semibold text-white shadow-sm cursor-pointer"
            >
              {editingSession
                ? "Save Schedule Changes"
                : "Create Audit Schedule"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
