import { describe, expect, it } from "vitest";
import { buildAssetQrPayload, parseAssetQrCode } from "@/modules/assets/qr-code";

/** QR label payload/parser (plans/020): strict scheme, everything else
 *  flows through the normal barcode path. */
describe("parseAssetQrCode", () => {
  it("parses a valid label payload into entity + record id", () => {
    expect(parseAssetQrCode("kladovaya://asset/home-inventory/12")).toEqual({
      entityName: "home-inventory",
      recordId: 12,
    });
  });

  it("round-trips with buildAssetQrPayload", () => {
    const payload = buildAssetQrPayload("domashnyaya-apteka", 345);
    expect(payload).toBe("kladovaya://asset/domashnyaya-apteka/345");
    expect(parseAssetQrCode(payload)).toEqual({ entityName: "domashnyaya-apteka", recordId: 345 });
  });

  it("accepts digits and hyphens in the entity slug", () => {
    expect(parseAssetQrCode("kladovaya://asset/tools-2/7")?.entityName).toBe("tools-2");
  });

  it("rejects foreign schemes, urls and plain barcodes", () => {
    expect(parseAssetQrCode("https://demo.grocy.info/stock")).toBeNull();
    expect(parseAssetQrCode("grocy://asset/home-inventory/12")).toBeNull();
    expect(parseAssetQrCode("4006381333931")).toBeNull();
    expect(parseAssetQrCode("")).toBeNull();
  });

  it("rejects garbage after the prefix", () => {
    expect(parseAssetQrCode("kladovaya://asset/")).toBeNull();
    expect(parseAssetQrCode("kladovaya://asset/home-inventory")).toBeNull();
    expect(parseAssetQrCode("kladovaya://asset/home-inventory/")).toBeNull();
    expect(parseAssetQrCode("kladovaya://asset/Дом/12")).toBeNull();
  });

  it("rejects non-positive and non-integer record ids", () => {
    expect(parseAssetQrCode("kladovaya://asset/home-inventory/0")).toBeNull();
    expect(parseAssetQrCode("kladovaya://asset/home-inventory/-3")).toBeNull();
    expect(parseAssetQrCode("kladovaya://asset/home-inventory/1.5")).toBeNull();
    expect(parseAssetQrCode("kladovaya://asset/home-inventory/12abc")).toBeNull();
  });

  it("rejects uppercase slugs and path tricks", () => {
    expect(parseAssetQrCode("kladovaya://asset/Home-Inventory/12")).toBeNull();
    expect(parseAssetQrCode("kladovaya://asset/home-inventory/extra/12")).toBeNull();
  });
});
