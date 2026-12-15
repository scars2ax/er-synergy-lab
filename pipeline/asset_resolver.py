"""Official CDN asset URL resolver + parallel HTTP HEAD verifier.

CDN base (verified live): https://cdn.dak.gg/assets/er/game-assets/13.3.0
"""
from __future__ import annotations

import concurrent.futures as cf
import os
from typing import Any, Iterable

import requests

DEFAULT_ASSET_VERSION = "13.3.0"
CDN_ROOT = "https://cdn.dak.gg/assets/er/game-assets"
WEAPON_TYPES = ["Axe", "Pistol", "Glove", "AssaultRifle", "Bat", "TwoHandSword", "Arcana", "Whip", "Dagger", "SniperRifle"]


def asset_base_url(version: str | None = None) -> str:
    return f"{CDN_ROOT}/{version or os.environ.get('ER_ASSET_VERSION') or DEFAULT_ASSET_VERSION}"


def char_community_url(eng: str, base: str | None = None) -> str:
    return f"{base or asset_base_url()}/CharCommunity_{eng}_S000.png"


def char_profile_url(eng: str, base: str | None = None) -> str:
    return f"{base or asset_base_url()}/CharProfile_{eng}_S000.png"


def char_lobby_url(eng: str, base: str | None = None) -> str:
    return f"{base or asset_base_url()}/CharLobby_{eng}_S000.png"


def item_icon_url(code: int, base: str | None = None) -> str:
    return f"{base or asset_base_url()}/ItemIcon_{code}.png"


def skill_icon_url(icon_code: int, base: str | None = None) -> str:
    return f"{base or asset_base_url()}/SkillIcon_{icon_code}.png"


def trait_icon_url(icon_code: int, base: str | None = None) -> str:
    return f"{base or asset_base_url()}/TraitSkillIcon_{icon_code}.png"


def weapon_type_icon_url(weapon_type: str, base: str | None = None) -> str:
    return f"{base or asset_base_url()}/Ico_Ability_{weapon_type}.png"


def collect_asset_urls(snapshot: dict[str, Any], include_weapon_icons: bool = True) -> list[str]:
    """Every image URL referenced by a PatchSnapshot (deduplicated, stable order)."""
    urls: list[str] = []
    for c in snapshot.get("characters", []):
        urls += [c["portraitUrl"], c["profileUrl"], c["lobbyUrl"]]
        urls += [s["iconUrl"] for s in c.get("skills", [])]
    urls += [i["iconUrl"] for i in snapshot.get("items", [])]
    urls += [t["iconUrl"] for t in snapshot.get("traits", [])]
    if include_weapon_icons:
        base = snapshot.get("assetBaseUrl") or asset_base_url()
        used = {w for c in snapshot.get("characters", []) for w in c.get("weaponTypes", [])}
        urls += [weapon_type_icon_url(w, base) for w in sorted(used)]
    seen: set[str] = set()
    return [u for u in urls if not (u in seen or seen.add(u))]


def _head(url: str, session: requests.Session, timeout: float) -> tuple[str, int]:
    for method in ("head", "get"):
        try:
            if method == "head":
                r = session.head(url, timeout=timeout, allow_redirects=True)
            else:
                r = session.get(url, timeout=timeout, stream=True)
                r.close()
            if r.status_code == 200 or method == "get":
                return url, r.status_code
        except requests.RequestException:
            continue
    return url, 0


def verify_urls(urls: Iterable[str], workers: int = 32, timeout: float = 15.0) -> dict[str, int]:
    """HTTP HEAD every URL in parallel; returns {url: status_code} (0 = network error)."""
    urls = list(urls)
    with requests.Session() as session, cf.ThreadPoolExecutor(max_workers=workers) as ex:
        adapter = requests.adapters.HTTPAdapter(pool_connections=workers, pool_maxsize=workers)
        session.mount("https://", adapter)
        return dict(ex.map(lambda u: _head(u, session, timeout), urls))


def verify_assets(snapshot: dict[str, Any], workers: int = 32) -> dict[str, Any]:
    """Check every image URL in the snapshot.  Returns {total, ok, failed: {url: status}}."""
    urls = collect_asset_urls(snapshot)
    res = verify_urls(urls, workers=workers)
    failed = {u: s for u, s in res.items() if s != 200}
    return {"total": len(urls), "ok": len(urls) - len(failed), "failed": failed}
