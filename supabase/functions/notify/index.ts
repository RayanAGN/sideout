// Sideout · notifications: saved in the app (bell) and sent to phones (web push).
// op "vapid": public key for subscribing (keys are generated once and kept in a private table).
// op "send": a signed-in organizer or player of a tournament notifies people of that same tournament.
// op "reminders": called every 5 minutes by the database scheduler with its own key; "your match starts in 15 min".
import { createClient } from "npm:@supabase/supabase-js@2.119.0";
import webpush from "npm:web-push@3.6.7";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

let vapid: { pub: string; priv: string } | null = null;
async function keys() {
  if (vapid) return vapid;
  const k = webpush.generateVAPIDKeys(); /* stored once, as one value, so two first calls can never mix keys */
  const { data: v } = await db.rpc("srv_setting", { p_k: "vapid", p_default: JSON.stringify({ pub: k.publicKey, priv: k.privateKey }) });
  if (!v) throw new Error("vapid");
  const { pub, priv } = JSON.parse(v);
  vapid = { pub, priv };
  webpush.setVapidDetails("https://sideout-claude.vercel.app", pub, priv);
  return vapid;
}

type Note = { user: string; event: string | null; k: string; a: unknown[]; go: string; mid?: string | null; title: string; body: string; url: string };
async function deliver(notes: Note[]) {
  if (!notes.length) return 0;
  await db.from("notifications").insert(notes.map((n) => ({ user_id: n.user, event_id: n.event, k: n.k, a: n.a, go: n.go, mid: n.mid ?? null })));
  await keys();
  const users = [...new Set(notes.map((n) => n.user))];
  const { data: subs } = await db.from("push_subs").select("endpoint,user_id,sub").in("user_id", users);
  let sent = 0;
  await Promise.all((subs || []).flatMap((s) => notes.filter((n) => n.user === s.user_id).map(async (n) => {
    try { await webpush.sendNotification(s.sub, JSON.stringify({ title: n.title, body: n.body, url: n.url, tag: n.mid || undefined }), { TTL: 3600, urgency: "high" }); sent++; }
    catch (e) { const c = (e as { statusCode?: number }).statusCode; if (c === 404 || c === 410) await db.from("push_subs").delete().eq("endpoint", s.endpoint); }
  })));
  return sent;
}
const isUuid = (x: unknown) => typeof x === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const clip = (x: unknown, n: number) => String(x ?? "").slice(0, n);
const hm = (ms: number) => new Intl.DateTimeFormat("fr-CA", { hour: "numeric", minute: "2-digit", timeZone: "America/Toronto" }).format(new Date(ms)).replace(":", " h ");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { return json({ error: "body" }, 400); }

  if (body.op === "vapid") { try { return json({ key: (await keys()).pub }); } catch { return json({ error: "vapid" }, 500); } }

  if (body.op === "reminders") {
    const { data: cronKey } = await db.rpc("srv_setting", { p_k: "cron_key" });
    if (!cronKey || req.headers.get("x-cron-key") !== cronKey) return json({ error: "forbidden" }, 403);
    const { data: due } = await db.rpc("srv_due_reminders");
    const notes: Note[] = [];
    for (const r of (due || []) as Record<string, any>[]) {
      const court = String(r.court || "").replace(/^Court\s*/i, "Terrain "), at = hm(r.start), url = "/#ev-" + r.event;
      for (const u of r.players || []) if (isUuid(u)) notes.push({ user: u, event: r.event, k: "Your match starts at {0} · {1}: {2} vs {3}.", a: [at, court, r.home, r.away], go: "#ev-" + r.event, mid: r.match, title: r.evName, body: `Ton match commence à ${at} · ${court} : ${r.home} c. ${r.away}`, url });
      for (const u of r.refs || []) if (isUuid(u)) notes.push({ user: u, event: r.event, k: "You referee at {0} · {1}: {2} vs {3}.", a: [at, court, r.home, r.away], go: "#ev-" + r.event, mid: r.match, title: r.evName, body: `Tu arbitres à ${at} · ${court} : ${r.home} c. ${r.away}`, url });
    }
    return json({ reminders: (due || []).length, sent: await deliver(notes) });
  }

  if (body.op === "send") {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: who } = await db.auth.getUser(token);
    const me = who?.user?.id; if (!me) return json({ error: "auth" }, 401);
    const ev = clip(body.event, 40), { data: ppl } = await db.rpc("srv_event_people", { p_event: ev });
    if (!ppl) return json({ error: "event" }, 404);
    const admins: string[] = ppl.admins || [], players: string[] = ppl.players || [];
    if (!admins.includes(me) && !players.includes(me)) return json({ error: "forbidden" }, 403);
    const allowed = new Set([...admins, ...players]);
    const to = [...new Set(((body.to as unknown[]) || []).filter((u) => isUuid(u) && allowed.has(u as string)))].slice(0, 300) as string[];
    const k = clip(body.k, 200), a = ((body.a as unknown[]) || []).slice(0, 6).map((x) => clip(x, 120)), go = clip(body.go, 60);
    const text = clip(body.text, 300) || k;
    return json({ sent: await deliver(to.map((u) => ({ user: u, event: ev, k, a, go, mid: body.mid ? clip(body.mid, 40) : null, title: clip(ppl.name, 80) || "Sideout", body: text, url: "/" + (go.startsWith("#") ? go : "#ev-" + ev) }))), to: to.length });
  }
  return json({ error: "op" }, 400);
});
