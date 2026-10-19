import { HttpResponse, http } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildPictureFileName,
  cleanPictureFileName,
  pictureColumnValue,
  randomPicturePrefix,
  syncPictureFile,
  type PictureChange,
} from "@/lib/grocy/pictures";
import { server } from "../msw-server";

const ORIGIN = "http://localhost:3000";

afterEach(() => {
  server.resetHandlers();
});

function b64(name: string): string {
  return Buffer.from(name, "utf8").toString("base64");
}

/** Records file PUT/DELETE calls as "METHOD:fileName" strings. */
function registerFileHandlers(log: string[], deleteStatus = 204): void {
  server.use(
    http.put(`${ORIGIN}/api/grocy/files/:group/:name`, ({ params }) => {
      log.push(`PUT:${String(params.name)}`);
      return new HttpResponse(null, { status: 204 });
    }),
    http.delete(`${ORIGIN}/api/grocy/files/:group/:name`, ({ params }) => {
      log.push(`DELETE:${String(params.name)}`);
      return new HttpResponse(null, { status: deleteStatus });
    }),
  );
}

/** Grocy's CleanFileName (public/js/extensions.js), mirrored exactly. */
describe("cleanPictureFileName", () => {
  it("lowercases and transliterates umlauts", () => {
    expect(cleanPictureFileName("MÖlch.PNG")).toBe("moelch.png");
    expect(cleanPictureFileName("Grün.jpg")).toBe("gruen.jpg");
    expect(cleanPictureFileName("STRAßE.bmp")).toBe("strasse.bmp");
  });

  it("strips ALL whitespace", () => {
    expect(cleanPictureFileName("my file  name.png")).toBe("myfilename.png");
    expect(cleanPictureFileName("a\tb.png")).toBe("ab.png");
  });

  it("removes non-ASCII — Cyrillic names collapse to the extension", () => {
    expect(cleanPictureFileName("молоко.jpeg")).toBe(".jpeg");
    expect(cleanPictureFileName("Сырники фото.png")).toBe(".png");
  });

  it("keeps ascii letters, digits, dots, dashes, underscores", () => {
    expect(cleanPictureFileName("A-1_b.2.jpg")).toBe("a-1_b.2.jpg");
  });
});

describe("buildPictureFileName", () => {
  it("prefixes the cleaned name with a random base36 tail", () => {
    const name = buildPictureFileName("Молоко.png");
    expect(name.endsWith(".png")).toBe(true);
    expect(name.slice(0, name.length - ".png".length)).toMatch(/^[a-z0-9]+$/);
  });

  it("generates different prefixes for the same input", () => {
    expect(buildPictureFileName("a.png")).not.toBe(buildPictureFileName("a.png"));
  });

  it("randomPicturePrefix is a base36 string of the Grocy shape", () => {
    expect(randomPicturePrefix()).toMatch(/^[a-z0-9]+$/);
  });
});

describe("pictureColumnValue", () => {
  it("keep → undefined (column untouched)", () => {
    expect(pictureColumnValue({ mode: "keep" })).toBeUndefined();
  });
  it("remove → null", () => {
    expect(pictureColumnValue({ mode: "remove", oldFileName: "x.png" })).toBeNull();
  });
  it("replace → the new file name", () => {
    const change: PictureChange = { mode: "replace", file: new File([], "y.png"), fileName: "abc.png", oldFileName: null };
    expect(pictureColumnValue(change)).toBe("abc.png");
  });
});

describe("syncPictureFile (MSW)", () => {
  it("does nothing on keep", async () => {
    const log: string[] = [];
    registerFileHandlers(log);
    await syncPictureFile("productpictures", { mode: "keep" });
    expect(log).toEqual([]);
  });

  it("deletes the old file on remove", async () => {
    const log: string[] = [];
    registerFileHandlers(log);
    await syncPictureFile("productpictures", { mode: "remove", oldFileName: "old.png" });
    expect(log).toEqual([`DELETE:${b64("old.png")}`]);
  });

  it("uploads the new file and deletes the replaced old one", async () => {
    const log: string[] = [];
    registerFileHandlers(log);
    const change: PictureChange = {
      mode: "replace",
      file: new File([new Uint8Array([1, 2, 3])], "new.png"),
      fileName: "rnd.png",
      oldFileName: "old.png",
    };
    await syncPictureFile("recipepictures", change);
    expect(log).toEqual([`PUT:${b64("rnd.png")}`, `DELETE:${b64("old.png")}`]);
  });

  it("uploads without deleting when there was no old picture", async () => {
    const log: string[] = [];
    registerFileHandlers(log);
    const change: PictureChange = {
      mode: "replace",
      file: new File([new Uint8Array([9])], "n.png"),
      fileName: "fresh.png",
      oldFileName: null,
    };
    await syncPictureFile("productpictures", change);
    expect(log).toEqual([`PUT:${b64("fresh.png")}`]);
  });

  it("swallows old-file deletion failures — the row no longer references it", async () => {
    const log: string[] = [];
    registerFileHandlers(log, 400);
    await syncPictureFile("productpictures", { mode: "remove", oldFileName: "ghost.png" });
    expect(log).toEqual([`DELETE:${b64("ghost.png")}`]);
  });
});
