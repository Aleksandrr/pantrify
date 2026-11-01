"use client";

import { Printer, QrCode } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { renderSVG } from "uqr";
import { useAppUrl } from "@/components/app-url";
import { useScannableQrSvgs } from "@/components/qr/use-scannable-qr";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  QR_COLUMN_OPTIONS,
  QR_COPIES_OPTIONS,
  QR_ECC_OPTIONS,
  QR_SIZE_OPTIONS,
  useQrPrintSettings,
  type QrPrintSettings,
} from "@/components/qr/use-qr-print-settings";

/** One printable label: the record's QR + human-readable title. */
export interface QrBatchLabel {
  /** Stable React key + validation identity of the record. */
  key: string | number;
  title: string;
  /** Section caption under the title («Склад», «Рецепты», …). */
  subtitle: string;
  /** QR content — built with useBuildQrPayload at the call site. */
  payload: string;
}

/**
 * Batch QR labels for the selected rows (iteration #48 — assets; #50 — every
 * list with checkboxes: stock, recipes, chores, tasks, batteries, equipment):
 * the same label as the record detail's one, tiled into a printable grid —
 * select rows in the table, press «QR-коды», print the whole sheet at once.
 *
 * Iteration #51 — print settings: the sheet layout is tunable right in the
 * dialog (code size, columns, copies of each label, ECC, captions, cut
 * lines), persisted per device (use-qr-print-settings). The preview mirrors
 * the sheet 1:1 — what you see is what prints. The SVG size on paper is a
 * CSS custom property (--qr-mm, globals.css) read by the print block and
 * capped by the grid cell (min()), so 4–5 columns can never overflow A4.
 *
 * Iteration #60 — every label's mask is self-checked against the scanner's
 * own decoder (use-scannable-qr): the SVG swaps in a couple of frames after
 * opening when uqr's auto-mask picks one our ZXing fallback cannot read.
 *
 * Printing: the dialog grid is screen-only. window.print() snapshots a
 * dedicated sheet portalled straight to <body> (.print-sheet-batch): Radix
 * portals sit inside a fixed, overflow-clipped dialog shell, which would
 * clip everything after the first printed page; the body-level sheet flows
 * and fragments across pages (globals.css, @media print).
 */

/** Grid classes per column count — full literals so Tailwind emits them. */
const GRID_COLUMNS: Record<QrPrintSettings["columns"], string> = {
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-4",
  5: "grid-cols-5",
};

/** Preview cap for the QR wrapper per paper size (45 → the historic 160px). */
const PREVIEW_QR_WIDTH: Record<QrPrintSettings["size"], string> = {
  25: "max-w-[90px]",
  35: "max-w-[125px]",
  45: "max-w-[160px]",
  60: "max-w-[210px]",
};

