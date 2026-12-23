import React, { useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, Layers, Plus, QrCode } from "lucide-react";
import {
  Room,
  InventoryItem,
  InventoryLogEntry,
  Facility,
  DEFAULT_FACILITIES,
  getFacility,
} from "../types/inventory";
import { InventoryBarChart } from "./InventoryBarChart";
import {
  isNeedsAttention,
  isOutOfStockOrEmpty,
  normalizeStatus,
} from "../utils/status";

interface Props {
  rooms: Room[];
  items: InventoryItem[];
  roomItemCounts: Record<string, { unique: number; totalQty: number }>;
  onSelectRoom: (roomId: string) => void;
  onAddItem: (roomId?: string) => void;
  onOpenBarcodeScanner?: () => void;
  selectedFacilityId?: string;
  facilities?: Facility[];
  inventoryLogs?: InventoryLogEntry[];
}

function cleanRoomDescription(desc?: string): string {
  if (!desc || desc === "Facility room") return "";
  const map: Record<string, string> = {
    "Contact Center Services Training Lab": "Training lab",
    "KM100 Administration & Operations Office": "Admin and operations office",
    "Computer Systems Servicing NC II Lab": "NC II lab",
    "Bread and Pastry Production Training Facility": "Production kitchen",
  };
  return map[desc] || desc;
}

