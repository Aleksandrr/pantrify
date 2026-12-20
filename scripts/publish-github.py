#!/usr/bin/env python3
"""Публичный релиз Pantrify на GitHub через OAuth Device Flow.

Исходники живут в среде разработки, поэтому push выполняется с device-flow
авторизацией через публичный client_id OAuth-приложения GitHub CLI.
Access-token существует только в памяти процесса: не печатается, не пишется
на диск, не попадает в argv/ps (передаётся через GIT_CONFIG_* env).

Шаги:
  1. python3 scripts/publish-github.py issue
     Печатает user_code и verification_uri. Пользователь вводит код на
     https://github.com/login/device и подтверждает доступ
     (scope public_repo workflow: без workflow GitHub отклоняет пуш,
     содержащий .github/workflows/*).
  2. python3 scripts/publish-github.py publish
     Обменивает device_code на access_token (в памяти), выполняет
     git push --force origin main в github.com/Aleksandrr/pantrify
     (force — чтобы заменить авто-README «Initial commit» новой репы),
     затем создаёт GitHub Release с артефактами. `push` — то же, но без
     релиза. device_code одноразовый, поэтому всё — в одном процессе.

Состояние device-flow: .zscripts/github-device.json (локальный exclude,
в репозиторий не попадает).
"""
import base64
import json
import os
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

CLIENT_ID = "178c6fc778ccc68e1d6a"  # OAuth-приложение GitHub CLI (публичный client_id)
SCOPE = "public_repo workflow"
STATE = Path(".zscripts/github-device.json")

REPO_API = "https://api.github.com/repos/Aleksandrr/pantrify"
UPLOADS_API = "https://uploads.github.com/repos/Aleksandrr/pantrify"
RELEASE_TAG = "v0.28.18"
RELEASE_NAME = "Pantrify 0.28.18 (build.148)"
RELEASE_ASSETS = (
    ("download/github-0.28.18.zip", "application/zip"),
    ("download/deploy-0.28.18.zip", "application/zip"),
    ("download/SHA256SUMS.txt", "text/plain"),
    ("download/pantrify-sbom.json", "application/json"),
)


def _post(url, params):
    data = urllib.parse.urlencode(params).encode()
    req = urllib.request.Request(url, data=data, headers={"Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode())


def issue():
    r = _post("https://github.com/login/device/code",
              {"client_id": CLIENT_ID, "scope": SCOPE})
    if "device_code" not in r:
        sys.exit(f"ошибка выдачи кода: {r}")
    STATE.parent.mkdir(exist_ok=True)
    STATE.write_text(json.dumps(r, indent=2))
    print(f"user_code:         {r['user_code']}")
    print(f"verification_uri:  {r['verification_uri']}")
    print(f"истекает через {r.get('expires_in', '?')} сек")


def _exchange():
    """Обмен device_code на access_token. Токен живёт только в памяти."""
    if not STATE.exists():
        sys.exit("нет .zscripts/github-device.json — сначала запусти `issue`")
    device_code = json.loads(STATE.read_text())["device_code"]
    r = _post("https://github.com/login/oauth/access_token",
              {"client_id": CLIENT_ID, "device_code": device_code,
               "grant_type": "urn:ietf:params:oauth:grant-type:device_code"})
    if "access_token" not in r:
        hint = {
            "authorization_pending": "код ещё не подтверждён в браузере",
            "slow_down": "превышен темп опроса — подожди и повтори",
            "expired_token": "код истёк — перезапусти `issue`",
            "unsupported_grant_type": "проверь формат grant_type",
        }.get(r.get("error"), "см. ошибку выше")
        sys.exit(f"обмен не удался: {r.get('error')} — {hint}")
    return r["access_token"]


def _git_push(token):
    basic = base64.b64encode(
        f"x-access-token:{token}".encode()).decode()
    env = dict(os.environ,
               GIT_CONFIG_COUNT="1",
               GIT_CONFIG_KEY_0="http.extraheader",
               GIT_CONFIG_VALUE_0=f"Authorization: Basic {basic}")
    res = subprocess.run(["git", "push", "--force", "origin", "main"],
                         env=env, capture_output=True, text=True)
    if res.stdout:
        print(res.stdout, end="")
    if res.stderr:
        print(res.stderr, end="", file=sys.stderr)
    if res.returncode != 0:
        sys.exit(res.returncode)


def push():
    _git_push(_exchange())


def publish():
    """Пуш + GitHub Release одним токеном (device_code одноразовый)."""
    token = _exchange()
    _git_push(token)
    body = (
        "PWA-фронтенд для Grocy («Кладовая»). Итерация #72 — полный "
        "SAST/DAST re-audit и обновление стека:\n\n"
        "- Next.js 16.5.3, bun 1.5.0, Node 22.24.0 (alpine digest), "
        "dompurify 3.5.1, lucide 1.94\n"
        "- npm audit: 0 уязвимостей; overrides semver>=7.8.6, "
        "picomatch>=4.0.4\n"
        "- SAST-72: 102/102 проверки, 0 Critical/High/Medium\n"
        "- DAST-72: 222x2 скан-сессий, 0 FAIL (env-пиннинг обеих целей)\n"
        "- CI: lint -> tsc -> vitest -> audit -> build -> SBOM -> ZAP\n\n"
        "Артефакты build.148: исходный и деплой-архивы, SHA256SUMS, "
        "SBOM (CycloneDX)."
    )
    req = urllib.request.Request(
        f"{REPO_API}/releases",
        data=json.dumps({"tag_name": RELEASE_TAG, "name": RELEASE_NAME,
                         "target_commitish": "main", "body": body}).encode(),
        headers={"Accept": "application/vnd.github+json",
                 "Authorization": f"Bearer {token}",
                 "Content-Type": "application/json",
                 "X-GitHub-Api-Version": "2022-11-28"},
        method="POST")
    with urllib.request.urlopen(req, timeout=60) as resp:
        rel = json.loads(resp.read().decode())
    print(f"release: {rel['html_url']}")
    for path, ctype in RELEASE_ASSETS:
        data = Path(path).read_bytes()
        up = urllib.request.Request(
            f"{UPLOADS_API}/releases/{rel['id']}/assets"
            f"?name={urllib.parse.quote(Path(path).name)}",
            data=data, method="POST",
            headers={"Accept": "application/vnd.github+json",
                     "Authorization": f"Bearer {token}",
                     "Content-Type": ctype})
        with urllib.request.urlopen(up, timeout=300) as resp:
            json.loads(resp.read().decode())
        print(f"asset:   {Path(path).name} ({len(data)} байт)")


if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1] not in ("issue", "push", "publish"):
        sys.exit(__doc__)
    {"issue": issue, "push": push, "publish": publish}[sys.argv[1]]()
