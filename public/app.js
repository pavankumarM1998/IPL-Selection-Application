// PitchXI: the home screen, the match list and moving between screens

// A shield with the team's short name in its colour. The real logos belong to the teams, so they are not used.
function teamBadge({ shortName, color }) {
    const fill = /^#[0-9a-f]{6}$/i.test(color) ? color : '#6b7592';
    const [r, g, b] = [1, 3, 5].map(i => (parseInt(fill.slice(i, i + 2), 16) / 255) ** 2.2);
    // White letters, or navy ones where white would be hard to read
    const ink = 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 3 ? '#fff' : '#0d1b3e';
    return `<span class="team-badge" aria-hidden="true"><svg viewBox="0 0 80 88">
        <path d="M40 3l35 9v34c0 19-14 31-35 39C19 77 5 65 5 46V12z" fill="${fill}" stroke="#fff" stroke-width="4"/>
        <path d="M40 10l28 7v29c0 15-11 25-28 32C23 71 12 61 12 46V17z" fill="none" stroke="${ink}" stroke-opacity=".4" stroke-width="2"/>
        <text x="40" y="53" text-anchor="middle" font-size="${shortName.length > 3 ? 26 : 32}" fill="${ink}">${shortName}</text>
    </svg></span>`;
}

class TeamSelector extends SquadBoard {
    constructor(app) {
        super();
        this.app = app;
        this.homeView = 'teams'; // or 'changes' or 'players'
        this.setupActionListeners();
    }

    // Show home screen with team selection
    showHomeScreen() {
        this.app.showScreen('homeScreen', 'Build your dream team');
        this.renderTeamsGrid();
    }

    // Render teams grid on home screen
    renderTeamsGrid() {
        const { teams, dates } = this.app.data;
        document.getElementById('homeTitle').textContent = `IPL ${this.app.season}`;
        document.getElementById('homeDates').textContent = dates || '';
        document.getElementById('homeNews').textContent = this.seasonNews();

        // Squad changes are only known for some seasons
        const tabs = document.getElementById('homeTabs');
        const changes = hasSquadChanges(teams);
        const view = this.homeView === 'changes' && !changes ? 'teams' : this.homeView;
        tabs.querySelector('[data-view="changes"]').classList.toggle('hidden', !changes);
        tabs.querySelectorAll('button').forEach(b => {
            b.classList.toggle('active', b.dataset.view === view);
            b.onclick = () => {
                this.homeView = b.dataset.view;
                this.renderTeamsGrid();
            };
        });
        const changesEl = document.getElementById('squadChanges');
        changesEl.classList.toggle('hidden', view !== 'changes');
        changesEl.innerHTML = view === 'changes' ? squadChangesHTML(teams) : '';
        const playersEl = document.getElementById('playerCards');
        playersEl.classList.toggle('hidden', view !== 'players');
        if (view === 'players') window.playerCards.render(playersEl);
        else playersEl.innerHTML = '';

        const teamsGrid = document.getElementById('teamsGrid');
        teamsGrid.classList.toggle('hidden', view !== 'teams');
        if (teams.length === 0) {
            teamsGrid.innerHTML = '<p class="empty-message">The teams could not be loaded. Please refresh the page.</p>';
            return;
        }
        teamsGrid.replaceChildren(...teams.map(team => this.createHomeTeamCard(team)));
    }

