// Player cards: the Players tab on the home screen, and the profile that opens for one player.
// playerProfiles comes from seasons/profiles.js, and newer figures from Firebase replace it.

const COUNTRIES = {
    IND: 'India', AUS: 'Australia', ENG: 'England', NZ: 'New Zealand', RSA: 'South Africa', WI: 'West Indies',
    AFG: 'Afghanistan', SL: 'Sri Lanka', BAN: 'Bangladesh', ZIM: 'Zimbabwe', IRE: 'Ireland', NEP: 'Nepal', USA: 'United States'
};
const FORMAT_ORDER = ['IPL', 'T20', 'T20I', 'ODI', 'Test', 'List A', 'First-class'];
const ROLE_NAMES = Object.keys(ROLES);

const profileOf = name => Object.hasOwn(window.playerProfiles || {}, name) ? playerProfiles[name] : {};

// A player's figures as [{ format, matches, runs, ... }], the shortest formats first
function figuresOf(name) {
    const { figures = {} } = profileOf(name);
    return FORMAT_ORDER.filter(format => figures[format]).map(format => {
        const [matches, runs, average, best, wickets, bowlingAverage, bestBowling] = figures[format];
        return { format, matches, runs, average, best, wickets, bowlingAverage, bestBowling };
    });
}

// The two or three numbers that matter most for the player's role: [[number, label], ...]
function headlineFigures(player, { matches, runs, average, best, wickets, bestBowling }) {
    const numbers = player.role === 'bowler' ? [[matches, 'matches'], [wickets, 'wickets'], [bestBowling, 'best']]
        : player.role === 'all-rounder' ? [[matches, 'matches'], [runs, 'runs'], [wickets, 'wickets']]
        : [[matches, 'matches'], [runs, 'runs'], [average, 'average'], [best, 'highest']];
    return numbers.filter(([number]) => number);
}

function ageOn(born, today = new Date()) {
    const [year, month, day] = born.split('-').map(Number);
    const hadBirthday = today.getMonth() + 1 > month || (today.getMonth() + 1 === month && today.getDate() >= day);
    return today.getFullYear() - year - (hadBirthday ? 0 : 1);
}

class PlayerCards {
    constructor(app) {
        this.app = app;
        this.filters = { query: '', team: '', role: '' };
        this.modal = document.getElementById('profileModal');
        this.modal.onclick = e => { if (e.target === this.modal) this.close(); };

        // A photo anywhere on the site opens that player's profile, before the row it is in reacts
        document.addEventListener('click', e => {
            const button = e.target.closest('[data-profile]');
            if (!button) return;
            e.stopPropagation();
            this.open(button.dataset.profile, button.closest('.builder') ? this.app.activeBoard() : null);
        }, true);
    }

    get isOpen() {
        return !this.modal.classList.contains('hidden');
    }

    // Opening a card adds a step to the browser's history, so that Back closes it
    close() {
        this.hide();
        if (history.state && history.state.card) history.back();
    }

    hide() {
        this.modal.classList.add('hidden');
    }

    // ---- The Players tab ----

    render(root) {
        const { teams } = this.app.data;
        if (!teams.some(t => t.id === this.filters.team)) this.filters.team = '';
        root.innerHTML = `
            <div class="player-filters">
                <input type="search" placeholder="Search players" aria-label="Search players">
                <label class="select-field">Team <select data-filter-by="team"><option value="">All teams</option>${
                    teams.map(t => `<option value="${t.id}">${t.name}</option>`).join('')}</select></label>
                <label class="select-field">Role <select data-filter-by="role"><option value="">All roles</option>${
                    ROLE_NAMES.map(role => `<option value="${role}">${ROLES[role].group}</option>`).join('')}</select></label>
            </div>
            <p class="player-count" role="status"></p>
            <div class="player-grid"></div>
        `;
        const search = root.querySelector('input');
        search.value = this.filters.query;
        search.oninput = () => this.filter(root, { query: search.value });
        root.querySelectorAll('select').forEach(select => {
            select.value = this.filters[select.dataset.filterBy];
            select.onchange = () => this.filter(root, { [select.dataset.filterBy]: select.value });
        });
        this.filter(root, {});
    }

    filter(root, change) {
        Object.assign(this.filters, change);
        const { query, team, role } = this.filters;
        const words = query.trim().toLowerCase();
        const shown = this.app.data.teams.filter(t => !team || t.id === team)
            .flatMap(t => t.players.map(player => ({ player, team: t })))
            .filter(({ player }) => (!role || player.role === role) && player.name.toLowerCase().includes(words))
            .sort((a, b) => (b.player.price || 0) - (a.player.price || 0) || a.player.name.localeCompare(b.player.name));
        root.querySelector('.player-count').textContent = shown.length === 0 ? 'No players match.'
            : `${shown.length} player${shown.length === 1 ? '' : 's'}${shown[0].player.price ? ', most expensive first' : ''}`;
        root.querySelector('.player-grid').innerHTML = shown.map(({ player, team }) => this.cardHTML(player, team)).join('');
    }

