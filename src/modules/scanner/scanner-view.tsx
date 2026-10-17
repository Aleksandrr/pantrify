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
  addStockByBarcode,
} from "@/lib/grocy";
import { translateGrocyError } from "@/lib/grocy/errors";
import { transactionIdOf } from "@/lib/grocy/schemas/stock";
import { undoTransaction } from "@/lib/grocy/endpoints/stock-log";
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

export function ScannerView() {
  const t = useTranslations("scanner");
  const tCommon = useTranslations("common");
  const tDialogs = useTranslations("dialogs");
  const queryClient = useQueryClient();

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

  const handleBarcode = useCallback(
    async (barcode: string) => {
      const now = Date.now();
      const last = lastScanRef.current;
      if (last !== null && last.barcode === barcode && now - last.at < SCAN_DEBOUNCE_MS) return;
      lastScanRef.current = { barcode, at: now };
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
    [mode, queryClient, tDialogs, tCommon],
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
          formats: ["ean_13", "ean_8", "code_128", "code_39", "upc_a", "upc_e", "itf"],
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
            <p className="text-sm text-muted-foreground">{t("hint")}</p>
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
            {!busy && detected.error === "not_found" && (
              <span className="block">
                {t("unknownBarcode")} — <span className="text-muted-foreground">{t("unknownBarcodeHint")}</span>
              </span>
            )}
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
        "flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        current === mode ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
        disabled && "cursor-not-allowed opacity-60",
      )}
    >
      <Icon className="size-4" aria-hidden />
      <span className="truncate">{label}</span>
    </button>
  );
}

function reportMutation(
  queryClient: ReturnType<typeof useQueryClient>,
  txId: string | null,
  what: string,
  tDialogs: ReturnType<typeof useTranslations>,
  tCommon: ReturnType<typeof useTranslations>,
): void {
  void queryClient.invalidateQueries({ queryKey: ["grocy"] });
  toast.success(tDialogs("transactionDone", { what }), {
    action:
      txId !== null
        ? {
            label: tCommon("undo"),
            onClick: () => {
              undoTransaction(txId)
                .then(() => {
                  void queryClient.invalidateQueries({ queryKey: ["grocy"] });
                  toast.success(tDialogs("undoneToast"));
                })
                .catch((error: unknown) => {
                  toast.error(translateGrocyError(error, tCommon));
                });
            },
          }
        : undefined,
  });
}
