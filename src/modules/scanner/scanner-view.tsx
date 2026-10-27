"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Camera, CameraOff, PackageMinus, PackagePlus, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  type StockProduct,
  consumeStockByBarcode,
  getStockProductByBarcode,
  getUserentities,
  getUserobjects,
  addStockByBarcode,
  getBatteries,
  getChores,
  getEquipment,
  getProducts,
  getRecipes,
  getTasks,
} from "@/lib/grocy";
import { grocyKeys } from "@/lib/grocy/query-keys";
import { parseQrPayload, type QrViewTarget } from "@/lib/qr-deeplink";
import { useUserentities, useUserobjects } from "@/modules/master-data/use-custom-data";
import type { Userentity, Userobject } from "@/lib/grocy/schemas/custom";
import { translateGrocyError } from "@/lib/grocy/errors";
import { transactionIdOf } from "@/lib/grocy/schemas/stock";
import { formatAmount } from "@/lib/format";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ScanMode = "consume" | "purchase" | "info";

interface DetectedState {
  barcode: string;
  product: StockProduct | null;
  error: "not_found" | "unknown" | null;
}

/** Native BarcodeDetector typings (not in TS DOM lib yet). */
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
}

const SCAN_DEBOUNCE_MS = 2000;

export function ScannerView({
  onOpenTarget,
}: {
  /** Deep link into any section's record (QR labels — assets since plans/020,
   *  every listable section since iteration #50). */
  onOpenTarget: (target: QrViewTarget) => void;
}) {
  const t = useTranslations("scanner");
  const tCommon = useTranslations("common");
  const tDialogs = useTranslations("dialogs");
  const queryClient = useQueryClient();
  const { data: userentities } = useUserentities();
  const { data: userobjects } = useUserobjects();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const zxingReaderRef = useRef<{ stop: () => void } | null>(null);
  const lastScanRef = useRef<{ barcode: string; at: number } | null>(null);
  const rafRef = useRef<number | null>(null);

  const [active, setActive] = useState(false);
  const [mode, setMode] = useState<ScanMode>("consume");
  const [failure, setFailure] = useState<"permission" | "no_camera" | "unsupported" | null>(null);
  const [detected, setDetected] = useState<DetectedState | null>(null);
  const [busy, setBusy] = useState(false);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    zxingReaderRef.current?.stop();
    zxingReaderRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current !== null) videoRef.current.srcObject = null;
    setActive(false);
  }, []);

  useEffect(() => stopCamera, [stopCamera]);

  /** QR label target → its record's existence → deep link (fetchQuery
   *  covers the first-ever scan racing the still-loading lists). Assets keep
   *  the entity+object validation of plans/020; every other section (#50)
   *  validates against its object list the same way — a stale printed label
   *  for a deleted record toasts instead of navigating nowhere. */
  const resolveQrTarget = useCallback(
    async (target: QrViewTarget) => {
      if (target.kind !== "assets") {
        const exists = await targetExists(queryClient, target);
        if (!exists) {
          toast.error(t("qrRecordNotFound"));
          return;
        }
        onOpenTarget(target);
        return;
      }
      const entities: Userentity[] =
        userentities ??
        (await queryClient.fetchQuery<Userentity[]>({
          queryKey: grocyKeys.userentities,
          queryFn: getUserentities,
          staleTime: 60_000,
        }));
      const entity = entities.find((item) => item.name === target.entityName) ?? null;
      if (entity === null) {
        toast.error(t("qrSectionNotFound"));
        return;
      }
      const objects: Userobject[] =
        userobjects ??
        (await queryClient.fetchQuery<Userobject[]>({ queryKey: grocyKeys.userobjects, queryFn: getUserobjects }));
      const row = objects.find((item) => item.id === target.id && item.userentity_id === entity.id);
      if (row === undefined) {
        toast.error(t("qrRecordNotFound"));
        return;
      }
      onOpenTarget({ kind: "assets", id: row.id, entityName: entity.name });
    },
    [userentities, userobjects, queryClient, t, onOpenTarget],
  );

  const handleBarcode = useCallback(
    async (barcode: string) => {
      const now = Date.now();
      const last = lastScanRef.current;
      if (last !== null && last.barcode === barcode && now - last.at < SCAN_DEBOUNCE_MS) return;
      lastScanRef.current = { barcode, at: now };
      // Our own QR labels (plans/020, all sections since #50) are resolved
      // entirely client-side — they must NEVER reach Grocy's barcode API.
      // Everything else flows on.
      const qrTarget = parseQrPayload(barcode);
      if (qrTarget !== null) {
        setBusy(true);
        setDetected({ barcode, product: null, error: null });
        try {
          await resolveQrTarget(qrTarget);
        } finally {
          setBusy(false);
        }
        return;
      }
      setBusy(true);
      setDetected({ barcode, product: null, error: null });
      try {
        const product = await getStockProductByBarcode(barcode);
        setDetected({ barcode, product, error: null });
        if (mode === "info") return;
        const what = product.product.name;
        if (mode === "consume") {
          if (product.stock_amount <= 0) return;
          const result = await consumeStockByBarcode(barcode, { amount: 1 });
          reportMutation(queryClient, transactionIdOf(result), what, tDialogs, tCommon);
        } else {
          const result = await addStockByBarcode(barcode, { amount: 1 });
          reportMutation(queryClient, transactionIdOf(result), what, tDialogs, tCommon);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        const notFound = message.includes("No product with barcode") || message.toLowerCase().includes("not found");
        if (!notFound) {
          toast.error(translateGrocyError(error, tCommon));
        }
        setDetected({
          barcode,
          product: null,
          error: notFound ? "not_found" : "unknown",
        });
      } finally {
        setBusy(false);
      }
    },
    [mode, queryClient, tDialogs, tCommon, resolveQrTarget],
  );

  const startCamera = useCallback(async () => {
    setFailure(null);
    setDetected(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setFailure("unsupported");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video === null) return;
      video.srcObject = stream;
      await video.play();

      const detectorCtor = (globalThis as { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;
      if (detectorCtor !== undefined) {
        const detector = new detectorCtor({
          formats: ["ean_13", "ean_8", "code_128", "code_39", "upc_a", "upc_e", "itf", "qr_code"],
        });
        const loop = async () => {
          if (streamRef.current === null) return;
          try {
            const codes = await detector.detect(video);
            const value = codes[0]?.rawValue;
            if (value !== undefined && value.length > 0) {
              void handleBarcode(value);
            }
          } catch {
            // transient detect errors are ignored
          }
          rafRef.current = requestAnimationFrame(() => void loop());
        };
        void loop();
      } else {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader();
        const controlsPromise = reader.decodeFromVideoElement(video, (result) => {
          if (result !== undefined && result !== null) {
            void handleBarcode(result.getText());
          }
        });
        zxingReaderRef.current = {
          stop: () => {
            void controlsPromise
              .then((controls) => {
                controls.stop();
              })
              .catch(() => undefined);
          },
        };
      }
      setActive(true);
    } catch (error) {
      const name = error instanceof DOMException ? error.name : "";
      if (name === "NotAllowedError") {
        setFailure("permission");
      } else if (name === "NotFoundError" || name === "OverconstrainedError") {
        setFailure("no_camera");
      } else {
        setFailure("unsupported");
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, [handleBarcode]);

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div role="tablist" aria-label={t("title")} className="grid grid-cols-3 gap-2 rounded-xl border bg-card p-1">
        <ModeButton mode="consume" current={mode} onChange={setMode} icon={PackageMinus} label={t("modeConsume")} disabled={active} />
        <ModeButton mode="purchase" current={mode} onChange={setMode} icon={PackagePlus} label={t("modePurchase")} disabled={active} />
        <ModeButton mode="info" current={mode} onChange={setMode} icon={Search} label={t("modeInfo")} disabled={active} />
      </div>

      <div className="relative overflow-hidden rounded-2xl border bg-black">
        <video
          ref={videoRef}
          className={cn("aspect-[3/4] w-full object-cover", !active && "opacity-30")}
          muted
          playsInline
          aria-label={t("title")}
        />
        {!active && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/80 p-6 text-center">
            <Camera className="size-10 text-muted-foreground" aria-hidden />
            {/* F3 (plans/016): explain what the dark zone is for before start. */}
            <p className="max-w-56 text-sm text-muted-foreground">{t("hint")}</p>
            <Button onClick={() => void startCamera()}>{t("start")}</Button>
          </div>
        )}
        {active && (
          <div className="pointer-events-none absolute inset-6 rounded-xl border-2 border-primary/70" aria-hidden />
        )}
        {active && (
          <Button
            variant="secondary"
            size="sm"
            className="absolute right-3 top-3"
            onClick={stopCamera}
            aria-label={t("stop")}
          >
            <CameraOff className="mr-1 size-4" aria-hidden />
            {t("stop")}
          </Button>
        )}
      </div>

      {failure === "permission" && (
        <Alert variant="destructive">
          <AlertTitle>{t("noCamera")}</AlertTitle>
          <AlertDescription>{t("permissionDenied")}</AlertDescription>
        </Alert>
      )}
      {failure === "no_camera" && (
        <Alert variant="destructive">
          <AlertTitle>{t("noCamera")}</AlertTitle>
        </Alert>
      )}
      {failure === "unsupported" && (
        <Alert>
          <AlertTitle>{t("unsupported")}</AlertTitle>
        </Alert>
      )}

      {detected !== null && (
        <Alert>
          <AlertTitle>{t("detected", { code: detected.barcode })}</AlertTitle>
          <AlertDescription>
            {busy && tCommon("loading")}
            {!busy && detected.error === "not_found" && <span>{t("unknownBarcode")}</span>}
            {!busy && detected.error === "unknown" && <span>{tCommon("networkError")}</span>}
            {!busy && detected.product !== null && (
              <span className="flex flex-wrap items-baseline gap-2">
                <strong>{detected.product.product.name}</strong>
                <span className="tabular-nums">
                  {formatAmount(detected.product.stock_amount)} ·{" "}
                  {tDialogs(detected.product.stock_amount > 0 ? "consumeTitle" : "purchaseTitle")}
                </span>
              </span>
            )}
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}

function ModeButton({
  mode,
  current,
  onChange,
  icon: Icon,
  label,
  disabled,
}: {
  mode: ScanMode;
  current: ScanMode;
  onChange: (mode: ScanMode) => void;
  icon: typeof Camera;
  label: string;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={current === mode}
      disabled={disabled}
      onClick={() => onChange(mode)}
      className={cn(
        // Stacked on phones so mode labels never truncate («Пополнить»);
        // horizontal chip from sm up.
        "flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg px-2 py-2 text-sm font-medium transition-colors sm:flex-row sm:gap-1.5",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        current === mode ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
        disabled && "cursor-not-allowed opacity-60",
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className="text-center leading-tight">{label}</span>
    </button>
  );
}

/** Existence check for a non-asset QR target (#50): fetchQuery reuses the
 *  cached lists the sections already loaded — the first scan pays one
 *  fetch. A deleted record means a stale printed label → toast, no nav. */
async function targetExists(
  queryClient: ReturnType<typeof useQueryClient>,
  target: QrViewTarget,
): Promise<boolean> {
  const fetch = <T,>(queryKey: readonly unknown[], queryFn: () => Promise<T[]>): Promise<T[]> =>
    queryClient.fetchQuery<T[]>({ queryKey, queryFn, staleTime: 60_000 });
  switch (target.kind) {
    case "product": {
      const products = await fetch(grocyKeys.products, getProducts);
      return products.some((row) => row.id === target.id);
    }
    case "recipe": {
      const recipes = await fetch(grocyKeys.recipes, getRecipes);
      return recipes.some((row) => row.id === target.id);
    }
    case "chore": {
      const chores = await fetch(grocyKeys.choresCurrent, getChores);
      return chores.some((row) => row.chore_id === target.id);
    }
    case "task": {
      const tasks = await fetch(grocyKeys.tasks, getTasks);
      return tasks.some((row) => row.id === target.id);
    }
    case "battery": {
      const batteries = await fetch(grocyKeys.batteriesCurrent, getBatteries);
      return batteries.some((row) => row.battery_id === target.id);
    }
    case "equipment": {
      const equipment = await fetch(grocyKeys.equipment, getEquipment);
      return equipment.some((row) => row.id === target.id);
    }
    default:
      return false;
  }
}

function reportMutation(
  queryClient: ReturnType<typeof useQueryClient>,
  _txId: string | null,
  _what: string,
  _tDialogs: ReturnType<typeof useTranslations>,
  tCommon: ReturnType<typeof useTranslations>,
): void {
  // Success toasts removed (design.md §5): the result is visible in the data;
  // undo lives in the transaction journal. Only errors surface as toasts.
  void tCommon;
  void queryClient.invalidateQueries({ queryKey: ["grocy"] });
}
