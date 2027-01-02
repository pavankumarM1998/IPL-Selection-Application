// Who each team bought, traded and let go since the season before

const hasSquadChanges = teams => teams.some(team => team.left);

function squadChangesHTML(teams) {
    const arrivals = team => team.players.filter(p => p.joined && p.joined !== 'retained');
    const bought = teams.flatMap(team => arrivals(team).filter(p => p.joined === 'auction').map(player => ({ player, team })));
    const topBuys = bought.sort((a, b) => b.player.price - a.player.price).slice(0, 5);

    const teamCard = team => {
        const arrived = arrivals(team);
        const left = team.left || [];
        const kept = team.players.length - arrived.length;
        return `
            <section class="change-card" style="--team:${team.color}">
                <header>${teamBadge(team)}<div>
                    <h3>${team.name}</h3>
                    <p>Kept ${kept} · ${arrived.length} in · ${left.length} out</p>
                </div></header>
                <div class="change-lists">
                    <div><h4>In</h4><ul>${arrived.map(p => `<li><b>${p.name}</b><span>${playerNote(p, team)}</span></li>`).join('')}</ul></div>
                    <div><h4>Out</h4><ul>${left.map(p => `<li><b>${p.name}</b>${p.to ? `<span>Now at ${p.to}</span>` : p.retired ? '<span>Retired from the IPL</span>' : ''}</li>`).join('')}</ul></div>
                </div>
            </section>`;
    };
    return `
        <section class="top-buys">
            <h3>Most expensive auction buys</h3>
            <ol>${topBuys.map(({ player, team }) => `
                <li>${avatar(player.name, team.color)}<b>${player.name}</b><span>${team.shortName} · ${formatPrice(player.price)}</span></li>`).join('')}</ol>
        </section>
        ${teams.map(teamCard).join('')}
    `;
}
