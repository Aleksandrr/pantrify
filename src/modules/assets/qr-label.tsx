"use client";

import { Printer, QrCode } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { buildQrPayload, type QrViewTarget } from "@/lib/qr-deeplink";
import type { Userentity } from "@/lib/grocy/schemas/custom";
import { useAppUrl } from "@/components/app-url";
import { useScannableQrSvg } from "@/components/qr/use-scannable-qr";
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
 * Итерация #50: payload строит общий lib/qr-deeplink (та же схема, что у
 * пакетной печати из списков всех разделов).
 * Итерация #60: маска QR самопроверяется декодером сканера
 * (use-scannable-qr) — авто-маска uqr могла давать код, который собственный
 * фолбэк-сканер не читает ни с одного расстояния.
 */
export function QrLabelDialog({
  target,
  title,
  subtitle,
  onClose,
}: {
  target: QrViewTarget;
  title: string;
  subtitle: string;
  onClose: () => void;
}) {
  const t = useTranslations("qr");
  const tCommon = useTranslations("common");
  const appUrl = useAppUrl();
  const svg = useScannableQrSvg(buildQrPayload(target, appUrl), { ecc: "M", border: 2 });

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("label")}</DialogTitle>
        </DialogHeader>
        <div className="print-area qr-label flex flex-col items-center gap-4 rounded-xl border bg-card p-6 text-center">
          <div
            className="w-full max-w-xs"
            role="img"
            aria-label={`${title} · ${subtitle}`}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          <div className="min-w-0">
            <p className="text-base font-semibold">{title}</p>
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        <p className="text-center text-xs text-muted-foreground">
          {appUrl !== null ? t("scanHintExternal") : t("scanHint")}
        </p>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {tCommon("close")}
          </Button>
          <Button type="button" onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden />
            {t("print")}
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
        <QrLabelDialog
          target={{ kind: "assets", id: recordId, entityName: entity.name }}
          title={title}
          subtitle={entity.caption}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
