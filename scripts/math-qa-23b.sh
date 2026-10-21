#!/usr/bin/env bash
# Iteration #23 — numeric layout verification, part 2 (single-line evals).
set -u
BASE="http://localhost:3000"
AB="agent-browser"

echo "══ 2. Нижняя панель vs контент (мобайл 390) ══"
$AB set viewport 390 844 >/dev/null
$AB open "$BASE/?view=stock" >/dev/null; sleep 6
$AB eval 'JSON.stringify((()=>{const nav=document.querySelector("nav.fixed");const main=document.getElementById("main");if(!nav||!main)return"missing";const n=nav.getBoundingClientRect();const m=main.getBoundingClientRect();const pb=parseFloat(getComputedStyle(main).paddingBottom);return {navTop:Math.round(n.top),contentBottom:Math.round(m.bottom-pb),contentAboveBar:(m.bottom-pb)<=n.top+1,docOverflowX:document.documentElement.scrollWidth>390};})())'

echo "══ 3. Таблица задач: строка колоночных фильтров (1280) ══"
$AB set viewport 1280 900 >/dev/null
$AB open "$BASE/?view=household&tab=tasks" >/dev/null; sleep 6
$AB eval 'JSON.stringify((()=>{const fi=[...document.querySelectorAll("thead input[type=search]")];const inside=fi.every(i=>{const ir=i.getBoundingClientRect();const th=i.closest("th").getBoundingClientRect();return ir.left>=th.left-1&&ir.right<=th.right+1&&ir.top>=th.top-1&&ir.bottom<=th.bottom+1;});return {theadRows:document.querySelectorAll("thead tr").length,filterCount:fi.length,aria:fi.map(i=>i.getAttribute("aria-label")),inside:inside};})())'

echo "══ 4. Журнал: данные + фильтры колонок ══"
$AB open "$BASE/?view=history" >/dev/null; sleep 6
$AB eval 'JSON.stringify((()=>{const t=document.querySelector("table");return {rows:document.querySelectorAll("tbody tr").length,colFilters:document.querySelectorAll("thead input[type=search]").length,err:document.querySelector("[role=alert]")!==null,fits:t?t.getBoundingClientRect().width<=window.innerWidth+1:null};})())'

echo "══ 5. Шапка склада: контролы на одной линии ══"
$AB open "$BASE/?view=stock" >/dev/null; sleep 6
$AB eval 'JSON.stringify((()=>{const s=document.querySelector("input[type=search]");const c=[...document.querySelectorAll("[role=combobox]")].slice(0,3);const tops=[s,...c].filter(Boolean).map(e=>Math.round(e.getBoundingClientRect().top));return {tops:tops,spread:Math.max(...tops)-Math.min(...tops)};})())'

echo "══ MATH DONE ══"
