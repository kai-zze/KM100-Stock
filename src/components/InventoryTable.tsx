import React, { useMemo, useState, useEffect, useRef } from "react";
import { Minus, Plus } from "lucide-react";
import { ColumnDefinition, InventoryItem, Room } from "../types/inventory";
import { ConditionBadge } from "./ConditionBadge";
import { TableSkeleton } from "./SkeletonLoader";

interface QuantityInputProps {
  value: number;
  itemName: string;
  onCommit: (nextQty: number) => void;
}

const QuantityInput: React.FC<QuantityInputProps> = ({
  value,
  itemName,
  onCommit,
}) => {
  const [draft, setDraft] = useState(String(value));
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(String(value));
    }
  }, [value, isFocused]);

  const commitDraft = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === "") {
      setDraft(String(value));
      return;
    }
    const parsed = Math.max(0, parseInt(trimmed, 10) || 0);
    setDraft(String(parsed));
    if (parsed !== value) {
      onCommit(parsed);
    }
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={isFocused ? draft : String(value)}
      onFocus={(e) => {
        setIsFocused(true);
        setDraft(String(value));
        e.target.select();
      }}
      onChange={(e) => {
        const digitsOnly = e.target.value.replace(/[^0-9]/g, "");
        setDraft(digitsOnly);
        if (digitsOnly !== "") {
          const parsed = Math.max(0, parseInt(digitsOnly, 10) || 0);
          onCommit(parsed);
        }
      }}
      onBlur={() => {
        setIsFocused(false);
        commitDraft(draft);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          (e.target as HTMLInputElement).blur();
        } else if (e.key === "Escape") {
          setDraft(String(value));
          setIsFocused(false);
          (e.target as HTMLInputElement).blur();
        }
      }}
      aria-label={`Manual quantity input for ${itemName}`}
      title="Click to type or edit quantity directly"
      style={{
        width: `${Math.max(3, (isFocused ? draft : String(value)).length + 1)}ch`,
      }}
      className="min-w-[2.75rem] max-w-[6rem] px-1.5 py-0.5 text-center font-bold tabular-nums text-xs sm:text-sm text-slate-900 dark:text-white bg-transparent border-0 focus:outline-none focus:bg-white dark:focus:bg-slate-700 focus:ring-1 focus:ring-primary-500 rounded transition-colors"
    />
  );
};

interface Props {
  /** All items to display continuously. */
  items: InventoryItem[];
  columns: ColumnDefinition[];
  rooms: Room[];
  selectedRoomId: string;
  sortField: string;
  sortDirection: "asc" | "desc";
  onSort: (colId: string) => void;
  onSelectRoom: (roomId: string) => void;
  onQuantityChange: (itemId: string, delta: number) => void;
  onSetQuantity?: (itemId: string, qty: number) => void;
  onEditItem: (item: InventoryItem) => void;
  onDeleteItem: (item: InventoryItem) => void;
  onAddItem: () => void;
  onResetFilters: () => void;
  isFiltered: boolean;
  selectedIds?: string[];
  onToggleSelect?: (itemId: string) => void;
  onToggleSelectAll?: (itemIds: string[], select: boolean) => void;
  isLoading?: boolean;
  scrollContainerRef?: { current: HTMLElement | null };
}

const VIRTUAL_ROW_HEIGHT = 72;
const VIRTUAL_OVERSCAN = 8;

