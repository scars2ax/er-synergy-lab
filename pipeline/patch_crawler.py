"""Crawler + parser for official Eternal Return patch notes.

List API : https://playeternalreturn.com/api/v1/posts/news  (categoryPath is ignored
           by the server; patch notes/hotfixes are ``category_id == 28``)
Detail   : https://playeternalreturn.com/posts/news/{id}   (HTML, Korean via cookie)

Entries follow SPEC ``PatchNoteEntry``:
    {category, targetNameKo, targetCode?, changeType, details[]}
"""
from __future__ import annotations

import logging
import re
from datetime import datetime, timedelta
from typing import Any, Optional

import requests
from bs4 import BeautifulSoup, Tag

log = logging.getLogger(__name__)

SITE = "https://playeternalreturn.com"
LIST_URL = SITE + "/api/v1/posts/news"
ARTICLE_URL = SITE + "/posts/news/{id}"
PATCH_CATEGORY_ID = 28
TIMEOUT = 20
UA = "Mozilla/5.0 (compatible; er-synergy-lab/1.0)"

ARROW_RE = re.compile(r"\s*(?:→|->|=>)\s*")
VALUE_RE = re.compile(r"\d+(?:\.\d+)?(?:/\d+(?:\.\d+)?)*")

# Direction words. Default: higher value = buff.
LOWER_IS_BUFF = ("쿨다운", "재사용 대기", "받는 피해량", "소모", "요구", "필요", "시작하기 위한",
                 "지연", "딜레이", "시전 시간", "준비 시간", "획득한 크레딧")

MONTHS = {m: i + 1 for i, m in enumerate(
    ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST",
     "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"])}


# --------------------------------------------------------------------------- #
# HTTP
# --------------------------------------------------------------------------- #
def _fetch_list_page(page: int = 1) -> Optional[dict]:
    try:
        r = requests.get(LIST_URL, params={"categoryPath": "patchnote", "page": page},
                         headers={"User-Agent": UA, "Accept": "application/json"},
                         timeout=TIMEOUT)
        r.raise_for_status()
        js = r.json()
        return js if isinstance(js, dict) else None
    except (requests.RequestException, ValueError) as exc:
        log.warning("patch list page %s failed: %s", page, exc)
        return None


def _title_of(article: dict) -> str:
    i18ns = article.get("i18ns") or {}
    for loc in ("ko_KR", "en_US"):
        t = ((i18ns.get(loc) or {}).get("title") or "").strip()
        if t:
            return t
    for v in i18ns.values():
        t = ((v or {}).get("title") or "").strip()
        if t:
            return t
    return ""


def parse_article_meta(article: dict) -> Optional[dict]:
    """Turn one list-API article into {id,title,version,hotfix,created_at,url} or None."""
    if article.get("category_id") != PATCH_CATEGORY_ID:
        return None
    title = _title_of(article)
    m = re.search(r"(\d+\.\d+)([a-z])?", title)
    if not m:
        return None
    hotfix = bool(m.group(2)) or "hotfix" in title.lower() or "핫픽스" in title
    is_notes = ("patch notes" in title.lower() or "패치노트" in title) and not hotfix
    return {
        "id": article.get("id"),
        "title": title,
        "version": m.group(1),
        "suffix": m.group(2) or "",
        "isHotfix": hotfix,
        "isPatchNote": is_notes,
        "createdAt": article.get("created_at"),
        "url": article.get("url") or ARTICLE_URL.format(id=article.get("id")),
    }


def find_patch_articles(max_pages: int = 8, include_hotfixes: bool = False) -> Optional[list]:
    """Newest-first list of patch-note article metas (None on network failure)."""
    out: list[dict] = []
    got_any = False
    for page in range(1, max_pages + 1):
        js = _fetch_list_page(page)
        if js is None:
            if not got_any:
                return None
            break
        got_any = True
        for art in js.get("articles") or []:
            meta = parse_article_meta(art)
            if meta and (meta["isPatchNote"] or (include_hotfixes and meta["isHotfix"])):
                out.append(meta)
        if page >= int(js.get("total_page") or page):
            break
    return out


