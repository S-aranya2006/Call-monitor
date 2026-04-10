// ─────────────────────────────────────────────────────────────────
//  API CONFIGURATION
//  Change BASE_URL here to switch between local / live / production
// ─────────────────────────────────────────────────────────────────

// ── Environment Configuration ──────────────────────────────────
// Automatically use production URL in build, and local URL in dev.
const BASES = {
    development: 'http://localhost:8000',
    production: 'https://callmonitor.mediamaticstudio.com',
}

export const BASE_URL = import.meta.env.MODE === 'production'
    ? BASES.production
    : BASES.development;

// ─────────────────────────────────────────────────────────────────
//  ALL API ENDPOINTS
// ─────────────────────────────────────────────────────────────────
export const API = {
    login: `${BASE_URL}/api/login/`,
    logout: `${BASE_URL}/api/logout/`,
    settings: `${BASE_URL}/api/settings/`,
    monitorings: `${BASE_URL}/api/monitorings/`,
    monitoring: (id) => `${BASE_URL}/api/monitorings/${id}/`,
}

export default API
