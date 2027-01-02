"""
IPL Daily Auto-Updater
======================
- Updates squads, fixtures, results and playoff teams from Wikipedia
- Auto-updates match statuses (completed / live / upcoming)
- Writes the current season to seasons/<year>.json and public/seasons/<year>.js
- Also pushes to Firebase Realtime Database (optional, skipped gracefully if auth fails)

Schedule: Run daily via Windows Task Scheduler (setup_auto_update.ps1)
"""

import os
import sys
import json
import datetime
import re
import time
import logging

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
LOG_FILE = os.path.join(BASE_DIR, "daily_update.log")

import io

_handlers = [logging.FileHandler(LOG_FILE, encoding="utf-8")]
if sys.stdout:  # there is none under pythonw, which the scheduled task uses so that no window opens
    _handlers.append(logging.StreamHandler(io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")))

logging.basicConfig(
    level=logging.INFO,
    format="[%(asctime)s] %(levelname)s  %(message)s",
    handlers=_handlers,
)
log = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Dependencies check
# ---------------------------------------------------------------------------
try:
    import requests
except ImportError:
    log.error("Missing dependencies. Run:  pip install -r requirements.txt")
    sys.exit(1)

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------
# Everything comes from Wikipedia's season pages (the README says what to change each year).
# Only this season is updated. 2026 is finished, and stays in data.js and matches.js.
SEASON      = "2027"
SEASON_JSON = os.path.join(BASE_DIR, "seasons", f"{SEASON}.json")
SEASON_JS   = os.path.join(BASE_DIR, "public", "seasons", f"{SEASON}.js")
WIKI_API    = "https://en.wikipedia.org/w/api.php"
WIKI_PAGE   = f"{SEASON} Indian Premier League"
MIN_PLAYERS = 18  # smallest squad the IPL allows
IST         = datetime.timezone(datetime.timedelta(hours=5, minutes=30))

# IPL team mapping: team name → app config
TEAM_CONFIG = {
    "Chennai Super Kings":        {"id": "csk",  "shortName": "CSK",  "color": "#FDB913", "logo": "https://documents.iplt20.com/ipl/CSK/Logos/Logooutline/CSKoutline.png"},
    "Delhi Capitals":             {"id": "dc",   "shortName": "DC",   "color": "#004C93", "logo": "https://documents.iplt20.com/ipl/DC/Logos/LogoOutline/DCoutline.png"},
    "Gujarat Titans":             {"id": "gt",   "shortName": "GT",   "color": "#1C2F4C", "logo": "https://documents.iplt20.com/ipl/GT/Logos/Logooutline/GToutline.png"},
    "Kolkata Knight Riders":      {"id": "kkr",  "shortName": "KKR",  "color": "#3A225D", "logo": "https://documents.iplt20.com/ipl/KKR/Logos/Logooutline/KKRoutline.png"},
    "Lucknow Super Giants":       {"id": "lsg",  "shortName": "LSG",  "color": "#00A1E4", "logo": "https://documents.iplt20.com/ipl/LSG/Logos/Logooutline/LSGoutline.png"},
    "Mumbai Indians":             {"id": "mi",   "shortName": "MI",   "color": "#004BA0", "logo": "https://documents.iplt20.com/ipl/MI/Logos/Logooutline/MIoutline.png"},
    "Punjab Kings":               {"id": "pbks", "shortName": "PBKS", "color": "#ED1B24", "logo": "https://documents.iplt20.com/ipl/PBKS/Logos/Logooutline/PBKSoutline.png"},
    "Rajasthan Royals":           {"id": "rr",   "shortName": "RR",   "color": "#EA1A85", "logo": "https://documents.iplt20.com/ipl/RR/Logos/Logooutline/RRoutline.png"},
    "Royal Challengers Bengaluru":{"id": "rcb",  "shortName": "RCB",  "color": "#EC1C24", "logo": "https://documents.iplt20.com/ipl/RCB/Logos/Logooutline/RCBoutline.png"},
    "Royal Challengers Bangalore":{"id": "rcb",  "shortName": "RCB",  "color": "#EC1C24", "logo": "https://documents.iplt20.com/ipl/RCB/Logos/Logooutline/RCBoutline.png"},
    "Sunrisers Hyderabad":        {"id": "srh",  "shortName": "SRH",  "color": "#FF822A", "logo": "https://documents.iplt20.com/ipl/SRH/Logos/Logooutline/SRHoutline.png"},
}

# Wikipedia country codes that differ from the ones the app uses
COUNTRY_CODES = {"SA": "RSA", "WIN": "WI"}


# ---------------------------------------------------------------------------
# Wikipedia helpers
# ---------------------------------------------------------------------------

def wiki_pages(titles: list, lead_only: bool = False) -> dict:
    """Wikitext of each page that exists, keyed by the title asked for (50 pages per request)."""
    pages = {}
    for i in range(0, len(titles), 50):
        batch = titles[i:i + 50]
        params = {"action": "query", "prop": "revisions", "rvprop": "content", "rvslots": "main",
                  "redirects": 1, "format": "json", "formatversion": 2, "titles": "|".join(batch)}
        if lead_only:
            params["rvsection"] = 0
        for attempt in range(3):
            resp = requests.post(WIKI_API, data=params, timeout=30,
                                 headers={"User-Agent": "ipl-squad-builder-updater/1.0"})
            if resp.status_code != 429:
                break
            time.sleep(min(int(resp.headers.get("Retry-After", 10)), 60))
        resp.raise_for_status()
        query = resp.json()["query"]
        text = {p["title"]: p["revisions"][0]["slots"]["main"]["content"]
                for p in query["pages"] if "revisions" in p}
        renamed = {r["from"]: r["to"] for r in query.get("normalized", []) + query.get("redirects", [])}
        for title in batch:
            target = title
            while target in renamed:
                target = renamed.pop(target)
            if target in text:
                pages[title] = text[target]
    return pages


def _plain(text: str) -> str:
    """Wikitext to plain text. Anyone can edit Wikipedia, so nothing that could act as HTML is let through."""
    text = re.sub(r"<ref[^>]*/>|<ref.*?</ref>|<!--.*?-->", "", text, flags=re.S)
    text = re.sub(r"\{\{[^{}]*\}\}", "", text)
    text = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", text)
    text = re.sub(r"<[^>]*>", "", text)
    return re.sub(r"'{2,}|[<>\"]", "", text).strip()


# ---------------------------------------------------------------------------
# Part 1: Squads
# ---------------------------------------------------------------------------

def parse_squad(wikitext: str) -> list:
    """Players in a team page's Squad table, leaving out those who withdrew."""
    table = re.search(r"^==\s*Squad\s*==.*?^\{\|(.*?)^\|\}", wikitext, flags=re.S | re.M)
    players = []
    for row in re.split(r"^\|-.*$", table.group(1), flags=re.M)[1:] if table else []:
        cells = row.split("||")
        country = re.search(r"\{\{cr\w*\|(\w+)", row)
        if len(cells) < 6 or not country or "{{dagger}}" in row:
            continue
        link = re.search(r"\[\[([^|\]]+)", cells[1])
        players.append({
            "name": _plain(cells[1]),
            "page": link.group(1) if link else None,
            "nationality": COUNTRY_CODES.get(country.group(1), country.group(1)),
            "bowls": "{{N/A" not in cells[5],
        })
    return players


def parse_role(text: str) -> str | None:
    text = text.lower()
    if "keeper" in text:
        return "wicketkeeper"
    if re.search(r"all[- ]?round", text):
        return "all-rounder"
    if "bowl" in text:
        return "bowler"
    if "bat" in text:
        return "batsman"
    return None


def player_role(player: dict, leads: dict) -> str:
    """The role on the player's own page, or a guess for players without one."""
    infobox = re.search(r"^\s*\|\s*role\s*=(.*)$", leads.get(player["page"], ""), flags=re.M)
    role = parse_role(_plain(infobox.group(1))) if infobox else None
    if not role:
        role = "bowler" if player["bowls"] else "batsman"
        log.info(f"   [GUESS] {player['name']}: {role}")
    return role


def fetch_squads(stored_teams: list) -> list | None:
    """
    Current squads, or None if they cannot be read. A team whose page is missing or
    incomplete keeps its stored squad: these pages are only written as the season nears.
    Known players keep everything stored about them, such as id, role and price, and teams keep
    their list of players who left. The roles in the season's json file were checked against
    several sources, so correct a wrong one there; only new players are looked up.
    """
    log.info("[NET] Fetching squads from Wikipedia...")
    configs = {cfg["id"]: (name, cfg) for name, cfg in reversed(TEAM_CONFIG.items())}
    try:
        titles = {team_id: f"{SEASON} {name} season" for team_id, (name, _) in configs.items()}
        pages = wiki_pages(list(titles.values()))
        squads = {team_id: parse_squad(pages.get(title, "")) for team_id, title in titles.items()}
        stored = {t["id"]: t for t in stored_teams}
        unread = sorted(team_id for team_id, players in squads.items() if len(players) < MIN_PLAYERS)
        if unread:
            log.info(f"[INFO] No squad on Wikipedia yet, keeping the stored one: {', '.join(unread)}")
        if any(team_id not in stored for team_id in unread):
            return None
        known = {(t["id"], p["name"]): p for t in stored_teams for p in t["players"]}
        new_pages = {p["page"] for team_id, players in squads.items() for p in players
                     if p["page"] and team_id not in unread and (team_id, p["name"]) not in known}
        leads = wiki_pages(sorted(new_pages), lead_only=True)
    except Exception as e:
        log.warning(f"[WARN] Could not fetch the squads: {e}")
        return None

    teams = []
    for team_id in sorted(configs):
        if team_id in unread:
            teams.append(stored[team_id])
            continue
        name, cfg = configs[team_id]
        next_number = max((int(p["id"].split("-")[1]) for (t, _), p in known.items() if t == team_id), default=0) + 1
        players = []
        for player in squads[team_id]:
            old = known.get((team_id, player["name"]))
            if old:
                players.append({**old, "nationality": player["nationality"]})
                continue
            players.append({
                "id": f"{team_id}-{next_number}",
                "name": player["name"],
                "role": player_role(player, leads),
                "nationality": player["nationality"],
            })
            next_number += 1
        before = {p["name"] for p in stored.get(team_id, {"players": []})["players"]}
        after = {p["name"] for p in players}
        if before and before != after:
            log.info(f"   [SQUAD] {team_id}: in {sorted(after - before)}, out {sorted(before - after)}")
        teams.append({**stored.get(team_id, {}), "id": team_id, "name": name, "shortName": cfg["shortName"],
                      "color": cfg["color"], "logo": cfg["logo"], "players": players})
    log.info(f"[OK] {len(teams)} squads, {sum(len(t['players']) for t in teams)} players.")
    return teams


# ---------------------------------------------------------------------------
# Part 2: Fixtures and results
# ---------------------------------------------------------------------------

def _match_blocks(wikitext: str):
    """Yield each {{Single-innings cricket match ...}} template, including nested ones."""
    for start in re.finditer(r"\{\{Single-innings cricket match", wikitext):
        depth = 0
        for brace in re.finditer(r"\{\{|\}\}", wikitext[start.start():]):
            depth += 1 if brace.group() == "{{" else -1
            if depth == 0:
                yield wikitext[start.start():start.start() + brace.end()]
                break


def _short_name(text: str) -> str:
    for name, cfg in TEAM_CONFIG.items():
        if name in text:
            return cfg["shortName"]
    return "TBA"


def _parse_result(fields: dict) -> dict | None:
    summary = _plain(fields.get("result", ""))
    if not summary:
        return None
    winner = None  # stays None for a washed-out match
    for name, cfg in TEAM_CONFIG.items():
        if f"{name} won" in summary:
            winner = cfg["shortName"]
        summary = summary.replace(name, cfg["shortName"])
    potm = re.match(r"(.+?)\s*\((.+)\)$", _plain(fields.get("motm", "")))
    return {
        "winner": winner,
        "team1Score": _plain(fields.get("score1", "")).replace(" overs)", " ov)"),
        "team2Score": _plain(fields.get("score2", "")).replace(" overs)", " ov)"),
        "summary": summary,
        "potm": potm.group(1) if potm else None,
        "potmTeam": _short_name(potm.group(2)) if potm else None,
    }


def parse_schedule(wikitext: str) -> list:
    matches = []
    for number, block in enumerate(_match_blocks(wikitext), start=1):
        fields = dict(re.findall(r"^\|[ \t]*(\w+)[ \t]*=[ \t]*(.*)$", block, flags=re.M))
        date = re.search(r"(\d{4})\|(\d{1,2})\|(\d{1,2})", fields.get("date", ""))
        if not date:
            continue
        label = _plain(fields.get("round", ""))
        league = label.startswith("Match")
        match = {
            "id": int(SEASON) * 1000 + number,  # votes and saved teams use it, so it must differ every season
            "matchNumber": number,
            "date": "{}-{:0>2}-{:0>2}".format(*date.groups()),
            "time": _plain(fields.get("time", "")) or "19:30",
            "venue": _plain(fields.get("venue", "")) or "TBA",
            "team1": _short_name(fields.get("team1", "")),
            "team2": _short_name(fields.get("team2", "")),
            "status": "upcoming",
            "category": "league" if league else "final" if label == "Final" else "playoff",
        }
        if not league:
            match["description"] = label
        result = _parse_result(fields)
        if result:
            match["result"] = result
        matches.append(match)
    return matches


def fetch_schedule(stored_matches: list) -> tuple:
    """
    (matches, dates) from Wikipedia: fixtures, results and playoff teams, and the season's
    start and end as text. Either is None if it is unavailable.
    """
    log.info("[NET] Fetching fixtures and results from Wikipedia...")
    try:
        page = wiki_pages([WIKI_PAGE])[WIKI_PAGE]
        matches = parse_schedule(page)
    except Exception as e:
        log.warning(f"[WARN] Could not fetch the schedule: {e}")
        return None, None

    field = re.search(r"^\|[ \t]*dates[ \t]*=(.*)$", page, flags=re.M)
    dates = (_plain(field.group(1)) if field else "") or None
    if not matches and not stored_matches:
        log.info("[INFO] The fixtures have not been published yet.")
        return None, dates
    # The BCCI may publish the fixtures in parts, so the list can grow but never shrink
    if len(matches) < len(stored_matches):
        log.warning(f"[WARN] Only {len(matches)} matches found - keeping the existing {len(stored_matches)}.")
        return None, dates
    log.info(f"[OK] {len(matches)} matches, {sum('result' in m for m in matches)} with results.")
    return matches, dates


def load_season() -> dict:
    """The season as last saved."""
    try:
        with open(SEASON_JSON, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        log.warning(f"[WARN] Could not read {os.path.basename(SEASON_JSON)}: {e}")
        return {"dates": "", "teams": [], "matches": []}


def update_match_statuses(matches: list) -> list:
    """
    Mark each match as:
      - 'completed' if it has a result, or started more than 4 hours ago
      - 'live'      if it started within the last 4 hours
      - 'upcoming'  otherwise
    Playoffs whose teams are still TBA stay 'upcoming'.
    """
    # Match times are IST, but GitHub runs this in UTC
    now = datetime.datetime.now(IST).replace(tzinfo=None)
    updated = 0

    for m in matches:
        try:
            start = datetime.datetime.fromisoformat(f"{m['date']}T{m.get('time', '19:30')}:00")
        except ValueError as e:
            log.warning(f"[WARN] Could not process match {m.get('id')}: {e}")
            continue

        if m.get("result"):
            status = "completed"
        elif "TBA" in (m.get("team1"), m.get("team2")) or now < start:
            status = "upcoming"
        elif now < start + datetime.timedelta(hours=4):
            status = "live"
        else:
            status = "completed"

        if m.get("status") != status:
            m["status"] = status
            updated += 1

    log.info(f"[OK] Match statuses updated ({updated} changes).")
    return matches


# ---------------------------------------------------------------------------
# Part 3: Write the season's files
# ---------------------------------------------------------------------------

def write_season(season: dict):
    """Write the season for the site, and a json copy for this script."""
    content = f"""// IPL {SEASON} squads and fixtures - Auto-updated by daily_update.py
// Last updated: {datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')}
window.iplSeasons = window.iplSeasons || {{}};
window.iplSeasons["{SEASON}"] = {json.dumps(season, indent=4, ensure_ascii=False)};
"""
    for path, text in ((SEASON_JS, content), (SEASON_JSON, json.dumps(season, indent=2, ensure_ascii=False) + "\n")):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)
    log.info(f"[OK] {SEASON} written ({len(season['teams'])} teams, {len(season['matches'])} matches).")


# ---------------------------------------------------------------------------
# Part 4: Optional Firebase push
# ---------------------------------------------------------------------------

def push_to_firebase(season: dict, checked: bool) -> bool:
    """
    checked: whether Wikipedia answered, so that the site can say when it was last checked.
    False if the database should have been updated and was not.
    """
    try:
        import firebase_admin
        from firebase_admin import credentials, db as rtdb

        # GitHub Actions passes the key in an environment variable; locally it is a file
        SERVICE_ACCOUNT = os.path.join(BASE_DIR, "service-account.json")
        key_json = os.environ.get("FIREBASE_SERVICE_ACCOUNT")
        DATABASE_URL = "https://cricket-ipl-selector-default-rtdb.firebaseio.com"

        if not key_json and not os.path.exists(SERVICE_ACCOUNT):
            log.info("[INFO] Firebase service account not found - skipping Firebase push.")
            return True

        if not firebase_admin._apps:
            cred = credentials.Certificate(json.loads(key_json) if key_json else SERVICE_ACCOUNT)
            firebase_admin.initialize_app(cred, {"databaseURL": DATABASE_URL})

        # Convert lists to dicts keyed by id
        live = {
            "dates": season["dates"],
            "teams": {t["id"]: t for t in season["teams"]},
            "matches": {str(m["id"]): m for m in season["matches"]},
        }
        if checked:
            live["updated"] = datetime.datetime.now(IST).isoformat(timespec="seconds")
        # Replaces each of these, and leaves the last "updated" alone when there is no new one
        rtdb.reference(f"seasons/{SEASON}").update(live)
        rtdb.reference("metadata/last_updated").set(str(datetime.datetime.now()))
        log.info("[OK] Firebase Realtime Database updated.")
        return True

    except ImportError:
        log.info("[INFO] firebase-admin not installed - skipping Firebase push.")
        return True
    except Exception as e:
        log.warning(f"[WARN] Firebase push failed: {e}")
        return False


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main() -> int:
    """0 if everything was checked and sent, or 1, which GitHub and Task Scheduler show as a failed run."""
    log.info("=" * 60)
    log.info(f"IPL {SEASON} Daily Update - Starting")
    log.info(f"   Time: {datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    log.info("=" * 60)

    # Use the latest data, or the last saved copy of whatever cannot be fetched.
    # Files are only rewritten when something changed.
    stored = load_season()
    matches, dates = fetch_schedule(stored["matches"])
    season = {
        "dates": dates or stored["dates"],
        "teams": fetch_squads(stored["teams"]) or stored["teams"],
        "matches": update_match_statuses(matches or stored["matches"]),
    }
    if season != load_season():
        write_season(season)

    # --- Firebase push (optional) ---
    checked = dates is not None
    sent = push_to_firebase(season, checked) if season["teams"] else False

    log.info("=" * 60)
    log.info("[DONE] Daily update complete." if checked and sent else "[DONE] Finished with problems, see above.")
    log.info("=" * 60)
    return 0 if checked and sent else 1


if __name__ == "__main__":
    sys.exit(main())