def find_patch_article(version: str, max_pages: int = 12) -> Optional[dict]:
    """Meta of the main patch-note article for ``version`` (e.g. "13.3"), or None."""
    version = version.strip()
    for page in range(1, max_pages + 1):
        js = _fetch_list_page(page)
        if js is None:
            return None
        for art in js.get("articles") or []:
            meta = parse_article_meta(art)
            if meta and meta["isPatchNote"] and meta["version"] == version:
                return meta
        if page >= int(js.get("total_page") or page):
            break
    return None


def fetch_article_html(article_id: Any) -> Optional[str]:
    try:
        r = requests.get(
            ARTICLE_URL.format(id=article_id),
            headers={"User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9",
                     "Cookie": "locale=ko_KR; lang=ko"},
            timeout=TIMEOUT,
        )
        r.raise_for_status()
        return r.content.decode("utf-8", errors="replace")
    except requests.RequestException as exc:
        log.warning("article %s fetch failed: %s", article_id, exc)
        return None


# --------------------------------------------------------------------------- #
# Title / date helpers
# --------------------------------------------------------------------------- #
def parse_page_title(html: str) -> str:
    soup = BeautifulSoup(html, "html.parser")
    t = soup.title.get_text(strip=True) if soup.title else ""
    return t.split("::")[0].strip()


def parse_release_date(title: str, created_at: Optional[str] = None) -> Optional[str]:
    """'2026.12.10 - 13.3 패치노트' / 'PATCH NOTES 13.3 - DECEMBER 10TH, 2026' -> '2026-12-10'."""
    m = re.search(r"(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})", title or "")
    if m:
        return f"{int(m.group(1)):04d}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"
    m = re.search(r"([A-Za-z]+)\s+(\d{1,2})(?:ST|ND|RD|TH)?,?\s+(\d{4})", (title or "").upper())
    if m and m.group(1) in MONTHS:
        return f"{int(m.group(3)):04d}-{MONTHS[m.group(1)]:02d}-{int(m.group(2)):02d}"
    if created_at:  # articles are posted the day before release
        try:
            dt = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
            return (dt + timedelta(days=1)).strftime("%Y-%m-%d")
        except ValueError:
            pass
    return None


# --------------------------------------------------------------------------- #
# Change extraction / classification
# --------------------------------------------------------------------------- #
def split_arrow(text: str) -> Optional[tuple]:
    """'a → b' -> ('a', 'b'); None if the text has no arrow."""
    parts = ARROW_RE.split(text, maxsplit=1)
    if len(parts) != 2:
        return None
    return parts[0].strip(), parts[1].strip()


def _groups(text: str) -> list:
    """Numeric value groups, '40/70/100' -> [40,70,100]; one list per group."""
    return [[float(x) for x in m.group(0).split("/")] for m in VALUE_RE.finditer(text or "")]


def _mean(xs: list) -> float:
    return sum(xs) / len(xs)


def extract_changes(text: str) -> Optional[dict]:
    """Parse one change line. Returns {'old','new','pairs'} where pairs are
    (old_mean, new_mean) for aligned numeric groups; None if no arrow.

    The old side carries the label (and possibly label digits such as '1타',
    'Q2'), so groups are aligned from the end: the last N old groups pair with
    the N new groups.
    """
    sp = split_arrow(text)
    if not sp:
        return None
    old, new = sp
    og, ng = _groups(old), _groups(new)
    pairs = []
    if ng and len(og) >= len(ng):
        for o, n in zip(og[len(og) - len(ng):], ng):
            pairs.append((_mean(o), _mean(n)))
    return {"old": old, "new": new, "pairs": pairs}


def classify_change(old: Optional[str], new: Optional[str], label: str = "") -> str:
    """Return 'buff' | 'nerf' | 'adjust' | 'new' for one old -> new change.

    * old empty or label mentions 신규/new  -> 'new'
    * compares aligned numeric groups (multi values by mean)
    * lower-is-better labels (쿨다운, 받는 피해량, ...) are inverted
    * mixed or non-numeric -> 'adjust'
    """
    label = label or ""
    if not (old or "").strip() or re.search(r"신규|\bnew\b", label, re.I):
        return "new"
    ch = extract_changes(f"{old} → {new}")
    if not ch or not ch["pairs"]:
        return "adjust"
    invert = any(k in f"{label} {old}" for k in LOWER_IS_BUFF)
    signs = set()
    for o, n in ch["pairs"]:
        if abs(n - o) < 1e-9:
            continue
        up = n > o
        signs.add("buff" if (up != invert) else "nerf")
    if len(signs) == 1:
        return signs.pop()
    return "adjust"


