// The league table, worked out from the results on this site

// '155/8 (19.2 ov)' as { runs, allOut, balls }. A side that is bowled out has no wickets in its score.
function parseScore(score) {
    const m = /^(\d+)(?:\/(\d+))?\s*\((\d+)(?:\.(\d))?/.exec(score || '');
    return m && { runs: Number(m[1]), allOut: m[2] === undefined || m[2] === '10', balls: m[3] * 6 + Number(m[4] || 0) };
}

// Both innings as they count towards net run rate, or null if a score is missing
function innings(match) {
    const { winner, team1Score, team2Score, summary } = match.result;
    const scores = [parseScore(team1Score), parseScore(team2Score)];
    if (!scores[0] || !scores[1]) return null;

    // The side batting first wins by runs; the side batting second wins by wickets
    const byRuns = /won by (\d+) runs?/.exec(summary);
    const team1Won = winner === match.team1;
    const [first, second] = (byRuns ? team1Won : !team1Won) || /tied/i.test(summary) ? scores : [scores[1], scores[0]];

    // A side that is bowled out is counted as having used all its overs
    const quota = first.allOut ? 120 : first.balls;
    if (first.allOut) first.balls = quota;
    if (second.allOut) second.balls = quota;
    // After a rain adjustment the first innings counts as the revised target less one
    if (byRuns && /DLS/.test(summary)) first.runs = second.runs + Number(byRuns[1]);
    return scores;
}

function pointsTable(teams, matches) {
    const rows = new Map(teams.map(team => [team.id, {
        team, played: 0, won: 0, lost: 0, noResult: 0, points: 0, nrr: 0, form: [],
        runsFor: 0, ballsFor: 0, runsAgainst: 0, ballsAgainst: 0
    }]));

    matches.filter(m => m.category === 'league' && m.status === 'completed' && m.result).forEach(match => {
        const sides = [match.team1, match.team2];
        const scores = match.result.winner ? innings(match) : null;
        sides.forEach((side, i) => {
            const row = rows.get(side.toLowerCase());
            if (!row) return;
            row.played++;
            if (!match.result.winner) {
                row.noResult++;
                row.points++;
                row.form.push('N');
                return;
            }
            const won = match.result.winner === side;
            row[won ? 'won' : 'lost']++;
            row.points += won ? 2 : 0;
            row.form.push(won ? 'W' : 'L');
            if (scores) {
                row.runsFor += scores[i].runs;
                row.ballsFor += scores[i].balls;
                row.runsAgainst += scores[1 - i].runs;
                row.ballsAgainst += scores[1 - i].balls;
            }
        });
    });

    rows.forEach(row => {
        if (row.ballsFor && row.ballsAgainst) {
            row.nrr = (row.runsFor / row.ballsFor - row.runsAgainst / row.ballsAgainst) * 6;
        }
    });
    return [...rows.values()].sort((a, b) => b.points - a.points || b.won - a.won || b.nrr - a.nrr);
}
