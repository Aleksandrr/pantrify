"use client";

import { Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { renderSVG } from "uqr";
import { buildAssetQrPayload } from "./qr-code";
import { useAppUrl } from "@/components/app-url";
import type { Userentity } from "@/lib/grocy/schemas/custom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** One printable label: the record's QR + human-readable title. */
export interface QrBatchItem {
  recordId: number;
  title: string;
}

/**
 * Batch QR labels for the selected records (iteration #48): the same label
 * as the record detail's one, tiled into a printable grid — select rows in
 * the section table, press «QR-коды», print the whole sheet at once.
 *
 * Printing: the dialog grid is screen-only. window.print() snapshots a
 * dedicated sheet portalled straight to <body> (.print-sheet-batch): Radix
 * portals sit inside a fixed, overflow-clipped dialog shell, which would
 * clip everything after the first printed page; the body-level sheet flows
 * and fragments across pages (globals.css, @media print).
 */
export function QrBatchDialog({
  entity,
  items,
  onClose,
}: {
  entity: Userentity;
  items: QrBatchItem[];
  onClose: () => void;
}) {
  const t = useTranslations("assets");
  const tCommon = useTranslations("common");
  const appUrl = useAppUrl();
  const [printing, setPrinting] = useState(false);

  const labels = useMemo(
    () =>
      items.map((item) => ({
        ...item,
        svg: renderSVG(buildAssetQrPayload(entity.name, item.recordId, appUrl), { border: 2, ecc: "M" }),
      })),
    [items, entity.name, appUrl],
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

  const renderGrid = (className: string) => (
    <div role="list" aria-label={t("qrBatchTitle", { count: items.length })} className={className}>
      {labels.map((label) => (
        <figure
          key={label.recordId}
          role="listitem"
          className="flex flex-col items-center gap-2 rounded-xl border bg-card p-3 text-center"
        >
          <div
            className="w-full max-w-[160px]"
            role="img"
            aria-label={`${label.title} · ${entity.caption}`}
            dangerouslySetInnerHTML={{ __html: label.svg }}
          />
          <figcaption className="w-full min-w-0">
            <p className="truncate text-sm font-medium" title={label.title}>
              {label.title}
            </p>
            <p className="truncate text-xs text-muted-foreground">{entity.caption}</p>
          </figcaption>
        </figure>
      ))}
    </div>
  );

  return (
    <>
      <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("qrBatchTitle", { count: items.length })}</DialogTitle>
          </DialogHeader>
          {renderGrid("grid grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3 max-h-[60vh]")}
          <p className="text-center text-xs text-muted-foreground">
            {appUrl !== null ? t("qrScanHintExternal") : t("qrScanHint")}
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {tCommon("close")}
            </Button>
            <Button type="button" onClick={() => setPrinting(true)}>
              <Printer className="size-4" aria-hidden />
              {t("qrPrint")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {printing &&
        createPortal(
          <div className="print-sheet-batch hidden print:block">
            {renderGrid("grid grid-cols-2 gap-4 sm:grid-cols-3")}
          </div>,
          document.body,
        )}
    </>
  );
}
