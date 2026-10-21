#!/usr/bin/env bash
# Iteration #23 — numeric verification part 3: TABLE mode via localStorage
# (the column filters are a table-mode affordance by design).
set -u
BASE="http://localhost:3000"
AB="agent-browser"

$AB set viewport 1280 900 >/dev/null

echo "══ 3б. Задачи в table-режиме: строка фильтров ══"
$AB open "$BASE/" >/dev/null; sleep 3
$AB eval 'localStorage.setItem("kladovaya-list-tasks", JSON.stringify({mode:"table",pageSize:25})); localStorage.setItem("kladovaya-list-journal", JSON.stringify({mode:"table",pageSize:25})); localStorage.setItem("kladovaya-list-chores", JSON.stringify({mode:"table",pageSize:25})); "stored"' >/dev/null
$AB open "$BASE/?view=household&tab=tasks" >/dev/null; sleep 6
$AB eval 'JSON.stringify((()=>{const fi=[...document.querySelectorAll("thead input[type=search]")];const inside=fi.every(i=>{const ir=i.getBoundingClientRect();const th=i.closest("th").getBoundingClientRect();return ir.left>=th.left-1&&ir.right<=th.right+1&&ir.top>=th.top-1&&ir.bottom<=th.bottom+1;});return {theadRows:document.querySelectorAll("thead tr").length,filterCount:fi.length,aria:fi.map(i=>i.getAttribute("aria-label")),inside:inside,dataRows:document.querySelectorAll("tbody tr").length};})())'

echo "══ 3в. Фильтр РАБОТАЕТ: ввод «пок» в «Задача» оставляет только совпадения ══"
$AB eval '(()=>{const i=[...document.querySelectorAll("thead input[type=search]")][0];if(!i)return "no-input";i.focus();return "focused";})()' >/dev/null
$AB type "thead tr:nth-child(2) input" "поход" >/dev/null 2>&1 || $AB keyboard type "поход" >/dev/null 2>&1
sleep 2
$AB eval 'JSON.stringify((()=>{return {visibleRows:document.querySelectorAll("tbody tr").length,rowTexts:[...document.querySelectorAll("tbody tr td:first-child")].map(td=>td.textContent.trim()).slice(0,8)};})())'

echo "══ 4б. Журнал в table-режиме ══"
$AB open "$BASE/?view=history" >/dev/null; sleep 6
$AB eval 'JSON.stringify((()=>{const t=document.querySelector("table");return {rows:document.querySelectorAll("tbody tr").length,colFilters:document.querySelectorAll("thead input[type=search]").length,err:document.querySelector("[role=alert]")!==null,fits:t?t.getBoundingClientRect().width<=window.innerWidth+1:null};})())'

echo "══ 2б. Мобайл: паддинг main ≥ высота нижней панели ══"
$AB set viewport 390 844 >/dev/null
$AB open "$BASE/?view=stock" >/dev/null; sleep 6
$AB eval 'JSON.stringify((()=>{const nav=document.querySelector("nav.fixed");const main=document.getElementById("main");if(!nav||!main)return "missing";const n=nav.getBoundingClientRect();const pb=parseFloat(getComputedStyle(main).paddingBottom);return {navHeight:Math.round(n.height),mainPaddingBottom:Math.round(pb),paddingCoversBar:pb>=n.height,docOverflowX:document.documentElement.scrollWidth>390};})())'

echo "══ DONE ══"
