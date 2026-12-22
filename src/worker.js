// Cloudflare Worker for the Smuggler's Paradise members site.
// Static pages live in /public and are served by the ASSETS binding.
// The Worker only runs first for /api/* and /members/* (see wrangler.jsonc):
//   POST /api/enter  { code }  -> checks the shared site passcode with Supabase, sets a signed sign-in cookie
//   GET  /api/leave            -> signs out
//   GET  /api/me               -> the signed-in member's number and membership end date
//   /members/*                 -> only for signed-in members, everyone else goes back to /
//
// Variables (Worker → Settings → Variables and Secrets):
//   SUPABASE_URL              e.g. https://abcd1234.supabase.co
//   SUPABASE_PUBLISHABLE_KEY  sb_publishable_...
//   SESSION_SECRET            a long random string, stored as a secret
import { COOKIE, createToken, getCookie, readToken, sessionCookie } from './session.js';

const MAX_SESSION = 60 * 60 * 24 * 30; // stay signed in for up to 30 days at a time

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
  });

const wrong = async () => {
  await new Promise((r) => setTimeout(r, 400)); // slow down guessing
  return json({ ok: false }, 401);
};

async function enter(request, env) {
  let code = '';
  try {
    const body = await request.json();
    code = String(body.code || '').trim();
  } catch {
    return wrong();
  }
  if (code.length < 1 || code.length > 64) return wrong();
  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) {
    console.error('SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY is missing');
    return json({ ok: false, error: 'not_configured' }, 500);
  }

  let result;
  try {
    // One passcode for everyone (supabase/migrations/002_shared_passcode.sql).
    // The old per-customer codes (redeem_member_code) are no longer checked.
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/check_site_passcode`, {
      method: 'POST',
      headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_code: code }),
    });
    if (!res.ok) {
      console.error('Supabase check failed', res.status, await res.text());
      return json({ ok: false, error: 'check_failed' }, 502);
    }
    result = await res.json();
  } catch (e) {
    console.error('Supabase unreachable', e);
    return json({ ok: false, error: 'check_failed' }, 502);
  }

  if (!result || !result.ok) return wrong();

  // Everyone shares one passcode, so each sign-in gets its own random number for the member card.
  // There is no membership end date any more: the card shows a dash for "valid until".
  const now = Math.floor(Date.now() / 1000);
  const exp = now + MAX_SESSION;
  let token;
  try {
    token = await createToken({ m: crypto.randomUUID(), exp }, env.SESSION_SECRET);
  } catch (e) {
    console.error('Sign-in cookie failed: is SESSION_SECRET set?', e);
    return json({ ok: false, error: 'not_configured' }, 500);
  }

  return json({ ok: true, redirect: '/members/' }, 200, { 'Set-Cookie': sessionCookie(token, MAX_SESSION) });
}

function leave() {
  return new Response(null, {
    status: 302,
    headers: {
      Location: '/',
      'Set-Cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
      'Cache-Control': 'no-store',
    },
  });
}

const readSession = (request, env) => readToken(getCookie(request, COOKIE), env.SESSION_SECRET).catch(() => null);

// Used by the members hub to show the member card. Passcode sign-ins have no `until`, so the page shows a dash.
async function me(request, env) {
  const session = await readSession(request, env);
  if (!session) return json({ ok: false }, 401);
  return json({ ok: true, member: session.m, until: session.until || null });
}

async function members(request, env) {
  const session = await readSession(request, env);
  if (!session) {
    return new Response(null, { status: 302, headers: { Location: '/', 'Cache-Control': 'no-store' } });
  }
  const res = await env.ASSETS.fetch(request);
  const out = new Response(res.body, res);
  out.headers.set('Cache-Control', 'private, no-store');
  return out;
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    if (pathname === '/api/enter') {
      return request.method === 'POST' ? enter(request, env) : json({ ok: false }, 405, { Allow: 'POST' });
    }
    if (pathname === '/api/leave') return leave();
    if (pathname === '/api/me') return me(request, env);
    if (pathname === '/members' || pathname.startsWith('/members/')) return members(request, env);
    if (pathname.startsWith('/api/')) return json({ ok: false }, 404);

    return env.ASSETS.fetch(request);
  },
};
