"use client";

import { Printer, QrCode } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { renderSVG } from "uqr";
import { buildAssetQrPayload } from "./qr-code";
import type { Userentity } from "@/lib/grocy/schemas/custom";
import { useAppUrl } from "@/components/app-url";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * QR-этикетка записи (plans/020): QR по id + человекочитаемое название рядом
 * (фолбэк, если код нечитаем) + печать одним листом. Печать — чисто UI:
 * @media print в globals.css оставляет на листе только .print-area. SVG
 * приходит из uqr (библиотечный вывод), пользовательский текст в него не
 * попадает — заголовок рендерится React-ом рядом.
 *
 * Итерация #48: с настроенным PUBLIC_APP_URL код содержит абсолютную ссылку
 * (deep-link view-router) — работает и вне приложения, камерой телефона.
 */
export function QrLabelDialog({
  entity,
  title,
  recordId,
  onClose,
}: {
  entity: Userentity;
  title: string;
  recordId: number;
  onClose: () => void;
}) {
  const t = useTranslations("assets");
  const tCommon = useTranslations("common");
  const appUrl = useAppUrl();
  const svg = useMemo(
    () => renderSVG(buildAssetQrPayload(entity.name, recordId, appUrl), { border: 2, ecc: "M" }),
    [entity.name, recordId, appUrl],
  );

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("qrLabel")}</DialogTitle>
        </DialogHeader>
        <div className="print-area qr-label flex flex-col items-center gap-4 rounded-xl border bg-card p-6 text-center">
          <div
            className="w-full max-w-xs"
            role="img"
            aria-label={`${title} · ${entity.caption}`}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          <div className="min-w-0">
            <p className="text-base font-semibold">{title}</p>
            <p className="text-sm text-muted-foreground">{entity.caption}</p>
          </div>
        </div>
        <p className="text-center text-xs text-muted-foreground">
          {appUrl !== null ? t("qrScanHintExternal") : t("qrScanHint")}
        </p>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {tCommon("close")}
          </Button>
          <Button type="button" onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden />
            {t("qrPrint")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Header action of the record detail: opens the label dialog. */
export function QrLabelButton({
  entity,
  title,
  recordId,
}: {
  entity: Userentity;
  title: string;
  recordId: number;
}) {
  const t = useTranslations("assets");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <QrCode className="size-4" aria-hidden />
        {t("qrLabel")}
      </Button>
      {open && (
        <QrLabelDialog entity={entity} title={title} recordId={recordId} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
