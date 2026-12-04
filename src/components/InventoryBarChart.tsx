import React, { useMemo, useState } from "react";
import { BarChart3 } from "lucide-react";
import { InventoryItem, InventoryLogEntry } from "../types/inventory";
import {
  ChartGranularity,
  buildInventoryChartData,
  getAvailableYears,
} from "../utils/inventoryAnalytics";

interface Props {
  items: InventoryItem[];
  logs: InventoryLogEntry[];
  facilityLabel: string;
}

type ChartMetric = "totalQty" | "itemCount";

export const InventoryBarChart: React.FC<Props> = React.memo(
  ({ items, logs, facilityLabel }) => {
    const [granularity, setGranularity] = useState<ChartGranularity>("monthly");
    const [metric, setMetric] = useState<ChartMetric>("totalQty");
    const availableYears = useMemo(
      () => getAvailableYears(items, logs),
      [items, logs],
    );
    const [selectedYear, setSelectedYear] = useState<number>(
      () => availableYears[0] || new Date().getFullYear(),
    );
    const [activeKey, setActiveKey] = useState<string | null>(null);

    const effectiveYear = availableYears.includes(selectedYear)
      ? selectedYear
      : availableYears[0] || new Date().getFullYear();

    const data = useMemo(
      () => buildInventoryChartData(items, logs, granularity, effectiveYear),
      [items, logs, granularity, effectiveYear],
    );

    const maxValue = useMemo(() => {
      const vals = data.map((d) =>
        metric === "totalQty" ? d.totalQty : d.itemCount,
      );
      return Math.max(1, ...vals);
    }, [data, metric]);

    const currentPoint = useMemo(() => {
      if (activeKey) {
        const found = data.find((d) => d.key === activeKey);
        if (found) return found;
      }
      const pastPoints = data.filter((d) => d.isCurrentOrPast);
      return pastPoints[pastPoints.length - 1] || data[0];
    }, [data, activeKey]);

    const currentTotalUnits = useMemo(
      () => items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0),
      [items],
    );

    return (
      <section
        aria-label="Inventory Analytics Bar Graph"
        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5"
      >
        {/* Header & Controls */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 dark:border-slate-800 pb-3.5">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3
                size={17}
                className="text-primary-700 dark:text-primary-400 shrink-0"
              />
              <h3 className="font-heading text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white">
                Inventory Stock Trends
              </h3>
              <span className="rounded-md border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                {facilityLabel}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Current stock:{" "}
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {currentTotalUnits.toLocaleString()}
              </span>{" "}
              units across{" "}
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {items.length.toLocaleString()}
              </span>{" "}
              catalog items
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Metric Toggle */}
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => setMetric("totalQty")}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  metric === "totalQty"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                Total Units
              </button>
              <button
                type="button"
                onClick={() => setMetric("itemCount")}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  metric === "itemCount"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                Unique Items
              </button>
            </div>

            {/* Monthly / Yearly Toggle */}
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setGranularity("monthly");
                  setActiveKey(null);
                }}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  granularity === "monthly"
                    ? "bg-primary-700 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => {
                  setGranularity("yearly");
                  setActiveKey(null);
                }}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  granularity === "yearly"
                    ? "bg-primary-700 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Yearly
              </button>
            </div>

            {/* Year Filter (Monthly mode) */}
            {granularity === "monthly" && (
              <select
                aria-label="Select chart year"
                value={effectiveYear}
                onChange={(e) => {
                  setSelectedYear(Number(e.target.value));
                  setActiveKey(null);
                }}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-200 focus:border-primary-500 focus:outline-none cursor-pointer"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Selected / Hovered Period Readout */}
        {currentPoint && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                Period:{" "}
                <strong className="text-slate-900 dark:text-white">
                  {currentPoint.label}
                  {granularity === "monthly" ? ` ${effectiveYear}` : ""}
                </strong>
              </span>
              <span>
                Stock Level:{" "}
                <strong className="text-primary-700 dark:text-primary-400">
                  {currentPoint.totalQty.toLocaleString()} units
                </strong>
              </span>
              <span>
                Catalog Items:{" "}
                <strong className="text-slate-900 dark:text-white">
                  {currentPoint.itemCount.toLocaleString()}
                </strong>
              </span>
              {currentPoint.addedQty > 0 && (
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  +{currentPoint.addedQty.toLocaleString()} units added
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Hover or tap any bar for details
            </span>
          </div>
        )}

        {/* Responsive Bar Graph */}
        <div className="mt-4 overflow-x-auto pb-1">
          <div
            className={`relative flex items-end gap-2 sm:gap-3 h-48 pt-6 px-1 border-b border-slate-200 dark:border-slate-800 ${
              granularity === "monthly" ? "min-w-[520px]" : "min-w-[260px]"
            }`}
          >
            {/* Horizontal Reference Gridlines */}
            <div className="pointer-events-none absolute inset-x-0 top-6 bottom-0 flex flex-col justify-between">
              {[100, 75, 50, 25].map((pct) => (
                <div
                  key={pct}
                  className="w-full border-t border-dashed border-slate-200/80 dark:border-slate-800/80 relative"
                >
                  <span className="absolute -top-2.5 left-0 text-[10px] tabular-nums text-slate-500 dark:text-slate-400 bg-white/80 dark:bg-slate-900/80 pr-1">
                    {Math.round((maxValue * pct) / 100).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>

            {/* Bars */}
            {data.map((point) => {
              const value =
                metric === "totalQty" ? point.totalQty : point.itemCount;
              const heightPct = point.isCurrentOrPast
                ? Math.max(
                    value > 0 ? 4 : 0,
                    Math.round((value / maxValue) * 100),
                  )
                : 0;
              const isSelected = currentPoint?.key === point.key;

              return (
                <button
                  key={point.key}
                  type="button"
                  onMouseEnter={() => setActiveKey(point.key)}
                  onFocus={() => setActiveKey(point.key)}
                  onClick={() => setActiveKey(point.key)}
                  className="group relative z-10 flex flex-1 flex-col items-center justify-end h-full focus:outline-none cursor-pointer"
                  aria-label={`${point.label}: ${value.toLocaleString()} ${
                    metric === "totalQty" ? "units" : "items"
                  }`}
                >
                  {/* Value label above bar */}
                  {point.isCurrentOrPast && (
                    <span
                      className={`mb-1 text-[10px] font-semibold tabular-nums transition-opacity ${
                        isSelected
                          ? "text-primary-700 dark:text-primary-400 opacity-100"
                          : "text-slate-500 dark:text-slate-400 opacity-0 group-hover:opacity-100"
                      }`}
                    >
                      {value.toLocaleString()}
                    </span>
                  )}

                  {/* Bar Column */}
                  <div className="w-full max-w-[44px] flex items-end justify-center h-[calc(100%-22px)]">
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t-md transition-all duration-300 ${
                        !point.isCurrentOrPast
                          ? "bg-slate-100 dark:bg-slate-800/40 h-1"
                          : isSelected
                            ? "bg-primary-700 dark:bg-primary-500"
                            : "bg-primary-600/80 dark:bg-primary-600/75 group-hover:bg-primary-700 dark:group-hover:bg-primary-500"
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {/* X-Axis Labels */}
          <div
            className={`flex items-center gap-2 sm:gap-3 px-1 pt-2 ${
              granularity === "monthly" ? "min-w-[520px]" : "min-w-[260px]"
            }`}
          >
            {data.map((point) => {
              const isSelected = currentPoint?.key === point.key;
              return (
                <div
                  key={point.key}
                  className={`flex-1 text-center text-[11px] tabular-nums ${
                    isSelected
                      ? "font-bold text-primary-700 dark:text-primary-400"
                      : point.isCurrentOrPast
                        ? "font-medium text-slate-600 dark:text-slate-400"
                        : "font-normal text-slate-500 dark:text-slate-600"
                  }`}
                >
                  {point.label}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  },
);

InventoryBarChart.displayName = "InventoryBarChart";
