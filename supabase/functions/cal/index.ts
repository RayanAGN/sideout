// Sideout · calendar feed: a player's matches and referee duties as an .ics calendar that Google Calendar,
// Apple Calendar and Outlook subscribe to and re-read on their own.
// GET /functions/v1/cal/<fr|en|es>/<token>.ics — the token in the link is the only key (calendar apps have no account).
import { createClient } from "npm:@supabase/supabase-js@2.119.0";

type Lang = "fr" | "en" | "es";
type Words = Readonly<{ cal: string; vs: string; ref: string; court: string; tbd: string; referee: string; none: string; pool: string; playoffs: string; cons: string }>;
type FeedMatch = Readonly<{
  id: string; start: number; min: number | null; court: string | null; stage: string | null; pool: string | null;
  home: string | null; away: string | null; ref: string | null; reffing: boolean;
  event: string | null; venue: string | null; city: string | null; address: string | null;
}>;
type Feed = Readonly<{ matches: readonly FeedMatch[] }>;

const HTTP_NOT_FOUND = 404;
const HTTP_METHOD_NOT_ALLOWED = 405;
const HTTP_UNAVAILABLE = 503;
const MS_PER_MINUTE = 60_000;
const DEFAULT_MATCH_MINUTES = 30;
const TWO_DIGITS = 2;
/* RFC 5545: a calendar line is at most 75 bytes; a continuation line starts with a space, which leaves it 74 */
const ICS_LINE_BYTES = 75;
const ICS_CONTINUATION_BYTES = 74;

const WORDS: Readonly<Record<Lang, Words>> = {
  fr: { cal: "Sideout · Mes matchs", vs: "c.", ref: "Arb.", court: "Terrain", tbd: "À déterminer", referee: "Arbitre", none: "Sans arbitre", pool: "Poule", playoffs: "Éliminatoires", cons: "Consolation" },
  en: { cal: "Sideout · My matches", vs: "vs", ref: "Ref", court: "Court", tbd: "TBD", referee: "Referee", none: "No referee", pool: "Pool", playoffs: "Playoffs", cons: "Consolation" },
  es: { cal: "Sideout · Mis partidos", vs: "vs", ref: "Árb.", court: "Cancha", tbd: "Por definir", referee: "Árbitro", none: "Sin árbitro", pool: "Grupo", playoffs: "Eliminatorias", cons: "Consolación" },
};

// Accepts a feed path: a language, then a 64-character lowercase hex token, then ".ics".
// Matches "/cal/fr/0123…cdef.ics" (64 hex characters); rejects "/cal/de/abc.ics" and "/cal/fr/ABC.ics".
// https://regex101.com/?regex=%5C%2F(fr%7Cen%7Ces)%5C%2F(%5B0-9a-f%5D%7B64%7D)%5C.ics%24&flavor=javascript
const FEED_PATH = /\/(fr|en|es)\/([0-9a-f]{64})\.ics$/;
// Accepts one backslash, to double it. Matches "\" in "a\b"; rejects "a/b".
// https://regex101.com/?regex=%5C%5C&flags=g&flavor=javascript
const BACKSLASH = /\\/g;
// Accepts a comma or a semicolon, which a calendar text value must escape. Matches "," in "Laval, QC"; rejects "Laval QC".
// https://regex101.com/?regex=%5B%2C%3B%5D&flags=g&flavor=javascript
const LIST_CHAR = /[,;]/g;
// Accepts a line break (Unix or Windows). Matches "\n" in "a\nb"; rejects "a b".
// https://regex101.com/?regex=%5Cr%3F%5Cn&flags=g&flavor=javascript
const LINE_BREAK = /\r?\n/g;
// Accepts the app's stored court name prefix. Matches "Court " in "Court 3"; rejects "Terrain 3".
// https://regex101.com/?regex=%5ECourt%5Cs*&flags=i&flavor=javascript
const COURT_PREFIX = /^Court\s*/i;

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const encoder = new TextEncoder();

const pad = (n: number): string => String(n).padStart(TWO_DIGITS, "0");
const utcStamp = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
};
const esc = (s: string | null): string => (s ?? "").replace(BACKSLASH, "\\\\").replace(LIST_CHAR, (c) => "\\" + c).replace(LINE_BREAK, "\\n");

type Folded = Readonly<{ done: readonly string[]; cur: string; bytes: number }>;
const fold = (line: string): string => {
  if (encoder.encode(line).length <= ICS_LINE_BYTES) return line;
  const last = [...line].reduce<Folded>((acc, ch) => {
    const size = encoder.encode(ch).length;
    const room = acc.done.length ? ICS_CONTINUATION_BYTES : ICS_LINE_BYTES;
    return acc.bytes + size > room ? { done: [...acc.done, acc.cur], cur: ch, bytes: size } : { done: acc.done, cur: acc.cur + ch, bytes: acc.bytes + size };
  }, { done: [], cur: "", bytes: 0 });
  return [...last.done, last.cur].join("\r\n ");
};

const stageWord = (x: FeedMatch, t: Words): string => {
  if (x.stage === "pool") return x.pool ? `${t.pool} ${x.pool}` : t.pool;
  return x.stage === "cons" ? t.cons : t.playoffs;
};

/* the stored address often already starts with the venue name: never say it twice */
const placeOf = (x: FeedMatch): string => {
  if (x.address && (!x.venue || x.address.startsWith(x.venue))) return x.address;
  return [x.venue, x.address ?? x.city].filter(Boolean).join(", ");
};

const eventLines = (x: FeedMatch, t: Words, stamp: string): readonly string[] => {
  const court = (x.court ?? "").replace(COURT_PREFIX, t.court + " ");
  const place = placeOf(x);
  const title = `${x.reffing ? t.ref + ": " : ""}${x.home ?? t.tbd} ${t.vs} ${x.away ?? t.tbd}${court ? " · " + court : ""}`;
  const end = x.start + (x.min ?? DEFAULT_MATCH_MINUTES) * MS_PER_MINUTE;
  return ["BEGIN:VEVENT", `UID:${x.id}@sideout`, `DTSTAMP:${stamp}`, `DTSTART:${utcStamp(x.start)}`, `DTEND:${utcStamp(end)}`,
    `SUMMARY:${esc(title)}`, `LOCATION:${esc(place)}`, `DESCRIPTION:${esc(`${x.event ?? ""} · ${stageWord(x, t)} · ${t.referee}: ${x.ref ?? t.none}`)}`, "END:VEVENT"];
};

const calendar = (feed: Feed, lang: Lang): string => {
  const t = WORDS[lang];
  const stamp = utcStamp(Date.now());
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:-//Sideout//Tournaments//${lang.toUpperCase()}`, "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(t.cal)}`, "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H",
    ...feed.matches.flatMap((x) => eventLines(x, t, stamp)), "END:VCALENDAR"];
  return lines.map(fold).join("\r\n") + "\r\n";
};

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: HTTP_METHOD_NOT_ALLOWED });
  const m = FEED_PATH.exec(new URL(req.url).pathname);
  if (!m) return new Response("Not found", { status: HTTP_NOT_FOUND });
  const { data, error } = await db.rpc("srv_cal_feed", { p_token: m[2] });
  if (error) {
    console.error("cal feed", error.message);
    return new Response("Try again later", { status: HTTP_UNAVAILABLE, headers: { "Retry-After": "600" } });
  }
  if (!data) return new Response("Not found", { status: HTTP_NOT_FOUND });
  const body = calendar(data as Feed, m[1] as Lang);
  return new Response(req.method === "HEAD" ? null : body, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="sideout.ics"', "Cache-Control": "private, max-age=300" },
  });
});
