"""Client for the Eternal Return Open API (https://open-api.bser.io).

Every network function returns ``None`` (never raises) when ``ER_API_KEY`` is
missing (no network call is made) or when a request fails.
"""
from __future__ import annotations

import logging
import os
from typing import Any, Optional

import requests

try:  # python-dotenv is optional at import time
    from dotenv import load_dotenv
except ImportError:  # pragma: no cover
    load_dotenv = None

log = logging.getLogger(__name__)

BASE_URL = "https://open-api.bser.io"
TIMEOUT = 20
DATA_TABLES = ("ItemWeapon", "ItemArmor", "Character", "CharacterLevelUpStat", "Trait")

_dotenv_loaded = False


def _load_env() -> None:
    global _dotenv_loaded
    if _dotenv_loaded or load_dotenv is None:
        return
    _dotenv_loaded = True
    here = os.path.dirname(os.path.abspath(__file__))
    for path in (os.path.join(here, ".env"), os.path.join(os.path.dirname(here), ".env")):
        if os.path.exists(path):
            load_dotenv(path, override=False)
    load_dotenv(override=False)


def get_api_key() -> Optional[str]:
    _load_env()
    key = (os.environ.get("ER_API_KEY") or "").strip()
    if not key or key == "your_open_api_key_here":
        return None
    return key


def _get_json(path: str) -> Optional[dict]:
    key = get_api_key()
    if not key:
        log.info("ER_API_KEY not set; skipping %s", path)
        return None
    try:
        r = requests.get(
            BASE_URL + path,
            headers={"x-api-key": key, "Accept": "application/json"},
            timeout=TIMEOUT,
        )
        r.raise_for_status()
        return r.json()
    except (requests.RequestException, ValueError) as exc:
        log.warning("ER API request %s failed: %s", path, exc)
        return None


def get_data_hash() -> Optional[Any]:
    """GET /v2/data/hash -> the 'data' payload (hash info), or None."""
    js = _get_json("/v2/data/hash")
    if not isinstance(js, dict):
        return None
    return js.get("data")


def get_data_table(table_name: str) -> Optional[list]:
    """GET /v2/data/{table_name} -> list of rows, or None."""
    js = _get_json(f"/v2/data/{table_name}")
    if not isinstance(js, dict):
        return None
    data = js.get("data")
    return data if isinstance(data, list) else None


def parse_l10n_text(text: str) -> dict:
    """Parse ``key┃value`` lines into a dict (pure, unit-testable).

    Handles BOM, CRLF, blank lines and lines without a separator (ignored).
    Only the first separator splits, so values may contain ``┃``.
    """
    out: dict[str, str] = {}
    if not text:
        return out
    text = text.lstrip("﻿")
    for line in text.splitlines():
        if "┃" not in line:
            continue
        key, value = line.split("┃", 1)
        key = key.strip()
        if key:
            out[key] = value.strip()
    return out


def get_l10n(lang: str = "Korean") -> Optional[dict]:
    """GET /v1/l10n/{lang} -> download the l10nPath text file and parse it."""
    js = _get_json(f"/v1/l10n/{lang}")
    if not isinstance(js, dict):
        return None
    data = js.get("data") or {}
    url = data.get("l10nPath") if isinstance(data, dict) else None
    if not url:
        log.warning("l10n response had no l10nPath")
        return None
    try:
        r = requests.get(url, timeout=TIMEOUT)
        r.raise_for_status()
        return parse_l10n_text(r.content.decode("utf-8-sig", errors="replace"))
    except requests.RequestException as exc:
        log.warning("l10n download failed: %s", exc)
        return None
