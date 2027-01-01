// IPL Team Selection Tool - Refactored Application Logic

class TeamSelector {
    constructor(app) {
        this.app = app;
        this.selectedTeam = null;
        this.selectedPlayers = new Array(12).fill(null); // 11 + 1 impact player
        this.init();
    }

    reset() {
        this.selectedTeam = null;
        this.selectedPlayers = new Array(12).fill(null);
        this.showHomeScreen();
    }

    init() {
        this.showHomeScreen();
        this.setupEventListeners();
        this.setupActionListeners();
    }

    // Show home screen with team selection
    showHomeScreen() {
        const homeScreen = document.getElementById('homeScreen');
        const teamBuilderScreen = document.getElementById('teamBuilderScreen');
        const matchesScreen = document.getElementById('matchesScreen');
        const savedSquadsScreen = document.getElementById('savedSquadsScreen');

        if (homeScreen) { homeScreen.classList.remove('hidden'); homeScreen.style.display = 'block'; }
        if (teamBuilderScreen) { teamBuilderScreen.classList.add('hidden'); teamBuilderScreen.style.display = 'none'; }
        if (matchesScreen) { matchesScreen.classList.add('hidden'); matchesScreen.style.display = 'none'; }
        if (savedSquadsScreen) { savedSquadsScreen.classList.add('hidden'); savedSquadsScreen.style.display = 'none'; }

        // Ensure Match Builder is hidden
        const matchBuilderScreen = document.getElementById('matchBuilderScreen');
        if (matchBuilderScreen) { matchBuilderScreen.classList.add('hidden'); matchBuilderScreen.style.display = 'none'; }

        document.getElementById('headerSubtitle').textContent = 'Build Your Dream Team';

        // Restore Main Navigation
        const mainNav = document.getElementById('mainNav');
        const builderActions = document.getElementById('builderActions');

        if (mainNav) { mainNav.classList.remove('hidden'); mainNav.style.display = 'flex'; }
        if (builderActions) { builderActions.classList.add('hidden'); builderActions.style.display = 'none'; }

        // Update Nav Active States
        const navTeamsBtn = document.getElementById('navTeamsBtn');
        const navMatchesBtn = document.getElementById('navMatchesBtn');
        const navSquadsBtn = document.getElementById('navSquadsBtn');

        if (navTeamsBtn) navTeamsBtn.classList.add('active');
        if (navMatchesBtn) navMatchesBtn.classList.remove('active');
        if (navSquadsBtn) navSquadsBtn.classList.remove('active');

        this.renderTeamsGrid();
    }

    // Render teams grid on home screen
    // Render teams grid on home screen
    renderTeamsGrid() {
        const teamsGrid = document.getElementById('teamsGrid');
        teamsGrid.innerHTML = '';

        if (this.app.data.teams.length === 0) {
            teamsGrid.innerHTML = '<div style="color:red; font-size:20px; text-align:center; grid-column:1/-1;">The teams could not be loaded. Please refresh the page.</div>';
            return;
        }

        try {
            this.app.data.teams.forEach(team => {
                try {
                    const teamCard = this.createHomeTeamCard(team);
                    if (teamCard) teamsGrid.appendChild(teamCard);
                } catch (err) {
                    console.error("Error creating card for team:", team, err);
                }
            });

        } catch (e) {
            console.error("Critical Render Error", e);
            teamsGrid.innerHTML = `<div style="color:red">Render Error: ${e.message}</div>`;
        }
    }

    // Create team card for home screen
    createHomeTeamCard(team) {
        const card = document.createElement('div');
        card.className = 'team-card-home';
        card.dataset.teamId = team.id;

        card.innerHTML = `
            <div class="team-card-content">
                <div class="team-logo">
                    <img src="${team.logo}" alt="${team.name} Logo" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
                    <div class="logo-fallback" style="display:none;">${team.shortName}</div>
                </div>
                <div>
                    <div class="team-name">${team.name}</div>
                    <div class="team-short">${team.shortName}</div>
                    <div class="team-players-count">${team.players.length} Players</div>
                </div>
            </div>
        `;

        card.addEventListener('click', () => {
            this.selectTeam(team);
        });

        return card;
    }

    // Select a team and show team builder
    selectTeam(team) {
        this.selectedTeam = team;
        this.selectedPlayers = new Array(12).fill(null);
        this.showTeamBuilder();
    }

    // Show team builder screen
    showTeamBuilder() {
        // Hide all other screens
        document.getElementById('homeScreen').classList.add('hidden');
        document.getElementById('matchesScreen').classList.add('hidden');
        document.getElementById('savedSquadsScreen').classList.add('hidden');
        document.getElementById('matchBuilderScreen').classList.add('hidden'); // Safety

        // Show Team Builder
        const teamBuilderScreen = document.getElementById('teamBuilderScreen');
        teamBuilderScreen.classList.remove('hidden');
        teamBuilderScreen.style.display = 'flex'; // Force flex for layout

        if (document.getElementById('homeScreen')) document.getElementById('homeScreen').style.display = 'none';

        document.getElementById('headerSubtitle').textContent = `${this.selectedTeam.name} • IPL ${this.app.season}`;
        document.getElementById('teamNameTitle').textContent = `${this.selectedTeam.shortName} Players`;

        // Add header buttons
        this.renderHeaderButtons();

        // Render players and playing XI
        this.renderPlayers();
        this.renderPlayingXI();
        this.updateStats();
    }

    // Render header buttons for team builder screen
    renderHeaderButtons() {
        const mainNav = document.getElementById('mainNav');
        const builderActions = document.getElementById('builderActions');

        if (mainNav) {
            mainNav.classList.add('hidden');
            mainNav.style.display = 'none'; // Force hide
        }

        if (builderActions) {
            builderActions.classList.remove('hidden');
            builderActions.style.display = 'flex'; // Force show
        } else {
            console.error('Builder Actions container not found!');
        }
    }

