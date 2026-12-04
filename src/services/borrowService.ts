import { supabase } from "../utils/supabaseClient";
import { BorrowTicket, CustodianNotification } from "../types/inventory";

export const STORAGE_KEY_BORROW_TICKETS = "km100_borrow_tickets_v1";
export const STORAGE_KEY_CUSTODIAN_NOTIFS = "km100_custodian_notifications_v1";

function mapDbTicket(row: any): BorrowTicket {
  const payload =
    row.payload && typeof row.payload === "object" ? row.payload : row;
  return {
    id: row.id || payload.id,
    ticketNumber: row.ticket_number || payload.ticketNumber || "BRW-0000",
    itemId: row.item_id || payload.itemId || "",
    itemName: row.item_name || payload.itemName || "",
    facilityId: row.facility_id || payload.facilityId || "fac-km100-stc",
    roomId: row.room_id || payload.roomId || "",
    roomName: row.room_name || payload.roomName || "",
    quantity: Number(row.quantity ?? payload.quantity) || 1,
    units: row.units || payload.units || "pcs",
    studentName: row.student_name || payload.studentName || "",
    studentIdNumber: row.student_id_number || payload.studentIdNumber,
    studentEmail: row.student_email || payload.studentEmail,
    instructorName: row.instructor_name || payload.instructorName || "",
    instructorEmail: row.instructor_email || payload.instructorEmail || "",
    purpose: row.purpose || payload.purpose || "",
    expectedReturnAt: row.expected_return_at || payload.expectedReturnAt || "",
    status: row.status || payload.status || "pending_instructor",
    requestedAt:
      row.requested_at || payload.requestedAt || new Date().toISOString(),
    approvedAt: row.approved_at || payload.approvedAt,
    approvedBy: row.approved_by || payload.approvedBy,
    borrowedAt: row.borrowed_at || payload.borrowedAt,
    returnedAt: row.returned_at || payload.returnedAt,
    rejectedReason: row.rejected_reason || payload.rejectedReason,
    updatedAt: row.updated_at || payload.updatedAt || new Date().toISOString(),
  };
}

function mapTicketToDb(ticket: BorrowTicket): any {
  return {
    id: ticket.id,
    ticket_number: ticket.ticketNumber,
    item_id: ticket.itemId,
    item_name: ticket.itemName,
    facility_id: ticket.facilityId,
    room_id: ticket.roomId,
    room_name: ticket.roomName,
    quantity: ticket.quantity,
    units: ticket.units || "pcs",
    student_name: ticket.studentName,
    student_id_number: ticket.studentIdNumber || null,
    student_email: ticket.studentEmail || null,
    instructor_name: ticket.instructorName,
    instructor_email: ticket.instructorEmail,
    purpose: ticket.purpose,
    expected_return_at: ticket.expectedReturnAt,
    status: ticket.status,
    requested_at: ticket.requestedAt,
    approved_at: ticket.approvedAt || null,
    approved_by: ticket.approvedBy || null,
    borrowed_at: ticket.borrowedAt || null,
    returned_at: ticket.returnedAt || null,
    rejected_reason: ticket.rejectedReason || null,
    updated_at: ticket.updatedAt,
    payload: ticket,
  };
}

function mapDbNotification(row: any): CustodianNotification {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    ticketNumber: row.ticket_number || "",
    type: row.type || "approved_borrow",
    title: row.title || "",
    message: row.message || "",
    itemName: row.item_name || "",
    studentName: row.student_name || "",
    roomName: row.room_name || "",
    createdAt: row.created_at || new Date().toISOString(),
    read: Boolean(row.read),
  };
}

export function readLocalBorrowTickets(): BorrowTicket[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_BORROW_TICKETS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeLocalBorrowTickets(tickets: BorrowTicket[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_BORROW_TICKETS, JSON.stringify(tickets));
  } catch {
    // Storage disabled or quota exceeded
  }
}

export function readLocalNotifications(): CustodianNotification[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CUSTODIAN_NOTIFS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeLocalNotifications(
  notifications: CustodianNotification[],
): void {
  try {
    localStorage.setItem(
      STORAGE_KEY_CUSTODIAN_NOTIFS,
      JSON.stringify(notifications.slice(0, 200)),
    );
  } catch {
    // Storage disabled or quota exceeded
  }
}

export const borrowService = {
  async fetchTickets(): Promise<{ ok: boolean; data: BorrowTicket[] }> {
    try {
      const { data, error } = await supabase
        .from("borrow_tickets")
        .select("*")
        .order("updated_at", { ascending: false });
      if (error) return { ok: false, data: readLocalBorrowTickets() };
      return { ok: true, data: (data || []).map(mapDbTicket) };
    } catch {
      return { ok: false, data: readLocalBorrowTickets() };
    }
  },

  async upsertTicket(ticket: BorrowTicket): Promise<boolean> {
    try {
      const { error } = await supabase
        .from("borrow_tickets")
        .upsert(mapTicketToDb(ticket));
      return !error;
    } catch {
      return false;
    }
  },

  async fetchNotifications(): Promise<{
    ok: boolean;
    data: CustodianNotification[];
  }> {
    try {
      const { data, error } = await supabase
        .from("custodian_notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) return { ok: false, data: readLocalNotifications() };
      return { ok: true, data: (data || []).map(mapDbNotification) };
    } catch {
      return { ok: false, data: readLocalNotifications() };
    }
  },

  async upsertNotification(notif: CustodianNotification): Promise<boolean> {
    try {
      const { error } = await supabase.from("custodian_notifications").upsert({
        id: notif.id,
        ticket_id: notif.ticketId,
        ticket_number: notif.ticketNumber,
        type: notif.type,
        title: notif.title,
        message: notif.message,
        item_name: notif.itemName,
        student_name: notif.studentName,
        room_name: notif.roomName,
        created_at: notif.createdAt,
        read: notif.read,
      });
      return !error;
    } catch {
      return false;
    }
  },

  subscribeToRealtimeBorrowing(handlers: {
    onTicketUpsert: (ticket: BorrowTicket) => void;
    onTicketDelete: (id: string) => void;
    onNotificationUpsert: (notif: CustodianNotification) => void;
  }): () => void {
    try {
      const channel = supabase
        .channel("km100-borrowing-realtime")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "borrow_tickets" },
          (payload: any) => {
            if (payload.eventType === "DELETE" && payload.old?.id) {
              handlers.onTicketDelete(payload.old.id);
            } else if (payload.new) {
              handlers.onTicketUpsert(mapDbTicket(payload.new));
            }
          },
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "custodian_notifications" },
          (payload: any) => {
            if (payload.new) {
              handlers.onNotificationUpsert(mapDbNotification(payload.new));
            }
          },
        )
        .subscribe();

      return () => {
        supabase.removeChannel(channel).catch(() => {});
      };
    } catch {
      return () => {};
    }
  },
};
