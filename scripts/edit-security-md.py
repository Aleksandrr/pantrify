#!/usr/bin/env python3
"""Правка security.md: разделы dSIH-инвентаря и сканеров под итерацию #31."""
import re
from pathlib import Path

p = Path("docs/project/security.md")
text = p.read_text(encoding="utf-8")

# --- 1. dSIH-инвентарь: заголовок + вводный абзац + таблица ---
old_header = "## dangerouslySetInnerHTML — инвентарь осознанных мест (итерация #30)"
new_header = "## dangerouslySetInnerHTML — инвентарь осознанных мест (итерация #31)"
assert old_header in text
text = text.replace(old_header, new_header)

old_intro = "До итерации #30 этот файл заявлял «dangerouslySetInnerHTML отсутствует/запрещён линтом» — декларация протухла. Фактически 3 места, все разобраны по источнику входа:"
new_intro = ("До итерации #30 этот файл заявлял «dangerouslySetInnerHTML отсутствует/запрещён линтом» — декларация протухла; "
             "#30 заменила её честным инвентарём, #31 закрыла два из трёх мест санитизацией DOMPurify (L3 одобрено человеком):")
assert old_intro in text
text = text.replace(old_intro, new_intro)

old_row1 = "| `src/modules/household/rich-text.tsx` | описания дел/оборудования из Grocy (автор — владелец инстанса, тот же уровень доверия, что у родного UI Grocy) | принятый риск: CSP nonce+strict-dynamic блокирует инлайн-хендлеры и `<script>`; style-src 'unsafe-inline' допускает инъекцию стилей (ограниченное влияние); самостоятельная санитизация (DOMPurify) — кандидат в docs/plans, требует новой зависимости (L3) |"
new_row1 = "| `src/modules/household/rich-text.tsx` | описания дел/оборудования/батарей из Grocy | **санитизировано** DOMPurify (`sanitizeGrocyHtml`, итерация #31): on*-хендлеры, `<script>`/`<iframe>`, `javascript:`-URI, инлайн-стили и DOM-clobbering вырезаны до рендера; ссылки получают `target=_blank rel=noopener noreferrer` (табнаббинг); fail-secure фолбэк без DOM |"
assert old_row1 in text, "row1"
text = text.replace(old_row1, new_row1)

old_row2 = "| `src/modules/recipes/recipe-detail.tsx` | описания рецептов из Grocy | тот же вердикт |"
new_row2 = "| `src/modules/recipes/recipe-detail.tsx` | описания рецептов из Grocy | тот же вердикт — санитизировано DOMPurify |"
assert old_row2 in text, "row2"
text = text.replace(old_row2, new_row2)

old_row3 = "| `src/modules/assets/qr-label.tsx` | SVG из `uqr` renderSVG по строго валидированному пейлоуду `kladovaya://asset/<slug>/<id>` | safe-by-construction: недоверенный ввод в строку SVG не попадает |"
new_row3 = "| `src/modules/assets/qr-label.tsx` | SVG из `uqr` renderSVG по строго валидированному пейлоуду `kladovaya://asset/<slug>/<id>` | safe-by-construction: недоверенный ввод в строку SVG не попадает (санитизация не требуется) |"
assert old_row3 in text, "row3"
text = text.replace(old_row3, new_row3)

# --- 2. Раздел сканеров ---
old_scan_head = "## SAST/DAST-сканеры (итерация #30, RULES.md 7.2/7.3)"
new_scan_head = "## SAST/DAST-сканеры (RULES.md 7.2/7.3)"
assert old_scan_head in text, "scan_head"
text = text.replace(old_scan_head, new_scan_head)

old_scan_1 = "- `scripts/sast-30.mjs` — статический скан: DOM-XSS sinks, динамический код, tabnabbing, секреты, CSV-формулы, лимиты BFF, command/SQL/proto/postMessage/CORS/redirect-паттерны, инвентарь поверхности + 19 позитивных контролей."
new_scan_1 = "- `scripts/sast-30.mjs` (итерация #30) → `scripts/sast-31.mjs` (актуальная): статический скан — DOM-XSS-стоки с классификацией санитизации, динамический код, tabnabbing, секреты, CSV-формулы, лимиты BFF, command/SQL/proto/postMessage/CORS/redirect-паттерны, инвентарь поверхности + 22 позитивных контроля (в т.ч. DSIH-SANITIZED, DOMPURIFY-DEP, DOMPURIFY-PAT-TESTS)."
assert old_scan_1 in text, "scan1"
text = text.replace(old_scan_1, new_scan_1)

old_scan_2 = "- `scripts/dast-30.mjs` — динамический прогон против живой сборки: 56 тестов (traversal ×15 включая смешанное кодирование `.%2e`, SSRF-фильтры схем/userinfo/фрагментов, host-override через путь, CORS-рефлексия, CRLF, XSS-рефлексия, HPP, cookie-флаги, cache-обманы, лимит тела 413)."
new_scan_2 = "- `scripts/dast-30.mjs` → `scripts/dast-31.mjs` (актуальная): динамический прогон против живой сборки — 56 тестов (traversal ×15 включая смешанное кодирование `.%2e`, SSRF-фильтры схем/userinfo/фрагментов, host-override через путь, CORS-рефлексия, CRLF, XSS-рефлексия, HPP, cookie-флаги, cache-обманы, лимит тела 413, 404 на удалённом скаффолд-роуте /api)."
assert old_scan_2 in text, "scan2"
text = text.replace(old_scan_2, new_scan_2)

old_scan_3 = "(каталог `security/` в .gitignore/eslint-ignores)."
new_scan_3 = "(каталог `security/` в .gitignore/eslint-ignores; песочница затирает его при перезапуске сессии — перекачать перед прогоном сканеров)."
assert old_scan_3 in text, "scan3"
text = text.replace(old_scan_3, new_scan_3)

p.write_text(text, encoding="utf-8")
print("security.md: все 9 замен применены")
