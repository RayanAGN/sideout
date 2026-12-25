// Sideout · notifications: saved in the app (bell) and sent to phones (web push).
// op "vapid": public key for subscribing (keys are generated once and kept in a private table).
// op "send": a signed-in organizer or player of a tournament notifies people of that same tournament.
// op "reminders": called every 5 minutes by the database scheduler with its own key; "your match starts in 15 min".
// op "withdraw" (18.78, Rayan): a captain withdraws his team (srv_withdraw_team); the organizers are told (with the amount to
//   refund) and every waiting team that takes a spot is told, with an email to its captain (Resend, key RESEND_KEY).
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
async function deliver(notes: Note[], mail = false) {
  if (!notes.length) return 0;
  const mails = mail ? await mailable(notes) : [];   /* decided before the bell items are saved: the hourly limit reads them */
  await db.from("notifications").insert(notes.map((n) => ({ user_id: n.user, event_id: n.event, k: n.k, a: n.a, go: n.go, mid: n.mid ?? null })));
  await keys();
  const users = [...new Set(notes.map((n) => n.user))];
  const { data: subs } = await db.from("push_subs").select("endpoint,user_id,sub").in("user_id", users);
  let sent = 0;
  await Promise.all((subs || []).flatMap((s) => notes.filter((n) => n.user === s.user_id).map(async (n) => {
    try { await webpush.sendNotification(s.sub, JSON.stringify({ title: n.title, body: n.body, url: n.url, tag: n.mid || undefined }), { TTL: 3600, urgency: "high" }); sent++; }
    catch (e) { const c = (e as { statusCode?: number }).statusCode; if (c === 404 || c === 410) await db.from("push_subs").delete().eq("endpoint", s.endpoint); }
  })));
  await emails(mails);
  return sent;
}
/* Rayan, 10 Dec.: "send an email and automatically accept the next team on the waiting list". Only that message is emailed, only
   when an organizer or the server's own withdrawal sends it, and its words come from the tournament on the server, never from the
   caller: the captain of a team of that event (seated, or just about to be), at most once an hour per person and tournament. */
const EMAIL_KEYS = new Set(["{0} is in {1} · {2}."]);
const SITE = (Deno.env.get("SUPABASE_URL") || "").includes("cbquqoezkiofbvlheudd") ? "https://sideoutvolley.ca" : "https://sideout-claude.vercel.app";
type Mail = { user: string; team: string; ev: string; div: string; url: string };
async function mailable(notes: Note[]) {
  const out: Mail[] = [], data = new Map<string, any>();
  for (const n of notes.filter((x) => EMAIL_KEYS.has(x.k) && x.event)) {
    const ev = n.event as string;
    if (!data.has(ev)) data.set(ev, (await db.from("events").select("data").eq("id", ev).maybeSingle()).data?.data || null);
    const d = data.get(ev); if (!d) continue;
    /* the waiting list too: an organizer's device sends the message a moment before its save reaches the server */
    const div = (d.ev?.divs || []).find((x: any) => [...(x.teams || []), ...(x.wait || [])].some((t: string) => d.teams?.[t]?.captain === n.user)); if (!div) continue;
    const tid = [...(div.teams || []), ...(div.wait || [])].find((t: string) => d.teams?.[t]?.captain === n.user);
    const { count } = await db.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", n.user).eq("event_id", ev).in("k", [...EMAIL_KEYS]).gte("created_at", new Date(Date.now() - 3600e3).toISOString());
    if (count) continue;
    if (!out.some((m) => m.user === n.user)) out.push({ user: n.user, team: String(d.teams[tid].name || ""), ev: String(d.ev.name || ""), div: String(div.name || ""), url: "/#ev-" + ev });
  }
  return out;
}
async function emails(mails: Mail[]) {
  if (!mails.length) return;
  const key = Deno.env.get("RESEND_KEY"); if (!key) { console.error("emails: RESEND_KEY is not set"); return; }
  await Promise.all(mails.map(async (m) => {
    const { data } = await db.auth.admin.getUserById(m.user); const to = data?.user?.email; if (!to) return;
    const text = `Bonne nouvelle ! Une place s’est libérée et votre équipe ${m.team} est maintenant inscrite : ${m.ev} · ${m.div}.\n\nVoir le tournoi : ${SITE}${m.url}\n\nSideout`;
    try { const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: "Sideout <noreply@sideoutvolley.ca>", to: [to], subject: `Votre équipe est inscrite · ${m.ev}`, text }) });
      if (!r.ok) console.error("emails: Resend", r.status, await r.text()); }
    catch (e) { console.error("emails:", e); }
  }));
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
      for (const u of r.players || []) if (isUuid(u)) notes.push({ user: u, event: r.event, k: "Your match starts at {0} · {1}: {2} vs {3}.", a: [at, court, r.home, r.away], go: "#ev-" + r.event, mid: r.match, title: r.evName, body: `Votre match commence à ${at} · ${court} : ${r.home} c. ${r.away}`, url });
      for (const u of r.refs || []) if (isUuid(u)) notes.push({ user: u, event: r.event, k: "You referee at {0} · {1}: {2} vs {3}.", a: [at, court, r.home, r.away], go: "#ev-" + r.event, mid: r.match, title: r.evName, body: `Vous arbitrez à ${at} · ${court} : ${r.home} c. ${r.away}`, url });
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
    return json({ sent: await deliver(to.map((u) => ({ user: u, event: ev, k, a, go, mid: body.mid ? clip(body.mid, 40) : null, title: clip(ppl.name, 80) || "Sideout", body: text, url: "/" + (go.startsWith("#") ? go : "#ev-" + ev) })), admins.includes(me)), to: to.length });
  }
  if (body.op === "withdraw") {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: who } = await db.auth.getUser(token);
    const me = who?.user?.id; if (!me) return json({ error: "auth" });
    const ev = clip(body.event, 40), { data: r, error } = await db.rpc("srv_withdraw_team", { p_user: me, p_event: ev, p_team: clip(body.team, 40) });
    if (error || !r){ const m = error?.message || "event"; return json({ error: ["closed", "schedule", "not your team", "auth", "event", "div"].includes(m) ? m : "error" }); }   /* 200 with the reason: the app shows it */
    const go = "#ev-" + ev, url = "/" + go, title = clip(r.ev, 80) || "Sideout", paid = Number(r.paid) || 0, notes: Note[] = [];
    for (const u of r.admins || []) if (isUuid(u)) notes.push(paid
      ? { user: u, event: ev, k: "{0} withdrew from {1}. It had paid {2} $: refund it.", a: [r.team, r.ev, paid], go, title, body: `${r.team} s’est retirée de ${r.ev}. Elle avait payé ${paid} $ : remboursez-la.`, url }
      : { user: u, event: ev, k: "{0} withdrew from {1}.", a: [r.team, r.ev], go, title, body: `${r.team} s’est retirée de ${r.ev}.`, url });
    for (const p of r.promoted || []) if (isUuid(p.captain)) notes.push({ user: p.captain, event: ev, k: "{0} is in {1} · {2}.", a: [p.name, r.ev, r.div], go, title, body: `${p.name} est inscrite : ${r.ev} · ${r.div}.`, url });
    try { await deliver(notes, true); } catch (e) { console.error("withdraw: notify", e); }   /* the withdrawal is saved: the captain must not see a failure */
    return json({ ok: true, version: r.version, promoted: (r.promoted || []).map((p: { team: string }) => p.team) });
  }
  return json({ error: "op" }, 400);
});
