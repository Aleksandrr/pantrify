import { act, render, waitFor } from "@testing-library/react";
import { renderSVG } from "uqr";
import { beforeEach, describe, expect, it } from "vitest";
import { createScannerFallbackDecoder } from "@/lib/qr/zxing-decoder";
import { renderScannableSvg } from "@/lib/qr/scannable-svg";
import {
  __resetScannableQrCache,
  useScannableQrSvg,
  useScannableQrSvgs,
} from "@/components/qr/use-scannable-qr";

/**
 * Двухстадийный рендер этикеток (итерация #60): первый кадр — авто-маска
 * uqr (картинка есть сразу), затем асинхронная самопроверка подменяет
 * нечитаемую маску на читаемую тем же декодером, что у сканера.
 */

const INCIDENT_PAYLOAD = "https://alir-01.asuscomm.com:8444/?view=assets&entity=kuhonnyy-inventar&id=5";
const FRIENDLY_PAYLOAD = "https://example.com/?view=product&id=5";

function Probe({ payload }: { payload: string }) {
  const svg = useScannableQrSvg(payload, { ecc: "M", border: 2 });
  return <div data-testid="svg">{svg}</div>;
}

function MultiProbe({ payloads }: { payloads: string[] }) {
  const svgs = useScannableQrSvgs(payloads, { ecc: "M", border: 2 });
  return (
    <div>
      {payloads.map((payload, index) => (
        <div key={`${index}-${payload}`} data-testid={`svg-${index}`}>
          {svgs.get(payload)}
        </div>
      ))}
    </div>
  );
}

beforeEach(() => {
  __resetScannableQrCache();
});

describe("useScannableQrSvg", () => {
  it("renders the auto-mask SVG immediately, then swaps in the verified one", async () => {
    const auto = renderSVG(INCIDENT_PAYLOAD, { border: 2, ecc: "M" });
    const verified = renderScannableSvg(
      INCIDENT_PAYLOAD,
      { ecc: "M", border: 2 },
      createScannerFallbackDecoder(),
    );
    expect(auto).not.toBe(verified); // предусловие: маска действительно меняется

    const { getByTestId } = render(<Probe payload={INCIDENT_PAYLOAD} />);
    expect(getByTestId("svg").textContent).toBe(auto);

    await waitFor(() => {
      expect(getByTestId("svg").textContent).toBe(verified);
    });
  });

  it("keeps the auto SVG when it already passes the self-check", async () => {
    const auto = renderSVG(FRIENDLY_PAYLOAD, { border: 2, ecc: "M" });
    const { getByTestId } = render(<Probe payload={FRIENDLY_PAYLOAD} />);
    expect(getByTestId("svg").textContent).toBe(auto);
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 50);
      });
    });
    expect(getByTestId("svg").textContent).toBe(auto);
  });

  it("serves a verified label from the module cache on remount (no async stage)", async () => {
    const verified = renderScannableSvg(
      INCIDENT_PAYLOAD,
      { ecc: "M", border: 2 },
      createScannerFallbackDecoder(),
    );
    const first = render(<Probe payload={INCIDENT_PAYLOAD} />);
    await waitFor(() => {
      expect(first.getByTestId("svg").textContent).toBe(verified);
    });
    first.unmount();

    // Повторное монтирование: стадия 1 стартует уже из кэша.
    const second = render(<Probe payload={INCIDENT_PAYLOAD} />);
    expect(second.getByTestId("svg").textContent).toBe(verified);
    second.unmount();
  });
});

describe("useScannableQrSvgs", () => {
  it("covers every payload (with duplicates) after the async verification", async () => {
    const payloads = [INCIDENT_PAYLOAD, FRIENDLY_PAYLOAD, INCIDENT_PAYLOAD];
    const { getByTestId } = render(<MultiProbe payloads={payloads} />);
    await waitFor(() => {
      expect(getByTestId("svg-0").textContent).toBe(
        renderScannableSvg(INCIDENT_PAYLOAD, { ecc: "M", border: 2 }, createScannerFallbackDecoder()),
      );
      expect(getByTestId("svg-1").textContent).toBe(
        renderScannableSvg(FRIENDLY_PAYLOAD, { ecc: "M", border: 2 }, createScannerFallbackDecoder()),
      );
      // Дубликат получает ту же верифицированную строку.
      expect(getByTestId("svg-2").textContent).toBe(getByTestId("svg-0").textContent);
    });
  });
});
