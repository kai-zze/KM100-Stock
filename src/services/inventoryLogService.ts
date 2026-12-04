import { supabase } from "../utils/supabaseClient";
import { InventoryLogEntry } from "../types/inventory";

export const STORAGE_KEY_INVENTORY_LOGS = "km100_inventory_logs_v1";
const MAX_LOCAL_LOGS = 2000;

export function readLocalInventoryLogs(): InventoryLogEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_INVENTORY_LOGS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeLocalInventoryLogs(logs: InventoryLogEntry[]): void {
  try {
    localStorage.setItem(
      STORAGE_KEY_INVENTORY_LOGS,
      JSON.stringify(logs.slice(0, MAX_LOCAL_LOGS)),
    );
  } catch {
    // Storage disabled or quota exceeded
  }
}

function mapDbLogToEntry(row: any): InventoryLogEntry {
  return {
    id: row.id,
    itemId: row.item_id,
    itemName: row.item_name || "",
    facilityId: row.facility_id || "fac-km100-stc",
    roomId: row.room_id || "",
    action: row.action || "updated",
    previousQty: Number(row.previous_qty) || 0,
    newQty: Number(row.new_qty) || 0,
    qtyDelta: Number(row.qty_delta) || 0,
    timestamp: row.timestamp || row.created_at || new Date().toISOString(),
  };
}

export const inventoryLogService = {
  async fetchLogs(): Promise<{ ok: boolean; data: InventoryLogEntry[] }> {
    try {
      const { data, error } = await supabase
        .from("inventory_logs")
        .select("*")
        .order("timestamp", { ascending: false })
        .limit(MAX_LOCAL_LOGS);

      if (error) {
        return { ok: false, data: readLocalInventoryLogs() };
      }

      return { ok: true, data: (data || []).map(mapDbLogToEntry) };
    } catch {
      return { ok: false, data: readLocalInventoryLogs() };
    }
  },

  async appendLog(entry: InventoryLogEntry): Promise<boolean> {
    try {
      const { error } = await supabase.from("inventory_logs").insert({
        id: entry.id,
        item_id: entry.itemId,
        item_name: entry.itemName,
        facility_id: entry.facilityId,
        room_id: entry.roomId,
        action: entry.action,
        previous_qty: entry.previousQty,
        new_qty: entry.newQty,
        qty_delta: entry.qtyDelta,
        timestamp: entry.timestamp,
      });
      return !error;
    } catch {
      return false;
    }
  },
};
