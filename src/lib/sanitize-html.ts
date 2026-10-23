import DOMPurify from "dompurify";

/**
 * Санитизация Grocy-авторского HTML перед dangerouslySetInnerHTML
 * (RULES.md 7.1, референс PayloadsAllTheThings: XSS Injection, Tabnabbing,
 * DOM clobbering, mXSS).
 *
 * Defense-in-depth ПОВЕРХ CSP nonce + strict-dynamic: CSP блокирует исполнение,
 * но не саму DOM-инъекцию; DOMPurify вырезает вектор целиком — on*-хендлеры,
 * `<script>`/`<iframe>`/`<object>`/`<embed>`, `javascript:`-URI, инлайн-стили
 * (закрывает задокументированную оговорку «style-src 'unsafe-inline' допускает
 * инъекцию стилей»), DOM-clobbering (SANITIZE_DOM) и mXSS-мутации.
 *
 * Fail-secure: без DOM (SSR клиентского компонента) DOMPurify неработоспособен
 * и вернул бы грязную разметку как есть — вместо этого возвращается
 * экранированный текст (правило 3.3: границы доверия, отказ = ошибка, не «угадать»).
 */

/** Ссылки из rich-text открываются новой вкладкой без window.opener (PAT: Tabnabbing). */
let hookInstalled = false;
function ensureLinkHook(): void {
  if (hookInstalled) return;
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node instanceof HTMLAnchorElement && node.getAttribute("href") !== null) {
      node.setAttribute("target", "_blank");
      node.setAttribute("rel", "noopener noreferrer");
    }
  });
  hookInstalled = true;
}

const FORBID_TAGS = ["style"];
const FORBID_ATTR = ["style"];

/** Санитизация HTML-фрагмента из Grocy (описания дел/оборудования/рецептов). */
export function sanitizeGrocyHtml(dirty: string): string {
  if (!DOMPurify.isSupported) return escapeAsText(dirty);
  ensureLinkHook();
  return DOMPurify.sanitize(dirty, {
    FORBID_TAGS,
    FORBID_ATTR,
    // Дефолты DOMPurify 3.x: script/iframe/object/embed/base вне allowlist,
    // on*-атрибуты вырезаются, javascript:/vbscript:-URI отклоняются,
    // SANITIZE_DOM (anti-clobbering) и SANITIZE_NAMED_PROXIES включены.
  });
}

/** Fail-secure фолбэк без DOM: разметка остаётся видимым текстом, не исполняется. */
export function escapeAsText(value: string): string {
  return value.replace(/[&<>"']/g, (ch) =>
    ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === '"' ? "&quot;" : "&#39;",
  );
}
