// @vitest-environment jsdom
// DOMPurify требует полноценный DOM (NodeIterator/DOMParser обход); в happy-dom
// его обход ломается (пустые nodeName, атрибуты не посещаются) — поэтому файл
// с PAT-пейлоадами гоняется под jsdom, окружением, которым сам DOMPurify
// тестируется. Прод-поведение дополнительно сверено в Chromium (security-qa-31).
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import DOMPurify from "dompurify";
import { escapeAsText, sanitizeGrocyHtml } from "@/lib/sanitize-html";
import { RichText } from "@/modules/household/rich-text";

/**
 * Негативные тесты санитизации по PayloadsAllTheThings (RULES.md 7.1):
 * раздел XSS Injection — classic vectors, event handlers, URI-схемы,
 * mXSS (mutation XSS), DOM clobbering; раздел Tabnabbing — target=_blank.
 */

/** Разбор результата и проверка отсутствия исполняемых конструкций. */
function assertInert(html: string): void {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const all = [...doc.querySelectorAll("*")];
  const bannedTags = ["SCRIPT", "IFRAME", "OBJECT", "EMBED", "BASE", "STYLE"];
  for (const el of all) {
    expect(bannedTags, `тег <${el.tagName.toLowerCase()}> выжил: ${html}`).not.toContain(el.tagName);
    for (const attr of [...el.attributes]) {
      expect(attr.name.toLowerCase().startsWith("on"), `хендлер ${attr.name} выжил: ${html}`).toBe(false);
      expect(attr.name.toLowerCase(), `атрибут style выжил: ${html}`).not.toBe("style");
      if (/^(href|src|action|xlink:href)$/i.test(attr.name)) {
        expect(attr.value.toLowerCase().replace(/\s+/g, ""), `опасный URI ${attr.value}: ${html}`).not.toMatch(
          /^javascript:|^vbscript:|^data:text\/html/,
        );
      }
    }
  }
}

describe("sanitizeGrocyHtml — PAT XSS Injection", () => {
  it("sanitizer активен в тестовом DOM (иначе прогон бессмыслен)", () => {
    expect(DOMPurify.isSupported).toBe(true);
  });

  const payloads = [
    "<script>alert(1)</script>",
    "<script src=https://evil.example/x.js></script>",
    "<img src=x onerror=alert(1)>",
    "<img src=x OnErRoR=alert(1)>",
    "<img src=x onerror =alert(1)>",
    "<img/src=x/onerror=alert(1)>",
    "<svg onload=alert(1)>",
    "<svg><animate onbegin=alert(1) attributeName=x dur=1s>",
    "<body onload=alert(1)>",
    "<details open ontoggle=alert(1)>",
    "<marquee onstart=alert(1)>x</marquee>",
    "<video><source onerror=alert(1)></video>",
    "<a href=\"javascript:alert(1)\">click</a>",
    "<a href=\"JaVaScRiPt:alert(1)\">click</a>",
    "<a href=\"javascript&colon;alert(1)\">click</a>",
    "<a href=\"vbscript:msgbox(1)\">click</a>",
    "<iframe src=\"javascript:alert(1)\"></iframe>",
    "<iframe src=\"data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==\"></iframe>",
    "<object data=\"javascript:alert(1)\"></object>",
    "<embed src=\"javascript:alert(1)\">",
    "<base href=\"javascript://evil.example/\">",
    // mXSS (mutation XSS): парсер-мутации должны терять вектор при сериализации
    "<noscript><p title=\"</noscript><img src=x onerror=alert(1)>\">",
    "<listing>&lt;img src=1 onerror=alert(1)&gt;</listing>",
    "<math><mtext><table><mglyph><style><!--</style><img src=--><img src=x onerror=alert(1)//></style>",
    "<form><math><mtext></form><form><mglyph><style></math><img src onerror=alert(1)>",
    "<template><s>undefined</s></template>",
    // DOM clobbering (PAT: DOM clobbering / SANITIZE_DOM)
    "<img name=body>",
    "<a id=location>x</a>",
    "<form><input name=parentNode></form>",
    // инлайн-стили — запрещены (оговорка style-src unsafe-inline закрывается)
    "<p style=\"background:url(javascript:alert(1))\">styled</p>",
    "<style>@import 'javascript:alert(1)';</style>",
  ];

  it.each(payloads)("пейлоад инертен: %s", (payload) => {
    const out = sanitizeGrocyHtml(payload);
    assertInert(out);
    // двойная санитизация: сериализация не должна «оживлять» вектор (mXSS-класс)
    assertInert(sanitizeGrocyHtml(out));
    expect(out.toLowerCase()).not.toContain("<script");
  });
});

