import {
  AppUser,
  BorrowTicket,
  CustodianNotification,
  InventoryItem,
  Room,
  normalizeFacilityId,
  Facility,
} from "../types/inventory";

export interface CreateBorrowTicketInput {
  item: InventoryItem;
  room?: Room;
  facilities?: Facility[];
  quantity: number;
  studentName: string;
  studentIdNumber?: string;
  studentEmail?: string;
  instructorName: string;
  instructorEmail: string;
  purpose: string;
  expectedReturnAt: string;
}

export function generateTicketNumber(
  existingTickets: BorrowTicket[],
  now: Date = new Date(),
): string {
  const year = now.getFullYear();
  const seq = existingTickets.length + 1;
  return `BRW-${year}-${String(seq).padStart(4, "0")}`;
}

export function createBorrowTicket(
  input: CreateBorrowTicketInput,
  existingTickets: BorrowTicket[] = [],
  now: Date = new Date(),
): BorrowTicket {
  const iso = now.toISOString();
  const qty = Math.max(1, Math.floor(Number(input.quantity) || 1));
  return {
    id: `brw-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    ticketNumber: generateTicketNumber(existingTickets, now),
    itemId: input.item.id,
    itemName: input.item.name,
    facilityId: normalizeFacilityId(
      input.item.facility || input.room?.facility,
      input.facilities,
    ),
    roomId: input.item.roomId,
    roomName: input.room?.name || input.item.room || "Training Room",
    quantity: qty,
    units: input.item.units || "pcs",
    studentName: input.studentName.trim(),
    studentIdNumber: input.studentIdNumber?.trim() || undefined,
    studentEmail: input.studentEmail?.trim() || undefined,
    instructorName: input.instructorName.trim(),
    instructorEmail: input.instructorEmail.trim(),
    purpose: input.purpose.trim(),
    expectedReturnAt: input.expectedReturnAt,
    status: "pending_instructor",
    requestedAt: iso,
    updatedAt: iso,
  };
}

export function canApproveBorrowTicket(
  user: AppUser | null | undefined,
  ticket?: BorrowTicket,
): boolean {
  if (!user) return false;
  if (user.role === "admin" || user.role === "instructor") return true;
  if (ticket && ticket.instructorEmail) {
    return (
      user.email.trim().toLowerCase() ===
      ticket.instructorEmail.trim().toLowerCase()
    );
  }
  return false;
}

export function approveBorrowTicket(
  ticket: BorrowTicket,
  approver: Pick<AppUser, "email" | "fullName">,
  now: Date = new Date(),
): { ticket: BorrowTicket; notification: CustodianNotification } {
  const iso = now.toISOString();
  const approverLabel = approver.fullName || approver.email;
  const updated: BorrowTicket = {
    ...ticket,
    status: "approved",
    approvedAt: iso,
    approvedBy: approverLabel,
    updatedAt: iso,
  };

  const notification: CustodianNotification = {
    id: `notif-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    ticketId: ticket.id,
    ticketNumber: ticket.ticketNumber,
    type: "approved_borrow",
    title: "Equipment Borrow Approved",
    message: `${approverLabel} approved ${ticket.studentName} to borrow ${ticket.quantity} ${ticket.units || "pcs"} of ${ticket.itemName} (${ticket.roomName}).`,
    itemName: ticket.itemName,
    studentName: ticket.studentName,
    roomName: ticket.roomName,
    createdAt: iso,
    read: false,
  };

  return { ticket: updated, notification };
}

