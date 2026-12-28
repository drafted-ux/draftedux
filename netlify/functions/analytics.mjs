// POST /api/analytics  - records one event (public)
// GET  /api/analytics  - returns daily totals (needs ANALYTICS_PASSWORD)
import { getStore } from '@netlify/blobs';
import { createHash, timingSafeEqual } from 'node:crypto';

const EVENTS = ['pageview', 'generate', 'save', 'copy', 'download', 'patreon'];
const PAGES = ['Home', 'Supporters', 'Not found'];
const DEVICES = ['Mobile', 'Tablet', 'Desktop'];
const reply = (body, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const hash = (s) => createHash('sha256').update(s).digest();
const bump = (map, key) => { map[key] = (map[key] || 0) + 1; };

export default async (req) => {
  const store = getStore({ name: 'analytics', consistency: 'strong' });

  if (req.method === 'POST') {
    let e;
    try { e = JSON.parse((await req.text()).slice(0, 1000)); } catch { return reply({}, 400); }
    if (!e || !EVENTS.includes(e.type)) return reply({}, 400);
    const key = new Date().toISOString().slice(0, 10);

    // Retry if another visit updated the same day in the meantime.
    for (let attempt = 0; attempt < 6; attempt++) {
      const current = await store.getWithMetadata(key, { type: 'json' });
      const day = current?.data || { totals: {}, pages: {}, sources: {}, devices: {} };
      bump(day.totals, e.type);
      if (e.type === 'pageview') {
        if (e.newVisitor === true) bump(day.totals, 'visitors');
        if (PAGES.includes(e.page)) bump(day.pages, e.page);
        if (DEVICES.includes(e.device)) bump(day.devices, e.device);
        let source = String(e.source || 'Direct').toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 60) || 'direct';
        if (!(source in day.sources) && Object.keys(day.sources).length >= 50) source = 'other';
        bump(day.sources, source);
      }
      const result = await store.setJSON(key, day,
        current ? { onlyIfMatch: current.etag } : { onlyIfNew: true });
      if (result.modified) return reply({ ok: true });
      await new Promise((r) => setTimeout(r, Math.random() * 150));
    }
    return reply({}, 503);
  }

  const password = process.env.ANALYTICS_PASSWORD;
  if (!password) return reply({ error: 'Set ANALYTICS_PASSWORD in Netlify, then redeploy.' }, 503);
  const given = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!timingSafeEqual(hash(given), hash(password))) return reply({ error: 'Wrong password.' }, 401);

  const dates = Array.from({ length: 180 }, (_, i) =>
    new Date(Date.now() - (179 - i) * 864e5).toISOString().slice(0, 10));
  const days = await Promise.all(dates.map(async (date) =>
    ({ date, ...(await store.get(date, { type: 'json' })) })));
  return reply({ days });
};

export const config = { path: '/api/analytics' };
