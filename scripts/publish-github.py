#!/usr/bin/env python3
"""Публичный релиз Pantrify на GitHub через OAuth Device Flow.

Исходники живут в среде разработки, поэтому push выполняется с device-flow
авторизацией через публичный client_id OAuth-приложения GitHub CLI.
Access-token существует только в памяти процесса: не печатается, не пишется
на диск, не попадает в argv/ps (передаётся через GIT_CONFIG_* env).

Шаги:
  1. python3 scripts/publish-github.py issue
     Печатает user_code и verification_uri. Пользователь вводит код на
     https://github.com/login/device и подтверждает доступ (scope public_repo).
  2. python3 scripts/publish-github.py push
     Обменивает device_code на access_token (в памяти) и выполняет
     git push --force origin main в github.com/Aleksandrr/pantrify
     (force — чтобы заменить авто-README «Initial commit» новой репы).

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
SCOPE = "public_repo"
STATE = Path(".zscripts/github-device.json")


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


def push():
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
    basic = base64.b64encode(
        f"x-access-token:{r['access_token']}".encode()).decode()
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
    sys.exit(res.returncode)


if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1] not in ("issue", "push"):
        sys.exit(__doc__)
    {"issue": issue, "push": push}[sys.argv[1]]()
