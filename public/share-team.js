// The share window: a team as a picture, or as text

const SITE = 'pitchxi.web.app';
const PICTURE = { width: 1080, height: 1350, navy: '#0d1b3e', gold: '#ffb81c', pale: '#b9c3de' };

const loadImage = src => new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
});

// board: a SquadBoard. title: { title, subtitle }. Only photos kept on this site are drawn:
// a picture from another site would stop the browser from saving the result.
async function drawTeamPicture(board, { title, subtitle }) {
    const { width, height, navy, gold, pale } = PICTURE;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    const [logo, ...photos] = await Promise.all([
        loadImage('logo.svg'),
        ...board.selectedPlayers.map(p => p && photoOf(p.name) ? loadImage(photoOf(p.name)) : null),
        document.fonts.load('700 40px "Barlow Condensed"'),
        document.fonts.load('600 40px "Barlow Condensed"')
    ]);

    const text = (words, x, y, { size, color = '#fff', weight = 700, align = 'center', maxWidth = Infinity }) => {
        ctx.textAlign = align;
        ctx.fillStyle = color;
        do ctx.font = `${weight} ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
        while (ctx.measureText(words).width > maxWidth && --size > 18);
        ctx.fillText(words, x, y);
    };
    const circle = (x, y, r, color) => {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
    };
    const face = (player, photo, x, y, r) => {
        circle(x, y, r + 6, board.teamOf(player).color);
        circle(x, y, r, '#e4e9f5');
        if (photo) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.clip();
            ctx.drawImage(photo, x - r, y - r, r * 2, r * 2);
            ctx.restore();
        } else {
            text(initialsOf(player.name), x, y + r * 0.34, { size: r, color: navy });
        }
        if (isOverseas(player)) {
            circle(x - r * 0.72, y + r * 0.72, 21, '#fff');
            ctx.save();
            ctx.translate(x - r * 0.72 - 14, y + r * 0.72 - 14);
            ctx.scale(28 / 24, 28 / 24);
            ctx.fillStyle = navy;
            ctx.fill(new Path2D(PLANE));
            ctx.restore();
        }
        const leads = player.id === board.captain ? 'C' : player.id === board.viceCaptain ? 'VC' : '';
        if (leads) {
            circle(x + r * 0.72, y + r * 0.72, 24, gold);
            text(leads, x + r * 0.72, y + r * 0.72 + 10, { size: 29, color: navy });
        }
    };

    // Background: a pitch seen from behind the bowler's arm
    ctx.fillStyle = navy;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#15264f';
    ctx.beginPath();
    [[330, 190], [750, 190], [1010, height], [70, height]].forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.fill();

    // Heading, with a stripe in the colour of each team
    board.teams.forEach((team, i) => {
        ctx.fillStyle = team.color;
        ctx.fillRect(i * width / board.teams.length, 0, width / board.teams.length, 16);
    });
    text(title, 56, 104, { size: 78, align: 'left', maxWidth: 840 });
    text(subtitle, 56, 152, { size: 36, align: 'left', weight: 600, color: gold, maxWidth: 840 });
    if (logo) ctx.drawImage(logo, width - 56 - 96, 52, 96, 96);

    // The XI in batting order, in rows like the team sheet
    XI_SECTIONS.forEach(({ start, count }, row) => {
        const filled = board.selectedPlayers.slice(start, start + count)
            .map((player, i) => ({ player, photo: photos[start + i] })).filter(({ player }) => player);
        filled.forEach(({ player, photo }, i) => {
            const x = width / 2 + (i - (filled.length - 1) / 2) * 340;
            const y = 268 + row * 246;
            face(player, photo, x, y, 72);
            text(player.name, x, y + 118, { size: 36, maxWidth: 320 });
            text(ROLES[player.role].name, x, y + 149, { size: 26, weight: 600, color: pale });
        });
    });

    const impact = board.selectedPlayers[11];
    if (impact) {
        face(impact, photos[11], 110, 1222, 46);
        text('Impact player', 184, 1210, { size: 26, align: 'left', weight: 600, color: gold });
        text(impact.name, 184, 1248, { size: 38, align: 'left', maxWidth: 420 });
    }
    text(`Build yours at ${SITE}`, width - 56, 1248, { size: 32, align: 'right' });
    if (photos.some(Boolean)) {
        text(`Photo credits and licences: ${SITE}/photo-credits.html`, width / 2, 1322, { size: 23, weight: 600, color: pale });
    }
    return canvas;
}

// The team as plain text
function teamText(board, { title, subtitle }) {
    const line = p => `${p.name}${p.id === board.captain ? ' (c)' : p.id === board.viceCaptain ? ' (vc)' : ''} - ${ROLES[p.role].name}`;
    const impact = board.selectedPlayers[11];
    return [
        `🏏 ${title} - ${subtitle}`,
        '',
        ...board.playingXI.map((player, i) => `${i + 1}. ${line(player)}`),
        ...(impact ? ['', `Impact player: ${line(impact)}`] : []),
        '',
        `Build your own: https://${SITE}`
    ].join('\n');
}

class TeamShare {
    constructor(app) {
        this.app = app;
        this.modal = document.getElementById('shareModal');
        this.preview = document.getElementById('sharePreview');
        document.getElementById('closeShareModalBtn').onclick = () => this.modal.classList.add('hidden');
        this.modal.onclick = e => { if (e.target === this.modal) this.modal.classList.add('hidden'); };
        document.getElementById('sharePictureBtn').onclick = () => this.sharePicture();
        document.getElementById('downloadPictureBtn').onclick = () => this.download();
        document.getElementById('copyTeamBtn').onclick = () => this.copyText();
    }

    async open(board, title) {
        this.text = teamText(board, title);
        this.file = null;
        this.preview.innerHTML = '<div class="loading-spinner"></div>';
        this.showButtons();
        this.modal.classList.remove('hidden');

        const opening = this.opening = {};
        try {
            const canvas = await drawTeamPicture(board, title);
            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
            if (opening !== this.opening) return; // another team was opened meanwhile
            this.file = new File([blob], `${title.file}.png`, { type: 'image/png' });
            URL.revokeObjectURL(this.url);
            this.url = URL.createObjectURL(blob);
            const img = new Image(PICTURE.width, PICTURE.height);
            img.alt = this.text;
            img.src = this.url;
            this.preview.replaceChildren(img);
        } catch (error) {
            console.error('Error drawing the team:', error);
            this.preview.innerHTML = '<p class="empty-message">The picture could not be made. You can still copy the team as text.</p>';
        }
        this.showButtons();
    }

    // Phones can pass the picture straight to another app. Elsewhere it is downloaded.
    showButtons() {
        const files = { files: [this.file] };
        const canShare = !!this.file && matchMedia('(pointer: coarse)').matches && !!navigator.canShare && navigator.canShare(files);
        document.getElementById('sharePictureBtn').classList.toggle('hidden', !canShare);
        document.getElementById('downloadPictureBtn').disabled = !this.file;
    }

    async sharePicture() {
        try {
            await navigator.share({ files: [this.file], text: `Build your own: https://${SITE}` });
        } catch (error) {
            if (error.name !== 'AbortError') this.app.showToast('Could not share the picture. Try downloading it.', 'error');
        }
    }

    download() {
        const a = document.createElement('a');
        a.href = this.url;
        a.download = this.file.name;
        a.click();
        this.app.showToast('Picture downloaded', 'success');
    }

    async copyText() {
        try {
            await navigator.clipboard.writeText(this.text);
            this.app.showToast('Team copied as text', 'success');
        } catch (error) {
            this.app.showToast('Could not copy the team', 'error');
        }
    }
}