    setupActionListeners() {
        // Clear listeners first to avoid duplicates if this is called multiple times
        // actually we will use onclick to be safe and overwrite

        const backBtn = document.getElementById('backBtn');
        const saveBtn = document.getElementById('saveBtn');
        const exportBtn = document.getElementById('exportBtn');
        const clearAllBtn = document.getElementById('clearAllBtn');

        if (backBtn) backBtn.onclick = () => this.showHomeScreen();

        if (saveBtn) {
            saveBtn.onclick = async () => {
                // Validation
                const playingXI = this.selectedPlayers.slice(0, 11).filter(p => p !== null);
                if (playingXI.length < 11) {
                    alert('⚠️ SQUAD INCOMPLETE\n\nYou must select exactly 11 players.\n\nCurrent: ' + playingXI.length + '/11');
                    return;
                }

                // Auth Check
                if (!firebase.auth().currentUser) {
                    alert('Please Sign In to save your squad.');
                    const authModal = document.getElementById('authModal');
                    if (authModal) authModal.classList.remove('hidden');
                    return;
                }

                const squadName = prompt('Enter a name for this squad:', `${this.selectedTeam.shortName} Playing XI`);
                if (!squadName) return;

                try {
                    const squadData = {
                        name: squadName,
                        season: this.app.season,
                        teamId: this.selectedTeam.id,
                        teamName: this.selectedTeam.name,
                        teamColor: this.selectedTeam.color,
                        teamLogo: this.selectedTeam.logo,
                        players: playingXI, // USE VALIDATED ARRAY (exactly 11)
                        impactPlayer: this.selectedPlayers[11]
                    };

                    await window.squadManager.saveSquad(squadData);

                    // Show success and redirect
                    this.app.showToast(`✅ Squad "${squadName}" saved!`, 'success');

                    // Switch to Saved Squads screen
                    if (window.savedSquadsScreen) {
                        window.savedSquadsScreen.show();

                        // Update Nav UI
                        const navTeamsBtn = document.getElementById('navTeamsBtn');
                        const navMatchesBtn = document.getElementById('navMatchesBtn');
                        const navSquadsBtn = document.getElementById('navSquadsBtn');

                        if (navTeamsBtn) navTeamsBtn.classList.remove('active');
                        if (navMatchesBtn) navMatchesBtn.classList.remove('active');
                        if (navSquadsBtn) navSquadsBtn.classList.add('active');
                    }
                } catch (error) {
                    console.error('Error saving squad:', error);
                    alert('❌ SAVE FAILED: ' + error.message);
                }
            };
        }

        if (exportBtn) exportBtn.onclick = () => this.exportSquad();

        if (clearAllBtn) clearAllBtn.onclick = () => this.clearAll();
    }

    // Render players list grouped by role
    renderPlayers() {
        const playersList = document.getElementById('playersList');
        playersList.innerHTML = '';
        playersList.scrollTop = 0; // Reset scroll

        if (!this.selectedTeam || !this.selectedTeam.players) return;

        // Categories
        const categories = [
            { id: 'wicketkeeper', title: 'Wicket Keepers' },
            { id: 'batsman', title: 'Batters' },
            { id: 'all-rounder', title: 'All Rounders' },
            { id: 'bowler', title: 'Bowlers' }
        ];

        categories.forEach(cat => {
            const playersInRole = this.selectedTeam.players.filter(p => p.role === cat.id);
            if (playersInRole.length > 0) {
                // Section Header
                const header = document.createElement('div');
                header.className = 'role-group-header';
                // Glassmorphism background to match theme and prevent overlapping text visibility
                header.style.cssText = `
                    padding: 12px 15px; 
                    background: rgba(248, 249, 252, 0.95); 
                    backdrop-filter: blur(5px);
                    color: var(--color-text-secondary); 
                    font-weight: 700; 
                    font-size: 0.85rem; 
                    text-transform: uppercase; 
                    letter-spacing: 1px; 
                    position: sticky; 
                    top: 0; 
                    z-index: 10; 
                    margin-top: 0; 
                    border-bottom: 1px solid rgba(0,0,0,0.05);
                    box-shadow: 0 2px 4px rgba(0,0,0,0.02);
                `;
                header.textContent = cat.title;
                playersList.appendChild(header);

                // Players
                playersInRole.forEach(player => {
                    const playerItem = this.createPlayerItem(player);
                    playersList.appendChild(playerItem);
                });
            }
        });
    }

    // Drag and Drop Handlers
    handleDragStart(e) {
        const playerId = e.currentTarget.dataset.playerId;
        const playerName = e.currentTarget.dataset.playerName;
        const role = e.currentTarget.dataset.role;
        const nationality = e.currentTarget.dataset.nationality || 'IND';

        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('playerId', playerId);
        e.dataTransfer.setData('playerName', playerName);
        e.dataTransfer.setData('role', role);
        e.dataTransfer.setData('nationality', nationality);

        e.currentTarget.style.opacity = '0.5';
    }

    handleDragEnd(e) {
        e.currentTarget.style.opacity = '1';
    }