    cardHTML(player, team) {
        const [figures] = figuresOf(player.name);
        const numbers = figures ? headlineFigures(player, figures).slice(0, 2) : [];
        return `
            <button type="button" class="player-card" data-profile="${player.name}" style="--team:${team.color}">
                <span class="card-top">
                    <span class="card-team">${team.shortName}</span>
                    ${player.price ? `<span class="card-price">${formatPrice(player.price)}</span>` : ''}
                    ${avatar(player.name, team.color)}
                </span>
                <span class="card-name">${player.name}${overseasIcon(player)}</span>
                <span class="card-role">${ROLES[player.role].name}</span>
                ${numbers.length ? `<span class="card-figures">${numbers.map(([number, label]) => `<span><b>${number}</b> ${label}</span>`).join('')}</span>
                <span class="card-format">${figures.format}</span>` : ''}
            </button>`;
    }

    // ---- One player's profile ----

    // board: the builder the profile was opened from, if any
    open(name, board = null) {
        const teams = board ? board.teams : this.app.data.teams;
        const team = teams.find(t => t.players.some(p => p.name === name));
        if (!team) return;
        const player = team.players.find(p => p.name === name);
        const profile = profileOf(name);
        const figures = figuresOf(name);
        const awards = this.awardsFor(name);

        const facts = [
            ['Country', COUNTRIES[player.nationality] || player.nationality],
            ['Age', profile.born && `${ageOn(profile.born)}, born ${new Date(`${profile.born}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`],
            ['Bats', profile.bats],
            ['Bowls', profile.bowls],
            [`IPL ${board ? board.season : this.app.season}`, playerNote(player, team)],
            ['Player of the match', awards]
        ].filter(([, value]) => value);
        const cell = value => `<td>${value || '–'}</td>`;

        this.modal.querySelector('.modal-content').innerHTML = `
            <button type="button" class="modal-close-btn" aria-label="Close">&#x2715;</button>
            <header class="profile-top" style="--team:${team.color}">
                ${avatar(name, team.color, true)}
                <div>
                    <h2>${name}${overseasIcon(player)}</h2>
                    <p>${teamBadge(team)}${team.name}</p>
                    <p>${ROLES[player.role].name}</p>
                </div>
            </header>
            ${figures.length ? `
                <div class="profile-numbers">${headlineFigures(player, figures[0]).map(([number, label]) =>
                    `<div><b>${number}</b><span>${figures[0].format} ${label}</span></div>`).join('')}</div>` : ''}
            <dl class="profile-facts">${facts.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
            ${figures.length ? `
                <table class="profile-table">
                    <thead><tr>
                        <th>Career</th><th><abbr title="Matches">M</abbr></th><th>Runs</th><th><abbr title="Batting average">Avg</abbr></th>
                        <th><abbr title="Highest score">HS</abbr></th><th><abbr title="Wickets">Wkt</abbr></th>
                        <th><abbr title="Best bowling">Best</abbr></th>
                    </tr></thead>
                    <tbody>${figures.map(f => `<tr><th>${f.format}</th>${[f.matches, f.runs, f.average, f.best, f.wickets, f.bestBowling].map(cell).join('')}</tr>`).join('')}</tbody>
                </table>` : ''}
            <p class="profile-source">${profile.page
                ? `${figures.length && profile.asOf ? `Career figures up to ${profile.asOf}. ` : ''}From <a href="https://en.wikipedia.org/wiki/${encodeURIComponent(profile.page.replace(/ /g, '_'))}" target="_blank" rel="noopener">Wikipedia</a>.`
                : 'There are no career details for this player yet.'}</p>
            <div class="profile-actions">${this.actionHTML(player, team, board)}</div>
        `;
        this.modal.querySelector('.modal-close-btn').onclick = () => this.close();
        this.modal.querySelector('.profile-actions button').onclick = () => {
            this.hide();
            history.replaceState({ screen: this.app.screen }, '');
            if (board) board.tapPlayer(player.id);
            else this.app.teamSelector.selectTeam(team);
        };
        if (!this.isOpen) history.pushState({ screen: this.app.screen, card: true }, '');
        this.modal.classList.remove('hidden');
        this.modal.querySelector('.modal-content').scrollTop = 0;
    }

    actionHTML(player, team, board) {
        if (!board) return `<button type="button" class="btn-primary">Build your ${team.name} XI</button>`;
        return board.selectedPlayers.some(p => p && p.id === player.id)
            ? '<button type="button" class="btn-secondary">Remove from your team</button>'
            : '<button type="button" class="btn-primary">Add to your team</button>';
    }

    // '3 awards in IPL 2026', from the results on this site
    awardsFor(name) {
        return Object.entries(this.app.seasons).sort(([a], [b]) => b - a).map(([season, { matches }]) => {
            const count = matches.filter(m => m.result && m.result.potm === name).length;
            return count && `${count} award${count === 1 ? '' : 's'} in IPL ${season}`;
        }).filter(Boolean).join(', ');
    }
}
