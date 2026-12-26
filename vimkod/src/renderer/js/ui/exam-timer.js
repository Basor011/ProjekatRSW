/** exam-timer.js — preostalo vreme izrade (gore desno). Vreme daje server. */
(function () {
    'use strict';
    const VK = window.VimKod;
    const api = window.electronAPI;
    const WARN_SECONDS = 10 * 60;
    const box = VK.el('div', { class: 'exam-timer', role: 'timer', title: 'Preostalo vreme izrade' });
    box.hidden = true;
    document.body.append(box);

    let deadline = null; // trenutak isteka, po performance.now()
    let ticks = 0;

    async function sync() {
        try {
            const seconds = await api.examRemaining();
            deadline = seconds === null ? null : performance.now() + seconds * 1000;
        } catch {
            /* server trenutno nedostupan: nastavljamo sa poslednjom vrednošću */
        }
    }

    function draw() {
        box.hidden = deadline === null;
        if (box.hidden) return;
        const s = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
        const two = (n) => String(n).padStart(2, '0');
        box.textContent = `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
        box.classList.toggle('warn', s <= WARN_SECONDS);
    }

    setInterval(async () => {
        // Dok nema tajmera pitamo na 2 s, a posle samo na 30 s (zbog produženja termina).
        if (ticks++ % (deadline === null ? 2 : 30) === 0) await sync();
        draw();
    }, 1000);
})();