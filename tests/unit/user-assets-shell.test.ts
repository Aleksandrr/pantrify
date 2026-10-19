import { describe, expect, it } from "vitest";
import { userInitials } from "@/modules/user/use-current-user";
import { assetIconName, DEFAULT_ASSET_ICON } from "@/modules/assets/asset-icons";
import { grocyAvatarUrl } from "@/lib/grocy/file-url";
import { parseEntity, parseTab, parseView } from "@/components/app-shell/view-router";

void DEFAULT_ASSET_ICON;

describe("userInitials", () => {
  it("takes the first letters of up to two words", () => {
    expect(userInitials("Demo User")).toBe("DU");
    expect(userInitials("Anna Maria Petrovna")).toBe("AM");
    expect(userInitials("Один")).toBe("О");
  });

  it("handles empty and whitespace-only names", () => {
    expect(userInitials("")).toBe("?");
    expect(userInitials("   ")).toBe("?");
  });
});

describe("assetIconName (Grocy Font Awesome classes → lucide)", () => {
  it("maps known fa names", () => {
    expect(assetIconName("fa-solid fa-book")).toBe("book");
    expect(assetIconName("fa-solid fa-smile")).toBe("smile");
    expect(assetIconName("fa fa-archive")).toBe("archive");
  });

  it("falls back to the generic icon for unknown or missing classes", () => {
    expect(assetIconName(null)).toBeNull();
    expect(assetIconName("fa-solid fa-unknown-thing")).toBeNull();
    expect(assetIconName("")).toBeNull();
  });
});

describe("grocyAvatarUrl", () => {
  it("points at the BFF userpictures route with a downscaled picture serve", () => {
    expect(grocyAvatarUrl("abc.png")).toBe(
      `/api/grocy/files/userpictures/${btoa("abc.png")}?force_serve_as=picture&best_fit_width=128`,
    );
  });
});

describe("view-router parsing (iteration #10)", () => {
  it("parses the new calendar and assets views; dashboard is the landing", () => {
    expect(parseView("calendar")).toBe("calendar");
    expect(parseView("assets")).toBe("assets");
    expect(parseView("nope")).toBe("dashboard");
    expect(parseView("dashboard")).toBe("dashboard");
  });

  it("parses household tabs only for the household view", () => {
    expect(parseTab("batteries", "household")).toBe("batteries");
    expect(parseTab("chores", "household")).toBe("chores");
    expect(parseTab("batteries", "stock")).toBeNull();
    expect(parseTab("mealPlan", "recipes")).toBe("mealPlan");
  });

  it("parses the entity slug only for the assets view", () => {
    expect(parseEntity("home-inventory", "assets")).toBe("home-inventory");
    expect(parseEntity("Home-Inventory", "assets")).toBe("home-inventory");
    expect(parseEntity("../../etc", "assets")).toBeNull();
    expect(parseEntity("home-inventory", "stock")).toBeNull();
    expect(parseEntity("", "assets")).toBeNull();
  });
});