describe("sanitizeGrocyHtml — сохранение легитимной разметки", () => {
  it("семантический HTML Grocy (TinyMCE-профиль) выживает", () => {
    const src =
      "<h2>Заголовок</h2><p>Параграф <strong>жирный</strong> <em>курсив</em> <u>подчёрк</u></p>" +
      "<ul><li>один</li><li>два</li></ul><ol><li>первый</li></ol>" +
      "<blockquote>цитата</blockquote><pre><code>code</code></pre><hr>" +
      "<table><thead><tr><th>col</th></tr></thead><tbody><tr><td>cell</td></tr></tbody></table>" +
      "<img src=\"https://example.com/pic.png\" alt=\"картинка\">" +
      "<a href=\"https://grocy.info\">сайт</a>";
    const out = sanitizeGrocyHtml(src);
    for (const tag of ["h2", "p", "strong", "em", "u", "ul", "li", "ol", "blockquote", "pre", "code", "hr", "table", "thead", "th", "tbody", "tr", "td", "img", "a"]) {
      expect(out.toLowerCase(), `тег <${tag}> потерян`).toContain(`<${tag}`);
    }
    expect(out).toContain("https://example.com/pic.png");
    expect(out).toContain("https://grocy.info");
  });

  it("табнаббинг: ссылки получают target=_blank + rel=noopener noreferrer (PAT: Tabnabbing)", () => {
    const out = sanitizeGrocyHtml('<a href="https://example.com">link</a>');
    const doc = new DOMParser().parseFromString(out, "text/html");
    const a = doc.querySelector("a");
    expect(a?.getAttribute("target")).toBe("_blank");
    expect(a?.getAttribute("rel")).toContain("noopener");
    expect(a?.getAttribute("rel")).toContain("noreferrer");
  });

  it("якорь без href не трогается, текст сохраняется", () => {
    const out = sanitizeGrocyHtml("<p>Просто текст: 2 < 3 и 5 > 4</p>");
    expect(out).toContain("2 &lt; 3");
    expect(out).toContain("Просто текст");
  });
});

describe("escapeAsText — fail-secure фолбэк", () => {
  it("разметка экранируется в видимый текст, не исполняется", () => {
    const out = escapeAsText('<img src=x onerror=alert(1)>"&\'');
    expect(out).toBe("&lt;img src=x onerror=alert(1)&gt;&quot;&amp;&#39;");
  });
});

describe("RichText — санитизация на уровне компонента", () => {
  it("HTML-ветка: script вырезан, легитимная разметка отрисована", () => {
    const { container } = render(<RichText value={'<script>alert(1)</script><p>описание</p>'} />);
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("p")?.textContent).toBe("описание");
    expect(container.innerHTML).not.toContain("<script");
  });

  it("пейлоад с хендлером не доходит до DOM", () => {
    const { container } = render(<RichText value={'<img src=x onerror=alert(1)>'} />);
    const img = container.querySelector("img");
    expect(img?.getAttribute("onerror")).toBeNull();
  });

  it("текстовая ветка без HTML — обычный параграф", () => {
    render(<RichText value="plain text" />);
    expect(screen.getByText("plain text").tagName).toBe("P");
  });

  it("null/пустое — ничего не рендерится", () => {
    const { container } = render(<RichText value={null} />);
    expect(container.textContent).toBe("");
    const { container: empty } = render(<RichText value="   " />);
    expect(empty.textContent).toBe("");
  });
});
