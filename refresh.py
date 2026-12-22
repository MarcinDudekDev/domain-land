#!/usr/bin/env python3
"""Measure the domains in config.json and add today's numbers to map-data.js, which map.html reads.

Run it once a day. A second run on the same day replaces that day's numbers. Pages, dates and
lands that could not be read keep their last known value. If no site answers, or the analytics
service fails, nothing is written and the exit code is 1.

Needs Python 3.10+ and curl. Uses whois when it is installed, otherwise the RDAP web service.
"""
import argparse
import concurrent.futures as cf
import datetime as dt
import gzip
import json
import os
import re
import shutil
import statistics
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

import lands

HERE = Path(__file__).resolve().parent
HEAD = "window.DOMAIN_LAND="
UA = "Mozilla/5.0 (compatible; domain-land)"
KEEP_DAYS = 400
MONTH = dt.timedelta(days=30)
NAME = re.compile(r"(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}")
LANDS = re.findall(r"(\w+): \['", (HERE / "src/places.js").read_text())
DATE = r"\s*:?\s*(\d{4})[-./](\d\d)[-./](\d\d)"


def fetch(url, headers=None, body=None, limit=30_000_000):
    head = {"User-Agent": UA} | (headers or {}) | ({"Content-Type": "application/json"} if body else {})
    req = urllib.request.Request(url, json.dumps(body).encode() if body else None, head)
    with urllib.request.urlopen(req, timeout=20) as r:
        raw = r.read(limit)
    return gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw


# --- settings and storage

def settings(path):
    """(domains, analytics) from config.json; stops with a readable message when it is wrong."""
    try:
        config = json.loads(path.read_text())
    except FileNotFoundError:
        sys.exit(f"{path} is missing. Copy config.example.json to config.json and list your domains.")
    except ValueError as e:
        sys.exit(f"{path} is not valid JSON: {e}")
    rows, seen = [], set()
    for entry in config.get("domains") or []:
        row = {"domain": entry} if isinstance(entry, str) else dict(entry)
        name = row["domain"] = str(row.get("domain", "")).strip().lower().removeprefix("www.")
        if not NAME.fullmatch(name):
            sys.exit(f"Not a domain name: {name!r}. Write it without https:// or a path; use the xn-- form for accents.")
        if name in seen:
            sys.exit(f"{name} is listed twice.")
        if row.get("land") and row["land"] not in LANDS:
            sys.exit(f"Unknown land {row['land']!r} for {name}. Use one of: {', '.join(LANDS)}")
        seen.add(name)
        rows.append(row)
    if not rows:
        sys.exit(f"{path} lists no domains.")
    return rows, config.get("analytics") or {"type": "none"}


def load(path):
    return json.loads(path.read_text().removeprefix(HEAD).rstrip().rstrip(";"))["days"] if path.exists() else []


def save(path, domains, days):
    shown = [{k: r[k] for k in ("domain", "land") if r.get(k)} for r in domains]
    text = HEAD + json.dumps({"domains": shown, "days": days[-KEEP_DAYS:]}, separators=(",", ":")) + ";\n"
    draft = path.with_suffix(".tmp")
    draft.write_text(text)
    draft.replace(path)  # the page never sees half a file


# --- what can be measured from outside, without any access

def response(domain):
    """(answers, median ms to the first byte of 5 tries)."""
    times = []
    for _ in range(5):
        done = subprocess.run(["curl", "-sL", "-A", UA, "-o", os.devnull, "-m", "12", "-w", "%{http_code} %{time_starttransfer}", f"https://{domain}"], capture_output=True, text=True)
        code, first = done.stdout.split()
        if done.returncode == 0 and int(code) < 500:
            times.append(float(first) * 1000)
    return bool(times), round(statistics.median(times)) if times else None


def pages(domain):
    """Number of URLs in the sitemap, or None when there is none. Follows one level of index."""
    roots = []
    try:
        roots = re.findall(r"(?im)^sitemap:\s*(\S+)", fetch(f"https://{domain}/robots.txt").decode("utf8", "ignore"))
    except (OSError, ValueError):
        pass
    for root in roots or [f"https://{domain}/sitemap.xml", f"https://{domain}/sitemap_index.xml"]:
        try:
            xml = fetch(root).decode("utf8", "ignore")
        except (OSError, ValueError):
            continue
        locs = re.findall(r"<loc>\s*(?:<!\[CDATA\[)?\s*(https?://[^<\]\s]+)", xml)
        if "<sitemapindex" not in xml:
            if "<urlset" in xml:
                return len(locs)
            continue
        total = 0
        for loc in locs[:40]:
            try:
                total += fetch(loc).count(b"<loc>")
            except (OSError, ValueError):
                pass
        return total
    return None


def home(domain):
    """(land, the words that decided) from the homepage; (None, []) when it does not answer."""
    try:
        with urllib.request.urlopen(urllib.request.Request(f"https://{domain}", headers={"User-Agent": UA}), timeout=20) as r:
            page, host = r.read(800_000), urllib.parse.urlparse(r.url).hostname or ""
    except (OSError, ValueError):
        return None, []
    return lands.choose(domain, page.decode("utf8", "ignore"), not (host == domain or host.endswith("." + domain)))


