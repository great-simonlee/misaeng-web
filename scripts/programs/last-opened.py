#!/usr/bin/python3
"""
last-opened.py — when did each program OPEN for applications in the previous cycle?
=====================================================================================

What it does
------------
For every program URL it lists Internet Archive (Wayback Machine) snapshots in a date window (CDX API),
fetches a handful of them politely, classifies each snapshot for the cycle you care about as

    before  – not open yet for the cycle (prior cycle still shown, "applications are closed", "will open",
              "check back", "opening soon" …)
    open    – open for the cycle ("applications are now open", "now accepting", an "Apply" link next to the
              cycle year, a job posting whose URL names the cycle and is live)
    after   – the cycle is over ("applications for the 2026 … are closed", next cycle mentioned)
    unknown – nothing usable on the page (JS-only pages such as Workday / Oracle / Phenom often end up here)

and narrows down (bisection) the first "open" snapshot after the last "before" snapshot. It prints a TSV of
CANDIDATES for a human to review:

    company  title  url  season  first_open_snapshot  last_closed_snapshot  gap_days  suggested_date
    confidence  source_url  evidence

Confidence (same rule as supabase/programs_last_opened_2026.sql):
    high   – last "before" and first "open" snapshots ≤ 10 days apart, or the page itself prints the date
    medium – ≤ 31 days apart
    low    – wider gap, or an "open" snapshot with no earlier "before" snapshot (date = first open snapshot)

How to use (next year: season 2027, window 2025-09-01 … 2027-05-31 by default)
--------------------------------------------------------------------------------
    /usr/bin/python3 scripts/programs/last-opened.py --seed supabase/programs_seed_2028.sql > candidates.tsv
    /usr/bin/python3 scripts/programs/last-opened.py --csv programs.csv --season 2027 > candidates.tsv
    # options: --from 20250901 --to 20270531   date window (default: Sep 1 two years before … May 31 of season)
    #          --only "Jane Street"             only rows whose company/title contains this text
    #          --max-fetch 7                    snapshot fetches per URL (default 7)
    #          --cache DIR                      keep CDX answers + fetched pages so a rerun costs nothing
    #          --log FILE.jsonl                 every classified snapshot with the text snippet that decided it
    CSV columns: company,title,url[,apply_url][,season]   (header row required; season = cycle year to look for,
    default = the year in the title minus one, e.g. "2027 Summer Analyst" → look for the 2026 cycle).
    Same-year openings (supabase/programs_last_opened_2026b.sql, 12-15): a CSV of the programs to fill with season=2027
    and --from 20250901 --to <today> finds the opening that happened this calendar year for next year's season.
    "Open" evidence also lists posting dates the page carries ("Date posted: …", "Posted 20-Jul-2026", JSON-LD
    datePosted) — check them by hand: Five Rings re-dates postings, D. E. Shaw's datePosted is the render time.
    Seed SQL: the values(...) rows of supabase/programs_seed_YYYY.sql (company_name, title, program_url, apply_url).
    URLs that name the title year (job postings like …-summer-2027-5890) are looked up by PREFIX with the previous
    year (…-summer-2026*), because last year's posting had a different URL.

Rules (read before you copy anything into SQL)
----------------------------------------------
  * Sources: the Wayback Machine, the firm's own dated announcements, then reputable public posts (news, university
    career centres, the firm's LinkedIn). NEVER use the-trackr.com, Adventis, WSO or any other third-party/paid
    tracker or spreadsheet compiled by others.
  * Never invent a date. If the output says nothing useful, leave last_opened_on null.
  * The classifier is a few regexes — open each source_url (and the snapshot before it) in a browser and confirm the
    page really shows the cycle opening before you write an UPDATE. Then write idempotent UPDATEs guarded by
    "last_opened_on is null" so staff edits survive (see supabase/programs_last_opened_2026.sql).
  * Be polite to archive.org: one request at a time, ≥5 s apart (--delay, minimum 5), back off on 502/503/504 (30 s,
    max 3 tries). A 429 (or 3 requests in a row refused (403) or given up) STOPS the run (exit 3) — never
    work around a block; rerun later with the same --cache and nothing already fetched is requested again.
    stdlib only, no third-party packages.
"""

import argparse
import csv
import datetime as dt
import gzip
import hashlib
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

UA = "MisaengJobsBot/1.0 (+https://misaeng.com; talent@misaeng.com)"
DELAY = 5.0
_last_request = 0.0