export const OverviewDashboard: React.FC<Props> = React.memo(
  ({
    rooms,
    items,
    roomItemCounts,
    onSelectRoom,
    onAddItem,
    onOpenBarcodeScanner,
    selectedFacilityId = "ALL",
    facilities = DEFAULT_FACILITIES,
    inventoryLogs = [],
  }) => {
    const [isEmptyRoomsExpanded, setIsEmptyRoomsExpanded] =
      useState<boolean>(false);

    const { activeRooms, emptyRooms } = useMemo(() => {
      const active: Room[] = [];
      const empty: Room[] = [];
      rooms.forEach((r) => {
        const unique = roomItemCounts[r.id]?.unique || 0;
        if (unique > 0) {
          active.push(r);
        } else {
          empty.push(r);
        }
      });
      return { activeRooms: active, emptyRooms: empty };
    }, [rooms, roomItemCounts]);

    const itemsByRoomId = useMemo(() => {
      const grouped = new Map<string, InventoryItem[]>();
      for (const item of items) {
        const roomItems = grouped.get(item.roomId);
        if (roomItems) {
          roomItems.push(item);
        } else {
          grouped.set(item.roomId, [item]);
        }
      }
      return grouped;
    }, [items]);

    return (
      <div className="border-b border-slate-200 bg-slate-50/60 px-3 py-4 dark:border-slate-800 dark:bg-slate-950/60 sm:px-4 sm:py-5 lg:px-6 lg:py-6">
        <div className="w-full space-y-4 sm:space-y-5">
          {/* Header Strip */}
          <div className="flex flex-col gap-3 sm:gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="animate-enter">
              <h2 className="font-heading text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl lg:text-3xl">
                {selectedFacilityId === "ALL"
                  ? "All Facilities"
                  : `${getFacility(selectedFacilityId, facilities).name} Facility`}
              </h2>
            </div>

            <div
              className="animate-enter w-full lg:w-auto flex items-center gap-2"
              style={{ animationDelay: "40ms" }}
            >
              {onOpenBarcodeScanner && (
                <button
                  type="button"
                  onClick={onOpenBarcodeScanner}
                  className="flex-1 sm:flex-none flex cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-sm transition-colors hover:bg-slate-50 hover:border-slate-300 dark:hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 sm:px-4 sm:py-2.5 sm:text-sm"
                >
                  <QrCode
                    size={16}
                    className="text-slate-500 dark:text-slate-400"
                  />{" "}
                  Scan QR Code
                </button>
              )}
              <button
                id="tour-add-item-overview"
                onClick={() => onAddItem()}
                className="flex-1 sm:flex-none flex cursor-pointer items-center justify-center gap-2 rounded-md bg-primary-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:bg-primary-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-500/25 active:scale-[0.98] sm:px-4 sm:py-2.5 sm:text-sm"
              >
                <Plus size={16} /> Add item
              </button>
            </div>
          </div>

          {/* Monthly & Yearly Inventory Bar Graph */}
          <InventoryBarChart
            items={items}
            logs={inventoryLogs}
            facilityLabel={
              selectedFacilityId === "ALL"
                ? "All Facilities"
                : getFacility(selectedFacilityId, facilities).shortName ||
                  getFacility(selectedFacilityId, facilities).name
            }
          />

          {/* Status Strip & Legend */}
          <div className="space-y-4">
            <div>
              <h3 className="font-heading flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Layers
                  size={17}
                  className="text-primary-700 dark:text-primary-400"
                />
                Rooms
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                Select a room to see its items.
              </p>
            </div>

            {rooms.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-8 text-center">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  No rooms yet
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Add a room from the sidebar to start tracking its inventory.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Prominent Active Rooms Grid */}
                {activeRooms.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                    {activeRooms.map((room) => {
                      const counts = roomItemCounts[room.id] || {
                        unique: 0,
                        totalQty: 0,
                      };
                      const roomItems = itemsByRoomId.get(room.id) || [];
                      const needsAttentionCount =
                        roomItems.filter(isNeedsAttention).length;
                      const lowStockCount = roomItems.filter(
                        (i) =>
                          Number(i.quantity) > 0 && Number(i.quantity) <= 5,
                      ).length;
                      const outOfStockCount =
                        roomItems.filter(isOutOfStockOrEmpty).length;
                      const flaggedConditionCount = roomItems.filter((i) => {
                        const s = normalizeStatus(i.status || i.condition);
                        return (
                          (s === "Defective" || s === "Incomplete") &&
                          !isOutOfStockOrEmpty(i)
                        );
                      }).length;
                      const displayDesc = cleanRoomDescription(
                        room.description,
                      );

                      const needsAttention =
                        needsAttentionCount > 0 ||
                        lowStockCount > 0 ||
                        outOfStockCount > 0;

                      return (
                        <div
                          key={room.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => onSelectRoom(room.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onSelectRoom(room.id);
                            }
                          }}
                          className="group flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 text-left shadow-sm transition-colors transition-shadow hover:border-slate-300 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 focus-visible:border-primary-500 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 cursor-pointer"
                        >
                          <div>
                            <div className="mb-3 flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="mb-0.5">
                                  <p className="font-heading truncate text-base font-bold leading-snug text-slate-900 dark:text-white">
                                    {room.name}
                                  </p>
                                </div>
                                {displayDesc ? (
                                  <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                                    {displayDesc}
                                  </p>
                                ) : null}
                              </div>
                            </div>

                            <div className="mb-3 grid grid-cols-2 divide-x divide-slate-200 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800/80 pt-3">
                              <div className="flex flex-col items-center justify-center overflow-hidden px-2 py-1 text-center">
                                <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                                  Items
                                </p>
                                <p
                                  className={`mt-1.5 font-heading font-bold tabular-nums tracking-tight text-slate-900 dark:text-white leading-none ${
                                    counts.unique >= 100000
                                      ? "text-lg sm:text-xl"
                                      : counts.unique >= 10000
                                        ? "text-xl sm:text-2xl"
                                        : "text-2xl sm:text-[1.75rem]"
                                  }`}
                                  title={`${counts.unique.toLocaleString()} items`}
                                >
                                  {counts.unique.toLocaleString()}
                                </p>
                              </div>
                              <div className="flex flex-col items-center justify-center overflow-hidden px-2 py-1 text-center">
                                <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                                  Units
                                </p>
                                <p
                                  className={`mt-1.5 font-heading font-bold tabular-nums tracking-tight text-slate-900 dark:text-white leading-none ${
                                    counts.totalQty >= 1000000
                                      ? "text-lg sm:text-xl"
                                      : counts.totalQty >= 100000
                                        ? "text-xl sm:text-2xl"
                                        : "text-2xl sm:text-[1.75rem]"
                                  }`}
                                  title={`${counts.totalQty.toLocaleString()} units`}
                                >
                                  {counts.totalQty.toLocaleString()}
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs dark:border-slate-800">
                            {needsAttention ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {outOfStockCount > 0 && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-rose-100 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300 whitespace-nowrap">
                                    <AlertTriangle size={12} />
                                    {outOfStockCount.toLocaleString()} out of
                                    stock
                                  </span>
                                )}
                                {flaggedConditionCount > 0 && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-rose-100 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300 whitespace-nowrap">
                                    <AlertTriangle size={12} />
                                    {flaggedConditionCount.toLocaleString()}{" "}
                                    flagged
                                  </span>
                                )}
                                {lowStockCount > 0 && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-caution-100 bg-caution-50 px-2.5 py-1 text-xs font-bold text-caution-700 dark:border-caution-900/50 dark:bg-caution-950/40 dark:text-caution-300 whitespace-nowrap">
                                    <AlertTriangle size={12} />
                                    {lowStockCount.toLocaleString()} low
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="inline-flex items-center rounded-md border border-emerald-100 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-400">
                                Operational
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectRoom(room.id);
                              }}
                              className="cursor-pointer text-xs font-bold text-slate-700 transition-colors hover:text-primary-700 hover:underline focus:outline-none focus-visible:underline dark:text-slate-300 dark:hover:text-primary-400"
                              title={`View ${room.name} items`}
                              aria-label={`View ${room.name} items`}
                            >
                              View
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Collapsible Empty Rooms Accordion */}
                {emptyRooms.length > 0 && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setIsEmptyRoomsExpanded((prev) => !prev)}
                      aria-expanded={isEmptyRoomsExpanded}
                      className="w-full flex items-center justify-between p-3 sm:px-4 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-all cursor-pointer text-left group"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <h4 className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">
                          Empty rooms ({emptyRooms.length})
                        </h4>
                        <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400">
                          &middot; Ready for equipment registration
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 text-xs font-semibold text-slate-500 dark:text-slate-400 group-hover:text-primary-700 dark:group-hover:text-primary-400 transition-colors">
                        <span>
                          {isEmptyRoomsExpanded ? "Hide" : "Show rooms"}
                        </span>
                        <ChevronDown
                          size={15}
                          className={`transition-transform duration-200 ${
                            isEmptyRoomsExpanded ? "rotate-180" : ""
                          }`}
                        />
                      </div>
                    </button>

                    {isEmptyRoomsExpanded && (
                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 animate-slide-down">
                        {emptyRooms.map((room) => (
                          <div
                            key={room.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-3 text-left transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/60"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold leading-snug text-slate-800 dark:text-slate-200 sm:text-sm">
                                {room.name}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                Empty
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => onSelectRoom(room.id)}
                                className="cursor-pointer px-1 py-1 text-xs font-bold text-slate-700 transition-colors hover:text-primary-700 hover:underline focus:outline-none focus-visible:underline dark:text-slate-300 dark:hover:text-primary-400"
                                title={`View ${room.name}`}
                                aria-label={`View ${room.name}`}
                              >
                                View
                              </button>
                              <button
                                type="button"
                                onClick={() => onAddItem(room.id)}
                                className="shadow-sm flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-primary-400 hover:bg-primary-50 hover:text-primary-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-primary-600 dark:hover:bg-primary-950/40 dark:hover:text-primary-300"
                                title={`Add equipment to ${room.name}`}
                                aria-label={`Add equipment to ${room.name}`}
                              >
                                <Plus
                                  size={13}
                                  className="text-primary-600 dark:text-primary-400"
                                />
                                <span>Add item</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  },
);

OverviewDashboard.displayName = "OverviewDashboard";
