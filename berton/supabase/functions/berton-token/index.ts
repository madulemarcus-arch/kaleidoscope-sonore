// Berton : donne à un membre le jeton d'entrée dans la salle de conférence (LiveKit).
// Le droit de parler vient de la base (berton_can_speak) : le client ne peut pas se le donner lui-même.
// Secrets attendus (Supabase > Edge Functions > Secrets) : LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const enc = new TextEncoder();
const b64u = (b: ArrayBuffer | string) => {
  const bytes = typeof b === 'string' ? enc.encode(b) : new Uint8Array(b);
  let s = ''; for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
// JWT HS256 signé avec le secret LiveKit (aucune bibliothèque nécessaire).
async function sign(payload: Record<string, unknown>, secret: string) {
  const head = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify(payload));
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(head + '.' + body));
  return head + '.' + body + '.' + b64u(sig);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  try {
    const auth = req.headers.get('Authorization') || '';
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
    const { data: u } = await sb.auth.getUser();
    if (!u?.user) return json({ error: 'not_signed_in' }, 401);
    const { conference_id } = await req.json();
    if (typeof conference_id !== 'string') return json({ error: 'bad_request' }, 400);

    // La lecture passe par les règles RLS : un non-membre ne voit rien.
    const { data: conf } = await sb.from('berton_conferences').select('id, space_id, room, status').eq('id', conference_id).maybeSingle();
    if (!conf) return json({ error: 'forbidden' }, 403);
    if (conf.status === 'ended') return json({ error: 'ended' }, 409);
    const { data: mem } = await sb.from('berton_members').select('name, role').eq('space_id', conf.space_id).eq('user_id', u.user.id).eq('approved', true).maybeSingle();
    if (!mem) return json({ error: 'forbidden' }, 403);
    // Avant le début, seul le modérateur entre.
    if (conf.status !== 'live' && mem.role !== 'admin') return json({ error: 'not_live' }, 409);

    const { data: can } = await sb.rpc('berton_can_speak', { p_conf: conf.id });
    const canPublish = can === true;
    const apiKey = Deno.env.get('LIVEKIT_API_KEY'), secret = Deno.env.get('LIVEKIT_API_SECRET'), url = Deno.env.get('LIVEKIT_URL');
    if (!apiKey || !secret || !url) return json({ error: 'server_not_configured' }, 500);

    const now = Math.floor(Date.now() / 1000);
    const token = await sign({
      iss: apiKey, sub: u.user.id, name: mem.name, nbf: now - 5, exp: now + 3 * 3600,
      video: { room: conf.room, roomJoin: true, canSubscribe: true, canPublish, canPublishData: canPublish },
    }, secret);
    return json({ url, token, canPublish, role: mem.role });
  } catch (_e) {
    return json({ error: 'server' }, 500);
  }
});
