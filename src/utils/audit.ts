import {
  AppUser,
  AuditItemEntry,
  AuditPhaseRecord,
  AuditPhaseType,
  AuditSession,
  AuditStaffMember,
  InventoryItem,
  Room,
  normalizeFacilityId,
  Facility,
} from "../types/inventory";
import { normalizeStatus } from "./status";

export interface AuditAssignmentValidation {
  valid: boolean;
  error?: string;
}

/**
 * Ensures the Pre-Inventory and Post-Inventory assignees are valid and
 * are two different people so the audit remains unbiased.
 */
export function validateAuditAssignment(
  preAssignee:
    Pick<AuditStaffMember, "id" | "email" | "fullName"> | null | undefined,
  postAssignee:
    Pick<AuditStaffMember, "id" | "email" | "fullName"> | null | undefined,
): AuditAssignmentValidation {
  if (!preAssignee || !preAssignee.email.trim()) {
    return {
      valid: false,
      error: "Please assign a staff member for the Pre-Inventory audit.",
    };
  }
  if (!postAssignee || !postAssignee.email.trim()) {
    return {
      valid: false,
      error: "Please assign a staff member for the Post-Inventory audit.",
    };
  }

  const preEmail = preAssignee.email.trim().toLowerCase();
  const postEmail = postAssignee.email.trim().toLowerCase();
  const preId = preAssignee.id.trim().toLowerCase();
  const postId = postAssignee.id.trim().toLowerCase();

  if (preEmail === postEmail || (preId && postId && preId === postId)) {
    return {
      valid: false,
      error:
        "Pre-Inventory and Post-Inventory must be assigned to different personnel to keep the audit valid and unbiased.",
    };
  }

  return { valid: true };
}

/**
 * Builds baseline audit entries from the current inventory items scoped to
 * either a specific room or all rooms within a facility.
 */
export function createAuditBaselineEntries(
  items: InventoryItem[],
  rooms: Room[],
  facilityId: string,
  roomId: string,
  facilities?: Facility[],
): AuditItemEntry[] {
  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  const scopedItems = items.filter((item) => {
    if (roomId && roomId !== "ALL") {
      return item.roomId === roomId;
    }
    if (facilityId && facilityId !== "ALL") {
      const room = roomMap.get(item.roomId);
      const itemFac = normalizeFacilityId(
        item.facility || room?.facility,
        facilities,
      );
      return itemFac === facilityId;
    }
    return true;
  });

  return scopedItems.map((item) => {
    const room = roomMap.get(item.roomId);
    const status = normalizeStatus(item.status || item.condition || "Working");
    return {
      itemId: item.id,
      itemName: item.name,
      category: item.category || "General",
      roomId: item.roomId,
      roomName: room?.name || item.room || "Unassigned Room",
      units: item.units || "pcs",
      expectedQty: Number(item.quantity) || 0,
      expectedStatus: status,
      countedQty: null,
      countedStatus: null,
      notes: "",
    };
  });
}

/**
 * Checks whether a user is authorized to conduct a specific audit phase.
 * Admins (Property Custodians) can conduct or review any phase;
 * Staff can only conduct the phase explicitly assigned to them.
 */
export function canUserConductPhase(
  user: AppUser | null | undefined,
  phase: AuditPhaseRecord,
): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;

  const userEmail = user.email.trim().toLowerCase();
  const userId = user.id.trim().toLowerCase();
  const assignedEmail = phase.assignedStaffEmail.trim().toLowerCase();
  const assignedId = phase.assignedStaffId.trim().toLowerCase();

  return (
    (Boolean(assignedEmail) && userEmail === assignedEmail) ||
    (Boolean(assignedId) && userId === assignedId)
  );
}

export interface AuditPhaseStats {
  totalItems: number;
  verifiedItems: number;
  discrepancyCount: number;
  completionPercent: number;
}

export function getAuditPhaseStats(phase: AuditPhaseRecord): AuditPhaseStats {
  const totalItems = phase.entries.length;
  let verifiedItems = 0;
  let discrepancyCount = 0;

  for (const entry of phase.entries) {
    if (entry.countedQty !== null && entry.countedStatus !== null) {
      verifiedItems += 1;
      if (
        entry.countedQty !== entry.expectedQty ||
        normalizeStatus(entry.countedStatus) !==
          normalizeStatus(entry.expectedStatus)
      ) {
        discrepancyCount += 1;
      }
    }
  }

  return {
    totalItems,
    verifiedItems,
    discrepancyCount,
    completionPercent:
      totalItems === 0 ? 100 : Math.round((verifiedItems / totalItems) * 100),
  };
}

export interface PostVsPreVariance {
  itemId: string;
  itemName: string;
  roomName: string;
  units?: string;
  preQty: number | null;
  postQty: number | null;
  qtyDelta: number | null;
  preStatus: string | null;
  postStatus: string | null;
  hasVariance: boolean;
}

/**
 * Compares Pre-Inventory counts/conditions against Post-Inventory counts/conditions
 * to highlight items lost, consumed, or damaged during training.
 */
export function calculatePostVsPreVariances(
  session: AuditSession,
): PostVsPreVariance[] {
  const preMap = new Map(
    session.preInventory.entries.map((e) => [e.itemId, e]),
  );

  return session.postInventory.entries.map((postEntry) => {
    const preEntry = preMap.get(postEntry.itemId);
    const preQty = preEntry ? preEntry.countedQty : postEntry.expectedQty;
    const postQty = postEntry.countedQty;
    const preStatus = preEntry
      ? preEntry.countedStatus
      : postEntry.expectedStatus;
    const postStatus = postEntry.countedStatus;

    const qtyDelta =
      preQty !== null && postQty !== null ? postQty - preQty : null;

    const statusChanged =
      preStatus !== null &&
      postStatus !== null &&
      normalizeStatus(preStatus) !== normalizeStatus(postStatus);

    const hasVariance = (qtyDelta !== null && qtyDelta !== 0) || statusChanged;

    return {
      itemId: postEntry.itemId,
      itemName: postEntry.itemName,
      roomName: postEntry.roomName,
      units: postEntry.units,
      preQty,
      postQty,
      qtyDelta,
      preStatus,
      postStatus,
      hasVariance,
    };
  });
}

export function getOverallSessionStatus(
  session: AuditSession,
):
  | "pre_pending"
  | "pre_in_progress"
  | "post_pending"
  | "post_in_progress"
  | "completed" {
  if (session.postInventory.status === "completed") return "completed";
  if (session.postInventory.status === "in_progress") return "post_in_progress";
  if (session.preInventory.status === "completed") return "post_pending";
  if (session.preInventory.status === "in_progress") return "pre_in_progress";
  return "pre_pending";
}

export function getPhaseLabel(phaseType: AuditPhaseType): string {
  return phaseType === "pre"
    ? "Pre-Inventory (Before Training)"
    : "Post-Inventory (After Training)";
}