    handleDragOver(e) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        e.currentTarget.classList.add('drag-over');
    }

    handleDragLeave(e) {
        e.currentTarget.classList.remove('drag-over');
    }

    handleDrop(e) {
        e.preventDefault();
        e.currentTarget.classList.remove('drag-over');

        const slotIndex = parseInt(e.currentTarget.dataset.slotIndex);
        const playerId = e.dataTransfer.getData('playerId');
        const playerName = e.dataTransfer.getData('playerName');
        const role = e.dataTransfer.getData('role');
        const nationality = e.dataTransfer.getData('nationality') || 'IND';

        // 1. Check if player is already selected
        if (this.isPlayerSelected(playerId)) {
            this.showWarning('⚠️ This player is already in your team!');
            return;
        }

        // 2. FOREIGN PLAYER LIMIT CHECK
        if (nationality !== 'IND') {
            const currentForeignCount = this.selectedPlayers.filter(p => p && p.nationality !== 'IND' && p.nationality !== undefined).length;
            // Check if the slot we are dropping into HAS a foreign player currently (replacing one doesn't increase count)
            const existingPlayerInSlot = this.selectedPlayers[slotIndex];
            const isReplacingForeign = existingPlayerInSlot && existingPlayerInSlot.nationality !== 'IND';

            if (currentForeignCount >= 4 && !isReplacingForeign) {
                this.showWarning('Please select only 4 foreign players!');
                return;
            }
        }

        // 3. Add player to slot
        this.addPlayer(slotIndex, {
            id: playerId,
            name: playerName,
            role: role,
            nationality: nationality
        });
    }

    // Get role icon based on player role
    getRoleIcon(role) {
        const icons = {
            'batsman': '🏏',
            'bowler': '⚾',
            'all-rounder': '🏏⚾',
            'wicketkeeper': '🧤'
        };
        return icons[role] || '🏏';
    }

    // Get nationality indicator (flight symbol for foreign players)
    getNationalityIndicator(nationality) {
        return nationality !== 'IND' ? '✈️' : '';
    }

    // Create a player item
    createPlayerItem(player) {
        const item = document.createElement('div');
        item.className = 'player-item';
        item.dataset.playerId = player.id;
        item.dataset.playerName = player.name;
        item.dataset.role = player.role;
        item.dataset.nationality = player.nationality || 'IND';
        item.draggable = true;

        const roleIcon = this.getRoleIcon(player.role);
        const nationalityIcon = this.getNationalityIndicator(player.nationality || 'IND');

        // Safety Fallback for roleNames
        const localRoleNames = (typeof roleNames !== 'undefined') ? roleNames : {
            'batsman': 'Batsman',
            'bowler': 'Bowler',
            'all-rounder': 'All-Rounder',
            'wicketkeeper': 'Wicketkeeper'
        };

        item.innerHTML = `
            <div class="player-details">
                <div class="player-name">
                    ${player.name} ${nationalityIcon} ${roleIcon}
                </div>
                <span class="player-role ${player.role}">${localRoleNames[player.role] || player.role}</span>
            </div>
            <svg class="drag-handle" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="3" y1="12" x2="21" y2="12"></line>
                <line x1="3" y1="6" x2="21" y2="6"></line>
                <line x1="3" y1="18" x2="21" y2="18"></line>
            </svg>
        `;

        // Drag events
        item.addEventListener('dragstart', (e) => this.handleDragStart(e));
        item.addEventListener('dragend', (e) => this.handleDragEnd(e));

        return item;
    }

    // Render Playing XI board with Structured Groups
    renderPlayingXI() {
        const playingXI = document.getElementById('playingXI');
        const impactPlayerSlot = document.getElementById('impactPlayerSlot');

        if (!playingXI) return;

        playingXI.innerHTML = '';

        // Apply Grid Layout to the Main Container (Row-wise/Grid-wise instead of potentially Stacked)
        playingXI.style.display = 'grid';
        playingXI.style.gridTemplateColumns = 'repeat(2, 1fr)'; // 2 Sections per row
        playingXI.style.gap = '20px';
        playingXI.style.alignItems = 'start';

        // Define Structure
        const sections = [
            { title: 'Top Order', count: 3, startIndex: 0, desc: 'Openers & No.3' },
            { title: 'Middle Order', count: 3, startIndex: 3, desc: 'Anchors & Spin Players' },
            { title: 'Finishers', count: 2, startIndex: 6, desc: 'Power Hitters' },
            { title: 'Bowlers', count: 3, startIndex: 8, desc: 'Wicket Takers' }
        ];

        sections.forEach(section => {
            // Container
            const sectionContainer = document.createElement('div');
            sectionContainer.className = 'xi-section-container';
            sectionContainer.style.cssText = 'margin-bottom: 20px; background: rgba(255,255,255,0.5); padding: 15px; border-radius: 12px; border: 1px solid rgba(0,0,0,0.05);';

            // Header
            const header = document.createElement('div');
            header.innerHTML = `
                <div style="font-weight: 700; color: var(--color-text-primary); font-size: 0.95rem; display: flex; align-items: center; justify-content: space-between;">
                    <span>${section.title}</span>
                    <span style="font-size: 0.75rem; color: var(--color-text-muted); font-weight: normal;">${section.desc}</span>
                </div>
            `;
            sectionContainer.appendChild(header);

            // Grid
            const grid = document.createElement('div');
            grid.className = 'xi-section-grid';
            grid.style.cssText = 'display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; margin-top: 10px;';

            for (let i = 0; i < section.count; i++) {
                const globalIndex = section.startIndex + i;
                const slot = this.createPlayerSlot(globalIndex, this.selectedPlayers[globalIndex]);
                grid.appendChild(slot);
            }

            sectionContainer.appendChild(grid);
            playingXI.appendChild(sectionContainer);
        });

        // Impact Player
        if (impactPlayerSlot) {
            impactPlayerSlot.innerHTML = '';
            const slot = this.createPlayerSlot(11, this.selectedPlayers[11], true);
            impactPlayerSlot.appendChild(slot);
        }
    }

    // Create a player slot
    createPlayerSlot(index, player, isImpactPlayer = false) {
        const slot = document.createElement('div');
        slot.className = `player-slot ${player ? 'filled' : 'empty'}`;
        slot.dataset.slotIndex = index;

        // Make drop target
        slot.addEventListener('dragover', (e) => this.handleDragOver(e));
        slot.addEventListener('dragleave', (e) => this.handleDragLeave(e));
        slot.addEventListener('drop', (e) => this.handleDrop(e));

        if (!player) {
            slot.innerHTML = `
                ${!isImpactPlayer ? `<div class="slot-number" style="background: rgba(0,0,0,0.05); color: #999;">${index + 1}</div>` : ''}
                <div class="empty-slot-content">
                    <span class="plus-icon">+</span>
                    <span class="empty-text">Select Player</span>
                </div>
            `;
        } else {
            const roleIcon = this.getRoleIcon(player.role);
            const nationalityIcon = this.getNationalityIndicator(player.nationality || 'IND');

            // Safety Fallback for roleNames
            const localRoleNames = (typeof roleNames !== 'undefined') ? roleNames : {
                'batsman': 'Batsman',
                'bowler': 'Bowler',
                'all-rounder': 'All-Rounder',
                'wicketkeeper': 'Wicketkeeper'
            };

            slot.style.background = `linear-gradient(135deg, ${this.selectedTeam.color}dd, ${this.selectedTeam.color}88)`;

            slot.innerHTML = `
                ${!isImpactPlayer ? `<div class="slot-number">${index + 1}</div>` : ''}
                <div class="slot-player-info">
                    <div class="slot-player-name">${player.name} ${nationalityIcon} ${roleIcon}</div>
                    <div class="slot-player-team">${this.selectedTeam.shortName}</div>
                    <div class="slot-player-role">${localRoleNames[player.role] || player.role}</div>
                </div>
                <button class="remove-player" aria-label="Remove player">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <line x1="18" y1="6" x2="6" y2="18"></line>
                        <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                </button>
            `;

            slot.querySelector('.remove-player').addEventListener('click', (e) => {
                e.stopPropagation();
                this.removePlayer(index);
            });
        }

        return slot;
    }

    // Drag and Drop Handlers
    handleDragStart(e) {
        const playerId = e.currentTarget.dataset.playerId;
        const playerName = e.currentTarget.dataset.playerName;
        const role = e.currentTarget.dataset.role;
        const nationality = e.currentTarget.dataset.nationality || 'IND';

        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('playerId', playerId);
        e.dataTransfer.setData('playerName', playerName);
        e.dataTransfer.setData('role', role);
        e.dataTransfer.setData('nationality', nationality);

        e.currentTarget.style.opacity = '0.5';
    }

    handleDragEnd(e) {
        e.currentTarget.style.opacity = '1';
    }

    handleDragOver(e) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        e.currentTarget.classList.add('drag-over');
    }

    handleDragLeave(e) {
        e.currentTarget.classList.remove('drag-over');
    }

    handleDrop(e) {
        e.preventDefault();
        e.currentTarget.classList.remove('drag-over');

        const slotIndex = parseInt(e.currentTarget.dataset.slotIndex);
        const playerId = e.dataTransfer.getData('playerId');
        const playerName = e.dataTransfer.getData('playerName');
        const role = e.dataTransfer.getData('role');
        const nationality = e.dataTransfer.getData('nationality') || 'IND';

        // 1. Check if player is already selected
        if (this.isPlayerSelected(playerId)) {
            // Check if we are dropped ONTO the same slot (no-op)
            if (this.selectedPlayers[slotIndex] && this.selectedPlayers[slotIndex].id === playerId) {
                return;
            }
            this.app.showToast('⚠️ Player already in team', 'warning');
            return;
        }

        // 2. FOREIGN PLAYER LIMIT CHECK - STRICT
        if (nationality !== 'IND') {
            // Count EXISTING foreign players in the array loop
            let currentForeignCount = 0;
            for (let i = 0; i < 12; i++) {
                if (this.selectedPlayers[i] && this.selectedPlayers[i].nationality !== 'IND') {
                    currentForeignCount++;
                }
            }

            // Check if the slot we are dropping into HAS a foreign player currently
            // If we are replacing a foreign player with another foreign player, the count effectively doesn't change for validation purposes
            const existingPlayerInSlot = this.selectedPlayers[slotIndex];
            const isReplacingForeign = existingPlayerInSlot && existingPlayerInSlot.nationality !== 'IND';

            // If count is already 4 (or more) AND we are NOT replacing an existing foreign player, BLOCK IT.
            if (currentForeignCount >= 4 && !isReplacingForeign) {
                this.app.showToast('❌ Limit Reached: Max 4 Overseas Players allowed!', 'error');
                return;
            }
        }

        // 3. Add player to slot
        this.addPlayer(slotIndex, {
            id: playerId,
            name: playerName,
            role: role,
            nationality: nationality
        });
    }

    // Add player to a slot
    addPlayer(slotIndex, player) {
        this.selectedPlayers[slotIndex] = player;
        this.renderPlayingXI();
        this.updatePlayerAvailability();
        this.updateStats();
    }

    // Remove player from a slot
    removePlayer(slotIndex) {
        this.selectedPlayers[slotIndex] = null;
        this.renderPlayingXI();
        this.updatePlayerAvailability();
        this.updateStats();
    }

    // Check if player is already selected
    isPlayerSelected(playerId) {
        return this.selectedPlayers.some(player => player && player.id === playerId);
    }

    // Update player availability in players list
    updatePlayerAvailability() {
        const allPlayerItems = document.querySelectorAll('.player-item');
        allPlayerItems.forEach(item => {
            const playerId = item.dataset.playerId;
            if (this.isPlayerSelected(playerId)) {
                item.classList.add('selected');
            } else {
                item.classList.remove('selected');
            }
        });
    }

    // Update statistics and warnings
    updateStats() {
        const playingXICount = this.selectedPlayers.slice(0, 11).filter(p => p !== null).length;

        // Update player count
        document.getElementById('playerCount').textContent = `${playingXICount} / 11`;

        // Show warnings/insights
        this.updateWarnings();
    }

    // Update warnings and insights
    updateWarnings() {
        const infoSection = document.getElementById('infoSection');
        const warnings = [];

        const playingXI = this.selectedPlayers.slice(0, 11).filter(p => p !== null);

        // Check for wicketkeeper
        const hasWicketkeeper = playingXI.some(p => p && p.role === 'wicketkeeper');
        if (playingXI.length > 0 && !hasWicketkeeper) {
            warnings.push({
                type: 'warning',
                message: '⚠️ No wicketkeeper selected in Playing XI'
            });
        }

        // Role distribution
        const roleCounts = {
            batsman: 0,
            bowler: 0,
            'all-rounder': 0,
            wicketkeeper: 0
        };
        playingXI.forEach(p => {
            if (p) roleCounts[p.role]++;
        });

        if (playingXI.length >= 8 && roleCounts.bowler < 3) {
            warnings.push({
                type: 'info',
                message: `ℹ️ Only ${roleCounts.bowler} dedicated bowler(s). Consider adding more bowling options`
            });
        }

        // Render warnings
        if (warnings.length > 0) {
            infoSection.innerHTML = warnings.map(w => `
                <div class="info-card ${w.type === 'warning' ? 'warning-card' : ''}">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="12" cy="12" r="10"/>
                        <line x1="12" y1="16" x2="12" y2="12"/>
                        <line x1="12" y1="8" x2="12.01" y2="8"/>
                    </svg>
                    <p>${w.message}</p>
                </div>
            `).join('');
        } else if (playingXI.length === 0) {
            infoSection.innerHTML = `
                <div class="info-card">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="12" cy="12" r="10"/>
                        <line x1="12" y1="16" x2="12" y2="12"/>
                        <line x1="12" y1="8" x2="12.01" y2="8"/>
                    </svg>
                    <p>Drag and drop players to build your Playing XI</p>
                </div>
            `;
        } else {
            infoSection.innerHTML = `
                <div class="info-card">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                        <polyline points="22 4 12 14.01 9 11.01"></polyline>
                    </svg>
                    <p>✨ Team composition looks good! ${playingXI.length === 11 ? 'Playing XI is complete!' : `Add ${11 - playingXI.length} more player(s)`}</p>
                </div>
            `;
        }
    }

    // Show warning toast
    showWarning(message) {
        const toast = document.createElement('div');
        toast.style.cssText = `
            position: fixed;
            top: 100px;
            right: 30px;
            background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
            color: white;
            padding: 1rem 1.5rem;
            border-radius: 12px;
            box-shadow: 0 10px 25px rgba(0, 0, 0, 0.3);
            z-index: 1000;
            animation: slideIn 0.3s ease;
            font-weight: 500;
        `;
        toast.textContent = message;
        document.body.appendChild(toast);

        setTimeout(() => {
            toast.style.animation = 'slideOut 0.3s ease';
            setTimeout(() => toast.remove(), 300);
        }, 2000);
    }

    // Setup event listeners
    setupEventListeners() {
        // Search functionality
        const searchInput = document.getElementById('playerSearch');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                this.searchPlayers(e.target.value);
            });
        }
    }

    // Export team as Text (Notepad)
    exportSquad() {
        const playingXI = this.selectedPlayers.slice(0, 11).filter(p => p !== null);

        if (playingXI.length === 0) {
            alert('⚠️ CANNOT EXPORT\n\nPlease add at least one player to your squad before exporting.');
            return;
        }

        try {
            const roleNames = {
                'batsman': 'Batsman',
                'bowler': 'Bowler',
                'all-rounder': 'All-Rounder',
                'wicketkeeper': 'Wicketkeeper'
            };

            let exportText = `🏏 ${this.selectedTeam.name} - Playing XI\n`;
            exportText += `═══════════════════════════════\n\n`;
            exportText += `PLAYING XI:\n`;

            playingXI.forEach((player, index) => {
                exportText += `${index + 1}. ${player.name} - ${roleNames[player.role] || player.role}\n`;
            });

            // Impact Player
            const impactPlayer = this.selectedPlayers[11];
            if (impactPlayer) {
                exportText += `\nIMPACT PLAYER:\n`;
                exportText += `${impactPlayer.name} - ${roleNames[impactPlayer.role] || impactPlayer.role}\n`;
            }

            exportText += `\n═══════════════════════════════\n`;
            exportText += `Generate your own at Cricket Squad Builder\n`;

            const blob = new Blob([exportText], { type: 'text/plain' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${this.selectedTeam.shortName}_XI.txt`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            alert('✅ EXPORT SUCCESS\n\nSquad list downloaded as Text file!');

        } catch (error) {
            console.error("Export Failed:", error);
            const roleNames = {
                'batsman': 'Batsman',
                'bowler': 'Bowler',
                'all-rounder': 'All-Rounder',
                'wicketkeeper': 'Wicketkeeper'
            };

            let exportText = `🏏 ${this.selectedTeam.name} - Playing XI\n`;
            exportText += `═══════════════════════════════\n\n`;
            exportText += `PLAYING XI:\n`;

            playingXI.forEach((player, index) => {
                exportText += `${index + 1}. ${player.name} - ${roleNames[player.role] || player.role}\n`;
            });

            // Impact Player
            const impactPlayer = this.selectedPlayers[11];
            if (impactPlayer) {
                exportText += `\nIMPACT PLAYER:\n`;
                exportText += `${impactPlayer.name} - ${roleNames[impactPlayer.role] || impactPlayer.role}\n`;
            }

            exportText += `\n═══════════════════════════════\n`;
            exportText += `Generate your own at Cricket Squad Builder\n`;

            const blob = new Blob([exportText], { type: 'text/plain' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${this.selectedTeam.shortName}_XI.txt`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            this.app.showToast('✅ Squad Text Exported!', 'success');
        }
    }

    // Search players
    searchPlayers(query) {
        const lowerQuery = query.toLowerCase();
        const allPlayerItems = document.querySelectorAll('.player-item');

        allPlayerItems.forEach(item => {
            const playerName = item.dataset.playerName.toLowerCase();

            if (playerName.includes(lowerQuery)) {
                item.style.display = 'flex';
            } else {
                item.style.display = 'none';
            }
        });
    }

    // Clear all players
    clearAll() {
        this.selectedPlayers = new Array(12).fill(null);
        this.renderPlayingXI();
        this.updatePlayerAvailability();
        this.updateStats();
    }
}

// CSS for toast animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from {
            transform: translateX(400px);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    @keyframes slideOut {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(400px);
            opacity: 0;
        }
    }