def _aggregate(types: list) -> str:
    s = set(types)
    if not s:
        return "adjust"
    if s == {"new"}:
        return "new"
    return s.pop() if len(s) == 1 else "adjust"


def normalize_line(text: str) -> str:
    text = text.replace("\u200b", "").replace("\xa0", " ")
    text = ARROW_RE.sub(" → ", text)
    return re.sub(r"\s+", " ", text).strip()


# Stat words used to split "<item name> <stat> <old> → <new>" lines.
STAT_RE = re.compile(
    r"최대 체력|체력 재생|체력|스킬 증폭|공격력|방어력|방어 관통|공격 속도|이동 속도|치명타|"
    r"쿨다운|쿨타임|사거리|최대 SP|SP|회복량|보호막|피해량|흡혈|관통|저항|시야")


def split_name_stat(text: str) -> tuple:
    """'트윈보우 공격력 65 → 63' -> ('트윈보우', '공격력 65 → 63')."""
    m = STAT_RE.search(text)
    if m and m.start() > 0:
        return text[:m.start()].strip(), text[m.start():].strip()
    m = re.search(r"\s\d", text)
    if m:
        return text[:m.start()].strip(), text[m.start():].strip()
    return text, ""


# --------------------------------------------------------------------------- #
# HTML parser
# --------------------------------------------------------------------------- #
SECTION_MAP = {
    "게임 플레이": ("system", "gameplay"),
    "특성": ("trait", "trait"),
    "전술 스킬": ("system", "skill"),
    "무기 스킬": ("weapon", "skill"),
    "실험체": ("character", "character"),
    "아이템 스킬": ("system", "skill"),
    "무기": ("weapon", "weapon"),
    "방어구": ("armor", "armor"),
    "코발트 프로토콜": ("character", "cobalt"),
}
END_MARKERS = ("버그 수정 및 개선 사항", "버그 수정")


def _depth(el: Tag) -> int:
    return sum(1 for p in el.parents if p.name in ("ul", "ol"))


def _is_name_like(text: str) -> bool:
    return len(text) <= 16 and not re.search(r"[.,。]|습니다|니다$", text)


def _clean(el: Tag) -> str:
    return normalize_line(el.get_text("", strip=True))


def _content_root(soup: BeautifulSoup) -> Optional[Tag]:
    root = soup.select_one(".er-article-detail__content, .er-article-content, .fr-view")
    if root:
        return root
    for h in soup.find_all(["h5", "h3"]):
        if _clean(h) in SECTION_MAP:
            return h.parent
    return None


class _Collector:
    def __init__(self) -> None:
        self.order: list = []
        self.map: dict = {}

    def add(self, category: str, target: str, detail: str, ctype: str,
            secondary: bool = False) -> None:
        key = (category, target)
        if key not in self.map:
            self.map[key] = {"category": category, "targetNameKo": target,
                             "changeType": "adjust", "details": [], "_types": [], "_sec": []}
            self.order.append(key)
        e = self.map[key]
        if detail and detail not in e["details"]:
            e["details"].append(detail)
        (e["_sec"] if secondary else e["_types"]).append(ctype)

    def result(self) -> list:
        out = []
        for key in self.order:
            e = self.map[key]
            types = e.pop("_types")
            sec = e.pop("_sec")
            types = types or sec  # mode-only tweaks (코발트) don't override main changes
            e["changeType"] = _aggregate(types)
            out.append(e)
        return out


