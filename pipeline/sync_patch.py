#!/usr/bin/env python
"""Weekly patch sync CLI: builds web/public/data/{patches,latest,patch-<ver>}.json.

  python pipeline/sync_patch.py --mode seed --verify-assets   # offline, deterministic rebuild
  python pipeline/sync_patch.py --mode hybrid                 # Open API (if ER_API_KEY) + live patch-note crawl + seed KB
"""
from __future__ import annotations

import argparse
import copy
import json
import logging
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

import asset_resolver  # noqa: E402
import seed_data  # noqa: E402

DEFAULT_OUT = HERE.parent / "web" / "public" / "data"
log = logging.getLogger("sync_patch")


def _vkey(v: str) -> tuple[int, ...]:
    return tuple(int(x) for x in re.findall(r"\d+", v))


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def build_patch_index(snapshots: dict[str, dict[str, Any]]) -> dict[str, Any]:
    versions = sorted(snapshots, key=_vkey, reverse=True)
    return {
        "latest": versions[0],
        "patches": [
            {
                "version": v,
                "releaseDate": snapshots[v]["releaseDate"],
                "sourceTitle": snapshots[v]["sourceTitle"],
                "file": f"patch-{v}.json",
            }
            for v in versions
        ],
    }


def load_existing(out_dir: Path) -> dict[str, dict[str, Any]]:
    found: dict[str, dict[str, Any]] = {}
    for p in out_dir.glob("patch-*.json"):
        try:
            snap = json.loads(p.read_text(encoding="utf-8"))
            found[snap["patchVersion"]] = snap
        except (ValueError, KeyError, OSError):
            continue
    return found


# --------------------------------------------------------------------------- live data merging
def resolve_target_codes(entries: list[dict[str, Any]], snapshot: dict[str, Any], seed_notes: list[dict[str, Any]] | None = None) -> list[dict[str, Any]]:
    """Attach `targetCode` using names from the snapshot (and codes already known in the seed notes)."""
    by_cat = {
        "character": {c["nameKo"]: c["code"] for c in snapshot.get("characters", [])},
        "armor": {i["nameKo"]: i["code"] for i in snapshot.get("items", []) if i["slot"] != "Weapon"},
        "weapon": {i["nameKo"]: i["code"] for i in snapshot.get("items", []) if i["slot"] == "Weapon"},
        "trait": {t["nameKo"]: t["code"] for t in snapshot.get("traits", [])},
    }
    seeded = {(n["category"], n["targetNameKo"]): n.get("targetCode") for n in (seed_notes or []) if n.get("targetCode")}
    out = []
    for e in entries:
        e = dict(e)
        code = e.get("targetCode") or seeded.get((e["category"], e["targetNameKo"])) or by_cat.get(e["category"], {}).get(e["targetNameKo"])
        if code:
            e["targetCode"] = code
        out.append(e)
    return out


def apply_open_api(snapshot: dict[str, Any]) -> bool:
    """Refresh item numeric stats from the Open API tables when ER_API_KEY is configured.  Returns True if applied."""
    import er_api

    if not er_api.get_api_key():
        return False
    tables = {t: er_api.get_data_table(t) for t in ("ItemWeapon", "ItemArmor")}
    if not all(tables.values()):
        log.warning("Open API tables unavailable; keeping seed stats")
        return False
    field_map = {
        "attackPower": "attackPower", "defense": "defense", "maxHp": "maxHp", "skillAmp": "skillAmp",
        "attackSpeedRatio": "attackSpeedRatio", "criticalStrikeChance": "criticalStrikeChance",
        "cooldownReduction": "cooldownReduction", "moveSpeed": "moveSpeed",
    }
    rows = {r.get("code"): r for t in tables.values() for r in t}
    level_stats = {r["code"]: r.get("levelStats", []) for r in seed_data.RAW_ITEMS}
    touched = 0
    for item in snapshot["items"]:
        row = rows.get(item["code"])
        if not row:
            continue
        for stat, field in field_map.items():
            # Keep both parts of adaptive items from the same tooltip. Open API tables
            # can expose an AD equivalent and split rank growth from the flat line.
            if "adaptiveForce" in item["stats"] and stat in ("attackPower", "skillAmp"):
                continue
            v = row.get(field)
            growth = row.get(field + "ByLevel", row.get(field + "PerLevel", 0))
            if stat in level_stats.get(item["code"], []) and not growth:
                continue  # flat-only responses cannot replace a level-18 total
            if growth and isinstance(v, (int, float)):
                v += 18 * growth
            if isinstance(v, (int, float)) and v and stat in item["stats"]:
                item["stats"][stat] = v / 100 if stat in ("cooldownReduction", "attackSpeedRatio", "criticalStrikeChance") and v > 1 else v
                touched += 1
    log.info("Open API refreshed %d item stats", touched)
    if touched:
        snapshot["dataSource"] = "official_api"
    return bool(touched)


