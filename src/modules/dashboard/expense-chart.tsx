"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { priceAxis, stepDecimals, xTickIndices } from "@/lib/chart-logic";
import type { WeeklyExpense } from "./dashboard-logic";

/**
 * Weekly expenses line chart (iteration #38): the same hand-rolled SVG
 * approach as the product price chart (iteration #37), scaled down to a
 * wide dashboard widget — line + gradient area, hover tooltip with the
 * week's total and its date range, compact Y ticks (plain numbers: the
 * tooltip carries the full formatted price with the currency). Weeks are
 * EQUAL buckets, so X is spaced by index, not by date. Width follows the
 * card (ResizeObserver, 320px SSR/test fallback); the height is fixed so
 * the widget ruler grows by the chart's height, never by the data.
 */
export function ExpenseChart({
  expenses,
  price,
  locale,
  ariaLabel,
  height = 88,
}: {
  expenses: WeeklyExpense[];
  /** Dashboard's price formatter (currency + decimals). */
  price: (value: number) => string;
  locale: string;
  ariaLabel: string;
  height?: number;
}) {
  const t = useTranslations("dashboard");
  const gradientId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  // Measure the card; before the first measurement (SSR, test DOMs without
  // ResizeObserver) the fallback width keeps the layout stable.
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const element = containerRef.current;
    if (element === null) return;
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width ?? 0;
      setWidth(next > 0 ? next : 320);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const w = width > 0 ? width : 320;
  const h = height;
  const topPad = 10;
  const rightPad = 8;
  const bottomPad = 18;

  const min = useMemo(() => Math.min(...expenses.map((week) => week.total)), [expenses]);
  const max = useMemo(() => Math.max(...expenses.map((week) => week.total)), [expenses]);
  const axis = useMemo(() => priceAxis(min, max), [min, max]);
  const decimals = stepDecimals(axis.step);
  const tickLabel = (value: number) =>
    new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);

  // Left padding sized to the widest tick label (tabular digits ≈ 0.6em at
  // 10px) — same trick as the price chart, tighter for the widget.
  const leftPad = Math.max(26, 6 + Math.max(...axis.ticks.map((tick) => tickLabel(tick).length)) * 6);
  const plotW = Math.max(10, w - leftPad - rightPad);
  const plotH = Math.max(10, h - topPad - bottomPad);

  // Weeks are fixed buckets — equal horizontal steps, no time scaling.
  const xOf = (index: number): number =>
    expenses.length <= 1 ? leftPad + plotW / 2 : leftPad + (index / (expenses.length - 1)) * plotW;
  const yOf = (value: number) =>
    axis.hi === axis.lo ? topPad + plotH / 2 : topPad + plotH - ((value - axis.lo) / (axis.hi - axis.lo)) * plotH;

  if (expenses.length === 0) return null;

  const dayMonth = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit" });
  const labelOf = (weekStart: string): string => dayMonth.format(new Date(`${weekStart}T00:00:00`));
  const weekEnd = (weekStart: string): string => {
    const date = new Date(`${weekStart}T00:00:00`);
    date.setDate(date.getDate() + 6);
    return dayMonth.format(date);
  };

  const linePath = expenses.map((week, index) => `${index === 0 ? "M" : "L"}${xOf(index)},${yOf(week.total)}`).join(" ");
  const areaPath = `${linePath}L${xOf(expenses.length - 1)},${topPad + plotH}L${xOf(0)},${topPad + plotH}Z`;
  const xTicks = xTickIndices(expenses.length, Math.max(2, Math.floor(w / 64)));
  const hoverWeek = hover !== null ? (expenses[hover] ?? null) : null;

  return (
    <div ref={containerRef} className="relative min-w-0 flex-1 text-primary">
      <svg
        role="img"
        aria-label={ariaLabel}
        viewBox={`0 0 ${w} ${h}`}
        width="100%"
        height={h}
        className="block overflow-visible"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity={0.2} />
            <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
          </linearGradient>
        </defs>
        {/* Gridlines + Y labels */}
        <g className="text-muted-foreground/50" stroke="currentColor" strokeWidth={1}>
          {axis.ticks.map((tick) => (
            <line key={tick} x1={leftPad} x2={w - rightPad} y1={yOf(tick)} y2={yOf(tick)} strokeDasharray="3 4" />
          ))}
        </g>
        <g className="fill-muted-foreground text-[10px] tabular-nums" textAnchor="end">
          {axis.ticks.map((tick) => (
            <text key={tick} x={leftPad - 5} y={yOf(tick) + 3}>
              {tickLabel(tick)}
            </text>
          ))}
        </g>
        {/* X labels — week starts, thinned to fit the width */}
        <g className="fill-muted-foreground text-[10px]" textAnchor="middle">
          {xTicks.map((index) => {
            const week = expenses[index];
            return week === undefined ? null : (
              <text key={index} x={Math.min(Math.max(xOf(index), leftPad), w - rightPad)} y={h - 5}>
                {labelOf(week.weekStart)}
              </text>
            );
          })}
        </g>
        {/* Area + line */}
        <path d={areaPath} fill={`url(#${gradientId})`} />
        <path d={linePath} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        {/* Points */}
        {expenses.map((week, index) => (
          <circle
            key={week.weekStart}
            cx={xOf(index)}
            cy={yOf(week.total)}
            r={hover === index ? 4.5 : 3}
            fill="currentColor"
            className="cursor-pointer transition-[r]"
            opacity={hover === null || hover === index ? 1 : 0.55}
            onMouseEnter={() => setHover(index)}
            onMouseLeave={() => setHover((current) => (current === index ? null : current))}
          />
        ))}
      </svg>
      {hoverWeek !== null && hover !== null && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+10px)] whitespace-nowrap rounded-lg border bg-popover px-2.5 py-1.5 text-xs shadow-md"
          style={{
            left: Math.min(Math.max(xOf(hover), 70), Math.max(w - 70, 70)),
            top: yOf(hoverWeek.total),
          }}
        >
          <p className="font-semibold tabular-nums">{price(hoverWeek.total)}</p>
          <p className="text-muted-foreground">
            {t("expensesWeekRange", { from: labelOf(hoverWeek.weekStart), to: weekEnd(hoverWeek.weekStart) })}
          </p>
        </div>
      )}
    </div>
  );
}
