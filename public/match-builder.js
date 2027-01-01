// Fantasy XI for one fixture, chosen from both teams
class MatchTeamBuilder extends SquadBoard {
    // True if a saved team was built for this fixture (match numbers can be reassigned)
    static isForMatch(savedTeam, match) {
        const teams = [match.team1, match.team2].sort().join(' vs ');
        return savedTeam.matchId === match.id && savedTeam.matchName.split(' vs ').sort().join(' vs ') === teams;
    }

    constructor(app, match, savedPlayers = []) {
        super();
        this.app = app;
        this.season = app.season;
        this.match = match;
        this.matchName = `${match.team1} vs ${match.team2}`;
        app.matchBuilder = this;

        const teams = [match.team1, match.team2].map(id => app.data.teams.find(t => t.id === id.toLowerCase()));
        const players = Array.from({ length: 11 }, (_, i) => savedPlayers[i] || null);
        this.setUpBoard(document.querySelector('#matchBuilderScreen .builder'), teams, players, false);
        if (this.playingXI.length > 0) this.showPane('xi');
    }

    show() {
        const { match } = this;
        const date = new Date(`${match.date}T00:00:00`).toLocaleDateString('en-US', {
            weekday: 'short', year: 'numeric', month: 'short', day: 'numeric'
        });
        document.getElementById('matchHeaderInfo').innerHTML = `
            <h2>${this.matchName}</h2>
            <p>${match.description || `Match ${match.matchNumber}`} · ${date}, ${match.time} IST · ${match.venue}</p>
        `;
        document.getElementById('backFromMatchBuilder').onclick = () => this.app.matchSchedule.showMatchesScreen();
        document.getElementById('saveFantasyBtn').onclick = () => this.save();
        this.app.showScreen('matchBuilderScreen', `Fantasy XI: ${this.matchName}`);
    }

    async save() {
        if (this.match.status === 'completed') {
            this.app.showToast('This match is over, so the team can no longer be changed', 'error');
            return;
        }
        if (this.playingXI.length < 11) {
            this.app.showToast(`Choose 11 players first. You have ${this.playingXI.length}.`, 'error');
            return;
        }
        const user = firebase.auth().currentUser;
        if (!user) {
            this.app.showToast('Please sign in to save your team', 'info');
            window.authManager.showAuthModal();
            return;
        }

        try {
            await firebase.database().ref(`users/${user.uid}/fantasy_squads/${this.match.id}`).set({
                userId: user.uid,
                matchId: this.match.id,
                matchName: this.matchName,
                squad: this.playingXI.map(({ id, name, role, nationality = 'IND' }) => ({ id, name, role, nationality })),
                updatedAt: firebase.database.ServerValue.TIMESTAMP
            });
            this.app.showToast('Fantasy team saved', 'success');
        } catch (error) {
            console.error('Save Error:', error);
            this.app.showToast('Failed to save team: ' + error.message, 'error');
        }
    }
}