def dates(domain):
    """(created, expires) as ISO dates, from whois or else the registry's RDAP service."""
    out = ""
    if shutil.which("whois"):
        try:
            out = subprocess.run(["whois", domain], capture_output=True, text=True, errors="ignore", timeout=25).stdout
        except subprocess.TimeoutExpired:
            pass

    def pick(words):
        # whois may print the record of the ending itself first, so the domain's date is the last match
        found = re.findall(f"(?:{words}){DATE}", out, re.I)
        return "-".join(found[-1]) if found else None

    created, expires = pick("creation date|created"), pick("registry expiry date|expiration date|renewal date|expires")
    if expires:
        return created, expires
    try:
        events = {e["eventAction"]: e["eventDate"][:10] for e in json.loads(fetch(f"https://rdap.org/domain/{domain}"))["events"]}
    except (OSError, ValueError, KeyError, TypeError):
        return None, None
    return events.get("registration"), events.get("expiration")


# --- visitors: each function returns {domain: (last 30 days, the 30 days before)} for the tracked ones

def secret(name):
    return os.environ.get(name) or sys.exit(f"The environment variable {name} is not set.")


def umami(config, mine):
    url = config.get("url", "https://api.umami.is/v1").rstrip("/")
    if config.get("username"):  # self-hosted
        url += "/api"
        login = {"username": config["username"], "password": secret("UMAMI_PASSWORD")}
        head = {"Authorization": "Bearer " + json.loads(fetch(url + "/auth/login", body=login))["token"]}
    else:  # Umami Cloud
        head = {"x-umami-api-key": secret("UMAMI_API_KEY")}
    sites = json.loads(fetch(url + "/websites?pageSize=500", head))
    sites = sites["data"] if isinstance(sites, dict) else sites
    now, month = int(time.time() * 1000), int(MONTH.total_seconds() * 1000)

    def count(site, start, end):
        v = json.loads(fetch(f"{url}/websites/{site['id']}/stats?startAt={start}&endAt={end}", head))["visitors"]
        return v["value"] if isinstance(v, dict) else v  # Umami 2 and 3 answer differently

    ours = {}
    for s in sites:
        name = (s.get("domain") or "").lower().removeprefix("www.")
        if name in mine:
            ours[name] = s
    with cf.ThreadPoolExecutor(6) as pool:
        return dict(zip(ours, pool.map(lambda s: (count(s, now - month, now), count(s, now - 2 * month, now - month)), ours.values())))


def plausible(config, mine):
    url, head = config.get("url", "https://plausible.io").rstrip("/"), {"Authorization": "Bearer " + secret("PLAUSIBLE_API_KEY")}
    today = dt.date.today()

    def count(site, start, end):
        body = {"site_id": site, "metrics": ["visitors"], "date_range": [start.isoformat(), end.isoformat()]}
        rows = json.loads(fetch(url + "/api/v2/query", head, body))["results"]
        return rows[0]["metrics"][0] if rows else 0

    day = dt.timedelta(days=1)
    return {d: (count(d, today - MONTH + day, today), count(d, today - 2 * MONTH + day, today - MONTH)) for d in config.get("sites") or mine}


ANALYTICS = {"none": lambda config, mine: {}, "umami": umami, "plausible": plausible}


def main():
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--config", type=Path, default=HERE / "config.json")
    args.add_argument("--out", type=Path, default=HERE / "map-data.js")
    args = args.parse_args()
    domains, analytics = settings(args.config)
    counter = ANALYTICS.get(analytics.get("type", "none")) or sys.exit(f"Unknown analytics type {analytics['type']!r}. Use one of: {', '.join(ANALYTICS)}")
    today, days, names = dt.date.today().isoformat(), load(args.out), [r["domain"] for r in domains]
    last = days[-1]["domains"] if days else {}

    try:
        seen = counter(analytics, set(names))
    except (OSError, ValueError, KeyError) as e:  # an old map is better than wrong numbers under today's date
        sys.exit(f"{today}: {analytics['type']} failed, nothing written: {e!r}")
    with cf.ThreadPoolExecutor(6) as pool:
        speed, size, when, looks = (dict(zip(names, pool.map(f, names))) for f in (response, pages, dates, home))
    if not any(up for up, _ in speed.values()):
        sys.exit(f"{today}: no site answered, so the fault is probably here; nothing written")

    rows = {}
    for r in domains:
        d = r["domain"]
        old, (now, before) = last.get(d, {}), seen.get(d, (None, None))
        # A land stays once the site has said what it is about, so the map does not change under its owner.
        land, why = (old["land"], old["why"]) if old.get("why") else looks[d] if looks[d][0] else (old.get("land"), [])
        rows[d] = {"land": land, "why": why, "up": speed[d][0], "ttfb": speed[d][1], "visitors": now, "before": before, "rating": r.get("rating"),
                   "pages": old.get("pages") if size[d] is None else size[d],
                   "created": when[d][0] or old.get("created"), "expires": when[d][1] or old.get("expires")}
    save(args.out, domains, [x for x in days if x["day"] != today] + [{"day": today, "domains": rows}])
    down = [d for d in names if not rows[d]["up"]]
    print(f"{today}: {len(rows)} domains, {len(seen)} with visitors, down: {', '.join(down) or 'none'}")
    for d in names:
        if not rows[d]["expires"]:
            print(f"  no expiry date for {d}")


if __name__ == "__main__":
    main()
