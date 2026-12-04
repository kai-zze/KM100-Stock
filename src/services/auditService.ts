import { supabase } from "../utils/supabaseClient";
import { AuditSession } from "../types/inventory";

export const STORAGE_KEY_AUDITS = "km100_audit_sessions_v1";

function mapDbAuditToSession(row: any): AuditSession {
  const payload =
    row.payload && typeof row.payload === "object" ? row.payload : row;
  return {
    id: row.id || payload.id,
    title: row.title || payload.title || "Untitled Audit",
    facilityId: row.facility_id || payload.facilityId || "fac-km100-stc",
    roomId: row.room_id || payload.roomId || "ALL",
    roomName: row.room_name || payload.roomName || "All Rooms",
    trainingStartDate:
      row.training_start_date || payload.trainingStartDate || "",
    trainingEndDate: row.training_end_date || payload.trainingEndDate || "",
    createdBy: row.created_by || payload.createdBy || "Property Custodian",
    createdAt: row.created_at || payload.createdAt || new Date().toISOString(),
    updatedAt: row.updated_at || payload.updatedAt || new Date().toISOString(),
    preInventory: payload.preInventory || row.pre_inventory,
    postInventory: payload.postInventory || row.post_inventory,
  };
}

function mapSessionToDb(session: AuditSession): any {
  return {
    id: session.id,
    title: session.title,
    facility_id: session.facilityId,
    room_id: session.roomId,
    room_name: session.roomName,
    training_start_date: session.trainingStartDate,
    training_end_date: session.trainingEndDate || null,
    created_by: session.createdBy,
    created_at: session.createdAt,
    updated_at: session.updatedAt,
    payload: session,
  };
}

export function readLocalAudits(): AuditSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_AUDITS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeLocalAudits(audits: AuditSession[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_AUDITS, JSON.stringify(audits));
  } catch {
    // Storage disabled or quota exceeded
  }
}

export const auditService = {
  async fetchAudits(): Promise<{ ok: boolean; data: AuditSession[] }> {
    try {
      const { data, error } = await supabase
        .from("audit_sessions")
        .select("*")
        .order("updated_at", { ascending: false });

      if (error) {
        return { ok: false, data: readLocalAudits() };
      }

      const mapped = (data || []).map(mapDbAuditToSession);
      return { ok: true, data: mapped };
    } catch {
      return { ok: false, data: readLocalAudits() };
    }
  },

  async upsertAudit(session: AuditSession): Promise<boolean> {
    try {
      const { error } = await supabase
        .from("audit_sessions")
        .upsert(mapSessionToDb(session));
      if (error) return false;
      return true;
    } catch {
      return false;
    }
  },

  async deleteAudit(id: string): Promise<boolean> {
    try {
      const { error } = await supabase
        .from("audit_sessions")
        .delete()
        .eq("id", id);
      if (error) return false;
      return true;
    } catch {
      return false;
    }
  },

  subscribeToRealtimeAudits(handlers: {
    onAuditUpsert: (session: AuditSession) => void;
    onAuditDelete: (id: string) => void;
  }): () => void {
    try {
      const channel = supabase
        .channel("km100-audits-realtime")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "audit_sessions" },
          (payload: any) => {
            if (payload.eventType === "DELETE" && payload.old?.id) {
              handlers.onAuditDelete(payload.old.id);
            } else if (payload.new) {
              handlers.onAuditUpsert(mapDbAuditToSession(payload.new));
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
