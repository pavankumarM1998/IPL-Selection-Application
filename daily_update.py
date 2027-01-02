"""
IPL Daily Auto-Updater
======================
- Updates squads, fixtures, results and playoff teams from Wikipedia
- Updates each player's profile (age, batting, bowling and career figures) from their own page
- Auto-updates match statuses (completed / live / upcoming)
- Writes the current season to seasons/<year>.json and public/seasons/<year>.js,
  and the profiles to profiles.json and profiles.js beside them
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
PROFILES_JSON = os.path.join(BASE_DIR, "seasons", "profiles.json")
PROFILES_JS   = os.path.join(BASE_DIR, "public", "seasons", "profiles.js")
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
                **({"page": player["page"]} if player["page"] else {}),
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
# Part 2: Player profiles
# ---------------------------------------------------------------------------

FORMATS = {"ipl": "IPL", "test": "Test", "odi": "ODI", "t20i": "T20I", "t20": "T20", "twenty20": "T20",
           "fc": "First-class", "first-class": "First-class", "la": "List A", "list a": "List A"}
# The figures kept for each format, in this order, and what each must look like
FIGURES = [("matches", r"[\d,]+"), ("runs", r"[\d,]+"), ("bat_avg", r"[\d.]+"), ("top_score", r"\d+\*?"),
           ("wickets", r"[\d,]+"), ("bowl_avg", r"[\d.]+"), ("best_bowling", r"\d+/\d+")]


def _bowling_style(text: str) -> str:
    """One spelling for each style: 'Right arm Legbreak' is 'Right-arm leg break'. Empty if it is not a style."""
    text = re.sub(r"\s+", " ", _plain(text)).lower()
    text = re.sub(r"\b(right|left)[ -](?:arm|hand|handed)\b", r"\1-arm", text)
    text = re.sub(r"\b(leg|off)[ -]?(break|spin)\b", r"\1 \2", text)
    text = re.sub(r"\b(fast|medium)[ -](medium|fast)\b", r"\1-\2", text)
    known = re.fullmatch(r"(?:right-arm|left-arm|slow|fast|medium|leg|off|break|spin|wrist|googly|orthodox|unorthodox|chinaman|[ ,/&()-]|and)+", text)
    return text[:1].upper() + text[1:] if known else ""


def parse_profile(wikitext: str) -> dict:
    """What a cricketer's page says in its infobox. Empty if the page is about something else."""
    box = next(_templates(wikitext, "Infobox cricketer"), "")
    fields = {k.strip().lower().replace(" ", "_"): v
              for k, v in re.findall(r"^\s*\|\s*([\w /]+?)\s*=[ \t]*(.*)$", box, flags=re.M)}
    if not box:
        return {}
    profile = {}
    born = re.search(r"birth_date\s*=[^=]{0,40}?(?:df=\w+\s*\|\s*)?(\d{4})\s*\|\s*(\d{1,2})\s*\|\s*(\d{1,2})\b", wikitext)
    if born:
        profile["born"] = "{}-{:0>2}-{:0>2}".format(*born.groups())
    bats = re.match(r"(right|left)[ -]hand", _plain(fields.get("batting", "")), flags=re.I)
    if bats:
        profile["bats"] = f"{bats.group(1).capitalize()}-handed"
    if _bowling_style(fields.get("bowling", "")):
        profile["bowls"] = _bowling_style(fields["bowling"])

    figures = {}
    for n in range(1, 7):
        name = FORMATS.get(_plain(fields.get(f"column{n}", "")).lower())
        values = [_plain(fields.get(f"{field}{n}", "")) for field, _ in FIGURES]
        if name and re.fullmatch(FIGURES[0][1], values[0]):
            figures[name] = [v if re.fullmatch(pattern, v) else "" for v, (_, pattern) in zip(values, FIGURES)]
    if figures:
        profile["figures"] = figures
        # '15 August 2026', or '15 August' with the year in a field of its own
        date = re.match(r"(\d{1,2} [A-Z][a-z]+),?(?: (\d{4}))?$", _plain(fields.get("date", "")))
        year = date and (date.group(2) or _plain(fields.get("year", "")))
        profile["asOf"] = f"{date.group(1)} {year}" if year and re.fullmatch(r"\d{4}", year) else ""
    return profile


