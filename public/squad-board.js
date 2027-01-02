// The player list and team sheet, shared by the squad builder and the fantasy builder

const XI_SECTIONS = [
    { title: 'Top order', start: 0, count: 3 },
    { title: 'Middle order', start: 3, count: 3 },
    { title: 'Finishers', start: 6, count: 2 },
    { title: 'Bowlers', start: 8, count: 3 }
];

// fill: the order in which empty places are offered to a player of this role
const ROLES = {
    'wicketkeeper': { name: 'Wicketkeeper', group: 'Wicketkeepers', tag: 'WK', fill: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
    'batsman': { name: 'Batter', group: 'Batters', tag: 'BAT', fill: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
    'all-rounder': { name: 'All-rounder', group: 'All-rounders', tag: 'AR', fill: [5, 6, 7, 4, 3, 8, 9, 10, 2, 1, 0] },
    'bowler': { name: 'Bowler', group: 'Bowlers', tag: 'BOWL', fill: [8, 9, 10, 7, 6, 5, 4, 3, 2, 1, 0] }
};

const MAX_OVERSEAS = 4;
const isOverseas = player => (player.nationality || 'IND') !== 'IND';
const PLANE = 'M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z';
const overseasIcon = player => isOverseas(player)
    ? `<svg class="overseas" viewBox="0 0 24 24" role="img" aria-label="Overseas player"><path d="${PLANE}"/></svg>`
    : '';

// Photos are listed in photos.js. 'KL Rahul' is players/kl-rahul.webp, and players/large/kl-rahul.webp.
const photoOf = (name, large) => Object.hasOwn(playerPhotos, name)
    ? `players/${large ? 'large/' : ''}${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.webp`
    : null;
const initialsOf = name => {
    const words = name.split(/[\s.]+/).filter(Boolean);
    return (words[0][0] + (words.length > 1 ? words.at(-1)[0] : '')).toUpperCase();
};
// A round photo, or the player's initials where there is no photo that is free to use
const avatar = (name, color, large = false) => `
    <span class="avatar" style="--team:${color}" aria-hidden="true">${initialsOf(name)}${photoOf(name)
        ? `<img src="${photoOf(name, large)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span>`;

// The same, as a button that opens the player's profile (see player-cards.js)
const avatarButton = (player, color) =>
    `<button type="button" class="profile-btn" data-profile="${player.name}" aria-label="About ${player.name}">${avatar(player.name, color)}</button>`;

// Prices are stored in lakhs: 1325 is ₹13.25 crore
const formatPrice = lakhs => lakhs >= 100 ? `₹${Number((lakhs / 100).toFixed(2))} cr` : `₹${lakhs} lakh`;

// How a player came to the team, for seasons that have it: '₹13.25 cr · Traded from DC'
function playerNote(player, team) {
    if (!player.joined) return '';
    const { joined, from } = player;
    const how = joined === 'retained' ? 'Retained'
        : joined === 'traded' ? `Traded from ${from}`
        : from === team.shortName ? 'Bought back'
        : from ? `New, from ${from}` : 'New';
    return `${formatPrice(player.price)} · ${how}`;
}

class SquadBoard {
    // teams: one team, or the two sides of a fixture. hasImpact adds a place for an impact player.
    // captain and viceCaptain are player ids.
    setUpBoard(root, teams, { players, captain = null, viceCaptain = null }, hasImpact) {
        this.root = root;
        this.teams = teams;
        this.listedTeam = teams[0];
        // A saved team has its own copy of each player. Use today's details where it is still the same person.
        this.selectedPlayers = players.map(p => {
            const current = p && this.findPlayer(p.id);
            return current && current.name === p.name ? current : p;
        });
        this.captain = captain;
        this.viceCaptain = viceCaptain;
        this.hasImpact = hasImpact;
        this.activeSlot = null; // the place tapped on the team sheet, waiting for a player or a swap

        root.innerHTML = `
            <div class="pane-tabs" role="tablist">
                <button type="button" data-pane="players">Players</button>
                <button type="button" data-pane="xi">Playing XI <b class="pane-count"></b></button>
            </div>
            <p class="board-status" role="status"></p>
            <aside class="players-panel">
                <div class="panel-header">
                    ${teams.length > 1
                        ? `<div class="team-tabs">${teams.map(t => `<button type="button" data-team="${t.id}" style="--team:${t.color}">${t.shortName}</button>`).join('')}</div>`
                        : `<h2>${teams[0].shortName} players</h2>`}
                    <input type="search" class="player-search" placeholder="Search players" aria-label="Search players">
                </div>
                <p class="panel-hint">Tap a photo to see the player's card.</p>
                <div class="players-list"></div>
            </aside>
            <section class="xi-panel">
                <div class="xi-stats"></div>
                <div class="xi-leaders">
                    <label class="select-field">Captain <select data-leader="captain"></select></label>
                    <label class="select-field">Vice-captain <select data-leader="viceCaptain"></select></label>
                </div>
                <div class="xi-board"></div>
            </section>
        `;
        this.listEl = root.querySelector('.players-list');
        this.boardEl = root.querySelector('.xi-board');
        this.searchEl = root.querySelector('.player-search');

        root.querySelectorAll('.pane-tabs button').forEach(b => { b.onclick = () => this.showPane(b.dataset.pane); });
        root.querySelectorAll('.team-tabs button').forEach(b => {
            b.onclick = () => {
                this.listedTeam = teams.find(t => t.id === b.dataset.team);
                this.renderPlayers();
            };
        });
        this.searchEl.oninput = () => this.searchPlayers();
        root.querySelectorAll('.xi-leaders select').forEach(select => {
            select.onchange = () => this.setLeader(select.dataset.leader, select.value || null);
        });
        this.connectTaps();
        this.connectDragging();

        this.showPane('players');
        this.renderPlayers();
        this.refresh();
    }

    // On phones only one of the two panes is on screen at a time
    showPane(pane) {
        this.root.dataset.pane = pane;
        this.root.querySelectorAll('.pane-tabs button').forEach(b => b.classList.toggle('active', b.dataset.pane === pane));
    }

    // ---- Tap, click and keyboard ----

    connectTaps() {
        this.listEl.onclick = e => {
            const item = e.target.closest('.player-item');
            if (item) this.tapPlayer(item.dataset.playerId);
        };
        this.boardEl.onclick = e => {
            const slot = e.target.closest('.player-slot');
            if (!slot) return;
            const index = Number(slot.dataset.slotIndex);
            if (e.target.closest('.remove-btn')) this.removePlayer(index);
            else this.tapSlot(index);
        };
        this.root.onkeydown = e => {
            if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.player-item, .player-slot')) {
                e.preventDefault();
                e.target.click();
            }
        };
    }

    // Add the player to the chosen place, or the first empty one that suits them. Tap again to remove.
    tapPlayer(id) {
        const at = this.selectedPlayers.findIndex(p => p && p.id === id);
        if (at !== -1) return this.removePlayer(at);

        const player = this.findPlayer(id);
        const chosen = this.activeSlot;
        const index = chosen ?? this.emptySlotFor(player);
        if (index === -1) {
            this.app.showToast('Your team is full. Remove a player first.', 'error');
        } else if (this.placePlayer(index, player) && chosen !== null) {
            this.showPane('xi');
        }
    }

    // Two taps swap two places; one tap on an empty place chooses where the next player goes
    tapSlot(index) {
        const from = this.activeSlot;
        if (from === index) {
            this.activeSlot = null;
        } else if (from !== null && (this.selectedPlayers[from] || this.selectedPlayers[index])) {
            this.swap(from, index);
        } else {
            this.activeSlot = index;
            if (!this.selectedPlayers[index]) this.showPane('players');
        }
        this.refresh();
    }

    emptySlotFor(player) {
        const xi = ROLES[player.role].fill.find(i => !this.selectedPlayers[i]);
        if (xi !== undefined) return xi;
        return this.hasImpact && !this.selectedPlayers[11] ? 11 : -1;
    }

    // ---- Dragging with a mouse: a player from the list, or one already on the team sheet ----

    connectDragging() {
        this.root.ondragstart = e => {
            const source = e.target.closest('.player-item, .player-slot');
            if (!source) return;
            this.dragged = source.dataset;
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', source.textContent.trim()); // Firefox needs some data
            source.classList.add('dragging');
        };
        this.root.ondragend = e => {
            this.dragged = null;
            if (e.target.classList) e.target.classList.remove('dragging');
        };
        this.boardEl.ondragover = e => {
            const slot = e.target.closest('.player-slot');
            this.markDropTarget(slot);
            if (slot) e.preventDefault();
        };
        this.boardEl.ondragleave = () => this.markDropTarget(null);
        this.boardEl.ondrop = e => {
            e.preventDefault();
            this.markDropTarget(null);
            const slot = e.target.closest('.player-slot');
            if (!slot || !this.dragged) return;
            const index = Number(slot.dataset.slotIndex);
            if (this.dragged.playerId) {
                this.placePlayer(index, this.findPlayer(this.dragged.playerId));
            } else {
                this.swap(Number(this.dragged.slotIndex), index);
                this.refresh();
            }
        };
    }

    markDropTarget(slot) {
        this.boardEl.querySelectorAll('.drag-over').forEach(s => s !== slot && s.classList.remove('drag-over'));
        if (slot) slot.classList.add('drag-over');
    }

    // ---- The team ----

    findPlayer(id) {
        return this.teams.flatMap(t => t.players).find(p => p.id === id);
    }

    teamOf(player) {
        return this.teams.find(t => player.id.startsWith(`${t.id}-`)) || this.teams[0];
    }

    // Put a player in a place, replacing anyone there, unless the rules forbid it
    placePlayer(index, player) {
        const others = this.selectedPlayers.filter((p, i) => p && i !== index);
        if (others.some(p => p.id === player.id)) {
            this.app.showToast(`${player.name} is already in your team`, 'error');
            return false;
        }
        if (isOverseas(player) && others.filter(isOverseas).length >= MAX_OVERSEAS) {
            this.app.showToast(`Only ${MAX_OVERSEAS} overseas players are allowed`, 'error');
            return false;
        }
        this.addPlayer(index, player);
        return true;
    }

    addPlayer(index, player) {
        this.selectedPlayers[index] = player;
        this.activeSlot = null;
        this.refresh();
    }

    removePlayer(index) {
        this.selectedPlayers[index] = null;
        this.activeSlot = null;
        this.refresh();
    }

    swap(a, b) {
        [this.selectedPlayers[a], this.selectedPlayers[b]] = [this.selectedPlayers[b], this.selectedPlayers[a]];
        this.activeSlot = null;
    }

    get playingXI() {
        return this.selectedPlayers.slice(0, 11).filter(Boolean);
    }

    // which: 'captain' or 'viceCaptain'. One player cannot be both.
    setLeader(which, id) {
        const other = which === 'captain' ? 'viceCaptain' : 'captain';
        if (id && this[other] === id) this[other] = null;
        this[which] = id;
        this.refresh();
    }

    // Open the share window. Each builder says what its team is called.
    share() {
        if (this.playingXI.length === 0) {
            this.app.showToast('Choose at least one player first', 'error');
            return;
        }
        window.teamShare.open(this, this.shareTitle());
    }

    // ---- Drawing ----

    renderPlayers() {
        const team = this.listedTeam;
        this.root.querySelectorAll('.team-tabs button').forEach(b => b.classList.toggle('active', b.dataset.team === team.id));
        this.listEl.innerHTML = Object.entries(ROLES).map(([role, { group }]) => {
            const players = team.players.filter(p => p.role === role);
            return players.length === 0 ? '' : `
                <div class="role-group">
                    <h3>${group}</h3>
                    ${players.map(p => `
                        <div class="player-item" role="button" tabindex="0" draggable="true" data-player-id="${p.id}" data-nationality="${p.nationality || 'IND'}">
                            ${avatarButton(p, team.color)}
                            <span class="player-text">
                                <span class="player-name">${p.name}${overseasIcon(p)}</span>
                                <span class="player-note">${playerNote(p, team)}</span>
                            </span>
                        </div>`).join('')}
                </div>`;
        }).join('');
        this.listEl.scrollTop = 0;
        this.searchPlayers();
        this.markSelected();
    }

    searchPlayers() {
        const query = this.searchEl.value.trim().toLowerCase();
        this.listEl.querySelectorAll('.role-group').forEach(group => {
            let shown = 0;
            group.querySelectorAll('.player-item').forEach(item => {
                const matches = item.querySelector('.player-name').textContent.toLowerCase().includes(query);
                item.classList.toggle('hidden', !matches);
                if (matches) shown++;
            });
            group.classList.toggle('hidden', shown === 0);
        });
    }

    markSelected() {
        const ids = new Set(this.selectedPlayers.filter(Boolean).map(p => p.id));
        this.listEl.querySelectorAll('.player-item').forEach(item => {
            const selected = ids.has(item.dataset.playerId);
            item.classList.toggle('selected', selected);
            item.setAttribute('aria-pressed', selected);
        });
    }

    // Redraw everything that depends on who is in the team
    refresh() {
        const xi = this.playingXI;
        // Someone who leaves the XI can no longer lead it
        if (!xi.some(p => p.id === this.captain)) this.captain = null;
        if (!xi.some(p => p.id === this.viceCaptain)) this.viceCaptain = null;
        this.root.querySelectorAll('.xi-leaders select').forEach(select => {
            const chosen = this[select.dataset.leader];
            select.replaceChildren(new Option(xi.length ? 'Choose' : 'Add players first', ''),
                ...xi.map(p => new Option(p.name, p.id, false, p.id === chosen)));
            select.disabled = xi.length === 0;
        });

        const sections = this.hasImpact ? [...XI_SECTIONS, { title: 'Impact player', start: 11, count: 1 }] : XI_SECTIONS;
        this.boardEl.innerHTML = sections.map(({ title, start, count }) => `
            <div class="xi-section">
                <h3>${title}</h3>
                <div class="xi-slots">
                    ${this.selectedPlayers.slice(start, start + count).map((p, i) => this.slotHTML(start + i, p)).join('')}
                </div>
            </div>`).join('');

        const all = this.selectedPlayers.filter(Boolean);
        const value = xi.reduce((sum, p) => sum + (p.price || 0), 0);
        const overseas = all.filter(isOverseas).length;
        this.root.querySelector('.xi-stats').innerHTML = `
            <span class="stat stat-total"><b>${xi.length}/11</b> players</span>
            <span class="stat"><b>${overseas}/${MAX_OVERSEAS}</b> overseas</span>
            ${Object.entries(ROLES).map(([role, { tag, group }]) =>
                `<span class="stat stat-role" title="${group}"><b>${xi.filter(p => p.role === role).length}</b> ${tag}</span>`).join('')}
            ${value ? `<span class="stat" title="What the teams pay these players this season"><b>${formatPrice(value)}</b> XI value</span>` : ''}
        `;
        this.root.querySelector('.pane-count').textContent = `${xi.length}/11`;

        const { text, type = '' } = this.status(xi);
        const statusEl = this.root.querySelector('.board-status');
        statusEl.textContent = text;
        statusEl.className = `board-status ${type}`;
        this.markSelected();
    }

    slotHTML(index, player) {
        const active = index === this.activeSlot ? 'active' : '';
        const number = index < 11 ? index + 1 : 'IP';
        if (!player) {
            return `
                <div class="player-slot empty ${active}" role="button" tabindex="0" data-slot-index="${index}">
                    <span class="slot-number">${number}</span>
                    <span class="slot-empty">${active ? 'Choose a player' : 'Empty'}</span>
                </div>`;
        }
        const team = this.teamOf(player);
        return `
            <div class="player-slot filled ${active}" role="button" tabindex="0" draggable="true" data-slot-index="${index}" data-team="${team.id}" style="--team:${team.color}">
                <span class="slot-number">${number}</span>
                ${avatarButton(player, team.color)}
                <span class="slot-text">
                    <span class="slot-player-name">${player.name}${overseasIcon(player)}</span>
                    ${player.id === this.captain ? '<b class="leader" title="Captain">C</b>' : player.id === this.viceCaptain ? '<b class="leader vice" title="Vice-captain">VC</b>' : ''}
                    <span class="slot-player-role">${this.teams.length > 1 ? `${team.shortName} · ` : ''}${ROLES[player.role].name}</span>
                </span>
                <button type="button" class="remove-btn" aria-label="Remove ${player.name}">✕</button>
            </div>`;
    }

    // One line of help: what the next tap does, what is missing, or how many are left
    status(xi) {
        if (this.activeSlot !== null) {
            const player = this.selectedPlayers[this.activeSlot];
            const place = this.activeSlot < 11 ? `place ${this.activeSlot + 1}` : 'the impact player';
            return {
                type: 'active',
                text: player
                    ? `${player.name}: choose another place to swap, or a player from the list to replace them.`
                    : `Choose a player for ${place}.`
            };
        }
        if (xi.length === 0) return { text: 'Choose players to build your Playing XI.' };

        const count = role => xi.filter(p => p.role === role).length;
        const left = 11 - xi.length;
        const warnings = [];
        if (count('wicketkeeper') === 0) warnings.push('There is no wicketkeeper yet.');
        if (xi.length >= 8 && count('bowler') < 3) {
            warnings.push(count('bowler') === 0 ? 'There are no specialist bowlers.' : `There ${count('bowler') === 1 ? 'is only 1 specialist bowler' : 'are only 2 specialist bowlers'}.`);
        }
        const progress = left > 0 ? `${left} more to choose.`
            : this.captain && this.viceCaptain ? 'Your Playing XI is complete.'
            : `Your Playing XI is complete. Now choose a ${[!this.captain && 'captain', !this.viceCaptain && 'vice-captain'].filter(Boolean).join(' and ')}.`;
        return { type: warnings.length ? 'warning' : left === 0 ? 'done' : '', text: [progress, ...warnings].join(' ') };
    }
}
