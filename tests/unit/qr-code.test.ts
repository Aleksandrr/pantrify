import { describe, expect, it } from "vitest";
import {
  buildAssetQrPayload,
  buildAssetQrUrl,
  parseAssetQrCode,
} from "@/modules/assets/qr-code";

/** QR label payload/parser (plans/020): strict scheme, everything else
 *  flows through the normal barcode path. Iteration #48 adds the absolute
 *  URL form (PUBLIC_APP_URL deep link) — both forms parse, so labels
 *  printed before the upgrade keep working. */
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

describe("parseAssetQrCode — absolute URL form (iteration #48)", () => {
  it("parses a deep-link URL into entity + record id", () => {
    expect(parseAssetQrCode("http://localhost:3000/?view=assets&entity=home-inventory&id=12")).toEqual({
      entityName: "home-inventory",
      recordId: 12,
    });
    expect(parseAssetQrCode("https://pantrify.example.com/?view=assets&entity=tools-2&id=7")).toEqual({
      entityName: "tools-2",
      recordId: 7,
    });
  });

  it("round-trips with buildAssetQrUrl / buildAssetQrPayload(appUrl)", () => {
    const url = buildAssetQrUrl("https://pantrify.example.com", "home-inventory", 12);
    expect(url).toBe("https://pantrify.example.com/?view=assets&entity=home-inventory&id=12");
    expect(parseAssetQrCode(url)).toEqual({ entityName: "home-inventory", recordId: 12 });

    const payload = buildAssetQrPayload("home-inventory", 12, "https://pantrify.example.com");
    expect(payload).toBe(url);
    expect(parseAssetQrCode(payload)).toEqual({ entityName: "home-inventory", recordId: 12 });
  });

  it("trims trailing slashes off the configured origin", () => {
    expect(buildAssetQrUrl("http://192.168.1.20:3000/", "tools", 3)).toBe(
      "http://192.168.1.20:3000/?view=assets&entity=tools&id=3",
    );
  });

  it("accepts url-encoded entity slugs", () => {
    expect(parseAssetQrCode("https://x.example/?view=assets&entity=home-inventory&id=1")).toEqual({
      entityName: "home-inventory",
      recordId: 1,
    });
  });

  it("rejects URLs without the assets view or deep-link params", () => {
    expect(parseAssetQrCode("https://pantrify.example.com/?view=stock")).toBeNull();
    expect(parseAssetQrCode("https://pantrify.example.com/?entity=home-inventory&id=12")).toBeNull();
    expect(parseAssetQrCode("https://pantrify.example.com/?view=assets&id=12")).toBeNull();
    expect(parseAssetQrCode("https://pantrify.example.com/?view=assets&entity=home-inventory")).toBeNull();
  });

  it("rejects malformed targets inside a URL-shaped link", () => {
    expect(parseAssetQrCode("https://x.example/?view=assets&entity=Home&id=12")).toBeNull();
    expect(parseAssetQrCode("https://x.example/?view=assets&entity=home&id=0")).toBeNull();
    expect(parseAssetQrCode("https://x.example/?view=assets&entity=home&id=1.5")).toBeNull();
    expect(parseAssetQrCode("https://x.example/?view=assets&entity=%D0%94%D0%BE%D0%BC&id=12")).toBeNull();
  });

  it("rejects a malformed URL without throwing", () => {
    expect(parseAssetQrCode("https://")).toBeNull();
    expect(parseAssetQrCode("http://")).toBeNull();
  });
});
