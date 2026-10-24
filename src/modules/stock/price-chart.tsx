"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  priceAxis,
  priceStats,
  stepDecimals,
  xTickIndices,
  type PricePoint,
} from "@/lib/chart-logic";
import { formatPrice, formatShortDate } from "@/lib/format";

/**
 * Price-history line chart (iteration #37): a hand-rolled SVG — the project
 * carries no chart library, and this needs exactly one line + hover. The
 * width follows the container (ResizeObserver, 640px fallback for SSR and
 * test DOMs); colors ride on Tailwind's currentColor tokens (text-primary,
 * text-muted-foreground) so the chart follows the theme for free. The exact
 * numbers stay available in the table right below — the chart is the shape.
 */
export function PriceChart({
  points,
  currency,
  locale,
}: {
  points: PricePoint[];
  currency: string;
  locale: string;
}) {
  const t = useTranslations("product");
  const gradientId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  // Measure the container; before the first measurement (SSR, test DOMs
  // without ResizeObserver) the fallback width keeps the layout stable.
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const element = containerRef.current;
    if (element === null) return;
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width ?? 0;
      setWidth(next > 0 ? next : 640);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Oldest → newest, like any price chart.
  const series = useMemo(() => [...points].sort((a, b) => a.date.localeCompare(b.date)), [points]);
  const stats = useMemo(() => priceStats(series), [series]);

  const w = width > 0 ? width : 640;
  const h = Math.round(Math.min(260, Math.max(180, w * 0.42)));
  const axis = useMemo(() => priceAxis(stats.min, stats.max), [stats]);
  const decimals = stepDecimals(axis.step);
  const tickLabel = (value: number) =>
    new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);

  // Left padding sized to the widest tick label (tabular digits ≈ 0.6em at
  // 11px) — the axis never clips long prices like «1 234,50».
  const leftPad = Math.max(40, 8 + Math.max(...axis.ticks.map((tick) => tickLabel(tick).length)) * 7);
  const topPad = 12;
  const rightPad = 16;
  const bottomPad = 24;
  const plotW = Math.max(10, w - leftPad - rightPad);
  const plotH = Math.max(10, h - topPad - bottomPad);

  const times = series.map((point) => Date.parse(`${point.date}T00:00:00`));
  const tMin = times.length > 0 ? Math.min(...times) : 0;
  const tMax = times.length > 0 ? Math.max(...times) : 0;
  const xOf = (index: number): number => {
    const time = times[index];
    if (time === undefined) return leftPad;
    return tMax === tMin ? leftPad + plotW / 2 : leftPad + ((time - tMin) / (tMax - tMin)) * plotW;
  };
  const yOf = (price: number) =>
    axis.hi === axis.lo ? topPad + plotH / 2 : topPad + plotH - ((price - axis.lo) / (axis.hi - axis.lo)) * plotH;

  // The caller renders the chart only with ≥ 2 points; the guard keeps the
  // indexed access below honest for the type checker too.
  const first = series[0];
  const last = series[series.length - 1];
  if (first === undefined || last === undefined) return null;

  const linePath = series.map((point, index) => `${index === 0 ? "M" : "L"}${xOf(index)},${yOf(point.price)}`).join(" ");
  const areaPath = `${linePath}L${xOf(series.length - 1)},${topPad + plotH}L${xOf(0)},${topPad + plotH}Z`;

  const xTicks = xTickIndices(series.length, Math.max(3, Math.floor(w / 110)));
  const fullDate = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" });
  const hoverPoint = hover !== null ? (series[hover] ?? null) : null;

  return (
    <figure className="space-y-2">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-sm font-semibold">{t("priceChart")}</span>
        <span className="text-xs text-muted-foreground">
          {t("chartPeriod", { from: formatShortDate(first.date, locale), to: formatShortDate(last.date, locale) })}
        </span>
      </figcaption>
      <div ref={containerRef} className="relative">
        <svg
          role="img"
          aria-label={`${t("priceChart")}: ${t("chartMin")} ${formatPrice(stats.min, currency, locale)}, ${t("chartMax")} ${formatPrice(stats.max, currency, locale)}, ${t("chartAvg")} ${formatPrice(stats.avg, currency, locale)}`}
          viewBox={`0 0 ${w} ${h}`}
          width="100%"
          height={h}
          className="block overflow-visible text-primary"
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
          <g className="fill-muted-foreground text-[11px] tabular-nums" textAnchor="end">
            {axis.ticks.map((tick) => (
              <text key={tick} x={leftPad - 8} y={yOf(tick) + 4}>
                {tickLabel(tick)}
              </text>
            ))}
          </g>
          {/* X labels */}
          <g className="fill-muted-foreground text-[11px]" textAnchor="middle">
            {xTicks.map((index) => {
              const point = series[index];
              return point === undefined ? null : (
                <text key={index} x={Math.min(Math.max(xOf(index), leftPad), w - rightPad)} y={h - 6}>
                  {formatShortDate(point.date, locale)}
                </text>
              );
            })}
          </g>
          {/* Area + line */}
          <path d={areaPath} fill={`url(#${gradientId})`} />
          <path d={linePath} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          {/* Points */}
          {series.map((point, index) => (
            <circle
              key={`${point.date}-${index}`}
              cx={xOf(index)}
              cy={yOf(point.price)}
              r={hover === index ? 5 : 3.5}
              fill="currentColor"
              className="cursor-pointer transition-[r]"
              opacity={hover === null || hover === index ? 1 : 0.55}
              onMouseEnter={() => setHover(index)}
              onMouseLeave={() => setHover((current) => (current === index ? null : current))}
            />
          ))}
        </svg>
        {hoverPoint !== null && hover !== null && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+12px)] whitespace-nowrap rounded-lg border bg-popover px-2.5 py-1.5 text-xs shadow-md"
            style={{
              left: Math.min(Math.max(xOf(hover), 80), Math.max(w - 80, 80)),
              top: yOf(hoverPoint.price),
            }}
          >
            <p className="font-semibold tabular-nums">{formatPrice(hoverPoint.price, currency, locale)}</p>
            <p className="text-muted-foreground">{fullDate.format(new Date(`${hoverPoint.date}T00:00:00`))}</p>
            {hoverPoint.store !== null && hoverPoint.store !== undefined && hoverPoint.store.length > 0 && (
              <p className="text-muted-foreground">{hoverPoint.store}</p>
            )}
          </div>
        )}
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-muted/50 px-2 py-1.5">
          <dt className="text-[11px] text-muted-foreground">{t("chartMin")}</dt>
          <dd className="text-sm font-semibold tabular-nums">{formatPrice(stats.min, currency, locale)}</dd>
        </div>
        <div className="rounded-lg bg-muted/50 px-2 py-1.5">
          <dt className="text-[11px] text-muted-foreground">{t("chartMax")}</dt>
          <dd className="text-sm font-semibold tabular-nums">{formatPrice(stats.max, currency, locale)}</dd>
        </div>
        <div className="rounded-lg bg-muted/50 px-2 py-1.5">
          <dt className="text-[11px] text-muted-foreground">{t("chartAvg")}</dt>
          <dd className="text-sm font-semibold tabular-nums">{formatPrice(stats.avg, currency, locale)}</dd>
        </div>
      </dl>
    </figure>
  );
}
