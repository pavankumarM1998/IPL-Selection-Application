// Saved Squads Screen Manager
// Handles displaying and managing saved squads

class SavedSquadsScreen {
    constructor(app) {
        this.app = app;
    }

    async show() {
        // Check if user is authenticated
        if (!window.authManager || !window.authManager.isAuthenticated()) {
            window.authManager.showAuthModal();
            return;
        }

        this.app.showScreen('savedSquadsScreen', 'My saved squads');

        // Load and display squads
        await this.loadSquads();
    }

    async loadSquads() {
        const squadsList = document.getElementById('squadsList');
        squadsList.innerHTML = '<div class="loading-spinner"></div>';

        try {
            const [squads, fantasyTeams] = await Promise.all([
                window.squadManager.loadUserSquads(),
                window.squadManager.loadFantasyTeams()
            ]);

            if (squads.length === 0 && fantasyTeams.length === 0) {
                squadsList.innerHTML = `
                    <div class="empty-message">
                        <h3>No saved squads yet</h3>
                        <p>Build a Playing XI and save it to see it here.</p>
                    </div>
                `;
                return;
            }

            squadsList.innerHTML = '';
            squads.forEach(squad => {
                const card = this.createSquadCard(squad);
                squadsList.appendChild(card);
            });

            if (fantasyTeams.length > 0) {
                const heading = document.createElement('h2');
                heading.textContent = 'My fantasy teams';
                squadsList.appendChild(heading);
                fantasyTeams.forEach(team => squadsList.appendChild(this.createFantasyCard(team)));
            }
        } catch (error) {
            console.error('Error loading squads:', error);
            squadsList.innerHTML = '<p class="empty-message">Your squads could not be loaded. Please try again.</p>';
        }
    }

    // Squads saved before there was a choice of season are from 2026
    seasonOf(squad) {
        return squad.season || '2026';
    }

    // The players' faces, then their names with the captain (c) and vice-captain (vc) marked
    playersHTML(players, { captain, viceCaptain }, colorOf) {
        const mark = p => p.id === captain ? ' (c)' : p.id === viceCaptain ? ' (vc)' : '';
        return `
            <div class="faces">${players.map(p => avatar(p.name, colorOf(p))).join('')}</div>
            <p class="squad-players">${players.map(p => p.name + mark(p)).join(', ')}</p>`;
    }

    createSquadCard(squad) {
        const card = document.createElement('div');
        card.className = 'squad-card';

        let createdDate = 'Unknown';
        if (squad.createdAt) {
            // Handle Firestore Timestamp (has .toDate) vs RTDB Timestamp (number)
            if (typeof squad.createdAt.toDate === 'function') {
                createdDate = new Date(squad.createdAt.toDate()).toLocaleDateString();
            } else {
                createdDate = new Date(squad.createdAt).toLocaleDateString();
            }
        }

        const players = (squad.players || []).filter(Boolean);
        card.style.setProperty('--team', squad.teamColor);
        card.innerHTML = `
            <div class="squad-card-header">
                ${teamBadge({ shortName: (squad.teamId || '').toUpperCase(), color: squad.teamColor })}
                <div>
                    <h3>${squad.name}</h3>
                    <p class="squad-team-name">${squad.teamName} • IPL ${this.seasonOf(squad)}</p>
                </div>
            </div>
            ${this.playersHTML(players, squad, () => squad.teamColor)}
            <p class="squad-date">${players.length} players${squad.impactPlayer ? ` + impact player ${squad.impactPlayer.name}` : ''} · Saved ${createdDate}</p>
            <div class="squad-actions">
                <button type="button" class="btn-primary load-squad-btn">Open squad</button>
                <button type="button" class="btn-secondary delete">Delete</button>
            </div>
        `;

        // Load squad button
        const loadBtn = card.querySelector('.load-squad-btn');
        loadBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.loadSquad(squad);
        });

        // Delete button
        const deleteBtn = card.querySelector('.delete');
        deleteBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (confirm(`Delete squad "${squad.name}"?`)) {
                await this.deleteSquad(squad.id);
            }
        });

        return card;
    }

    createFantasyCard(team) {
        // Match ids differ between seasons, so at most one season has this match
        const findMatch = season => this.app.seasons[season].matches.find(m => MatchTeamBuilder.isForMatch(team, m));
        const season = Object.keys(this.app.seasons).find(findMatch);
        const match = season && findMatch(season);
        const card = document.createElement('div');
        card.className = 'squad-card fantasy-card';
        card.innerHTML = `
            <div class="squad-card-header"><div><h3></h3><p class="squad-team-name"></p></div></div>
            ${this.playersHTML(Object.values(team.squad || {}).filter(Boolean), team,
                p => this.app.data.teams.find(t => p.id.startsWith(`${t.id}-`))?.color || '#6b7592')}
            <div class="squad-actions">
                <button type="button" class="btn-primary open-fantasy-btn">Open team</button>
                <button type="button" class="btn-secondary delete-fantasy-btn">Delete</button>
            </div>
        `;
        card.querySelector('h3').textContent = team.matchName;
        card.querySelector('.squad-team-name').textContent = match
            ? `IPL ${season} • ${match.description || `Match ${match.matchNumber}`} • ${new Date(`${match.date}T00:00:00`).toLocaleDateString()}`
            : 'This fixture is no longer in the schedule';

        const openBtn = card.querySelector('.open-fantasy-btn');
        if (match) openBtn.addEventListener('click', () => {
            this.app.setSeason(season);
            new MatchTeamBuilder(this.app, match, team).show();
        });
        else openBtn.remove();

        card.querySelector('.delete-fantasy-btn').addEventListener('click', async () => {
            if (!confirm(`Delete your fantasy team for ${team.matchName}?`)) return;
            try {
                await window.squadManager.deleteFantasyTeam(team.matchId);
                await this.loadSquads();
            } catch (error) {
                console.error('Error deleting fantasy team:', error);
                this.app.showToast('Failed to delete the team', 'error');
            }
        });
        return card;
    }

    loadSquad(squad) {
        // Find the team, in the season the squad was built for
        const season = this.seasonOf(squad);
        const team = this.app.seasons[season]?.teams.find(t => t.id === squad.teamId);
        if (!team) {
            this.app.showToast('This team could not be found', 'error');
            return;
        }
        this.app.setSeason(season);

        // Slots 0-10 are the Playing XI, slot 11 is the impact player
        this.app.teamSelector.selectTeam(team, {
            players: [...squad.players.slice(0, 11), squad.impactPlayer || null],
            captain: squad.captain,
            viceCaptain: squad.viceCaptain
        });
    }

    async deleteSquad(squadId) {
        try {
            await window.squadManager.deleteSquad(squadId);
            await this.loadSquads(); // Reload the list

            if (window.authManager) {
                window.authManager.showToast('Squad deleted successfully', 'success');
            }
        } catch (error) {
            console.error('Error deleting squad:', error);
            if (window.authManager) {
                window.authManager.showToast('Failed to delete squad', 'error');
            }
        }
    }
}

// Initialize when DOM is ready
let savedSquadsScreen;
document.addEventListener('DOMContentLoaded', () => {
    // Wait for app to be initialized
    setTimeout(() => {
        if (window.app) {
            savedSquadsScreen = new SavedSquadsScreen(window.app);
            window.savedSquadsScreen = savedSquadsScreen;
        }
    }, 100);
});
