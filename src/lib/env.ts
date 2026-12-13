// Backend endpoints. Set in .env.production; empty when no backend exists.
// The app is frontend-only today, so nothing requires these to be set.
const clean = (v: unknown): string => (typeof v === 'string' ? v.trim().replace(/\/+$/, '') : '');

export const API_URL = clean(import.meta.env.VITE_API_URL);
export const SOCKET_URL = clean(import.meta.env.VITE_SOCKET_URL);
export const HAS_BACKEND = API_URL !== '';