def parse_patch_html(html: str) -> list:
    """Parse a patch-note article page into PatchNoteEntry dicts."""
    soup = BeautifulSoup(html, "html.parser")
    root = _content_root(soup)
    if root is None:
        return []

    col = _Collector()
    kind = None            # current section kind
    category = None
    stack: list = []       # [(depth, text)] of non-change lines
    cur_char: Optional[str] = None   # character / group / weapon-type / slot context
    wild_title: Optional[str] = None
    started = False

    for el in root.find_all(["h1", "h2", "h3", "h4", "h5", "p"]):
        if el.name == "p" and el.find_parent("p"):
            continue
        text = _clean(el)
        if not text:
            continue

        if el.name in ("h3", "h4", "h5"):
            if el.name == "h5" or text in SECTION_MAP:
                if any(text.startswith(m) for m in END_MARKERS) and started:
                    break
                if text in SECTION_MAP:
                    # the balance part starts at the first '게임 플레이' heading
                    if el.name == "h5" and text == "게임 플레이":
                        started = True
                    if not started:
                        continue
                    category, kind = SECTION_MAP[text]
                    stack, cur_char, wild_title = [], None, None
                    continue
                if started:
                    kind = None  # unknown h5 inside range -> stop collecting
                continue
            if started and kind == "gameplay":
                wild_title = text
            continue
        if not started or kind is None:
            continue

        d = _depth(el)
        while stack and stack[-1][0] >= d:
            stack.pop()
        has_arrow = split_arrow(text) is not None
        is_bold = el.find(["strong", "b"]) is not None

        # ---- gameplay free-text notes (e.g. 야생동물) ----
        if kind == "gameplay":
            if wild_title and d >= 1:
                col.add("system", wild_title, text, "adjust")
            continue

        # ---- section specific context handling ----
        if not has_arrow:
            if kind in ("character", "cobalt") and d == 0:
                if _is_name_like(text):
                    cur_char = text
                    stack = []
                continue  # blurb
            if kind in ("trait", "weapon", "armor") and d == 0:
                cur_char = text  # group / weapon type / armor slot
                stack = []
                continue
            if "적용 아이템" in text and kind == "skill" and stack:
                col.add(category, stack[0][1], text, "adjust")
                continue
            if "신규" in text or re.search(r"\bnew\b", text, re.I):
                tgt = stack[0][1] if stack and kind in ("skill", "trait", "armor", "weapon") else text
                col.add(category, tgt, text, "new")
            stack.append((d, text))
            continue

        # ---- change lines ----
        old_new = split_arrow(text)
        target: Optional[str] = None
        headers: list = []
        line = text
        if kind == "character":
            target = cur_char
            headers = [t for _, t in stack if _ >= 1][-1:]
        elif kind == "cobalt":
            target = cur_char
            headers = [t for _, t in stack if _ >= 1][-1:]
            headers = ["[코발트 프로토콜]"] + headers
        elif kind in ("trait", "skill"):
            if stack:
                target = stack[0][1]
                headers = [t for _, t in stack[1:]]
        elif kind in ("weapon", "armor"):
            base = [s for s in stack if s[0] == 1]
            if d == 1 or not base:
                target, line = split_name_stat(text)
                headers = []
            else:
                target = base[0][1]
                headers = [t for dd, t in stack if dd >= 2]
        if not target:
            continue
        ctype = classify_change(old_new[0], old_new[1], line)
        detail = " ".join(headers + [line]).strip()
        col.add(category, target, detail, ctype, secondary=(kind == "cobalt"))

    return col.result()


# --------------------------------------------------------------------------- #
# Top level
# --------------------------------------------------------------------------- #
def fetch_latest_patch_notes() -> Optional[dict]:
    """Fetch+parse the newest main patch note. Never raises; None on failure.

    Returns {version, releaseDate, sourceTitle, sourceUrl, entries}.
    """
    try:
        arts = find_patch_articles(max_pages=8)
        if not arts:
            return None
        meta = arts[0]
        html = fetch_article_html(meta["id"])
        if not html:
            return None
        title = parse_page_title(html) or meta["title"]
        date = parse_release_date(title, meta.get("createdAt")) or \
            parse_release_date(meta["title"], meta.get("createdAt"))
        return {
            "version": meta["version"],
            "releaseDate": date,
            "sourceTitle": title,
            "sourceUrl": meta["url"],
            "entries": parse_patch_html(html),
        }
    except Exception as exc:  # defensive: callers rely on graceful None
        log.warning("fetch_latest_patch_notes failed: %s", exc)
        return None