# ── HTTP (polite) ────────────────────────────────────────────────────────────────────────────────────────────────
def _gunzip(data):
    """Wayback's id_ snapshots keep the original Content-Encoding; undo gzip if present."""
    while data[:2] == b"\x1f\x8b":
        try:
            data = gzip.decompress(data)
        except Exception:
            break
    return data


class Blocked(Exception):
    """archive.org said 429 (or kept refusing) — stop the whole run, never work around it."""


_fails_in_a_row = 0


def fetch(url, cache_dir=None, max_bytes=4_000_000, tries=3):
    """GET url politely. Returns (status, bytes) or (None, b'') after giving up.
    Raises Blocked on 429, or after 3 requests in a row that were refused (403) or gave up (likely blocked)."""
    global _last_request, _fails_in_a_row
    key = None
    if cache_dir:
        key = os.path.join(cache_dir, hashlib.sha1(url.encode()).hexdigest() + ".gz")
        if os.path.exists(key):
            with gzip.open(key, "rb") as f:
                data = f.read()
            return 200, _gunzip(data)
    for attempt in range(tries):
        wait = DELAY - (time.time() - _last_request)
        if wait > 0:
            time.sleep(wait)
        _last_request = time.time()
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "identity"})
            with urllib.request.urlopen(req, timeout=60) as r:
                data = _gunzip(r.read(max_bytes))
                status = r.status
        except urllib.error.HTTPError as e:
            if e.code == 429:
                raise Blocked(f"HTTP {e.code} from {url[:90]}")
            if e.code == 403 and "archive.org" in url:
                # the Wayback excludes some sites (e.g. *.myworkdayjobs.com → 403 for that URL only); a real block
                # refuses everything, so stop after 3 refusals in a row
                _fails_in_a_row += 1
                if _fails_in_a_row >= 3:
                    raise Blocked(f"3 refusals in a row (last HTTP 403 from {url[:90]})")
                print(f"  ! 403 — archive.org excludes this URL ({url[:90]})", file=sys.stderr)
                return 403, b""
            if e.code in (503, 504, 502):
                print(f"  ! {e.code} — backing off 30 s ({url[:90]})", file=sys.stderr)
                time.sleep(30)
                continue
            _fails_in_a_row = 0
            return e.code, b""
        except Exception as e:  # timeouts, resets
            print(f"  ! {type(e).__name__} — retry in 30 s ({url[:90]})", file=sys.stderr)
            time.sleep(30)
            continue
        _fails_in_a_row = 0
        if cache_dir and status == 200:
            os.makedirs(cache_dir, exist_ok=True)
            with gzip.open(key, "wb") as f:
                f.write(data)
        return status, data
    _fails_in_a_row += 1
    if _fails_in_a_row >= 3:
        raise Blocked(f"3 requests in a row failed (last {url[:90]})")
    return None, b""


def cdx(url, frm, to, cache_dir=None, prefix=False):
    """Distinct (by digest) 200 snapshots of url between frm and to (YYYYMMDD) → [(timestamp, original)]."""
    q = {
        "url": url, "output": "json", "from": frm, "to": to,
        "fl": "timestamp,original,statuscode,digest", "filter": "statuscode:200", "collapse": "digest",
    }
    if prefix:
        q["matchType"] = "prefix"
    status, data = fetch("http://web.archive.org/cdx/search/cdx?" + urllib.parse.urlencode(q), cache_dir)
    if status != 200 or not data.strip():
        return []
    try:
        rows = json.loads(data)
    except ValueError:
        return []
    return [(r[0], r[1]) for r in rows[1:]]


# ── Inputs ───────────────────────────────────────────────────────────────────────────────────────────────────────
def _sql_values(row):
    """Split one SQL values tuple into python values (strings / None / raw tokens)."""
    out, i, n = [], 0, len(row)
    while i < n:
        c = row[i]
        if c == "'":
            j, buf = i + 1, []
            while j < n:
                if row[j] == "'" and j + 1 < n and row[j + 1] == "'":
                    buf.append("'"); j += 2; continue
                if row[j] == "'":
                    break
                buf.append(row[j]); j += 1
            out.append("".join(buf)); i = j + 1
        elif row.startswith("array[", i):
            j = row.index("]", i); out.append(row[i:j + 1]); i = j + 1
        elif c in " ,\t":
            i += 1
        else:
            m = re.match(r"[^,]+", row[i:]); tok = m.group(0).strip()
            out.append(None if tok.split("::")[0] == "null" else tok); i += len(m.group(0))
    return out


