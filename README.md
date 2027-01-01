# 🏏 IPL Squad Builder & Selector

A modern, interactive web application for building and managing IPL (Indian Premier League) cricket squads. Select your favorite team, build your dream Playing XI, managing detailed player stats, and simulate fantasy matchups.

![App Screenshot](https://cricket-ipl-selector.web.app/cricket_logo.svg) 
*(Live Demo: [https://cricket-ipl-selector.web.app](https://cricket-ipl-selector.web.app))*

## ✨ Features

*   **Team Selection:** Browse and select from all major IPL franchises (CSK, MI, RCB, etc.).
*   **Interactive Squad Builder:**
    *   Tap or click a player to add them, tap two places to swap them, or drag with a mouse.
    *   An unfinished team is kept on the device until it is saved or cleared.
    *   **Rule Validation:** Enforces 11-player limit and maximum 4 overseas players rule.
    *   **Impact Player:** Dedicated slot for the Impact Player rule.
*   **Match Schedule:** View the IPL fixture list with filtering (League, Playoffs, Upcoming).
*   **Seasons:** Switch between IPL 2027 and IPL 2026. Saved squads open with the season they were built for.
*   **Fantasy Match Builder:** Create fantasy lineups for specific head-to-head matches.
*   **User Accounts:**
    *   **Google Sign-In:** Secure authentication powered by Firebase.
    *   **Cloud Save:** Save your created squads and fantasy teams to the cloud.
    *   **My Squads:** View, load, and delete your saved lineups anytime.
*   **Modern UI:** Glassmorphism design, smooth animations, and fully responsive layout.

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
*   `public/styles.css`: All visual styling (Glassmorphism, Grid/Flex layouts).
*   `public/app.js`: Core application logic (Navigation, Initialization).
*   `public/squad-board.js`: The player list and team sheet used by both the squad builder and the fantasy builder.
*   `public/points-table.js`: The league table, worked out from the match results.
*   `public/squad-manager.js`: Saves and loads squads in Firebase.
*   `public/match-builder.js`: Logic for the Fantasy Match Builder feature.
*   `public/saved-squads.js`: Handles loading/saving from Firebase Realtime DB.
*   `public/auth.js`: Manages Google Sign-In and User Session.
*   `public/seasons/2027.js`: The current season's squads, fixtures and results. `seasons/2027.json` is the copy the updater works from.
*   `public/data.js`, `public/matches.js`: IPL 2026, which is finished and no longer updated.
*   `daily_update.py`: Refreshes the current season's squads, fixtures and results. To also update the live database, save a Firebase service account key as `service-account.json` in the project root (git ignores it). The live site picks up database changes by itself, so there is no need to deploy after an update.

### Adding the next season

1.  Copy `seasons/2027.json` to the new year, empty its `matches` list, and update the squads.
2.  Change `SEASON` in `daily_update.py`, then run it. It writes `public/seasons/<year>.js`.
3.  Add a `<script>` tag for that file in `public/index.html`, next to the 2027 one, and deploy. The site opens on the newest season.

## 🤝 Contributing

Feel free to fork this repository and submit pull requests!

---
*Built with ❤️ for Cricket Fans*
