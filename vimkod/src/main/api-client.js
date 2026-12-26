'use strict';
// Svi pozivi ka serveru idu iz main procesa: nema CORS-a, a token ne vidi renderer.
const BASE = process.env.VIMKOD_API || 'http://localhost:8090';
let token = null;

async function request(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    let res;
    try {
        res = await fetch(BASE + path, { ...options, headers });
    } catch {
        throw new Error(`Server nije dostupan (${BASE}).`);
    }
    if (!res.ok) {
        const problem = await res.json().catch(() => null); // Spring ProblemDetail
        const fallback = { 401: 'Niste prijavljeni ili je prijava istekla.', 403: 'Nemate pravo na ovu akciju.' };
        throw new Error((problem && problem.detail) || fallback[res.status] || `Greška ${res.status}`);
    }
    return res;
}

async function login(email, lozinka) {
    token = null;
    const res = await request('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, lozinka }),
    });
    const data = await res.json();
    token = data.token;
    return { email, uloga: data.uloga, istice: data.istice };
}

function logout() {
    token = null;
}

module.exports = { request, login, logout };