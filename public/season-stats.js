// Records for a season, worked out from the results on this site

// 'RCB won by 5 wickets' as { type: 'wicket', margin: 5 }
function winMargin(summary) {
    const m = /won by (\d+) (run|wicket)/.exec(summary);
    if (m) return { margin: Number(m[1]), type: m[2] };
    return /tied/i.test(summary) ? { margin: 0, type: 'tie' } : null;
}

// About five entries. Those level with fifth place are all shown if they fit, and left out if they don't.
function topFive(list, value) {
    const sorted = [...list].sort((a, b) => value(b) - value(a));
    if (sorted.length <= 5) return sorted;
    const fifth = value(sorted[4]);
    const withLevel = sorted.filter(item => value(item) >= fifth);
    return withLevel.length <= 8 ? withLevel : sorted.filter(item => value(item) > fifth);
}

function seasonRecords(matches) {
    const played = matches.filter(m => m.result && m.result.winner);
    const totals = played.flatMap(match => [
        { match, team: match.team1, other: match.team2, score: match.result.team1Score },
        { match, team: match.team2, other: match.team1, score: match.result.team2Score }
    ]).map(t => ({ ...t, ...parseScore(t.score) })).filter(t => t.runs !== undefined);
    const wins = played.map(match => ({ match, ...winMargin(match.result.summary) })).filter(w => w.type);

    const awards = new Map();
    played.filter(m => m.result.potm).forEach(({ result: { potm, potmTeam } }) => {
        const key = `${potm}|${potmTeam}`;
        awards.set(key, { name: potm, team: potmTeam, count: (awards.get(key)?.count || 0) + 1 });
    });
    return {
        played: played.length,
        highest: topFive(totals, t => t.runs),
        lowest: topFive(totals.filter(t => t.allOut), t => -t.runs),
        byRuns: topFive(wins.filter(w => w.type === 'run'), w => w.margin),
        byWickets: topFive(wins.filter(w => w.type === 'wicket'), w => w.margin),
        // Ordered by how close they were: a win by one wicket counts like a win by one run
        closest: topFive(wins, w => -w.margin),
        awards: topFive([...awards.values()], a => a.count)
    };
}

// teamFor turns 'RCB' into the team
function seasonRecordsHTML(matches, teamFor) {
    const records = seasonRecords(matches);
    if (records.played === 0) return '';
    const name = match => match.description || `Match ${match.matchNumber}`;
    const row = (lead, title, note) => `<li>${lead}<span class="record-text"><b>${title}</b><span>${note}</span></span></li>`;
    const total = t => row(`<span class="record-number">${t.runs}</span>`, teamFor(t.team).name, `v ${t.other}, ${name(t.match)}`);
    const win = w => {
        const { team1, team2, result } = w.match;
        const other = result.winner === team1 ? team2 : team1;
        return w.type === 'tie'
            ? row('<span class="record-number">Tie</span>', teamFor(result.winner).name, `beat ${other} in the Super Over, ${name(w.match)}`)
            : row(`<span class="record-number">${w.margin}</span>`, teamFor(result.winner).name,
                `${w.type}${w.margin === 1 ? '' : 's'} v ${other}, ${name(w.match)}`);
    };
    const award = a => row(avatarButton(a, teamFor(a.team).color), a.name, `${a.team} · ${a.count} award${a.count === 1 ? '' : 's'}`);
    const list = (title, items, draw) => items.length ? `<section class="record-card"><h3>${title}</h3><ol>${items.map(draw).join('')}</ol></section>` : '';
    return `
        <h2 class="records-title">Season records</h2>
        ${list('Most player of the match awards', records.awards, award)}
        ${list('Highest totals', records.highest, total)}
        ${list('Lowest all-out totals', records.lowest, total)}
        ${list('Biggest wins by runs', records.byRuns, win)}
        ${list('Biggest wins by wickets', records.byWickets, win)}
        ${list('Closest finishes', records.closest, win)}
    `;
}