def read_seed(path):
    rows = []
    for line in open(path, encoding="utf-8"):
        s = line.strip()
        if not s.startswith("('"):
            continue
        body = s[1:]
        # cut the tuple at its closing paren (ignore trailing ", -- comment")
        depth, end, inq = 1, None, False
        for k, ch in enumerate(body):
            if ch == "'":
                inq = not inq
            elif not inq and ch == "(":
                depth += 1
            elif not inq and ch == ")":
                depth -= 1
                if depth == 0:
                    end = k; break
        v = _sql_values(body[:end])
        rows.append({"company": v[1], "title": v[2], "url": v[6], "apply_url": v[7], "season": None})
    return rows


def read_csv(path):
    rows = []
    with open(path, newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            rows.append({"company": r["company"], "title": r["title"], "url": r["url"],
                         "apply_url": (r.get("apply_url") or None), "season": int(r["season"]) if r.get("season") else None})
    return rows


def season_of(row):
    if row["season"]:
        return row["season"]
    m = re.search(r"(20\d\d)", row["title"])
    return (int(m.group(1)) - 1) if m else dt.date.today().year


# ── Classifier ───────────────────────────────────────────────────────────────────────────────────────────────────
OPEN_RE = re.compile(
    r"applications?\s+(?:are|is)\s+(?:now\s+|currently\s+)?(?:open|live)\b|now\s+accepting|currently\s+accepting"
    r"|accepting\s+applications|applications?\s+(?:have\s+)?(?:now\s+)?opened|open\s+for\s+applications"
    r"|\bapply\s+(?:now|today|here)\b|submit\s+(?:your|an)\s+application|applications?\s+now\s+open", re.I)
CLOSED_RE = re.compile(
    r"applications?\s+(?:are|is|have)\s+(?:now\s+)?(?:been\s+)?closed|no\s+longer\s+accepting|(?:will|to)\s+(?:re-?)?open"
    r"|check\s+back|not\s+(?:currently\s+|yet\s+)?(?:accepting|open)|\b(?:is|are)\s+(?:now\s+)?closed|opening\s+soon"
    r"|coming\s+soon|stay\s+tuned|(?:has|have)\s+closed|applications?\s+closed|will\s+be\s+(?:available|posted|live)"
    r"|no\s+(?:current\s+)?open(?:ings|\s+positions)"
    r"|applications?\s+(?:for\s+[^.]{0,80}?)?opens?\s+(?:on|in)\b", re.I)
DATE_RE = re.compile(
    r"\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?"
    r"|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(20\d\d))?", re.I)
MONTHS = {m: i + 1 for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"])}
BLOCK = re.compile(r"<(?:/?(?:p|div|li|h\d|br|tr|td|section|article|button|a|span|header|footer|ul|ol|table|nav)\b[^>]*)>", re.I)


def page_text(raw):
    s = raw.decode("utf-8", "replace")
    s = re.sub(r"(?is)<(script|style|noscript|svg|template)\b.*?</\1>", " ", s)
    s = re.sub(r"(?s)<!--.*?-->", " ", s)
    s = BLOCK.sub("\n", s)
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(s)
    lines = []
    for ln in s.split("\n"):
        ln = re.sub(r"\s+", " ", ln).strip()
        if ln:
            lines.extend(x.strip() for x in re.split(r"(?<=[.!?])\s+", ln) if x.strip())
    return lines


def apply_links(raw, season):
    """Anchors whose text says apply / register and whose href or text names the season → open evidence."""
    s = raw.decode("utf-8", "replace")
    hits = []
    for m in re.finditer(r"(?is)<a\b([^>]*)>(.*?)</a>", s):
        attrs, inner = m.group(1), re.sub(r"<[^>]+>|\s+", " ", m.group(2)).strip()
        href = re.search(r"href\s*=\s*[\"']([^\"']+)", attrs)
        href = href.group(1) if href else ""
        if len(inner) > 80 or re.search(r"[{};=]", inner):
            continue  # script text caught between anchors, not a link label
        if re.search(r"\bapply\b|\bregister\b|\bapplications?\s+(?:is\s+|are\s+)?(?:open|now)", inner, re.I) and (str(season) in href or str(season) in inner):
            hits.append(f"link '{inner[:60]}' → {href[:120]}")
    return hits


def posted_dates(raw):
    """Posting dates the page itself carries: JSON-LD "datePosted", <time datetime>, "Date posted: Jan. 15, 2026",
    "Posted 20-Jul-2026". Review hint only — some firms re-date postings, and some datePosted values are render times."""
    s = raw.decode("utf-8", "replace")
    out = re.findall(r'"datePosted"\s*:\s*"(20\d\d-\d\d?-\d\d?)', s)
    out += re.findall(r"(?i)date\s*posted:?\s*(?:<[^>]+>\s*)*([A-Z][a-z]{2,8}\.*\s+\d{1,2},\s+20\d\d)", s)
    out += re.findall(r"\bPosted\s+(\d{1,2}-[A-Z][a-z]{2}-20\d\d)", s)
    return list(dict.fromkeys(out))[:3]


def classify(raw, season, url_names_season=False, snap_year=None):
    """→ (state, evidence, printed_open_date|None).  state ∈ before/open/after/unknown.
    printed_open_date = a date printed next to "will open" (year-less dates take the snapshot's year)."""
    Y, prev, nxt = str(season), str(season - 1), str(season + 1)
    lines = page_text(raw)
    # ignore footers ("© 2026 …", "All rights reserved") — the copyright year is not the cycle
    lines = [ln for ln in lines if not re.search(r"(?i)©|&copy|copyright|all rights reserved", ln)]
    whole = " ".join(lines)
    cyc = r"(?:summer|class(?:\s+of)?|program(?:me)?s?|internships?|interns?|analysts?|associates?|graduates?|season|cycle|recruiting|insight|fall|spring)"
    def names_cycle(year):
        return bool(re.search(rf"(?i)\b{cyc}\s+(?:of\s+)?{year}\b|\b{year}[\s-]+(?:\w+\s+){{0,3}}{cyc}\b", whole))
    opens_y, opens_gen, before, after, printed = [], [], [], [], None
    before_y = []  # "Applications for 2026 … will open on …" — explicit, beats a generic "Apply" button
    for ln in lines:
        if len(ln) > 600:
            ln = ln[:600]
        years = set(re.findall(r"\b(20\d\d)\b", ln))
        o, c = OPEN_RE.search(ln), CLOSED_RE.search(ln)
        if o and re.search(r"(?i)\b(?:when|whether|once|if|before)\s+(?:the\s+)?applications?\s+(?:are|is)\s+open", ln):
            o = None  # "learn when applications are open" is not an opening
        if c:
            if nxt in years and Y not in years:
                after.append(ln)
            elif Y in years and re.search(r"closed|no\s+longer", c.group(0), re.I):
                after.append(ln)
            else:
                before.append(ln)
                if Y in years:
                    before_y.append(ln)
                if Y in years or not years or years <= {prev, nxt}:
                    d = DATE_RE.search(ln)
                    yr = int(d.group(3)) if d and d.group(3) else snap_year
                    if d and yr and re.search(r"\bopen", ln, re.I) and not re.search(r"(?i)clos|deadline|due", ln[:d.start()][-40:]):
                        try:
                            printed = dt.date(yr, MONTHS[d.group(1)[:3].lower()], int(d.group(2)))
                        except ValueError:
                            pass
        elif o:
            if Y in years:
                opens_y.append(ln)
            elif years and years <= {prev} | {str(int(prev) - 1)}:
                before.append(ln)  # prior cycle open → this cycle not open yet
            elif nxt in years:
                after.append(ln)
            else:
                opens_gen.append(ln)
    links = apply_links(raw, season)
    if opens_y or links:
        return "open", (opens_y + links)[0][:240], printed
    if before_y:
        return "before", before_y[0][:240], printed
    if url_names_season and not before:
        if lines and not re.search(r"(?i)page not found|404|no longer (?:available|active)|position has been filled", whole):
            return "open", "job posting for the cycle is live (URL names the cycle)", printed
    if after and not opens_gen:
        return "after", after[0][:240], printed
    if before and not opens_gen:
        return "before", before[0][:240], printed
    if opens_gen:
        has_y, has_next, has_prev = names_cycle(Y), names_cycle(nxt), names_cycle(prev)
        if has_y and not has_next:
            return "open", opens_gen[0][:240] + f"  [page names the {Y} cycle]", printed
        if has_prev and not has_y:
            return "before", opens_gen[0][:240] + f"  [page names {prev} cycle]", printed
        return "unknown", "generic open, cycle unclear: " + opens_gen[0][:200], printed
    return "unknown", "", printed


# ── Search ───────────────────────────────────────────────────────────────────────────────────────────────────────
def tsdate(ts):
    return dt.date(int(ts[:4]), int(ts[4:6]), int(ts[6:8]))


def snapshots_for(url, title_year, season, frm, to, cache):
    """Return (snapshots, url_names_season). Year-in-URL postings are looked up by prefix with the season year."""
    if title_year and str(title_year) in url:
        i = url.index(str(title_year))
        pre = url[:i] + str(season)
        pre = re.sub(r"^https?://(www\.)?", "", pre)
        snaps = cdx(pre, frm, to, cache, prefix=True)
        # keep the most common original URL (the posting itself, not its query-string variants)
        counts = {}
        for ts, orig in snaps:
            base = orig.split("?")[0].rstrip("/")
            counts[base] = counts.get(base, 0) + 1
        if not counts:
            return [], True
        best = max(counts, key=counts.get)
        return [(ts, o) for ts, o in snaps if o.split("?")[0].rstrip("/") == best], True
    snaps = cdx(url, frm, to, cache)
    if not snaps:
        alt = url[:-1] if url.endswith("/") else url + "/"
        snaps = cdx(alt, frm, to, cache)
    return snaps, False


def search(url, title_year, season, frm, to, cache, max_fetch, log):
    snaps, names_season = snapshots_for(url, title_year, season, frm, to, cache)
    # one per day is plenty
    seen, daily = set(), []
    for ts, orig in snaps:
        if ts[:8] not in seen:
            seen.add(ts[:8]); daily.append((ts, orig))
    res = {"n_snapshots": len(daily)}
    if not daily:
        return res
    states = {}

    def look(i):
        if i in states:
            return states[i]
        ts, orig = daily[i]
        status, raw = fetch(f"http://web.archive.org/web/{ts}id_/{orig}", cache)
        st = classify(raw, season, names_season, int(ts[:4])) if status == 200 else ("unknown", f"HTTP {status}", None)
        if st[0] == "open" and (pd := posted_dates(raw)):
            st = (st[0], st[1] + f"  [page posted date(s): {', '.join(pd)}]", st[2])
        states[i] = st
        if log:
            log.write(json.dumps({"url": url, "ts": ts, "orig": orig, "state": st[0], "evidence": st[1],
                                  "printed": str(st[2]) if st[2] else None}) + "\n"); log.flush()
        return st

    n = len(daily)
    probes = sorted({0, n - 1} | {round(k * (n - 1) / 4) for k in range(1, 4)}) if n > 1 else [0]
    budget = max_fetch
    for i in probes:
        if budget <= 0:
            break
        look(i); budget -= 1
    opened = [i for i in sorted(states) if states[i][0] == "open"]
    if not opened:
        # an "after" probe right behind a "before" one → the open phase may hide between them
        idx = sorted(states)
        for a, b in zip(idx, idx[1:]):
            if states[a][0] in ("before", "unknown") and states[b][0] == "after" and budget > 0:
                lo, hi = a, b
                while hi - lo > 1 and budget > 0:
                    mid = (lo + hi) // 2
                    s = look(mid)[0]; budget -= 1
                    if s == "open":
                        hi = mid; break
                    if s == "after":
                        hi = mid
                    else:
                        lo = mid
                break
        opened = [i for i in sorted(states) if states[i][0] == "open"]
    if not opened:
        res["states"] = {daily[i][0]: states[i][0] for i in sorted(states)}
        # no "open" snapshot, but the page announced the date in advance ("… will open on September 10, 2025")
        ann = [i for i in sorted(states) if states[i][2]]
        if ann:
            i = ann[-1]
            res["announced"] = {"date": states[i][2], "ts": daily[i][0], "orig": daily[i][1], "evidence": states[i][1]}
        return res
    first = opened[0]
    prior = [i for i in sorted(states) if i < first and states[i][0] in ("before", "unknown", "after")]
    lo = prior[-1] if prior else None
    hi = first
    while lo is not None and hi - lo > 1 and budget > 0:
        mid = (lo + hi) // 2
        s = look(mid)[0]; budget -= 1
        if s == "open":
            hi = mid
        else:
            lo = mid
    # last real "before" (not unknown) snapshot strictly before hi
    real_before = [i for i in sorted(states) if i < hi and states[i][0] == "before"]
    lc = real_before[-1] if real_before else None
    fo_ts, fo_orig = daily[hi]
    res.update({"first_open": fo_ts, "first_open_orig": fo_orig, "evidence": states[hi][1],
                "last_closed": daily[lc][0] if lc is not None else None,
                "printed": next((states[i][2] for i in sorted(states) if states[i][2]), None),
                "states": {daily[i][0]: states[i][0] for i in sorted(states)}})
    fo = tsdate(fo_ts)
    if res["printed"] and (res["last_closed"] is None or res["printed"] >= tsdate(res["last_closed"])) and res["printed"] <= fo:
        res.update(suggested=res["printed"], confidence="high", gap=None)
    elif lc is not None:
        gap = (fo - tsdate(daily[lc][0])).days
        res.update(gap=gap, suggested=fo, confidence="high" if gap <= 10 else "medium" if gap <= 31 else "low")
    else:
        res.update(gap=None, suggested=fo, confidence="low")
    return res


def main():
    global DELAY
    ap = argparse.ArgumentParser(description="Find when programs opened last cycle (Wayback Machine). See docstring.")
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--seed"); g.add_argument("--csv")
    ap.add_argument("--season", type=int, help="cycle year to look for (default: title year − 1)")
    ap.add_argument("--from", dest="frm"); ap.add_argument("--to")
    ap.add_argument("--only"); ap.add_argument("--max-fetch", type=int, default=7)
    ap.add_argument("--cache"); ap.add_argument("--log"); ap.add_argument("--delay", type=float, default=5.0)
    ap.add_argument("--no-apply-url", action="store_true", help="skip apply_url lookups")
    a = ap.parse_args()
    DELAY = max(5.0, a.delay)
    rows = read_seed(a.seed) if a.seed else read_csv(a.csv)
    if a.season:
        for r in rows:
            r["season"] = a.season
    if a.only:
        rows = [r for r in rows if a.only.lower() in (r["company"] + " " + r["title"]).lower()]
    log = open(a.log, "a", encoding="utf-8") if a.log else None
    cols = ["company", "title", "url", "season", "first_open_snapshot", "last_closed_snapshot", "gap_days",
            "suggested_date", "confidence", "source_url", "evidence"]
    print("\t".join(cols)); sys.stdout.flush()
    done = {}
    try:
        run(rows, a, log, done)
    except Blocked as e:
        print(f"STOPPED — archive.org block: {e}. Rerun later with the same --cache.", file=sys.stderr)
        sys.exit(3)


def run(rows, a, log, done):
    for r in rows:
        season = season_of(r)
        m = re.search(r"(20\d\d)", r["title"]); title_year = int(m.group(1)) if m else None
        frm = a.frm or f"{season - 2}0901"
        to = a.to or f"{season}0531"
        best = None
        for u in [r["url"]] + ([r["apply_url"]] if r["apply_url"] and not a.no_apply_url else []):
            k = (u, season, frm, to)
            if k not in done:
                print(f"· {r['company']} — {u}", file=sys.stderr)
                done[k] = search(u, title_year, season, frm, to, a.cache, a.max_fetch, log)
                print(f"    {done[k].get('n_snapshots', 0)} snapshots, states {done[k].get('states')}", file=sys.stderr)
            res = done[k]
            if res.get("first_open") and (best is None or res["first_open"] < best["first_open"]):
                best = res
        if best:
            src = f"https://web.archive.org/web/{best['first_open']}/{best['first_open_orig']}"
            out = [r["company"], r["title"], r["url"], season, tsdate(best["first_open"]),
                   tsdate(best["last_closed"]) if best["last_closed"] else "", best["gap"] if best["gap"] is not None else "",
                   best["suggested"], best["confidence"], src, best["evidence"].replace("\t", " ")]
        else:
            ann = next((done[k]["announced"] for k in done if k[0] in (r["url"], r["apply_url"]) and k[1] == season
                        and done[k].get("announced")), None)
            if ann:  # stated in advance on the firm's page, opening itself not captured → medium at best
                src = f"https://web.archive.org/web/{ann['ts']}/{ann['orig']}"
                out = [r["company"], r["title"], r["url"], season, "", tsdate(ann["ts"]), "", ann["date"], "medium", src,
                       "announced in advance: " + ann["evidence"].replace("\t", " ")]
            else:
                out = [r["company"], r["title"], r["url"], season, "", "", "", "", "", "", "not found"]
        print("\t".join(str(x) for x in out)); sys.stdout.flush()


if __name__ == "__main__":
    main()