def apply_live_patch_notes(snapshots: dict[str, dict[str, Any]], live: dict[str, Any]) -> str | None:
    """Merge crawled notes.  Existing version -> replace notes when the crawl is at least as rich; new version -> new snapshot."""
    ver = live["version"]
    if ver in snapshots:
        snap = snapshots[ver]
        entries = resolve_target_codes(live["entries"], snap, snap.get("patchNotes"))
        if len(entries) >= len(snap.get("patchNotes", [])):
            snap["patchNotes"] = entries
        snap["sourceUrl"] = live.get("sourceUrl") or snap["sourceUrl"]
        return ver
    prev_ver = max(snapshots, key=_vkey)
    if _vkey(ver) <= _vkey(prev_ver):
        return None
    snap = copy.deepcopy(snapshots[prev_ver])
    snap.update({
        "patchVersion": ver, "previousPatchVersion": prev_ver, "releaseDate": live["releaseDate"],
        "sourceTitle": live["sourceTitle"], "sourceUrl": live["sourceUrl"],
    })
    for coll in ("characters", "items", "traits"):
        for x in snap[coll]:
            x["patchChange"] = None
            x.pop("patchSummaryKo", None)
    snap["patchNotes"] = resolve_target_codes(live["entries"], snap)
    snapshots[ver] = snap
    return ver


# --------------------------------------------------------------------------- main
def run(mode: str, out_dir: Path, verify: bool, skip_crawl: bool = False) -> int:
    snapshots: dict[str, dict[str, Any]] = {}
    stamp = None if mode == "seed" else datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    for v in seed_data.SEED_VERSIONS:
        snapshots[v] = seed_data.build_seed_snapshot(v, generated_at=stamp)

    if mode == "hybrid":
        # keep versions produced by earlier weekly runs (e.g. 13.4) so history is never lost
        for v, snap in load_existing(out_dir).items():
            snapshots.setdefault(v, snap)
        applied = apply_open_api(snapshots[max(snapshots, key=_vkey)])
        print(f"[hybrid] Open API: {'applied' if applied else 'skipped (no ER_API_KEY / unreachable) -> seed knowledge base'}")
        live = None
        if not skip_crawl:
            import patch_crawler

            live = patch_crawler.fetch_latest_patch_notes()
        if live:
            merged = apply_live_patch_notes(snapshots, live)
            print(f"[hybrid] live patch notes: {live['version']} ({len(live['entries'])} entries) -> {'merged' if merged else 'ignored (older)'}")
        else:
            print("[hybrid] live patch notes: unavailable -> seed patch notes")

    for v, snap in snapshots.items():
        write_json(out_dir / f"patch-{v}.json", snap)
    index = build_patch_index(snapshots)
    write_json(out_dir / "patches.json", index)
    write_json(out_dir / "latest.json", snapshots[index["latest"]])
    print(f"[sync] wrote {len(snapshots)} snapshots, latest={index['latest']} -> {out_dir}")

    code = 0
    if verify:
        for v in sorted(snapshots, key=_vkey, reverse=True):
            res = asset_resolver.verify_assets(snapshots[v])
            print(f"[verify-assets] patch {v}: {res['ok']}/{res['total']} image URLs HTTP 200")
            for u, s in res["failed"].items():
                print(f"   FAIL {s} {u}")
                code = 1
    return code


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--mode", choices=["hybrid", "seed"], default="hybrid")
    ap.add_argument("--verify-assets", action="store_true", help="HEAD-check every image URL (exit 1 on failure)")
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--skip-crawl", action="store_true", help="hybrid: do not fetch live patch notes")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    return run(args.mode, args.out, args.verify_assets, args.skip_crawl)


if __name__ == "__main__":
    sys.exit(main())