export function approveAndBorrowTicket(
  ticket: BorrowTicket,
  approver: Pick<AppUser, "email" | "fullName">,
  now: Date = new Date(),
): { ticket: BorrowTicket; notification: CustodianNotification } {
  const iso = now.toISOString();
  const approverLabel = approver.fullName || approver.email;
  const updated: BorrowTicket = {
    ...ticket,
    status: "borrowed",
    approvedAt: iso,
    approvedBy: approverLabel,
    borrowedAt: iso,
    updatedAt: iso,
  };

  const notification: CustodianNotification = {
    id: `notif-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    ticketId: ticket.id,
    ticketNumber: ticket.ticketNumber,
    type: "approved_borrow",
    title: "Equipment Borrowed by Student",
    message: `${approverLabel} let ${ticket.studentName} borrow ${ticket.quantity} ${ticket.units || "pcs"} of ${ticket.itemName} (${ticket.roomName}).`,
    itemName: ticket.itemName,
    studentName: ticket.studentName,
    roomName: ticket.roomName,
    createdAt: iso,
    read: false,
  };

  return { ticket: updated, notification };
}

export function markTicketBorrowed(
  ticket: BorrowTicket,
  now: Date = new Date(),
): BorrowTicket {
  const iso = now.toISOString();
  return {
    ...ticket,
    status: "borrowed",
    borrowedAt: ticket.borrowedAt || iso,
    updatedAt: iso,
  };
}

export function markTicketReturned(
  ticket: BorrowTicket,
  now: Date = new Date(),
): { ticket: BorrowTicket; notification: CustodianNotification } {
  const iso = now.toISOString();
  const updated: BorrowTicket = {
    ...ticket,
    status: "returned",
    returnedAt: iso,
    updatedAt: iso,
  };

  const notification: CustodianNotification = {
    id: `notif-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    ticketId: ticket.id,
    ticketNumber: ticket.ticketNumber,
    type: "item_returned",
    title: "Borrowed Equipment Returned",
    message: `${ticket.studentName} returned ${ticket.quantity} ${ticket.units || "pcs"} of ${ticket.itemName} to ${ticket.roomName}.`,
    itemName: ticket.itemName,
    studentName: ticket.studentName,
    roomName: ticket.roomName,
    createdAt: iso,
    read: false,
  };

  return { ticket: updated, notification };
}

export function rejectBorrowTicket(
  ticket: BorrowTicket,
  reason: string,
  now: Date = new Date(),
): BorrowTicket {
  const iso = now.toISOString();
  return {
    ...ticket,
    status: "rejected",
    rejectedReason: reason.trim() || "Declined by training instructor.",
    updatedAt: iso,
  };
}

/**
 * Flags borrowed tickets past expectedReturnAt as overdue and produces
 * custodian notifications for newly overdue tickets.
 */
export function detectOverdueTickets(
  tickets: BorrowTicket[],
  existingNotifications: CustodianNotification[],
  now: Date = new Date(),
): {
  tickets: BorrowTicket[];
  newNotifications: CustodianNotification[];
  changed: boolean;
} {
  const nowMs = now.getTime();
  const iso = now.toISOString();
  const alreadyNotified = new Set(
    existingNotifications
      .filter((n) => n.type === "item_overdue")
      .map((n) => n.ticketId),
  );

  let changed = false;
  const newNotifications: CustodianNotification[] = [];

  const updatedTickets = tickets.map((t) => {
    if (t.status !== "borrowed" || !t.expectedReturnAt) return t;
    const dueMs = new Date(t.expectedReturnAt).getTime();
    if (Number.isNaN(dueMs) || dueMs >= nowMs) return t;

    changed = true;
    if (!alreadyNotified.has(t.id)) {
      newNotifications.push({
        id: `notif-od-${t.id}-${nowMs.toString(36)}`,
        ticketId: t.id,
        ticketNumber: t.ticketNumber,
        type: "item_overdue",
        title: "Borrowed Equipment Overdue",
        message: `${t.itemName} (${t.quantity} ${t.units || "pcs"}) borrowed by ${t.studentName} in ${t.roomName} has not been returned on time.`,
        itemName: t.itemName,
        studentName: t.studentName,
        roomName: t.roomName,
        createdAt: iso,
        read: false,
      });
    }

    return {
      ...t,
      status: "overdue" as const,
      updatedAt: iso,
    };
  });

  return { tickets: updatedTickets, newNotifications, changed };
}
