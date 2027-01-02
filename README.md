# PitchXI

Build and share your IPL playing XI: **[pitchxi.web.app](https://pitchxi.web.app)**. The first address, [cricket-ipl-selector.web.app](https://cricket-ipl-selector.web.app), shows the same site.

PitchXI is a fan project. It is not connected with the IPL, the BCCI or any team.

## ✨ Features

*   **Squad builder:** Pick a team and tap, click or drag players into the XI, with an impact player, a captain and a vice-captain. At most 4 overseas players are allowed. An unfinished team is kept on the device until it is saved or cleared.
*   **Player photos:** Shown where a photo is free to use, with initials for everyone else.
*   **Player cards:** Every player has a card with their team, price, age, batting and bowling style, and career figures. Open one from the Players tab, or by tapping a photo in a squad builder.
*   **Prices and squad changes (2027):** What each player costs, how they joined, and who each team bought, traded and let go.
*   **Share:** Send a team as a picture, or copy it as text.
*   **Matches:** Fixtures, results, points table and season records. Vote for the winner of a coming match.
*   **Fantasy XI:** Choose 11 players from both sides of a match.
*   **Seasons:** Switch between IPL 2027 and IPL 2026. Saved squads open with the season they were built for.
*   **Accounts:** Sign in with Google, email or as a guest to save squads and fantasy teams.

## 🛠️ Tech Stack

*   **Frontend:** HTML5, CSS3 (Vanilla), JavaScript (ES6+)
*   **Backend / Cloud:** Firebase (Google)
    *   **Authentication:** Google Sign-In
    *   **Realtime Database:** Storing user squads and metadata
    *   **Hosting:** Firebase Hosting
*   **Tools:** Python (for data scraping/utilities)

## 🚀 Getting Started

### Prerequisites
*   A modern web browser (Chrome, Edge, Firefox).
*   (Optional) Python for running a local server.

### Running Locally

1.  **Clone the repository:**
    ```bash
    git clone https://github.com/pavankumarM1998/IPL-Selection.git
    cd IPL-Selection
    ```

2.  **Start a local server:**
    You can use Python's built-in HTTP server:
    ```bash
    python -m http.server 8000 --directory public
    ```

3.  **Open in Browser:**
    Go to `http://localhost:8000`
    *(Note: Use `localhost` instead of `127.0.0.1` for Google Sign-In to work correctly).*

## 📂 Project Structure

Everything in `public/` is published to the live site. Nothing outside it is, so keep keys, scripts and working files out of that folder.

*   `public/index.html`: Main entry point and layout.
*   `public/styles.css`: All visual styling.
*   `public/app.js`: Core application logic (Navigation, Initialization).
*   `public/squad-board.js`: The player list and team sheet used by both the squad builder and the fantasy builder.
*   `public/team-badges.js`: The team badges, drawn for this site. Do not use the real logos or close copies of them: they belong to the teams.
*   `public/share-team.js`: The share window, and the picture of a team.
*   `public/points-table.js`, `public/season-stats.js`: The league table and the season records, worked out from the match results.
*   `public/player-cards.js`: The Players tab and each player's profile.
*   `public/squad-changes.js`: Who each team bought, traded and let go.
*   `public/players/`, `public/photos.js`: Player photos, and the author and licence of each. The licences require that credit, so `public/photo-credits.html` lists them all. To add a photo, use one that its photographer or a government office has clearly released under a free licence, not a frame from a video or a picture of unclear origin, save it as `players/first-last.webp` (160 × 160) and `players/large/first-last.webp` (up to 320 × 320), and add its line to `photos.js`.
*   `public/squad-manager.js`: Saves and loads squads in Firebase.
*   `public/match-builder.js`: Logic for the Fantasy Match Builder feature.
*   `public/saved-squads.js`: Handles loading/saving from Firebase Realtime DB.
*   `public/auth.js`: Manages Google Sign-In and User Session.
*   `public/seasons/2027.js`: The current season's squads, fixtures and results. `seasons/2027.json` is the copy the updater works from.
*   `public/data.js`, `public/matches.js`: IPL 2026, which is finished and no longer updated.
*   `daily_update.py`: Refreshes the current season's squads, fixtures and results. To also update the live database, save a Firebase service account key as `service-account.json` in the project root (git ignores it). The live site picks up database changes by itself, so there is no need to deploy after an update.

### How the daily update works

1.  `daily_update.py` runs on GitHub three times a day (08:40, 19:40 and 00:40 in India), from the "IPL Daily Auto-Update" workflow. No computer has to be on. It also runs after a change to the script itself. GitHub sends an email if a run fails, and pauses the schedule if the repository has no changes for 60 days; the Actions tab has a button to resume it. To run it from Windows Task Scheduler instead, use `setup_auto_update.ps1`, but not both at once.
2.  It reads the season's page on Wikipedia for dates, fixtures, results and playoff teams, and each team's season page for its squad. A page that is missing or incomplete leaves the stored data as it was.
3.  It marks each match as upcoming, live or completed, using Indian time.
4.  It reads each player's own page for the details on their card. `seasons/profiles.json` says which page belongs to which player. To add one, check that the page is about the right person, because many names are shared, then add `"Player Name": {"page": "Title of the page"}`.
5.  If anything changed, it rewrites `2027` and `profiles` in `seasons/` and `public/seasons/`.
6.  It sends the season to the Firebase database. The site reads that each time it is opened, and shows when the data was last checked at the bottom of the page.

Prices, photos and squad changes are not on those pages, so the update keeps what is stored. Edit `seasons/2027.json` to change them.

### Deploying

`firebase deploy --only hosting` publishes `public/` to both addresses. Google sign-in only works on addresses listed in the Firebase console under Authentication, Settings, Authorized domains.

### Adding the next season

1.  Copy `seasons/2027.json` to the new year, empty its `matches` list, and update the squads.
2.  Change `SEASON` in `daily_update.py`, then run it. It writes `public/seasons/<year>.js`.
3.  Add a `<script>` tag for that file in `public/index.html`, next to the 2027 one, and deploy. The site opens on the newest season.

## 🤝 Contributing

Feel free to fork this repository and submit pull requests!

---
*Built with ❤️ for Cricket Fans*