`;
document.head.appendChild(style);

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

// Match Schedule Manager
class MatchSchedule {
    constructor(app) {
        this.app = app;
        this.currentFilter = 'all';
        this.aiPreviewCache = {}; // Cache AI responses
        
        // Initialize AI Modal elements
        this.aiModal = document.getElementById('aiAnalysisModal');
        this.aiModalBody = document.getElementById('aiModalBody');
        this.closeAiModalBtn = document.getElementById('closeAiModalBtn');
        
        if (this.closeAiModalBtn) {
            this.closeAiModalBtn.onclick = () => {
                if (this.aiModal) this.aiModal.classList.add('hidden');
            };
        }
        
        // Close modal on outside click
        window.onclick = (event) => {
            if (event.target === this.aiModal) {
                this.aiModal.classList.add('hidden');
            }
        };

        this.setupMatchesEventListeners();
    }

    reset() {
        this.renderMatches();
    }

    showMatchesScreen() {
        const homeScreen = document.getElementById('homeScreen');
        const teamBuilderScreen = document.getElementById('teamBuilderScreen');
        const matchesScreen = document.getElementById('matchesScreen');
        const savedSquadsScreen = document.getElementById('savedSquadsScreen');

        if (homeScreen) { homeScreen.classList.add('hidden'); homeScreen.style.display = 'none'; }
        if (teamBuilderScreen) { teamBuilderScreen.classList.add('hidden'); teamBuilderScreen.style.display = 'none'; }
        if (matchesScreen) { matchesScreen.classList.remove('hidden'); matchesScreen.style.display = 'block'; }
        if (savedSquadsScreen) { savedSquadsScreen.classList.add('hidden'); savedSquadsScreen.style.display = 'none'; }
        document.getElementById('matchBuilderScreen').classList.add('hidden');

        document.getElementById('headerSubtitle').textContent = `IPL ${this.app.season} Schedule`;

        // Update navigation buttons
        const navTeamsBtn = document.getElementById('navTeamsBtn');
        const navMatchesBtn = document.getElementById('navMatchesBtn');
        const navSquadsBtn = document.getElementById('navSquadsBtn');

        if (navTeamsBtn) navTeamsBtn.classList.remove('active');
        if (navMatchesBtn) navMatchesBtn.classList.add('active');
        if (navSquadsBtn) navSquadsBtn.classList.remove('active');

        // Render matches list
        this.renderMatches();
    }

    // Removed setupSectionTabs 

    setupMatchesEventListeners() {
        // Filter tabs
        const filterTabs = document.querySelectorAll('.filter-tab');
        filterTabs.forEach(tab => {
            tab.addEventListener('click', () => {
                // Update active tab
                filterTabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');

                // Update filter and re-render
                this.currentFilter = tab.dataset.filter;
                this.renderMatches();
            });
        });
    }

    async renderMatches() {
        const matchesList = document.getElementById('matchesList');
        const renderId = this.renderId = (this.renderId || 0) + 1;
        if (this.app.matches.matches.length === 0) {
            this.renderNoFixtures(matchesList);
            return;
        }
        matchesList.innerHTML = '<div class="pred-loading"><div class="pred-loading-spinner"></div><p>Loading matches…</p></div>';

        // Filter matches
        let filteredMatches = this.app.matches.matches;

        // Runtime fix: re-classify matches that have finished since the data was saved
        const now = new Date();
        this.app.matches.matches.forEach(match => {
            if (match.status !== 'completed' && match.team1 !== 'TBA') {
                const matchDateTime = new Date(`${match.date}T${match.time}:00+05:30`);
                matchDateTime.setHours(matchDateTime.getHours() + 4); // allow 4hrs for match to finish
                if (matchDateTime < now) {
                    match.status = 'completed';
                }
            }
        });

        if (this.currentFilter !== 'all') {
            filteredMatches = this.app.matches.matches.filter(match => {
                if (this.currentFilter === 'upcoming') {
                    return match.status === 'upcoming' && match.team1 !== 'TBA';
                }
                if (this.currentFilter === 'playoff') return match.category !== 'league';
                return match.category === this.currentFilter;
            });
        }

        // Pre-fetch predictions for upcoming matches
        const upcomingInView = filteredMatches.filter(m => m.status === 'upcoming' && m.team1 !== 'TBA');
        let allMatchData = [];
        if (upcomingInView.length > 0) {
            allMatchData = await Promise.all(
                upcomingInView.map(m => this._fetchMatchPrediction(m.id))
            );
            // Another season or filter was chosen while the votes were loading
            if (renderId !== this.renderId) return;
        }

        matchesList.innerHTML = '';

        // Render match cards
        filteredMatches.forEach(match => {
            if (match.status === 'upcoming' && match.team1 !== 'TBA') {
                const dataIndex = upcomingInView.findIndex(m => m.id === match.id);
                const matchData = dataIndex !== -1 ? allMatchData[dataIndex] : {};
                matchesList.appendChild(this.createPredictionCard(match, matchData));
            } else {
                const matchCard = this.createMatchCard(match);
                matchesList.appendChild(matchCard);
            }
        });

        // Show empty state if no matches
        if (filteredMatches.length === 0) {
            matchesList.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; padding: 3rem; color: var(--color-text-secondary);">
                    <p>No matches found for this filter.</p>
                </div>
            `;
        }
    }

    // A season whose fixtures have not been announced
    renderNoFixtures(matchesList) {
        const { dates } = this.app.data;
        matchesList.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 3rem; color: var(--color-text-secondary);">
                <p style="font-size: 1.2rem; margin-bottom: 1rem;">🗓️ The IPL ${this.app.season} fixtures haven't been announced yet</p>
                ${dates ? `<p>Season dates: ${dates}</p>` : ''}
                <p>In the meantime, pick a team and build your Playing XI from the new squads.</p>
            </div>
        `;
    }

    async fetchAIPreview(matchId, team1Name, team2Name) {
        const contentDiv = document.getElementById(`ai-preview-content-${matchId}`);
        const btn = contentDiv ? contentDiv.previousElementSibling : null;
        
        // Show modal if already cached
        if (this.aiPreviewCache[matchId]) {
            this.showAiModal(this.aiPreviewCache[matchId], `${team1Name} vs ${team2Name} Analysis`);
            return;
        }

        if (!btn) return;

        // Show loading state on button
        btn.innerHTML = '⏳ Analyzing...';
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
                this.showAiModal(aiText, `${team1Name} vs ${team2Name} Analysis`);
                
                btn.innerHTML = '✨ Match Analysis';
                btn.disabled = false;
            } else {
                throw new Error("Could not generate analysis.");
            }

        } catch (error) {
            console.error("AI Error:", error);
            this.app.showToast("Analysis Error: " + error.message, "error");
            btn.innerHTML = '✨ Try Again';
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

    createMatchCard(match) {
        const card = document.createElement('div');
        card.className = `match-card ${match.category} ${match.status === 'completed' ? 'match-completed' : ''}`;

        const matchDate = new Date(`${match.date}T00:00:00`);
        const dateStr = matchDate.toLocaleDateString('en-US', {
            weekday: 'short', year: 'numeric', month: 'short', day: 'numeric'
        });

        const team1Data = this.app.data.teams.find(t => t.id === match.team1.toLowerCase()) || { shortName: match.team1 };
        const team2Data = this.app.data.teams.find(t => t.id === match.team2.toLowerCase()) || { shortName: match.team2 };

        const logoHtml = (team) => team.logo
            ? `<img src="${team.logo}" alt="${team.shortName}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
               <div class="logo-fallback-small" style="display:none;">${team.shortName}</div>`
            : `<div class="logo-fallback-small">${team.shortName}</div>`;

        // ── Completed match with/without results ─────────────────────────────────────
        if (match.status === 'completed') {
            let resultHtml = '';
            
            if (match.result) {
                const r = match.result;
                const winnerData = this.app.data.teams.find(t => t.id === (r.winner || '').toLowerCase()) || { shortName: r.winner, color: '#667eea' };
                const winColor = winnerData.color || '#667eea';
                const t1Won = r.winner === match.team1;
                const t2Won = r.winner === match.team2;

                const t1isWinner = t1Won;

                resultHtml = `
                    <div class="match-teams">
                        <div class="match-team ${t1Won ? 'team-winner' : 'team-loser'}">
                            <div class="team-logo-small">${logoHtml(team1Data)}</div>
                            <div class="team-shortname">${team1Data.shortName}</div>
                            ${t1Won ? '<div class="winner-crown">👑</div>' : ''}
                        </div>
                        <div class="match-vs-result">
                            <div class="match-vs">VS</div>
                            <div class="match-final-badge">Final</div>
                        </div>
                        <div class="match-team ${t2Won ? 'team-winner' : 'team-loser'}">
                            <div class="team-logo-small">${logoHtml(team2Data)}</div>
                            <div class="team-shortname">${team2Data.shortName}</div>
                            ${t2Won ? '<div class="winner-crown">👑</div>' : ''}
                        </div>
                    </div>

                    <!-- Scorecard -->
                    <div class="match-scorecard">
                        <div class="scorecard-row ${t1Won ? 'score-winner' : 'score-loser'}">
                            <span class="score-team-name">${team1Data.shortName}</span>
                            <span class="score-runs">${r.team1Score || '–'}</span>
                        </div>
                        <div class="scorecard-row ${t2Won ? 'score-winner' : 'score-loser'}">
                            <span class="score-team-name">${team2Data.shortName}</span>
                            <span class="score-runs">${r.team2Score || '–'}</span>
                        </div>
                        <div class="result-summary" style="border-left: 3px solid ${winColor};">
                            ${r.winner ? '🏆 ' : ''}${r.summary}
                        </div>
                    </div>

                    <!-- Player of the Match -->
                    ${r.potm ? `<div class="potm-section">
                        <div class="potm-icon">⭐</div>
                        <div class="potm-info">
                            <div class="potm-label">Player of the Match</div>
                            <div class="potm-name">${r.potm}</div>
                            <div class="potm-team">${r.potmTeam}</div>
                        </div>
                    </div>` : ''}
                `;
            } else {
                // Missing result data fallback
                resultHtml = `
                    <div class="match-teams">
                        <div class="match-team">
                            <div class="team-logo-small">${logoHtml(team1Data)}</div>
                            <div class="team-shortname">${team1Data.shortName}</div>
                        </div>
                        <div class="match-vs-result">
                            <div class="match-vs">VS</div>
                            <div class="match-final-badge">Completed</div>
                        </div>
                        <div class="match-team">
                            <div class="team-logo-small">${logoHtml(team2Data)}</div>
                            <div class="team-shortname">${team2Data.shortName}</div>
                        </div>
                    </div>
                    <div class="match-scorecard" style="text-align:center; padding: 10px;">
                        <span style="color:var(--color-text-secondary); font-style:italic;">Results pending update...</span>
                    </div>
                `;
            }

            card.innerHTML = `
                <div class="match-number">
                    ${match.description || `Match ${match.matchNumber}`}
                    <span class="match-category ${match.category}">${match.category}</span>
                    <span class="match-done-badge">RESULT</span>
                </div>
                ${resultHtml}
                
                <div class="match-info">
                    <div class="match-datetime">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
                        </svg>
                        ${dateStr} • ${match.time} IST
                    </div>
                    <div class="match-venue">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
                        </svg>
                        ${match.venue}
                    </div>
                </div>
            `;

            // Completed matches are not clickable for match builder or prediction
            card.style.cursor = 'default';
            return card;
        }

        // ── Upcoming / Live match card (original layout) ──────────────────────
        card.innerHTML = `
            <div class="match-number">
                Match ${match.matchNumber}
                <span class="match-category ${match.category}">${match.category}</span>
            </div>

            <div class="match-teams">
                <div class="match-team">
                    <div class="team-logo-small">${logoHtml(team1Data)}</div>
                    <div class="team-shortname">${team1Data.shortName}</div>
                </div>
                <div class="match-vs">VS</div>
                <div class="match-team">
                    <div class="team-logo-small">${logoHtml(team2Data)}</div>
                    <div class="team-shortname">${team2Data.shortName}</div>
                </div>
            </div>

            <div class="match-info">
                <div class="match-datetime">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
                    </svg>
                    ${dateStr} • ${match.time} IST
                </div>
                <div class="match-venue">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
                    </svg>
                    ${match.venue}
                </div>
                ${match.description ? `<div class="match-description">${match.description}</div>` : ''}
            </div>
            
            <!-- AI Preview Section -->
            <div class="ai-preview-container" onclick="event.stopPropagation();">
                <button class="btn ai-preview-btn" onclick="event.stopPropagation(); window.app.matchSchedule.fetchAIPreview(${match.id}, '${team1Data.name || team1Data.shortName}', '${team2Data.name || team2Data.shortName}')">
                    ✨ Generate AI Preview
                </button>
                <div id="ai-preview-content-${match.id}" class="ai-preview-content" style="display: none;">
                    <div class="typing-indicator">Analyzing H2H, players, and match conditions...</div>
                </div>
                ${team1Data.players && team2Data.players ? `
                <button type="button" class="btn-secondary" style="width:100%;margin-top:0.5rem;justify-content:center;" onclick="window.app.matchSchedule.openMatchBuilder(${match.id})">
                    🏏 Build Fantasy XI
                </button>` : ''}
            </div>
        `;

        return card;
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
            new MatchTeamBuilder(this.app, match, saved ? saved.squad : []).show();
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
    createPredictionCard(match, matchData = {}) {
        const card = document.createElement('div');
        card.className = 'prediction-card';
        card.id = `pred-card-${match.id}`;

        const team1Data = this.app.data.teams.find(t => t.id === match.team1.toLowerCase())
            || { shortName: match.team1, color: '#667eea' };
        const team2Data = this.app.data.teams.find(t => t.id === match.team2.toLowerCase())
            || { shortName: match.team2, color: '#f093fb' };

        const matchDate = new Date(`${match.date}T00:00:00`);
        const dateStr = matchDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

        const { team1Votes = 0, team2Votes = 0, userVote = null } = matchData;
        const hasVoted = !!userVote;
        const totalVotes = team1Votes + team2Votes;
        const team1Pct = totalVotes > 0 ? Math.round((team1Votes / totalVotes) * 100) : 50;
        const team2Pct = totalVotes > 0 ? 100 - team1Pct : 50;

        const team1Color = team1Data.color || '#667eea';
        const team2Color = team2Data.color || '#f093fb';

        const logoImg = (team, color) => team.logo
            ? `<img src="${team.logo}" alt="${team.shortName}" onerror="this.style.display='none'">`
            : `<span style="font-size:1.4rem;font-weight:800;color:${color};">${team.shortName}</span>`;

        // ---- 1. Header ----
        const header = document.createElement('div');
        header.className = 'pred-card-header';
        header.innerHTML = `
            <span class="pred-match-num">Match ${match.matchNumber}</span>
            <span class="pred-date">${dateStr} \u2022 ${match.time} IST</span>
        `;
        card.appendChild(header);

        // ---- 2. AI Analysis Button (top of card, proper addEventListener) ----
        const aiContainer = document.createElement('div');
        aiContainer.className = 'ai-preview-container';
        aiContainer.style.cssText = 'margin-top:0.5rem;margin-bottom:0.75rem;border-top:none;padding-top:0;position:relative;z-index:20;';

        const aiBtn = document.createElement('button');
        aiBtn.type = 'button';
        aiBtn.className = 'btn ai-preview-btn';
        aiBtn.style.cssText = 'width:100%;cursor:pointer;position:relative;z-index:21;';
        aiBtn.textContent = '✨ Match Analysis';
        aiBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            this.fetchAIPreview(match.id, team1Data.name || team1Data.shortName, team2Data.name || team2Data.shortName);
        });

        const aiContent = document.createElement('div');
        aiContent.id = `ai-preview-content-${match.id}`;
        aiContent.className = 'ai-preview-content hidden';
        aiContent.style.display = 'none';

        const fantasyBtn = document.createElement('button');
        fantasyBtn.type = 'button';
        fantasyBtn.className = 'btn-secondary fantasy-open-btn';
        fantasyBtn.style.cssText = 'width:100%;margin-top:0.5rem;justify-content:center;';
        fantasyBtn.textContent = '🏏 Build Fantasy XI';
        fantasyBtn.addEventListener('click', () => this.openMatchBuilder(match.id));

        aiContainer.appendChild(aiBtn);
        aiContainer.appendChild(aiContent);
        aiContainer.appendChild(fantasyBtn);
        card.appendChild(aiContainer);

        // ---- 3. Teams Row ----
        const teamsRow = document.createElement('div');
        teamsRow.className = 'pred-teams-row';
        teamsRow.innerHTML = `
            <div class="pred-team ${hasVoted && userVote === 'team1' ? 'voted-team' : ''}">
                <div class="pred-team-logo" style="background:linear-gradient(135deg,${team1Color}33,${team1Color}11);">
                    ${logoImg(team1Data, team1Color)}
                </div>
                <div class="pred-team-name">${team1Data.shortName}</div>
            </div>
            <div class="pred-vs-center">
                <div class="pred-vs">VS</div>
                <div class="pred-venue">${match.venue.split(',')[0]}</div>
            </div>
            <div class="pred-team ${hasVoted && userVote === 'team2' ? 'voted-team' : ''}">
                <div class="pred-team-logo" style="background:linear-gradient(135deg,${team2Color}33,${team2Color}11);">
                    ${logoImg(team2Data, team2Color)}
                </div>
                <div class="pred-team-name">${team2Data.shortName}</div>
            </div>
        `;
        card.appendChild(teamsRow);

        // ---- 4. Vote / Result Section ----
        const voteSection = document.createElement('div');
        if (hasVoted) {
            voteSection.className = 'pred-result-section';
            voteSection.innerHTML = `
                <div class="pred-voted-label">
                    \u2705 You predicted: <strong>${userVote === 'team1' ? team1Data.shortName : team2Data.shortName}</strong>
                    &nbsp;\u2022&nbsp; <span class="pred-community-label">Community (${totalVotes} vote${totalVotes !== 1 ? 's' : ''})</span>
                </div>
                <div class="pred-bar-container">
                    <div class="pred-bar-label">
                        <span style="color:${team1Color}">${team1Data.shortName}</span>
                        <span style="color:${team2Color}">${team2Data.shortName}</span>
                    </div>
                    <div class="pred-bar-track">
                        <div class="pred-bar-fill" style="width:${team1Pct}%;background:${team1Color};"></div>
                        <div class="pred-bar-fill" style="width:${team2Pct}%;background:${team2Color};"></div>
                    </div>
                    <div class="pred-bar-pct">
                        <span style="color:${team1Color}">${team1Pct}%</span>
                        <span style="color:${team2Color}">${team2Pct}%</span>
                    </div>
                </div>
            `;
        } else {
            voteSection.className = 'pred-vote-section';
            voteSection.innerHTML = `
                <div class="pred-prompt">\ud83d\udd2e Who will win?</div>
                <div class="pred-buttons">
                    <button type="button" class="pred-btn" id="vote-t1-${match.id}" style="--team-color:${team1Color}">
                        <span class="pred-btn-logo">${team1Data.logo ? `<img src="${team1Data.logo}" alt="${team1Data.shortName}" onerror="this.style.display='none'">` : ''}</span>
                        <span class="pred-btn-name">${team1Data.shortName}</span>
                        <span class="pred-btn-arrow">\u2192</span>
                    </button>
                    <button type="button" class="pred-btn" id="vote-t2-${match.id}" style="--team-color:${team2Color}">
                        <span class="pred-btn-logo">${team2Data.logo ? `<img src="${team2Data.logo}" alt="${team2Data.shortName}" onerror="this.style.display='none'">` : ''}</span>
                        <span class="pred-btn-name">${team2Data.shortName}</span>
                        <span class="pred-btn-arrow">\u2192</span>
                    </button>
                </div>
            `;
            // Attach vote listeners
            setTimeout(() => {
                const vt1 = card.querySelector(`#vote-t1-${match.id}`);
                const vt2 = card.querySelector(`#vote-t2-${match.id}`);
                if (vt1) vt1.addEventListener('click', (e) => { e.stopPropagation(); this.castVote(match.id, 'team1'); });
                if (vt2) vt2.addEventListener('click', (e) => { e.stopPropagation(); this.castVote(match.id, 'team2'); });
            }, 0);
        }
        card.appendChild(voteSection);

        return card;
    }

    // Cast a vote — saves to Firestore, then refreshes the card
    async castVote(matchId, teamChoice) {
        const uid = this._getCurrentUID();

        // 🔒 Must be signed in to vote
        if (!uid) {
            this.app.showToast('Please sign in to cast your prediction! 🔐', 'info');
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

        const team1Data = this.app.data.teams.find(t => t.id === match.team1.toLowerCase()) || { shortName: match.team1 };
        const team2Data = this.app.data.teams.find(t => t.id === match.team2.toLowerCase()) || { shortName: match.team2 };
        const winnerName = teamChoice === 'team1' ? team1Data.shortName : team2Data.shortName;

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

        this.app.showToast(`🔮 Predicted ${winnerName} to win! Results shown above.`, 'success');
    }
}