def load_profiles() -> dict:
    """Profiles as last saved, by player name. Each has the title of the player's Wikipedia page."""
    try:
        with open(PROFILES_JSON, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        log.warning(f"[WARN] Could not read {os.path.basename(PROFILES_JSON)}: {e}")
        return {}


def fetch_profiles(teams: list, stored: dict) -> dict:
    """
    The stored profiles, with those of the current players brought up to date. A player is matched
    to a page by its title, never by name alone: many names belong to several people.
    """
    log.info("[NET] Fetching player profiles from Wikipedia...")
    pages = {p["name"]: stored.get(p["name"], p).get("page") for t in teams for p in t["players"]}
    pages = {name: page for name, page in pages.items() if page}
    try:
        leads = wiki_pages(sorted(set(pages.values())), lead_only=True)
    except Exception as e:
        log.warning(f"[WARN] Could not fetch the profiles: {e}")
        return stored
    profiles = dict(stored)
    for name, page in pages.items():
        new = parse_profile(leads.get(page, ""))
        if new:
            profiles[name] = {**stored.get(name, {}), "page": page, **new}
    log.info(f"[OK] {sum(name in profiles for name in pages)} profiles.")
    return dict(sorted(profiles.items()))


def write_profiles(profiles: dict):
    """Write the profiles for the site, and a json copy for this script."""
    lines = ",\n".join(f"    {json.dumps(name, ensure_ascii=False)}: {json.dumps(p, ensure_ascii=False)}"
                       for name, p in profiles.items())
    with open(PROFILES_JS, "w", encoding="utf-8") as f:
        f.write("// Player profiles from Wikipedia - Auto-updated by daily_update.py\n"
                f"// figures: {', '.join(field for field, _ in FIGURES)}\n"
                f"window.playerProfiles = {{\n{lines}\n}};\n")
    with open(PROFILES_JSON, "w", encoding="utf-8") as f:
        f.write(json.dumps(profiles, indent=1, ensure_ascii=False) + "\n")
    log.info(f"[OK] {len(profiles)} profiles written.")


# ---------------------------------------------------------------------------
# Part 3: Fixtures and results
# ---------------------------------------------------------------------------

def _templates(wikitext: str, name: str):
    """Yield each {{name ...}} template, including nested ones."""
    for start in re.finditer(r"\{\{" + name, wikitext, flags=re.I):
        depth = 0
        for brace in re.finditer(r"\{\{|\}\}", wikitext[start.start():]):
            depth += 1 if brace.group() == "{{" else -1
            if depth == 0:
                yield wikitext[start.start():start.start() + brace.end()]
                break


def _match_blocks(wikitext: str):
    return _templates(wikitext, "Single-innings cricket match")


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
# Part 4: Write the season's files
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
# Part 5: Optional Firebase push
# ---------------------------------------------------------------------------

def push_to_firebase(season: dict, profiles: dict, checked: bool) -> bool:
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
            "profiles": [{"name": p["name"], **profiles[p["name"]]}
                         for t in season["teams"] for p in t["players"] if p["name"] in profiles],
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

    stored_profiles = load_profiles()
    profiles = fetch_profiles(season["teams"], stored_profiles)
    if profiles != stored_profiles:
        write_profiles(profiles)

    # --- Firebase push (optional) ---
    checked = dates is not None
    sent = push_to_firebase(season, profiles, checked) if season["teams"] else False

    log.info("=" * 60)
    log.info("[DONE] Daily update complete." if checked and sent else "[DONE] Finished with problems, see above.")
    log.info("=" * 60)
    return 0 if checked and sent else 1


if __name__ == "__main__":
    sys.exit(main())