    // One line on where the season stands: the champions, the next match, or how long is left
    seasonNews() {
        const { matches, dates } = this.app.data;
        const nameOf = id => this.app.matchSchedule.teamFor(id).name;

        const final = matches.find(m => m.category === 'final' && m.result && m.result.winner);
        if (final) {
            const { winner, summary } = final.result;
            const loser = winner === final.team1 ? final.team2 : final.team1;
            const margin = /won (by .+)$/.exec(summary);
            return `Champions: ${nameOf(winner)}, who beat ${nameOf(loser)}${margin ? ` ${margin[1]}` : ''} in the final`;
        }

        const now = Date.now();
        const next = matches.filter(m => !m.result && m.team1 !== 'TBA' && m.team2 !== 'TBA' && matchStart(m) + MATCH_LENGTH > now)
            .sort((a, b) => matchStart(a) - matchStart(b))[0];
        if (next) {
            const sides = `${next.team1} v ${next.team2}`;
            if (matchStart(next) <= now) return `On now: ${sides}`;
            const date = new Date(`${next.date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
            return `Next match: ${sides}, ${date}, ${next.time} IST`;
        }

        // '27 March – 30 May 2027'
        const start = /^(\d+ \w+).*?(\d{4})$/.exec(dates || '');
        const days = start ? Math.ceil((Date.parse(`${start[1]} ${start[2]} 00:00 GMT+0530`) - now) / 864e5) : 0;
        return days > 0 ? `Starts in ${days} day${days === 1 ? '' : 's'}` : '';
    }

    // Create team card for home screen
    createHomeTeamCard(team) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'team-card-home';
        card.dataset.teamId = team.id;
        card.style.setProperty('--team', team.color);

        const started = this.loadDraft(team).players.slice(0, 11).filter(Boolean).length;
        card.innerHTML = `
            ${teamBadge(team)}
            <span class="team-name">${team.name}</span>
            <span class="team-players-count">${team.players.length} players · ${team.players.filter(isOverseas).length} overseas</span>
            ${started ? `<span class="team-draft">${started}/11 chosen</span>` : ''}
        `;
        card.addEventListener('click', () => this.selectTeam(team));
        return card;
    }

    // Open the builder for a team, with the given { players, captain, viceCaptain }
    // or the ones chosen earlier on this device
    selectTeam(team, chosen = this.loadDraft(team)) {
        this.selectedTeam = team;
        this.season = this.app.season;
        this.setUpBoard(document.querySelector('#teamBuilderScreen .builder'), [team], chosen, true);
        if (this.playingXI.length > 0) this.showPane('xi');
        this.show();
    }

    show() {
        this.app.showScreen('teamBuilderScreen', `${this.selectedTeam.name} • IPL ${this.season}`);
    }

    refresh() {
        super.refresh();
        this.saveDraft();
    }

    // ---- The team being built is kept on this device until it is saved or cleared ----
    // It is a list of ids: the 11 players, the impact player, the captain and the vice-captain

    draftKey(team, season) {
        return `draft-${season}-${team.id}`;
    }

    loadDraft(team) {
        let ids = [];
        try {
            ids = JSON.parse(localStorage.getItem(this.draftKey(team, this.app.season))) || [];
        } catch (e) { /* storage is blocked: start with an empty team */ }
        return {
            players: Array.from({ length: 12 }, (_, i) => team.players.find(p => p.id === ids[i]) || null),
            captain: ids[12] || null,
            viceCaptain: ids[13] || null
        };
    }

    saveDraft(players = this.selectedPlayers) {
        const key = this.draftKey(this.selectedTeam, this.season);
        try {
            if (players.some(Boolean)) {
                localStorage.setItem(key, JSON.stringify([...players.map(p => p && p.id), this.captain, this.viceCaptain]));
            } else {
                localStorage.removeItem(key);
            }
        } catch (e) { /* storage is blocked: the team lasts until the page is closed */ }
    }

    // ---- Back, Save, Share, Clear ----

    setupActionListeners() {
        document.getElementById('backBtn').onclick = () => this.showHomeScreen();
        document.getElementById('saveBtn').onclick = () => this.save();
        document.getElementById('shareBtn').onclick = () => this.share();
        document.getElementById('clearAllBtn').onclick = () => this.clearAll();
    }

    async save() {
        const players = this.playingXI;
        if (players.length < 11) {
            this.app.showToast(`Choose 11 players first. You have ${players.length}.`, 'error');
            return;
        }
        if (!firebase.auth().currentUser) {
            this.app.showToast('Please sign in to save your squad', 'info');
            window.authManager.showAuthModal();
            return;
        }
        const name = prompt('Enter a name for this squad:', `${this.selectedTeam.shortName} Playing XI`);
        if (!name) return;

        try {
            await window.squadManager.saveSquad({
                name,
                season: this.season,
                teamId: this.selectedTeam.id,
                teamName: this.selectedTeam.name,
                teamColor: this.selectedTeam.color,
                players,
                impactPlayer: this.selectedPlayers[11],
                captain: this.captain,
                viceCaptain: this.viceCaptain
            });
            this.saveDraft([]);
            this.app.showToast(`Squad "${name}" saved`, 'success');
            window.savedSquadsScreen.show();
        } catch (error) {
            console.error('Error saving squad:', error);
            this.app.showToast(`Could not save: ${error.message}`, 'error');
        }
    }

    shareTitle() {
        return {
            title: this.selectedTeam.name,
            subtitle: `IPL ${this.season} Playing XI`,
            file: `${this.selectedTeam.shortName}_XI`
        };
    }

    clearAll() {
        if (!this.selectedPlayers.some(Boolean) || !confirm('Remove every player from this team?')) return;
        this.selectedPlayers = new Array(12).fill(null);
        this.activeSlot = null;
        this.refresh();
    }
}

// Show AI-generated HTML using plain formatting tags only. Attributes, scripts,
// images and links are never copied, so a bad reply cannot run code on the page.
const AI_ALLOWED_TAGS = ['STRONG', 'B', 'EM', 'I', 'U', 'BR', 'HR', 'P', 'DIV', 'SPAN', 'UL', 'OL', 'LI',
    'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD'];
const AI_DROPPED_TAGS = ['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'IFRAME', 'OBJECT', 'TITLE', 'TEXTAREA'];

function renderSafeHtml(target, html) {
    const copyChildren = (from, to) => {
        from.childNodes.forEach(node => {
            if (node.nodeType === Node.TEXT_NODE) {
                to.appendChild(document.createTextNode(node.textContent));
            } else if (node.nodeType === Node.ELEMENT_NODE) {
                const tag = node.tagName.toUpperCase();
                if (AI_DROPPED_TAGS.includes(tag)) return;
                copyChildren(node, AI_ALLOWED_TAGS.includes(tag) ? to.appendChild(document.createElement(tag)) : to);
            }
        });
    };
    target.textContent = '';
    copyChildren(new DOMParser().parseFromString(html, 'text/html').body, target);
}

const MATCH_LENGTH = 4 * 36e5; // a match is taken to be over four hours after it starts
const matchStart = match => Date.parse(`${match.date}T${match.time}:00+05:30`);

// Match Schedule Manager
class MatchSchedule {
    constructor(app) {
        this.app = app;
        this.currentFilter = 'all';
        this.teamFilter = ''; // a team id, or '' for every team
        this.aiPreviewCache = {}; // Cache AI responses

        this.aiModal = document.getElementById('aiAnalysisModal');
        this.aiModalBody = document.getElementById('aiModalBody');
        document.getElementById('closeAiModalBtn').onclick = () => this.aiModal.classList.add('hidden');
        this.aiModal.onclick = e => {
            if (e.target === this.aiModal) this.aiModal.classList.add('hidden');
        };

        document.querySelectorAll('.filter-tab').forEach(tab => {
            tab.onclick = () => this.setFilter(tab.dataset.filter);
        });
        this.teamSelect = document.getElementById('teamFilter');
        this.teamSelect.onchange = () => this.setFilter(this.currentFilter, this.teamSelect.value);
    }

    showMatchesScreen() {
        this.app.showScreen('matchesScreen', `IPL ${this.app.season} Schedule`);
        this.renderMatches();
    }

    setFilter(filter, team = this.teamFilter) {
        this.currentFilter = filter;
        this.teamFilter = team;
        this.renderMatches();
    }

    renderFilters() {
        document.querySelectorAll('.filter-tab').forEach(tab => {
            tab.classList.toggle('active', tab.dataset.filter === this.currentFilter);
        });
        this.teamSelect.replaceChildren(new Option('All teams', ''),
            ...this.app.data.teams.map(t => new Option(t.name, t.id, false, t.id === this.teamFilter)));
        // The table always shows every team
        this.teamSelect.disabled = this.currentFilter === 'table' || this.app.matches.matches.length === 0;
    }

    async renderMatches() {
        const matchesList = document.getElementById('matchesList');
        const renderId = this.renderId = (this.renderId || 0) + 1;
        const { matches } = this.app.matches;
        this.renderFilters();
        if (matches.length === 0) {
            this.renderNoFixtures(matchesList);
            return;
        }

        // Runtime fix: re-classify matches that have finished since the data was saved
        matches.forEach(match => {
            if (match.status !== 'completed' && match.team1 !== 'TBA' && matchStart(match) + MATCH_LENGTH < Date.now()) {
                match.status = 'completed';
            }
        });

        if (this.currentFilter === 'table') {
            this.renderPointsTable(matchesList);
            return;
        }

        const filteredMatches = matches.filter(match => {
            if (this.teamFilter && ![match.team1, match.team2].some(t => t.toLowerCase() === this.teamFilter)) return false;
            if (this.currentFilter === 'upcoming') return match.status === 'upcoming' && match.team1 !== 'TBA';
            if (this.currentFilter === 'playoff') return match.category !== 'league';
            return this.currentFilter === 'all' || match.category === this.currentFilter;
        });
        if (filteredMatches.length === 0) {
            matchesList.innerHTML = '<p class="empty-message">No matches to show here.</p>';
            return;
        }

        // Pre-fetch predictions for upcoming matches
        const upcomingInView = filteredMatches.filter(m => m.status === 'upcoming' && m.team1 !== 'TBA');
        const votes = new Map();
        if (upcomingInView.length > 0) {
            matchesList.innerHTML = '<div class="loading-spinner"></div>';
            await Promise.all(upcomingInView.map(async m => votes.set(m.id, await this._fetchMatchPrediction(m.id))));
            // Another season or filter was chosen while the votes were loading
            if (renderId !== this.renderId) return;
        }

        matchesList.replaceChildren(...filteredMatches.map(match => votes.has(match.id)
            ? this.createPredictionCard(match, votes.get(match.id))
            : this.createMatchCard(match)));
    }

    // A season whose fixtures have not been announced
    renderNoFixtures(matchesList) {
        const { dates } = this.app.data;
        matchesList.innerHTML = `
            <div class="empty-message">
                <h3>The IPL ${this.app.season} fixtures haven't been announced yet</h3>
                ${dates ? `<p>Season dates: ${dates}</p>` : ''}
                <p>In the meantime, pick a team and build your Playing XI from the new squads.</p>
            </div>
        `;
    }

    renderPointsTable(matchesList) {
        const rows = pointsTable(this.app.data.teams, this.app.matches.matches);
        const formNames = { W: 'Won', L: 'Lost', N: 'No result' };
        matchesList.innerHTML = `
            <div class="table-card">
                <table class="points-table">
                    <thead><tr>
                        <th></th><th class="col-team">Team</th>
                        <th><abbr title="Played">P</abbr></th><th><abbr title="Won">W</abbr></th>
                        <th><abbr title="Lost">L</abbr></th><th><abbr title="No result">NR</abbr></th>
                        <th><abbr title="Net run rate">NRR</abbr></th><th><abbr title="Points">Pts</abbr></th>
                        <th class="col-form">Last 5</th>
                    </tr></thead>
                    <tbody>${rows.map((row, i) => `
                        <tr class="${i < 4 ? 'top-four' : ''}">
                            <td class="col-rank">${i + 1}</td>
                            <td class="col-team"><button type="button" data-team="${row.team.id}" title="Show ${row.team.name} matches">${teamBadge(row.team)}<span class="long-name">${row.team.name}</span><span class="short-name">${row.team.shortName}</span></button></td>
                            <td>${row.played}</td><td>${row.won}</td><td>${row.lost}</td><td>${row.noResult}</td>
                            <td>${row.nrr > 0 ? '+' : row.nrr < 0 ? '−' : ''}${Math.abs(row.nrr).toFixed(3)}</td>
                            <td class="col-points">${row.points}</td>
                            <td class="col-form">${row.form.slice(-5).map(f => `<span class="form-${f}" title="${formNames[f]}">${f}</span>`).join('')}</td>
                        </tr>`).join('')}
                    </tbody>
                </table>
                <p class="table-note">The top four go to the playoffs. Worked out from the results on this site, so net run rate can differ slightly from the official table after rain-affected matches.</p>
            </div>
            ${seasonRecordsHTML(this.app.matches.matches, id => this.teamFor(id))}
        `;
        matchesList.querySelectorAll('button[data-team]').forEach(b => {
            b.onclick = () => this.setFilter('all', b.dataset.team);
        });
    }

    async fetchAIPreview(btn, matchId, team1Name, team2Name) {
        // Show modal if already cached
        if (this.aiPreviewCache[matchId]) {
            this.showAiModal(this.aiPreviewCache[matchId], `${team1Name} vs ${team2Name}`);
            return;
        }

        btn.textContent = 'Analysing…';
        btn.disabled = true;

        try {
            const prompt = `You are an expert IPL cricket analyst. Provide a comprehensive match analysis for the upcoming IPL ${this.app.season} match between ${team1Name} and ${team2Name}.
            
            Please include these specific sections using HTML formatting (<strong>, <br>, <ul>, <li>):
            
            1. 🏟️ Venue & Pitch: Where is it happening and what are the conditions?
            2. 📈 Team Form: Recent performance trends for both sides.
            3. ⚔️ Head-to-Head: Historical records and "fixers" (past performance) between them.
            4. 🌟 Key Players: Top stars from each team to watch.
            5. 🏏 Probable XI: The most likely playing 11 for both squads.
            
            Keep it professional, insightful, and concise. Do not use markdown backticks.`;

            let aiText = '';

            // Pollinations needs no API key. Never add a provider key here: anything in
            // this file is public, so a keyed provider has to be called from a server.
            const systemPrompt = "You are a professional IPL cricket expert. Do not mention ANY API notices or maintenance updates. Provide ONLY the match analysis in HTML format.";
            
            try {
                const response = await fetch('https://text.pollinations.ai/', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        messages: [
                            { role: 'system', content: systemPrompt },
                            { role: 'user', content: prompt }
                        ],
                        model: 'openai',
                        seed: Math.floor(Math.random() * 1000)
                    })
                });
                
                if (!response.ok) throw new Error("The AI service is unavailable right now.");
                
                const responseText = await response.text();
                if (responseText && responseText.length > 50) {
                    aiText = responseText;
                } else {
                    throw new Error("Invalid response from Free AI API.");
                }
            } catch (e) {
                console.error("Pollinations POST error:", e);
                throw e;
            }
            
            // CLEANUPS
            if (aiText) {
                // 1. Remove markdown backticks
                aiText = aiText.replace(/```html\n?/g, '').replace(/```\n?/g, '');
                // 2. Remove Pollinations Notice / Deprecation message if it crept in
                aiText = aiText.replace(/⚠️\s*\*\*IMPORTANT NOTICE\*\*[\s\S]*?normally\./gi, '').trim();
                aiText = aiText.replace(/Pollinations legacy text API is being deprecated.*?normally\./gi, '').trim();
                
                // Cache and display in Modal
                this.aiPreviewCache[matchId] = aiText;
                this.showAiModal(aiText, `${team1Name} vs ${team2Name}`);

                btn.textContent = 'AI analysis';
                btn.disabled = false;
            } else {
                throw new Error("Could not generate analysis.");
            }

        } catch (error) {
            console.error("AI Error:", error);
            this.app.showToast(`The analysis is not available: ${error.message}`, "error");
            btn.textContent = 'Try again';
            btn.disabled = false;
        }
    }

    showAiModal(content, title) {
        if (!this.aiModal || !this.aiModalBody) return;
        
        const modalHeader = this.aiModal.querySelector('.ai-modal-header h2');
        if (modalHeader) modalHeader.textContent = title;
        
        renderSafeHtml(this.aiModalBody, content);
        this.aiModal.classList.remove('hidden');
    }

    // The team playing as `id` ('RCB'), or a stand-in for teams not known yet ('TBA')
    teamFor(id) {
        return this.app.data.teams.find(t => t.id === id.toLowerCase()) || { name: id, shortName: id, color: '#6b7592' };
    }

    // Match name and time, the same on every card
    cardHeader(match) {
        const date = new Date(`${match.date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
        return `
            <div class="match-top">
                <span class="match-name">${match.description || `Match ${match.matchNumber}`}</span>
                <span class="match-datetime">${date} • ${match.time} IST</span>
            </div>
        `;
    }

    // A match that is finished, in progress, or whose teams are not known yet
    createMatchCard(match) {
        const { result } = match;
        const completed = match.status === 'completed';
        const card = document.createElement('div');
        card.className = `match-card ${match.category} ${completed ? 'match-completed' : ''}`;

        const sideRow = (id, score) => {
            const team = this.teamFor(id);
            const [, runs, overs] = /^(.*?)\s*(?:\((.*)\))?$/.exec(score || '');
            const outcome = !result || !result.winner ? '' : result.winner === id ? 'score-winner' : 'score-loser';
            return `
                <div class="score-row ${outcome}" style="--team:${team.color}">
                    ${teamBadge(team)}
                    <span class="score-team-name">${team.shortName}</span>
                    ${result ? `<span class="score-runs">${runs || '–'}</span><span class="score-overs">${overs || ''}</span>` : ''}
                </div>`;
        };
        const known = this.teamFor(match.team1).players && this.teamFor(match.team2).players;
        let outcome = '';
        if (result) outcome = `<p class="match-result">${result.summary}</p>`;
        else if (completed) outcome = '<p class="match-result pending">Result to follow</p>';
        else if (known) outcome = '<p class="match-result live">In progress</p>';

        card.innerHTML = `
            ${this.cardHeader(match)}
            ${match.team1 === 'TBA' && match.team2 === 'TBA'
                ? '<p class="teams-unknown">Teams to be decided</p>'
                : sideRow(match.team1, result && result.team1Score) + sideRow(match.team2, result && result.team2Score)}
            ${outcome}
            <div class="match-foot">
                ${result && result.potm ? `<p><span class="potm">Player of the match</span> ${result.potm} (${result.potmTeam})</p>` : ''}
                <p class="match-venue">${match.venue}</p>
            </div>
        `;
        if (known && !completed) card.appendChild(this.createMatchActions(match));
        return card;
    }

    createMatchActions(match) {
        const actions = document.createElement('div');
        actions.className = 'match-card-actions';
        actions.innerHTML = `
            <button type="button" class="btn-primary fantasy-open-btn">Build Fantasy XI</button>
            <button type="button" class="btn-secondary ai-preview-btn">AI analysis</button>
        `;
        actions.querySelector('.fantasy-open-btn').onclick = () => this.openMatchBuilder(match.id);
        const aiBtn = actions.querySelector('.ai-preview-btn');
        aiBtn.onclick = () => this.fetchAIPreview(aiBtn, match.id, this.teamFor(match.team1).name, this.teamFor(match.team2).name);
        return actions;
    }

    // Open the fantasy builder for a match whose teams are known, with the user's saved team if any
    async openMatchBuilder(matchId) {
        const match = this.app.matches.matches.find(m => m.id === matchId);
        if (!match) return;
        const season = this.app.season;
        try {
            const saved = (await window.squadManager.loadFantasyTeams()).find(t => MatchTeamBuilder.isForMatch(t, match));
            // Use the match's own squads, even if the season was switched while loading
            if (this.app.season !== season) this.app.setSeason(season);
            new MatchTeamBuilder(this.app, match, saved).show();
        } catch (error) {
            // Opening an empty builder here could lead to a saved team being overwritten
            console.error('Error loading fantasy team:', error);
            this.app.showToast('Could not load your saved team. Please try again.', 'error');
        }
    }

    // ============================================
    //  PREDICTION FEATURE  (Firestore-backed)
    // ============================================

    // Get current user UID (null if not signed in)
    _getCurrentUID() {
        try {
            const user = typeof firebaseAuth !== 'undefined' && firebaseAuth.currentUser;
            return user ? user.uid : null;
        } catch (e) { return null; }
    }

    // Fetch community vote totals + current user's vote from Firestore
    // Fetches BOTH docs in parallel for speed
    async _fetchMatchPrediction(matchId) {
        const uid = this._getCurrentUID();
        const docId = `match_${matchId}`;

        try {
            if (typeof firebaseFirestore !== 'undefined') {
                const fs = window.firebaseFirestore;
                const mainRef = fs.collection('predictions').doc(docId);

                // Fetch community totals AND user's vote simultaneously
                const fetches = [mainRef.get()];
                if (uid) fetches.push(mainRef.collection('userVotes').doc(uid).get());

                const [mainDoc, userVoteDoc] = await Promise.all(fetches);

                return {
                    team1Votes: mainDoc.exists ? (mainDoc.data().team1Votes || 0) : 0,
                    team2Votes: mainDoc.exists ? (mainDoc.data().team2Votes || 0) : 0,
                    userVote:   (userVoteDoc && userVoteDoc.exists) ? userVoteDoc.data().team : null
                };
            }
        } catch (e) {
            console.warn('Firestore prediction fetch failed:', e.message);
        }

        return { team1Votes: 0, team2Votes: 0, userVote: null };
    }


    // Build a single prediction card DOM element
    // matchData = { team1Votes, team2Votes, userVote }
    createPredictionCard(match, { team1Votes = 0, team2Votes = 0, userVote = null } = {}) {
        const card = document.createElement('div');
        card.className = 'match-card prediction-card';
        card.id = `pred-card-${match.id}`;

        const sides = [
            { key: 'team1', id: `vote-t1-${match.id}`, team: this.teamFor(match.team1), votes: team1Votes },
            { key: 'team2', id: `vote-t2-${match.id}`, team: this.teamFor(match.team2), votes: team2Votes }
        ];
        const total = team1Votes + team2Votes;
        sides[0].share = total ? Math.round(team1Votes / total * 100) : 50;
        sides[1].share = 100 - sides[0].share;

        card.innerHTML = `
            ${this.cardHeader(match)}
            <div class="pred-buttons">
                ${sides.map(({ key, id, team }) => `
                    <button type="button" class="pred-btn ${userVote === key ? 'voted' : ''}" id="${id}" style="--team:${team.color}" ${userVote ? 'disabled' : ''}>
                        ${teamBadge(team)}<span class="pred-btn-name">${team.shortName}</span>
                    </button>`).join('<span class="pred-vs">v</span>')}
            </div>
            ${userVote ? `
                <p class="pred-prompt">You predicted ${sides.find(s => s.key === userVote).team.shortName} · ${total} vote${total === 1 ? '' : 's'} so far</p>
                <div class="pred-bar">
                    ${sides.map(({ team, share }) => `<span style="--team:${team.color};width:${share}%"></span>`).join('')}
                </div>
                <div class="pred-bar-labels">${sides.map(({ team, share }) => `<span>${team.shortName} ${share}%</span>`).join('')}</div>`
            : '<p class="pred-prompt">Who will win? Tap a team to vote.</p>'}
            <div class="match-foot"><p class="match-venue">${match.venue}</p></div>
        `;
        if (!userVote) {
            sides.forEach(({ key, id }) => { card.querySelector(`#${id}`).onclick = () => this.castVote(match.id, key); });
        }
        card.appendChild(this.createMatchActions(match));
        return card;
    }

    // Cast a vote — saves to Firestore, then refreshes the card
    async castVote(matchId, teamChoice) {
        const uid = this._getCurrentUID();

        // 🔒 Must be signed in to vote
        if (!uid) {
            this.app.showToast('Please sign in to vote', 'info');
            // Open the sign-in modal
            if (typeof authManager !== 'undefined') authManager.showAuthModal();
            return;
        }

        // A new guest session is a new user, so guests could vote any number of times
        if (firebaseAuth.currentUser.isAnonymous) {
            this.app.showToast('Guests can\'t vote. Please sign in with Google or email.', 'info');
            authManager.showAuthModal();
            return;
        }

        const docId = `match_${matchId}`;
        const match = this.app.matches.matches.find(m => m.id === matchId);
        if (!match) return;

        const winnerName = this.teamFor(match[teamChoice]).shortName;

        // Disable buttons immediately to prevent double-vote
        const card = document.getElementById(`pred-card-${matchId}`);
        if (card) {
            card.querySelectorAll('.pred-btn').forEach(b => {
                b.disabled = true;
                b.style.opacity = '0.6';
            });
        }

        try {
            if (typeof firebaseFirestore !== 'undefined') {
                const fs = window.firebaseFirestore;
                const mainRef  = fs.collection('predictions').doc(docId);
                const userVoteRef = uid ? mainRef.collection('userVotes').doc(uid) : null;

                // Guard: check if this user already voted (race-condition safety)
                if (userVoteRef) {
                    const existing = await userVoteRef.get();
                    if (existing.exists) {
                        this.app.showToast('You already voted for this match!', 'info');
                        if (card) card.querySelectorAll('.pred-btn').forEach(b => { b.disabled = false; b.style.opacity = ''; });
                        return;
                    }
                }

                // ✅ Use a batch with set+merge + FieldValue.increment
                //    This is atomic AND works whether the doc exists or not.
                //    Fixes the bug where a transaction set() could overwrite a
                //    concurrent set() from another account.
                const batch = fs.batch();

                batch.set(mainRef, {
                    [`${teamChoice}Votes`]: firebase.firestore.FieldValue.increment(1)
                }, { merge: true });

                if (userVoteRef) {
                    batch.set(userVoteRef, {
                        team: teamChoice,
                        timestamp: firebase.firestore.FieldValue.serverTimestamp()
                    });
                }

                await batch.commit();

            } else {
                console.warn('Firestore not available — vote not saved to backend');
            }
        } catch (e) {
            console.error('Vote save failed:', e.message);
            this.app.showToast('Could not save vote. Please try again.', 'error');
            if (card) card.querySelectorAll('.pred-btn').forEach(b => { b.disabled = false; b.style.opacity = ''; });
            return;
        }

        // Fetch fresh data from Firestore and replace this card
        const matchData = await this._fetchMatchPrediction(matchId);
        const newCard = this.createPredictionCard(match, matchData);
        if (card) card.replaceWith(newCard);

        this.app.showToast(`You predicted ${winnerName} to win`, 'success');
    }
}

// App Manager
// Global Error Handler
window.onerror = function (msg, url, line, col, error) {
    if (msg.includes('ResizeObserver') || msg.includes('Script error')) return;
    alert(`⚠️ APP ERROR\n\n${msg}\nLine: ${line}`);
    console.error("Global Error:", error);
};

const SCREENS = ['homeScreen', 'teamBuilderScreen', 'matchesScreen', 'matchBuilderScreen', 'savedSquadsScreen'];
const SCREEN_TABS = { homeScreen: 'navTeamsBtn', matchesScreen: 'navMatchesBtn', matchBuilderScreen: 'navMatchesBtn', savedSquadsScreen: 'navSquadsBtn' };

class App {
    constructor() {
        this.app = this; // Self-reference for compatibility

        // Every season's built-in copy: { dates, teams, matches }.
        // Finished seasons never change; the current one is also read live from Firebase.
        this.seasons = { ...window.iplSeasons };
        if (typeof iplData !== 'undefined' && typeof iplMatches !== 'undefined') {
            this.seasons['2026'] = { teams: iplData.teams, matches: iplMatches.matches };
        }
        this.currentSeason = Object.keys(this.seasons).sort().pop();
        this.season = this.currentSeason; // the season on screen

        // Direct Initialization
        this.initDirect();
    }

    // The season on screen, as app.data.teams and app.matches.matches
    get data() { return this.seasons[this.season] || { teams: [], matches: [] }; }
    get matches() { return this.data; }

    // The builder on screen, if there is one
    activeBoard() {
        return { teamBuilderScreen: this.teamSelector, matchBuilderScreen: this.matchBuilder }[this.screen] || null;
    }

    setSeason(season) {
        this.season = season;
        this.renderSeasonSelects();
        const isShown = id => !document.getElementById(id).classList.contains('hidden');
        if (isShown('homeScreen')) this.teamSelector.showHomeScreen();
        if (isShown('matchesScreen')) this.matchSchedule.showMatchesScreen();
    }

    // Show one screen, with the header buttons and highlighted tab that go with it
    showScreen(id, subtitle) {
        SCREENS.forEach(s => document.getElementById(s).classList.toggle('hidden', s !== id));
        document.getElementById('mainNav').classList.toggle('hidden', id === 'teamBuilderScreen');
        document.getElementById('builderActions').classList.toggle('hidden', id !== 'teamBuilderScreen');
        document.querySelectorAll('.btn-nav').forEach(b => b.classList.toggle('active', b.id === SCREEN_TABS[id]));
        document.getElementById('headerSubtitle').textContent = subtitle;

        if (id === this.screen) return;
        window.scrollTo(0, 0);
        if (!this.screen) history.replaceState({ screen: id }, '');
        else if (!this.goingBack) history.pushState({ screen: id }, '');
        this.screen = id;
    }

    // The browser's (or phone's) Back button moves between screens instead of leaving the site
    handleBackButton() {
        const reopen = builder => {
            this.setSeason(builder.season);
            builder.show();
        };
        const open = {
            homeScreen: () => this.teamSelector.showHomeScreen(),
            matchesScreen: () => this.matchSchedule.showMatchesScreen(),
            savedSquadsScreen: () => window.savedSquadsScreen.show(),
            teamBuilderScreen: () => this.teamSelector.selectedTeam ? reopen(this.teamSelector) : this.teamSelector.showHomeScreen(),
            matchBuilderScreen: () => this.matchBuilder ? reopen(this.matchBuilder) : this.matchSchedule.showMatchesScreen()
        };
        window.addEventListener('popstate', ({ state }) => {
            if (!state || !open[state.screen]) return;
            const closing = window.playerCards.isOpen;
            window.playerCards.hide();
            if (closing && state.screen === this.screen) return; // the screen behind the card is still there
            this.goingBack = true;
            open[state.screen]();
            this.goingBack = false;
        });
    }

    // Fill the season dropdowns, newest first, with the season on screen selected
    renderSeasonSelects() {
        document.querySelectorAll('.season-select').forEach(select => {
            select.replaceChildren(...Object.keys(this.seasons).sort().reverse()
                .map(season => new Option(`IPL ${season}`, season, false, season === this.season)));
            select.onchange = () => this.setSeason(select.value);
        });
    }

    initDirect() {
        // 1. Load Data from Firebase with Fallback
        this.loadData();
    }

    async loadData() {
        console.log("🔄 Fetching data...");

        const teamsGrid = document.getElementById('teamsGrid');

        if (teamsGrid) teamsGrid.innerHTML = '<div class="loading-spinner"></div>';

        // TIMEOUT FALLBACK: If Firebase takes > 2 seconds, force local data
        const firebasePromise = (async () => {
            try {
                if (typeof firebaseDB === 'undefined') throw new Error("Firebase DB not init");
                return (await firebaseDB.ref(`seasons/${this.currentSeason}`).once('value')).val();
            } catch (e) {
                return null;
            }
        })();

        const fallbackPromise = new Promise(resolve => setTimeout(() => resolve(null), 2500));

        try {
            const result = await Promise.race([firebasePromise, fallbackPromise]);

            if (result && result.teams) {
                // Firebase Success
                this.useFirebaseData(result);
            } else {
                throw new Error("Firebase Timeout or Empty");
            }
        } catch (error) {
            console.warn("⚠️ Using Local Data Fallback (Firebase slow/failed)", error);

            // Firebase may only be slow: switch to the live data when it arrives
            firebasePromise.then(late => {
                if (!late || !late.teams) return;
                const before = this.dataFingerprint();
                this.useFirebaseData(late);
                if (this.dataFingerprint() !== before) this.redrawLists();
            });
        }

        // 2. Start UI
        this.initializeApp();
    }

    // Replace the built-in copy of the current season with the live one
    useFirebaseData(result) {
        const teams = Object.values(result.teams).map(team => ({
            ...team,
            players: Object.values(team.players || {}).filter(Boolean)
        }));
        const season = { ...this.seasons[this.currentSeason], teams };
        if (result.dates) season.dates = result.dates;
        if (result.updated) season.updated = result.updated;
        if (result.matches) {
            season.matches = Object.values(result.matches).filter(Boolean).sort((a, b) => a.id - b.id);
        }
        this.seasons[this.currentSeason] = season;
        Object.values(result.profiles || {}).forEach(({ name, ...profile }) => { playerProfiles[name] = profile; });
        this.renderUpdated();
        console.log(`✅ Loaded ${teams.length} teams from Firebase`);
    }

    // When the daily update last checked for new squads and results
    renderUpdated() {
        const { updated } = this.seasons[this.currentSeason];
        const time = updated && new Date(updated).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
        document.getElementById('lastUpdated').textContent = time ? `IPL ${this.currentSeason} squads and results last checked ${time}.` : '';
    }

    // Everything the lists show, to tell whether new data needs a redraw
    dataFingerprint() {
        return JSON.stringify([
            this.data.dates,
            this.data.teams.map(t => [t.id, t.name, (t.left || []).map(p => [p.name, p.to, p.retired]),
                t.players.map(p => [p.id, p.name, p.role, p.nationality, p.price, p.joined, p.from])]),
            this.matches.matches.map(m => [m.id, m.date, m.time, m.venue, m.team1, m.team2, m.status,
                m.result && [m.result.team1Score, m.result.team2Score, m.result.summary, m.result.potm]])
        ]);
    }

    // Redraw the list on screen. A squad being built is left alone.
    redrawLists() {
        const isShown = id => !document.getElementById(id).classList.contains('hidden');
        if (isShown('homeScreen')) this.teamSelector.renderTeamsGrid();
        if (isShown('matchesScreen')) this.matchSchedule.renderMatches();
    }

    initializeApp() {
        try {
            this.matchSchedule = new MatchSchedule(this);
            this.teamSelector = new TeamSelector(this);
            window.teamShare = new TeamShare(this);
            window.playerCards = new PlayerCards(this);
            this.setupNavigation();
            this.renderSeasonSelects();

            // Force Show Home
            this.teamSelector.showHomeScreen();

            console.log("App Initialized Successfully");
        } catch (e) {
            console.error("App Initialization Failed:", e);
            document.body.innerHTML = `<div style="color:red; padding:20px;"><h1>App Crashed</h1><p>${e.message}</p></div>`;
        }
    }

    setupNavigation() {
        document.getElementById('navTeamsBtn').onclick = () => this.teamSelector.showHomeScreen();
        document.getElementById('navMatchesBtn').onclick = () => this.matchSchedule.showMatchesScreen();
        document.getElementById('navSquadsBtn').onclick = () => window.savedSquadsScreen && window.savedSquadsScreen.show();
        this.handleBackButton();

        document.addEventListener('keydown', e => {
            if (e.key !== 'Escape') return;
            if (window.playerCards.isOpen) window.playerCards.close();
            document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
        });
    }

    // A short message at the edge of the screen
    showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        document.getElementById('toasts').appendChild(toast);
        setTimeout(() => toast.remove(), 3500);
    }
}

// Initialize the app
window.app = new App();
