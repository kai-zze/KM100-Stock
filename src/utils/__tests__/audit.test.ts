import { describe, it, expect } from "vitest";
import {
  calculatePostVsPreVariances,
  canUserConductPhase,
  createAuditBaselineEntries,
  getAuditPhaseStats,
  validateAuditAssignment,
} from "../audit";
import {
  AuditPhaseRecord,
  AuditSession,
  InventoryItem,
  Room,
} from "../../types/inventory";

describe("Pre- and Post-Inventory Audit Utilities", () => {
  describe("validateAuditAssignment (Separation of Duties)", () => {
    it("rejects assigning the same person by email (case-insensitive)", () => {
      const res = validateAuditAssignment(
        { id: "u1", email: "Staff1@km100.edu.ph", fullName: "Staff One" },
        { id: "u2", email: "staff1@km100.edu.ph", fullName: "Staff One" },
      );
      expect(res.valid).toBe(false);
      expect(res.error).toContain("different personnel");
    });

    it("rejects assigning the same person by ID", () => {
      const res = validateAuditAssignment(
        { id: "u1", email: "a@km100.edu.ph", fullName: "Staff A" },
        { id: "u1", email: "b@km100.edu.ph", fullName: "Staff B" },
      );
      expect(res.valid).toBe(false);
    });

    it("accepts two distinct staff members", () => {
      const res = validateAuditAssignment(
        { id: "u1", email: "staff1@km100.edu.ph", fullName: "Staff One" },
        { id: "u2", email: "staff2@km100.edu.ph", fullName: "Staff Two" },
      );
      expect(res.valid).toBe(true);
      expect(res.error).toBeUndefined();
    });
  });

  describe("createAuditBaselineEntries", () => {
    const rooms: Room[] = [
      { id: "r1", name: "Auto Lab", facility: "fac-km100-stc" },
      { id: "r2", name: "Welding Bay", facility: "fac-km100-stc" },
      { id: "r3", name: "PETC Lane 1", facility: "fac-petc" },
    ];
    const items: InventoryItem[] = [
      {
        id: "i1",
        roomId: "r1",
        facility: "fac-km100-stc",
        name: "Torque Wrench",
        category: "Tools",
        quantity: 4,
        status: "Working",
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
      {
        id: "i2",
        roomId: "r2",
        facility: "fac-km100-stc",
        name: "Welding Mask",
        category: "Safety",
        quantity: 6,
        status: "Working",
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
      {
        id: "i3",
        roomId: "r3",
        facility: "fac-petc",
        name: "Gas Analyzer",
        category: "Equipment",
        quantity: 1,
        status: "Working",
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ];

    it("scopes entries to a single room when roomId is specified", () => {
      const entries = createAuditBaselineEntries(
        items,
        rooms,
        "fac-km100-stc",
        "r1",
      );
      expect(entries).toHaveLength(1);
      expect(entries[0].itemId).toBe("i1");
      expect(entries[0].expectedQty).toBe(4);
      expect(entries[0].countedQty).toBeNull();
    });

    it("scopes entries to all rooms in a facility when roomId is ALL", () => {
      const entries = createAuditBaselineEntries(
        items,
        rooms,
        "fac-km100-stc",
        "ALL",
      );
      expect(entries.map((e) => e.itemId)).toEqual(["i1", "i2"]);
    });
  });

  describe("canUserConductPhase", () => {
    const phase: AuditPhaseRecord = {
      status: "pending",
      assignedStaffId: "staff-1",
      assignedStaffName: "Pre Auditor",
      assignedStaffEmail: "pre@km100.edu.ph",
      scheduledAt: "2026-12-03T09:00",
      entries: [],
    };

    it("allows Property Custodian (admin) to conduct/oversee any phase", () => {
      expect(
        canUserConductPhase(
          { id: "adm", email: "admin@km100.edu.ph", role: "admin" },
          phase,
        ),
      ).toBe(true);
    });

    it("allows only the assigned staff member to conduct the phase", () => {
      expect(
        canUserConductPhase(
          { id: "staff-1", email: "pre@km100.edu.ph", role: "staff" },
          phase,
        ),
      ).toBe(true);
      expect(
        canUserConductPhase(
          { id: "staff-2", email: "post@km100.edu.ph", role: "staff" },
          phase,
        ),
      ).toBe(false);
    });
  });

  describe("getAuditPhaseStats & calculatePostVsPreVariances", () => {
    it("computes completion, discrepancies, and post-vs-pre variances", () => {
      const session: AuditSession = {
        id: "audit-1",
        title: "Batch 12 Training",
        facilityId: "fac-km100-stc",
        roomId: "r1",
        roomName: "Auto Lab",
        trainingStartDate: "2026-12-03T09:00",
        createdBy: "Property Custodian",
        createdAt: "2026-12-03T08:00:00Z",
        updatedAt: "2026-12-03T08:00:00Z",
        preInventory: {
          status: "completed",
          assignedStaffId: "s1",
          assignedStaffName: "Staff One",
          assignedStaffEmail: "s1@km100.edu.ph",
          scheduledAt: "2026-12-03T08:30",
          entries: [
            {
              itemId: "i1",
              itemName: "Torque Wrench",
              category: "Tools",
              roomId: "r1",
              roomName: "Auto Lab",
              expectedQty: 4,
              expectedStatus: "Working",
              countedQty: 4,
              countedStatus: "Working",
            },
            {
              itemId: "i2",
              itemName: "Multimeter",
              category: "Tools",
              roomId: "r1",
              roomName: "Auto Lab",
              expectedQty: 2,
              expectedStatus: "Working",
              countedQty: 2,
              countedStatus: "Working",
            },
          ],
        },
        postInventory: {
          status: "completed",
          assignedStaffId: "s2",
          assignedStaffName: "Staff Two",
          assignedStaffEmail: "s2@km100.edu.ph",
          scheduledAt: "2026-12-03T17:00",
          entries: [
            {
              itemId: "i1",
              itemName: "Torque Wrench",
              category: "Tools",
              roomId: "r1",
              roomName: "Auto Lab",
              expectedQty: 4,
              expectedStatus: "Working",
              countedQty: 3,
              countedStatus: "Working",
            },
            {
              itemId: "i2",
              itemName: "Multimeter",
              category: "Tools",
              roomId: "r1",
              roomName: "Auto Lab",
              expectedQty: 2,
              expectedStatus: "Working",
              countedQty: 2,
              countedStatus: "Defective",
            },
          ],
        },
      };

      const preStats = getAuditPhaseStats(session.preInventory);
      expect(preStats.completionPercent).toBe(100);
      expect(preStats.discrepancyCount).toBe(0);

      const postStats = getAuditPhaseStats(session.postInventory);
      expect(postStats.discrepancyCount).toBe(2);

      const variances = calculatePostVsPreVariances(session);
      expect(variances[0].qtyDelta).toBe(-1);
      expect(variances[0].hasVariance).toBe(true);
      expect(variances[1].qtyDelta).toBe(0);
      expect(variances[1].hasVariance).toBe(true);
    });
  });
});