export const InventoryTable: React.FC<Props> = ({
  items,
  columns,
  rooms,
  selectedRoomId,
  sortField,
  sortDirection,
  onSort,
  onSelectRoom,
  onQuantityChange,
  onSetQuantity,
  onEditItem,
  onDeleteItem,
  onAddItem,
  onResetFilters,
  isFiltered,
  selectedIds = [],
  onToggleSelect = () => {},
  onToggleSelectAll = () => {},
  isLoading = false,
  scrollContainerRef,
}) => {
  // Always execute Hooks unconditionally before any early return (Rules of Hooks)
  const itemIds = useMemo(() => items.map((item) => item.id), [items]);
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const roomById = useMemo(
    () => new Map(rooms.map((room) => [room.id, room])),
    [rooms],
  );
  const tableBodyRef = useRef<HTMLTableSectionElement>(null);
  const [visibleRange, setVisibleRange] = useState(() => ({
    start: 0,
    end: Math.min(items.length, 40),
  }));
  const allSelected =
    itemIds.length > 0 && itemIds.every((id) => selectedIdSet.has(id));
  const someSelected =
    !allSelected && itemIds.some((id) => selectedIdSet.has(id));

  useEffect(() => {
    const scrollRoot = scrollContainerRef?.current;
    const tableBody = tableBodyRef.current;
    if (!scrollRoot || !tableBody) {
      setVisibleRange({ start: 0, end: items.length });
      return;
    }

    const updateVisibleRange = () => {
      const rootRect = scrollRoot.getBoundingClientRect();
      const bodyRect = tableBody.getBoundingClientRect();
      const firstVisible = Math.floor(
        (rootRect.top - bodyRect.top) / VIRTUAL_ROW_HEIGHT,
      );
      const lastVisible = Math.ceil(
        (rootRect.bottom - bodyRect.top) / VIRTUAL_ROW_HEIGHT,
      );
      const start = Math.max(
        0,
        Math.min(items.length, firstVisible - VIRTUAL_OVERSCAN),
      );
      const end = Math.max(
        start,
        Math.min(items.length, lastVisible + VIRTUAL_OVERSCAN),
      );

      setVisibleRange((current) =>
        current.start === start && current.end === end
          ? current
          : { start, end },
      );
    };

    let rafId: number | null = null;
    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        updateVisibleRange();
      });
    };

    updateVisibleRange();
    scrollRoot.addEventListener("scroll", scheduleUpdate, {
      passive: true,
    });
    window.addEventListener("resize", scheduleUpdate, { passive: true });
    const resizeObserver = new ResizeObserver(scheduleUpdate);
    resizeObserver.observe(scrollRoot);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      scrollRoot.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      resizeObserver.disconnect();
    };
  }, [items.length, scrollContainerRef]);

  const visibleItems = items.slice(visibleRange.start, visibleRange.end);
  const spacerColumnCount = columns.length + (selectedRoomId === "ALL" ? 3 : 2);

  if (isLoading) {
    return <TableSkeleton rows={8} />;
  }

  const setHeaderCheckbox = (node: HTMLInputElement | null) => {
    if (node) node.indeterminate = someSelected;
  };

  return (
    <div className="w-full bg-white dark:bg-slate-900 rounded-lg sm:rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
      {/* Mobile Horizontal Scroll Indicator Banner */}
      <div className="sm:hidden px-3 py-1.5 bg-primary-50/70 dark:bg-primary-950/30 text-[11px] text-primary-800 dark:text-primary-300 flex items-center justify-between border-b border-primary-100 dark:border-primary-900/40 select-none">
        <span className="font-medium flex items-center gap-1.5">
          <span aria-hidden="true">↔</span> Swipe horizontally to view all
          columns &amp; actions
        </span>
        <span className="font-bold text-primary-700 dark:text-primary-400">
          ({items.length.toLocaleString()} items)
        </span>
      </div>

      <div className="w-full overflow-x-auto [-webkit-overflow-scrolling:touch]">
        <table
          aria-rowcount={items.length + 1}
          className="w-full text-left border-collapse text-sm min-w-[720px] lg:min-w-full"
        >
          <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-800/95 backdrop-blur border-b border-slate-200 dark:border-slate-700 z-10">
            <tr>
              <th
                scope="col"
                className={`py-3.5 pl-3 sm:pl-4 pr-1 w-9 whitespace-nowrap ${
                  selectedRoomId !== "ALL"
                    ? "sticky left-0 sm:static z-20 sm:z-auto bg-slate-50/95 dark:bg-slate-800/95 backdrop-blur"
                    : ""
                }`}
              >
                <input
                  ref={setHeaderCheckbox}
                  type="checkbox"
                  checked={allSelected}
                  onChange={(e) => onToggleSelectAll(itemIds, e.target.checked)}
                  aria-label="Select all items"
                  className="rounded border-slate-300 text-primary-700 focus:ring-primary-600 cursor-pointer"
                />
              </th>

              {selectedRoomId === "ALL" && (
                <th className="py-3 px-2.5 sm:px-3 font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider text-xs whitespace-nowrap">
                  Room Location
                </th>
              )}

              {columns.map((col) => {
                const isStickyName =
                  col.id === "name" && selectedRoomId !== "ALL";

                return (
                  <th
                    key={col.id}
                    scope="col"
                    aria-sort={
                      sortField === col.id
                        ? sortDirection === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                    className={`py-3.5 px-2.5 sm:px-3 font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider text-xs select-none whitespace-nowrap ${
                      isStickyName
                        ? "sticky left-9 sm:static z-20 sm:z-auto bg-slate-50/95 dark:bg-slate-800/95 backdrop-blur shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)]"
                        : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSort(col.id)}
                      className="flex items-center gap-1.5 w-full text-left rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50 hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <span>{col.label}</span>
                      {sortField === col.id && (
                        <span
                          className="text-primary-700 dark:text-primary-400 font-bold text-xs"
                          aria-hidden="true"
                        >
                          {sortDirection === "asc" ? "▲" : "▼"}
                        </span>
                      )}
                    </button>
                  </th>
                );
              })}

              <th
                scope="col"
                className="py-3.5 px-2.5 sm:px-3 font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider text-xs text-right whitespace-nowrap sticky right-0 z-20 bg-slate-50/95 dark:bg-slate-800/95 backdrop-blur border-l border-slate-200/70 dark:border-slate-700/60 shadow-[-6px_0_12px_-8px_rgba(15,23,42,0.15)]"
              >
                Actions
              </th>
            </tr>
          </thead>

          <tbody
            ref={tableBodyRef}
            className="divide-y divide-slate-100 dark:divide-slate-800"
          >
            {visibleRange.start > 0 && (
              <tr aria-hidden="true" className="border-0">
                <td
                  colSpan={spacerColumnCount}
                  className="border-0 p-0"
                  style={{ height: visibleRange.start * VIRTUAL_ROW_HEIGHT }}
                />
              </tr>
            )}
            {visibleItems.map((item, visibleIdx) => {
              const itemIdx = visibleRange.start + visibleIdx;
              const itemRoom = roomById.get(item.roomId);
              const isSelected = selectedIdSet.has(item.id);

              return (
                <tr
                  key={item.id}
                  id={itemIdx === 0 ? "tour-table-row" : undefined}
                  aria-rowindex={itemIdx + 2}
                  style={{ height: VIRTUAL_ROW_HEIGHT }}
                  className={`transition-colors group ${
                    isSelected
                      ? "bg-primary-50/70 dark:bg-primary-950/30"
                      : "hover:bg-primary-50/40 dark:hover:bg-slate-800/50"
                  }`}
                >
                  <td
                    className={`py-2.5 sm:py-3.5 pl-3 sm:pl-4 pr-1 ${
                      selectedRoomId !== "ALL"
                        ? "sticky left-0 sm:static z-10 sm:z-auto bg-white dark:bg-slate-900 group-hover:bg-primary-50/40 dark:group-hover:bg-slate-800/50"
                        : ""
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onToggleSelect(item.id)}
                      aria-label={`Select ${item.name}`}
                      className="rounded border-slate-300 text-primary-700 focus:ring-primary-600 cursor-pointer"
                    />
                  </td>

                  {selectedRoomId === "ALL" && (
                    <td className="py-2.5 sm:py-3.5 px-2.5 sm:px-3 max-w-[9rem]">
                      <button
                        onClick={() => onSelectRoom(item.roomId)}
                        className="inline-flex max-w-full items-center truncate px-2.5 py-1 rounded-lg text-xs sm:text-sm font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-primary-100 dark:hover:bg-primary-950/40 hover:text-primary-800 dark:hover:text-primary-300 cursor-pointer transition-colors"
                        title={itemRoom?.name || "Unassigned"}
                      >
                        {itemRoom?.name || "Unassigned"}
                      </button>
                    </td>
                  )}

                  {columns.map((col) => {
                    const val =
                      item[col.id] !== undefined
                        ? item[col.id]
                        : item.custom_fields?.[col.id];

                    if (col.id === "condition" || col.id === "status") {
                      const condVal =
                        val || item.status || item.condition || "Working";

                      return (
                        <td
                          key={col.id}
                          className="py-2.5 sm:py-3.5 px-2.5 sm:px-3 whitespace-nowrap"
                        >
                          <ConditionBadge condition={condVal} />
                        </td>
                      );
                    }

                    if (col.id === "quantity") {
                      const numVal = Number(val) || 0;
                      return (
                        <td
                          key={col.id}
                          className="py-2.5 sm:py-3.5 px-2.5 sm:px-3 whitespace-nowrap"
                        >
                          <div
                            id={
                              itemIdx === 0
                                ? "tour-quantity-stepper"
                                : undefined
                            }
                            className="inline-flex items-center gap-1 sm:gap-1.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-0.5 sm:p-1"
                          >
                            <button
                              type="button"
                              onClick={() => onQuantityChange(item.id, -1)}
                              aria-label={`Decrease quantity for ${item.name}`}
                              className="w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-lg bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400 transition-colors disabled:opacity-40 font-bold select-none text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed"
                              disabled={numVal <= 0}
                              title="Decrease quantity by 1"
                            >
                              <Minus
                                size={14}
                                strokeWidth={2.5}
                                aria-hidden="true"
                              />
                            </button>

                            <QuantityInput
                              value={numVal}
                              itemName={item.name}
                              onCommit={(parsed) => {
                                if (onSetQuantity) {
                                  onSetQuantity(item.id, parsed);
                                } else {
                                  onQuantityChange(item.id, parsed - numVal);
                                }
                              }}
                            />

                            <button
                              type="button"
                              onClick={() => onQuantityChange(item.id, 1)}
                              aria-label={`Increase quantity for ${item.name}`}
                              className="w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-lg bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors font-bold select-none text-xs sm:text-sm cursor-pointer"
                              title="Increase quantity by 1"
                            >
                              <Plus
                                size={14}
                                strokeWidth={2.5}
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        </td>
                      );
                    }

                    return (
                      <td
                        key={col.id}
                        className={`py-2.5 sm:py-3.5 px-2.5 sm:px-3 ${
                          col.id === "name" && selectedRoomId !== "ALL"
                            ? "sticky left-9 sm:static z-10 sm:z-auto bg-white dark:bg-slate-900 group-hover:bg-primary-50/40 dark:group-hover:bg-slate-800/50 max-w-[140px] sm:max-w-none shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)]"
                            : ""
                        }`}
                      >
                        {col.id === "name" ? (
                          <div>
                            <button
                              type="button"
                              onClick={() => onEditItem(item)}
                              className="font-semibold text-slate-900 dark:text-slate-100 text-xs sm:text-sm text-left hover:text-primary-700 dark:hover:text-primary-400 hover:underline transition-colors cursor-pointer truncate block max-w-[9rem] min-[1366px]:max-w-[16rem] min-[1536px]:max-w-[20rem]"
                              title={val || "—"}
                            >
                              {val || "—"}
                            </button>
                            {(item.barcode || item.batchCode) && (
                              <span className="mt-0.5 inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 dark:text-slate-300">
                                {item.isBatch ? "Batch:" : "ID:"}{" "}
                                {item.barcode || item.batchCode}
                              </span>
                            )}
                          </div>
                        ) : col.id === "category" ? (
                          <span
                            className={`inline-flex max-w-[10rem] min-[1536px]:max-w-[14rem] items-center whitespace-normal leading-snug px-2.5 py-1 rounded-md text-xs sm:text-sm font-semibold ${
                              val === "Deployed" || val === "Deploy"
                                ? "bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                            }`}
                            title={val ? String(val) : undefined}
                          >
                            {val || "—"}
                          </span>
                        ) : (
                          <span
                            className="block max-w-[8rem] truncate text-slate-600 dark:text-slate-300 text-xs sm:text-sm font-medium"
                            title={
                              val !== undefined && val !== null && val !== ""
                                ? Array.isArray(val)
                                  ? val.join(", ")
                                  : String(val)
                                : undefined
                            }
                          >
                            {val !== undefined && val !== null && val !== ""
                              ? Array.isArray(val)
                                ? val.join(", ")
                                : String(val)
                              : "—"}
                          </span>
                        )}
                      </td>
                    );
                  })}

                  <td
                    className={`py-2.5 sm:py-3.5 px-2.5 sm:px-3 text-right whitespace-nowrap sticky right-0 z-10 border-l border-slate-200/70 dark:border-slate-700/60 shadow-[-6px_0_12px_-8px_rgba(15,23,42,0.12)] ${
                      isSelected
                        ? "bg-primary-50 dark:bg-primary-950/40"
                        : "bg-white dark:bg-slate-900 group-hover:bg-primary-50 dark:group-hover:bg-slate-800"
                    }`}
                  >
                    <div
                      id={itemIdx === 0 ? "tour-row-actions" : undefined}
                      className="flex items-center justify-end gap-1 sm:gap-1.5 text-xs sm:text-sm font-semibold"
                    >
                      <button
                        type="button"
                        onClick={() => onEditItem(item)}
                        aria-label={`Edit ${item.name}`}
                        className="px-2 py-1 text-slate-600 dark:text-slate-300 hover:text-primary-700 dark:hover:text-primary-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors cursor-pointer"
                        title="Edit Item"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item)}
                        aria-label={`Delete ${item.name}`}
                        className="px-2 py-1 text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded transition-colors cursor-pointer"
                        title="Delete Item"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {visibleRange.end < items.length && (
              <tr aria-hidden="true" className="border-0">
                <td
                  colSpan={spacerColumnCount}
                  className="border-0 p-0"
                  style={{
                    height:
                      (items.length - visibleRange.end) * VIRTUAL_ROW_HEIGHT,
                  }}
                />
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {items.length === 0 && (
        <div className="py-16 px-4 text-center">
          <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200 mb-1">
            No Inventory Items Found
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mb-4">
            {isFiltered
              ? "No items match your active search and filter parameters. Try clearing your filters."
              : "This room has no items registered yet. Click below to add your first training inventory item."}
          </p>
          {isFiltered ? (
            <button
              onClick={onResetFilters}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
            >
              Clear Search &amp; Filters
            </button>
          ) : (
            <button
              onClick={onAddItem}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-primary-700 hover:bg-primary-800 text-white shadow-sm transition-all active:scale-[0.98]"
            >
              Add New Item
            </button>
          )}
        </div>
      )}
    </div>
  );
};
