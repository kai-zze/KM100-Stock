import { describe, it, expect } from "vitest";
import {
  approveAndBorrowTicket,
  approveBorrowTicket,
  canApproveBorrowTicket,
  createBorrowTicket,
  detectOverdueTickets,
  markTicketBorrowed,
  markTicketReturned,
} from "../borrowing";
import { getRoleDisplayLabel } from "../auth";
import { InventoryItem, Room } from "../../types/inventory";

describe("Equipment Borrowing & Ticket Workflow", () => {
  const room: Room = {
    id: "r-auto",
    name: "Automotive Lab",
    facility: "fac-km100-stc",
  };
  const item: InventoryItem = {
    id: "i-scan",
    roomId: "r-auto",
    facility: "fac-km100-stc",
    name: "OBD-II Scanner",
    category: "Diagnostics",
    quantity: 3,
    units: "units",
    status: "Working",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };

  it("creates a ticket in pending_instructor status and routes approval to instructor/admin", () => {
    const ticket = createBorrowTicket(
      {
        item,
        room,
        quantity: 1,
        studentName: "Maria Santos",
        instructorName: "Engr. Reyes",
        instructorEmail: "instructor@km100.edu.ph",
        purpose: "Engine fault code lab",
        expectedReturnAt: "2026-12-03T17:00",
      },
      [],
      new Date("2026-12-03T09:00:00Z"),
    );

    expect(ticket.ticketNumber).toBe("BRW-2026-0001");
    expect(ticket.status).toBe("pending_instructor");

    expect(
      canApproveBorrowTicket(
        { id: "stu", email: "maria@km100.edu.ph", role: "student" },
        ticket,
      ),
    ).toBe(false);
    expect(
      canApproveBorrowTicket(
        {
          id: "inst",
          email: "instructor@km100.edu.ph",
          role: "instructor",
        },
        ticket,
      ),
    ).toBe(true);
  });

  it("notifies the Property Custodian upon instructor approval and upon return", () => {
    const ticket = createBorrowTicket(
      {
        item,
        room,
        quantity: 2,
        studentName: "Juan Dela Cruz",
        instructorName: "Engr. Reyes",
        instructorEmail: "instructor@km100.edu.ph",
        purpose: "Practical exam",
        expectedReturnAt: "2026-12-03T17:00",
      },
      [],
    );

    const { ticket: approved, notification: approveNotif } =
      approveBorrowTicket(ticket, {
        email: "instructor@km100.edu.ph",
        fullName: "Engr. Reyes",
      });

    expect(approved.status).toBe("approved");
    expect(approveNotif.type).toBe("approved_borrow");
    expect(approveNotif.message).toContain("OBD-II Scanner");
    expect(approveNotif.read).toBe(false);

    const borrowed = markTicketBorrowed(approved);
    expect(borrowed.status).toBe("borrowed");

    const { ticket: returned, notification: returnNotif } =
      markTicketReturned(borrowed);
    expect(returned.status).toBe("returned");
    expect(returnNotif.type).toBe("item_returned");
    expect(returnNotif.message).toContain("returned");
  });

  it("flags overdue borrowed tickets and emits a single overdue custodian alert", () => {
    const ticket = createBorrowTicket(
      {
        item,
        room,
        quantity: 1,
        studentName: "Alex Cruz",
        instructorName: "Engr. Reyes",
        instructorEmail: "instructor@km100.edu.ph",
        purpose: "Lab",
        expectedReturnAt: "2026-12-03T12:00:00Z",
      },
      [],
    );
    const { ticket: approved } = approveBorrowTicket(ticket, {
      email: "instructor@km100.edu.ph",
      fullName: "Engr. Reyes",
    });
    const borrowed = markTicketBorrowed(approved);

    const firstCheck = detectOverdueTickets(
      [borrowed],
      [],
      new Date("2026-12-03T14:00:00Z"),
    );
    expect(firstCheck.changed).toBe(true);
    expect(firstCheck.tickets[0].status).toBe("overdue");
    expect(firstCheck.newNotifications).toHaveLength(1);
    expect(firstCheck.newNotifications[0].type).toBe("item_overdue");

    // Re-checking with existing notification should not duplicate
    const secondCheck = detectOverdueTickets(
      firstCheck.tickets,
      firstCheck.newNotifications,
      new Date("2026-12-03T15:00:00Z"),
    );
    expect(secondCheck.newNotifications).toHaveLength(0);
  });

  it("lets a training instructor issue directly to a student and notify the custodian", () => {
    const ticket = createBorrowTicket(
      {
        item,
        room,
        quantity: 1,
        studentName: "Carlo Mendoza",
        instructorName: "Training Instructor",
        instructorEmail: "instructor@km100.edu.ph",
        purpose: "Class lab",
        expectedReturnAt: "2026-12-03T17:00",
      },
      [],
    );

    const { ticket: issued, notification } = approveAndBorrowTicket(ticket, {
      email: "instructor@km100.edu.ph",
      fullName: "Training Instructor",
    });

    expect(issued.status).toBe("borrowed");
    expect(issued.borrowedAt).toBeTruthy();
    expect(notification.type).toBe("approved_borrow");
    expect(notification.message).toContain("Carlo Mendoza");
    expect(getRoleDisplayLabel("admin")).toBe("Property Custodian");
    expect(getRoleDisplayLabel("instructor")).toBe("Training Instructor");
    expect(getRoleDisplayLabel("staff")).toBe("Staff");
  });
});