export function QrBatchDialog({
  items,
  onClose,
}: {
  items: QrBatchLabel[];
  onClose: () => void;
}) {
  const t = useTranslations("qr");
  const tCommon = useTranslations("common");
  const appUrl = useAppUrl();
  const settings = useQrPrintSettings();
  const [printing, setPrinting] = useState(false);

  // Один SVG на уникальную метку (итерация #60: с верифицированной маской) —
  // копии переиспользуют ту же строку, растёт только число DOM-узлов.
  const payloads = useMemo(() => items.map((item) => item.payload), [items]);
  const svgByPayload = useScannableQrSvgs(payloads, { ecc: settings.ecc, border: 2 });
  const labels = useMemo(
    () =>
      items.map((item) => ({
        ...item,
        svg: svgByPayload.get(item.payload) ?? renderSVG(item.payload, { border: 2, ecc: settings.ecc }),
      })),
    [items, svgByPayload, settings.ecc],
  );

  const sheetLabels = useMemo(
    () =>
      settings.copies === 1
        ? labels
        : labels.flatMap((label, index) =>
            Array.from({ length: settings.copies }, (_, copy) => ({
              ...label,
              key: `${index}-${copy}`,
            })),
          ),
    [labels, settings.copies],
  );

  // The print sheet exists only for the duration of window.print(): mounted
  // on a body-level portal two frames before the (usually blocking) call so
  // the browser snapshots the committed sheet. `afterprint` (Chrome/Firefox/
  // Safari) unmounts it; the timer is the fallback for engines where the
  // call is async and the event never fires — without it a second print
  // click would not re-trigger the effect (same state value).
  useEffect(() => {
    if (!printing) return;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      setPrinting(false);
    };
    const afterPrint = () => finish();
    window.addEventListener("afterprint", afterPrint);
    let timer: number | undefined;
    const raf = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        window.print();
        timer = window.setTimeout(finish, 1000);
      });
    });
    return () => {
      done = true;
      window.removeEventListener("afterprint", afterPrint);
      window.cancelAnimationFrame(raf);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [printing]);

  const figureClassName = `flex flex-col items-center gap-2 rounded-xl border bg-card p-3 text-center${
    settings.cutLines ? " border-dashed" : ""
  }`;

  const renderGrid = (className: string, data: typeof sheetLabels) => (
    <div role="list" aria-label={t("batchTitle", { count: items.length })} className={className}>
      {data.map((label) => (
        <figure key={label.key} role="listitem" className={figureClassName}>
          <div
            className={`w-full ${PREVIEW_QR_WIDTH[settings.size]}`}
            role="img"
            aria-label={`${label.title} · ${label.subtitle}`}
            dangerouslySetInnerHTML={{ __html: label.svg }}
          />
          {settings.showNames && (
            <figcaption className="w-full min-w-0">
              <p className="truncate text-sm font-medium" title={label.title}>
                {label.title}
              </p>
              <p className="truncate text-xs text-muted-foreground">{label.subtitle}</p>
            </figcaption>
          )}
        </figure>
      ))}
    </div>
  );

  const totalLabels = items.length * settings.copies;

  return (
    <>
      <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("batchTitle", { count: items.length })}</DialogTitle>
          </DialogHeader>
          <section className="rounded-lg border bg-muted/30 p-3" aria-label={t("settingsTitle")}>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("settingsTitle")}
            </p>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                <span>{t("sizeLabel")}</span>
                <Select
                  value={String(settings.size)}
                  onValueChange={(value) => settings.update({ size: Number(value) as QrPrintSettings["size"] })}
                >
                  <SelectTrigger size="sm" className="w-full" aria-label={t("sizeLabel")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {QR_SIZE_OPTIONS.map((option) => (
                      <SelectItem key={option} value={String(option)}>
                        {t("mm", { size: option })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                <span>{t("columnsLabel")}</span>
                <Select
                  value={String(settings.columns)}
                  onValueChange={(value) =>
                    settings.update({ columns: Number(value) as QrPrintSettings["columns"] })
                  }
                >
                  <SelectTrigger size="sm" className="w-full" aria-label={t("columnsLabel")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {QR_COLUMN_OPTIONS.map((option) => (
                      <SelectItem key={option} value={String(option)}>
                        {String(option)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                <span>{t("copiesLabel")}</span>
                <Select
                  value={String(settings.copies)}
                  onValueChange={(value) => settings.update({ copies: Number(value) as QrPrintSettings["copies"] })}
                >
                  <SelectTrigger size="sm" className="w-full" aria-label={t("copiesLabel")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {QR_COPIES_OPTIONS.map((option) => (
                      <SelectItem key={option} value={String(option)}>
                        {String(option)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                <span title={t("eccHint")}>{t("eccLabel")}</span>
                <Select value={settings.ecc} onValueChange={(value) => settings.update({ ecc: value as QrPrintSettings["ecc"] })}>
                  <SelectTrigger size="sm" className="w-full" aria-label={t("eccLabel")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {QR_ECC_OPTIONS.map((option) => (
                      <SelectItem key={option} value={option}>
                        {t(`ecc${option}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  id="qr-print-names"
                  checked={settings.showNames}
                  onCheckedChange={(checked) => settings.update({ showNames: checked })}
                />
                <span className="text-sm">{t("showNamesLabel")}</span>
              </label>
              <label className="flex items-center gap-2">
                <Switch
                  id="qr-print-cut"
                  checked={settings.cutLines}
                  onCheckedChange={(checked) => settings.update({ cutLines: checked })}
                />
                <span className="text-sm">{t("cutLinesLabel")}</span>
              </label>
              <p className="ml-auto text-xs text-muted-foreground" aria-live="polite">
                {t("totalLabels", { count: totalLabels })}
                {settings.copies > 1 && ` · ${t("totalBreakdown", { count: items.length, copies: settings.copies })}`}
              </p>
            </div>
          </section>
          {renderGrid(`grid gap-3 overflow-y-auto max-h-[60vh] ${GRID_COLUMNS[settings.columns]}`, sheetLabels)}
          <p className="text-center text-xs text-muted-foreground">
            {appUrl !== null ? t("scanHintExternal") : t("scanHint")}
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {tCommon("close")}
            </Button>
            <Button type="button" onClick={() => setPrinting(true)}>
              <Printer className="size-4" aria-hidden />
              {t("print")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {printing &&
        createPortal(
          <div
            className="print-sheet-batch hidden print:block"
            style={{ "--qr-mm": `${settings.size}mm` } as CSSProperties}
          >
            {renderGrid(`grid gap-4 ${GRID_COLUMNS[settings.columns]}`, sheetLabels)}
          </div>,
          document.body,
        )}
    </>
  );
}

/** Bulk-bar action of any listable section: opens the batch dialog. The
 *  button is read-only-safe — printing labels requires no edit rights. */
export function QrBulkButton({
  count,
  onClick,
}: {
  count: number;
  onClick: () => void;
}) {
  const t = useTranslations("qr");
  return (
    <Button type="button" size="sm" variant="outline" disabled={count === 0} onClick={onClick}>
      <QrCode className="size-4" aria-hidden />
      {t("bulk")}
    </Button>
  );
}
