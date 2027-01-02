// Team badges drawn for this site. They use each team's colours and an idea from its name or home, never its real logo.

// short name: [border, emblem colour, emblem in a 48 by 48 box]
const teamEmblems = {
    // Kings: a crown
    CSK: ['#0d1b3e', '#0d1b3e', `<path d="M6 15l9 10 9-15 9 15 9-10-4 21H10z"/><rect x="10" y="39" width="28" height="5" rx="1"/>
        <circle cx="6" cy="13" r="3"/><circle cx="24" cy="7" r="3.5"/><circle cx="42" cy="13" r="3"/>`],
    // The capital: India Gate
    DC: ['#e4333d', '#fff', `<path d="M14 5h20v4H14zM8 10h32v5H8zM10 17h28v25h-8V28a6 6 0 0 0-12 0v14h-8zM7 42h13v4H7zM28 42h13v4H28z"/>`],
    // Titans: great mountains
    GT: ['#d9b56a', '#d9b56a', `<path d="M1 43L18 9l9 17 5-8 15 25z"/><path d="M18 9l-7 14 4-2 3 4 4-4 3 1z" fill="#fff"/>`],
    // Knight Riders: the knight from a chess set
    KKR: ['#e6b43c', '#e6b43c', `<path d="M14 37c0-9 9-12 9-19-3 3-6 5-9 5l-3 3-5-4c1-6 6-12 13-14l1-5 5 4c10 2 15 10 14 21 0 4-1 6-1 9z"/>
        <path d="M11 39h30v6H11z"/><circle cx="20" cy="13" r="1.7" fill="#3a225d"/>`],
    // Lucknow: a great gateway like the Rumi Darwaza
    LSG: ['#f58220', '#0d1b3e', `<path d="M5 45V25a19 19 0 0 1 38 0v20h-9V29c0-6-5-8-10-13-5 5-10 7-10 13v16z"/>
        <path d="M24 1v5M12.5 4l2.3 4.5M35.5 4l-2.3 4.5M3.5 12l4 3.2M44.5 12l-4 3.2" fill="none" stroke="#0d1b3e" stroke-width="3" stroke-linecap="round"/>`],
    // Mumbai: a boat on the Arabian Sea
    MI: ['#e5c27a', '#e5c27a', `<path d="M22 3v24H7zM26 8l14 19H26zM6 30h36l-6 8H12z"/>
        <path d="M3 43c4-4 7-4 10.5 0s7 4 10.5 0 7-4 10.5 0 7 4 10.5 0" fill="none" stroke="#e5c27a" stroke-width="3.2" stroke-linecap="round"/>`],
    // Punjab: an ear of wheat
    PBKS: ['#b9c0cf', '#fff', `<path d="M24 0c4 4 4 8 0 13-4-5-4-9 0-13zM22.7 12h2.6v35h-2.6z"/>${[0, 9, 18].map(y =>
        `<path d="M23 ${y + 21}c-9 0-12-5-12-11 8 0 12 5 12 11zM25 ${y + 21}c9 0 12-5 12-11-8 0-12 5-12 11z"/>`).join('')}`],
    // Challengers: crossed swords
    RCB: ['#1d1d1f', '#ffd76e', [-42, 42].map(turn =>
        `<path transform="rotate(${turn} 24 24)" d="M24-4l3.5 6v28h-7V2zM15 31h18v4H15zM22 35h4v8h-4zM24 42a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z"/>`).join('')],
    // Rajasthan: a fort with a flag
    RR: ['#1f3c88', '#fff', `<path d="M1 14h4v4h3v-4h4v4h3v-4h4v9l-3 3v19H4V26l-3-3zM29 14h4v4h3v-4h4v4h3v-4h4v9l-3 3v19H32V26l-3-3z"/>
        <path d="M17 27h3v3h2.5v-3h3v3H28v-3h3v18h-3V39a4 4 0 0 0-8 0v6h-3zM22.8 2h2.4v25h-2.4zM25 3l10 3.5L25 10z"/>`],
    // Sunrisers: the sun coming up
    SRH: ['#1d1d1f', '#1d1d1f', `<path d="M11 33a13 13 0 0 1 26 0zM2 36h44v4H2zM10 42h28v4H10z"/>
        <path d="M24 5v9M10.5 10.5l5 6.5M37.5 10.5l-5 6.5M2.5 22l8 3.5M45.5 22l-8 3.5" fill="none" stroke="#1d1d1f" stroke-width="3.6" stroke-linecap="round"/>`]
};

// A shield with the team's emblem. Large badges also show the short name (see .team-badge in styles.css).
function teamBadge({ shortName, color }) {
    const fill = /^#[0-9a-f]{6}$/i.test(color) ? color : '#6b7592';
    const [border, ink, emblem] = teamEmblems[shortName] || ['#fff', '#fff', ''];
    return `<span class="team-badge${emblem ? '' : ' plain'}" aria-hidden="true"><svg viewBox="0 0 80 88">
        <path d="M40 2l36 9v35c0 20-15 32-36 40C19 78 4 66 4 46V11z" fill="#fff"/>
        <path d="M40 5l33 8.3V46c0 18-13 29-33 37C20 75 7 64 7 46V13.3z" fill="${border}"/>
        <path d="M40 9.5l28.7 7.2V46c0 15.5-11 25-28.7 32.3C22.3 71 11.3 61.5 11.3 46V16.7z" fill="${fill}"/>
        <path d="M40 9.5l28.7 7.2V46c0 15.5-11 25-28.7 32.3z" fill="#fff" opacity=".1"/>
        <g class="emblem" fill="${ink}">${emblem}</g>
        <text x="40" y="66" text-anchor="middle" fill="${ink}">${shortName}</text>
    </svg></span>`;
}