// App Manager
// Global Error Handler
window.onerror = function (msg, url, line, col, error) {
    if (msg.includes('ResizeObserver') || msg.includes('Script error')) return;
    alert(`⚠️ APP ERROR\n\n${msg}\nLine: ${line}`);
    console.error("Global Error:", error);
};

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

    setSeason(season) {
        this.season = season;
        this.renderSeasonSwitches();
        const isShown = id => !document.getElementById(id).classList.contains('hidden');
        if (isShown('homeScreen')) this.teamSelector.showHomeScreen();
        if (isShown('matchesScreen')) this.matchSchedule.showMatchesScreen();
    }

    renderSeasonSwitches() {
        document.querySelectorAll('.season-switch').forEach(container => {
            container.innerHTML = '';
            Object.keys(this.seasons).sort().reverse().forEach(season => {
                const tab = document.createElement('button');
                tab.type = 'button';
                tab.className = `season-tab ${season === this.season ? 'active' : ''}`;
                tab.setAttribute('aria-pressed', season === this.season);
                tab.textContent = `IPL ${season}`;
                tab.addEventListener('click', () => this.setSeason(season));
                container.appendChild(tab);
            });
        });
    }

    initDirect() {
        // 1. Load Data from Firebase with Fallback
        this.loadData();
    }

    async loadData() {
        console.log("🔄 Fetching data...");

        // CHECK DOM
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => {
                // Re-run fallback check here?
            });
        }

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
        if (result.matches) {
            season.matches = Object.values(result.matches).filter(Boolean).sort((a, b) => a.id - b.id);
        }
        this.seasons[this.currentSeason] = season;
        console.log(`✅ Loaded ${teams.length} teams from Firebase`);
    }

    // Everything the lists show, to tell whether new data needs a redraw
    dataFingerprint() {
        return JSON.stringify([
            this.data.dates,
            this.data.teams.map(t => [t.id, t.name, t.players.map(p => [p.id, p.name, p.role, p.nationality])]),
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
            this.teamSelector = new TeamSelector(this);
            this.matchSchedule = new MatchSchedule(this);
            this.setupNavigation();
            this.renderSeasonSwitches();

            // Force Show Home
            this.teamSelector.showHomeScreen();

            console.log("App Initialized Successfully");
        } catch (e) {
            console.error("App Initialization Failed:", e);
            document.body.innerHTML = `<div style="color:red; padding:20px;"><h1>App Crashed</h1><p>${e.message}</p></div>`;
        }
    }

    setupNavigation() {
        // Teams button
        const navTeamsBtn = document.getElementById('navTeamsBtn');
        if (navTeamsBtn) {
            navTeamsBtn.addEventListener('click', () => {
                if (this.teamSelector) this.teamSelector.showHomeScreen();
            });
        }

        // Matches button
        const navMatchesBtn = document.getElementById('navMatchesBtn');
        if (navMatchesBtn) {
            navMatchesBtn.addEventListener('click', () => {
                if (this.matchSchedule) this.matchSchedule.showMatchesScreen();
            });
        }

        // My Squads button
        const navSquadsBtn = document.getElementById('navSquadsBtn');
        if (navSquadsBtn) {
            navSquadsBtn.addEventListener('click', () => {
                if (window.savedSquadsScreen) {
                    window.savedSquadsScreen.show();

                    // Update active states
                    if (navTeamsBtn) navTeamsBtn.classList.remove('active');
                    if (navMatchesBtn) navMatchesBtn.classList.remove('active');
                    navSquadsBtn.classList.add('active');
                }
            });
        }

        // Set Teams as active by default
        if (navTeamsBtn) navTeamsBtn.classList.add('active');
    }

    // Toast helper
    showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        toast.style.cssText = 'position:fixed; top:20px; right:20px; background:#333; color:white; padding:10px 20px; border-radius:5px; z-index:9999;';
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 3000);
    }
}

// Initialize the app
window.app = new App();
