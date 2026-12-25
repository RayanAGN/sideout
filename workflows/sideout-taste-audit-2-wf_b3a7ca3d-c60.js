export const meta = {
  name: 'sideout-taste-audit-2',
  description: 'Rebuild the taste checklist from the repo, audit generated schedules across 12 tournament families, verify each finding adversarially, cluster by root cause',
  phases: [
    { title: 'Taste', detail: 'one checklist of what Rayan and Chris want, from the repo' },
    { title: 'Audit', detail: '12 lenses, each generating and reading schedules' },
    { title: 'Verify', detail: 'one skeptic per lens tries to refute each finding' },
    { title: 'Synthesize', detail: 'clusters by root cause, questions for the owner' },
  ],
}

const SP = '/tmp/claude-0/s/044065882602/scratchpad'
const A = SP + '/audit'

const COMMON = `
CONTEXT. Sideout is a volleyball tournament web app (repo /home/user/sideout, plain scripts, no build). Its schedule generator is js/sched/*.js; the map of the code
is in CLAUDE.md and, in plain French, docs/horaire.md. The owner (Rayan) is away and wants every generated schedule to match his taste and that of his client Chris
(Volleyball Rive-Sud), and to make sense to an organizer who reads it.
THIS RUN IS READ-ONLY ON THE REPO: do not edit, commit or push anything in /home/user/sideout; never touch a live site, Supabase or email. Write your own scratch files
only under the folder given to you below.
THE TOOL that builds one tournament exactly as the « Générer l'horaire » button does (capacity trial, takeWay, buildEvent) and prints the grid:
  cd ${A} && TZ=America/Toronto node gen.js '<json spec>' [--teams] [--refs] [--json] [--bench]
  spec: {"courts":8,"start":"09:00","end":"18:00","days":1,"cats":[{"gender":"Men|Women|Coed","type":"6x6|4x4|2x2","n":8,"set":{fields of the category}}],
         "ev":{"slot":45,"minGames":4,"minWay":"","netMode":"few|never","poDay":1,"rules":{"maxPlay":2,"refCourts":2,"refPair":true,"refOther":true},"dayCfg":[{"courts":6,"start":"09:00","end":"17:00","pauses":[...],"byCourt":{...}}]},
         "code":"js run with ev and S in scope after the teams exist, before the build"}
  Read the header of ${A}/gen.js and its output legend first (grid: rows = start times, columns = courts, 'A:PB' = category A pool B, 'B:QF1' a playoff match,
  '!' = no referee, '(NN)' = a length that is not the slot). --teams prints each team's day, --refs each referee. For a setting you do not know how to write, read
  js/sched/contract.js (the data contract and one reader per setting) and tests/stress.js (B.make and genRandom show every field).
THE BENCH has 419 scenarios (Chris's real layouts vrs-*, first-timer fx-*, repro cases, 300 random r1-*):
  cd /home/user/sideout && TZ=America/Toronto node tests/stress.js --only <id,id|/regex/> --grid --no-ops --out <your folder>/bench --label x
  (it calls buildEvent directly, without takeWay; use it for the named and random scenarios, a few at a time).
The machine has 4 cores shared by 8 agents: run one build at a time, never the whole bench, and keep any single command under 3 minutes.
THE TASTE CHECKLIST to judge against: ${A}/TASTE.md (read it fully before judging anything).
`

const FINDINGS = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          command: { type: 'string', description: 'the exact shell command that reproduces it' },
          observed: { type: 'string', description: 'what the schedule does, with times and courts' },
          expected: { type: 'string', description: 'what it should do, citing the taste item (T-number) or plain sense' },
          betterExists: { type: 'string', description: 'a concrete better schedule argued by hand under the hard rules, or "not shown"' },
          severity: { type: 'string', enum: ['blocker', 'major', 'minor', 'cosmetic'] },
          kind: { type: 'string', enum: ['defect', 'question-for-rayan'] },
          suspectedCause: { type: 'string' },
        },
        required: ['id', 'title', 'command', 'observed', 'expected', 'severity', 'kind'],
      },
    },
    covered: { type: 'string', description: 'which tournaments were generated and read (counts and families), and what looked right' },
  },
  required: ['findings', 'covered'],
}

const VERDICTS = {
  type: 'object',
  properties: {
    verdicts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          verdict: { type: 'string', enum: ['confirmed', 'refuted', 'owner-decision'] },
          evidence: { type: 'string' },
          rootCause: { type: 'string', description: 'file and function, and the mechanism, when confirmed' },
          fixDirection: { type: 'string' },
          severity: { type: 'string', enum: ['blocker', 'major', 'minor', 'cosmetic'] },
        },
        required: ['id', 'verdict', 'evidence'],
      },
    },
  },
  required: ['verdicts'],
}

const LENSES = [
  { key: 'chris-real', what: `Chris's own tournaments: the bench scenarios whose id starts with vrs- and the two fixtures of tests/fixtures (big-10-courts, sequences-45-min), plus the unit tests of tests/unit/chris.test.js that say what he asked. Build each (bench --grid; and rebuild two or three of them as gen.js specs to see the real button path). Judge against everything TASTE.md records as Chris's: his match orders in a pool, the columns, men from court 1 with the blocks in the order of the categories, the finals lined up, the consolation, the referees.` },
  { key: 'first-timer', what: `The first-time organizer: ONE category, every setting default, only teams, courts and hours given. Sweep 6x6, 4x4 and 2x2; 4 to 24 teams (odd numbers too); 2 to 8 courts; days of 8, 9 and 10 hours. About 30 tournaments. Is every schedule what a person would draw by hand: starts together, no hole, no odd start time, ends early, finals at a sensible time, every team its promised matches?` },
  { key: 'multi-cat', what: `Several categories on one day: 2 to 5 categories mixing Men, Women and Coed, 6x6 with 4x4 or 2x2, 4 to 12 courts, sizes 4 to 16 per category, default settings. About 25 tournaments. Each category on its own courts? Blocks in the order of the categories? The end of the day and of each category sensible? One category starved by another?` },
  { key: 'capacity-edge', what: `Days that are nearly full: pick team counts where the FORECAST line is within an hour of closing, or just past it. About 25 tournaments. « Jamais après fermeture »: does any schedule end after closing while a schedule within the hours exists (argue it by hand, counting court-slots, rounds and the max in a row)? Does the FORECAST equal the real END? When it truly cannot fit, is that said before generating?` },
  { key: 'playoffs', what: `The playoffs: bracket sizes 4, 6, 8, 12, 16, consolation brackets, third-place match, best-of-3 lengths (ev.b3Min, d.rfmt), 1 to 4 categories. About 25 tournaments. How long between the end of a category's pools and its first playoff match; do the rounds start in waves; does a team wait while a court sits free; are the finals early and lined up; does the consolation final line up with the main final; are finals on a sensible court?` },
  { key: 'referees', what: `Who referees: refCourts 1, 2, 3, refPair on and off, refOther on and off, small pools (3, 4), one to four categories. About 25 tournaments, always with --refs. Matches left without a referee while a team was free; a team that referees right before or after its own match on a far court; duties shared unevenly; a team refereeing many times in a row; playoff referees; anything an organizer would call unfair.` },
  { key: 'courts-nets', what: `Courts and nets: categories of different net heights (Men, Women, Coed, 4x4, 2x2), ev.netMode '', 'few', 'never'; preferred courts (d.prefCourts); courts with their own hours (dayCfg.byCourt); how many court changes a team makes. About 25 tournaments, with --teams. Does each category stay on its courts; do the nets change as little as asked; are preferred courts honoured; does a team run across the gym for no gain?` },
  { key: 'time-shape', what: `The shape of the day in time: start times that are off the beat of the slot (11:15 beside 11:00), courts idle while matches wait, a team's long waits, matches in a row (the rest is 15 minutes, or one match for a shorter one: TASTE.md), lunch or other pauses (dayCfg.pauses), a category's own start time (d.startAt), slots of 30, 45, 60, 75 minutes. About 25 tournaments with --teams. Would an organizer accept each timetable as printed?` },
  { key: 'formats-odd', what: `Unusual formats: odd team counts (3, 5, 7, 9, 11, 13), pools of 3, Swiss rounds, crossed pools, ev.minGames 2, 3, 4, 5, ev.minWay '', 'pool', 'po', two and three days with ev.poDay, plans typed by hand (d.plan). About 25 tournaments. Does every team get the matches promised (the guarantee field of the CAT line); are the pools balanced; is day 2 used well; does anything look broken or absurd?` },
  { key: 'after-tools', what: `The tools used after a schedule exists (js/sched/edits.js; the bench shows how to call each in tests/stress.js, look for op(' ): redo one category (relayPlan/relayApply), an absent team (absentTeam), a pool in 3 sets (absent3Plan), adjust after the start (adjustPlan/adjustApply), rebuild the playoffs (rebuildPlayoffs), complete the referees (fillMissingRefs). Write your own small Playwright script modelled on gen.js (copy it into your folder) that builds a tournament, applies one tool and prints the grid before and after. About 15 cases. Is the schedule after the tool still sensible and close to the one before (the fewest moves), within the hours, with referees?` },
  { key: 'told-truth', what: `What the organizer is TOLD against what the schedule IS: the FORECAST of the status bar against the real END; the warnings of fairness(), prefOut, netOff against what the grid shows (a warning for nothing, or a real problem not said); ev.report (the other options, « Choices made »: alts) against the schedule kept: is an option offered that is plainly better or plainly absurd; the texts of js/lang-fr.js these warnings use (French, « vous », true). Read js/sched/report.js and the pages that print it (grep the keys in js/organizer.js). About 20 tournaments, some tight, some easy.` },
  { key: 'random-sweep', what: `A sweep of the bench's random scenarios, which mix every setting: build 30 of them spread over r1-1 … r1-300 (for example every 10th, three or four ids per command, with --grid --no-ops) and read each grid for anything an organizer would refuse: holes, off-beat times, a category spread everywhere, finals at odd times, ends after closing, many '!' (no referee). Report only what the other lenses would not see from a clean tournament, and give for each the scenario id.` },
]

phase('Taste')
const taste = await agent(`${COMMON}
YOUR TASK: write the taste checklist ${A}/TASTE.md (create the folder if needed; if the file already exists and ends with the line "END OF CHECKLIST", return its path at once).
Sources, all in the repo: CLAUDE.md (« What the owner decided for the schedule », the table « One mechanism per job », « Known debt »); docs/horaire.md (the priorities, where
each request of Rayan, Chris and JF lives, what is left); every comment in js/sched/*.js, js/organizer.js, js/grid.js, js/click-sched.js, js/model.js that names Rayan, Chris, JF,
Muse, Duo or an issue or a version (grep -n "Rayan\\|Chris\\|JF\\|Muse" …); the names and comments of the unit tests in tests/unit/*.test.js (chris.test.js above all); the
descriptions of the named scenarios in tests/stress.js (vrs-*, fx-*, the repro cases).
Decisions the owner gave in conversation, which are AUTHORITATIVE and newer than the repo where they differ (the transcript itself is gone):
 1. Order of priorities, one for everyone: hard rules; the day ends within the hours (« Jamais après fermeture »); the day ends as early as possible; each category's finals as early as possible; the courts asked for; a referee on every match; the same courts for a category, then for a team; nets, fair breaks, tie-breakers.
 2. « On propose l'horaire groupé, et après, on peut proposer une alternative pour finir plus tôt »: when the day ends well before closing, the schedule kept is the grouped one (each category on its courts) and the earlier end is offered as another option.
 3. Three breaks in a row for a team is NOT a problem (Rayan): never report it as a defect, and no text may call it one.
 4. A match that starts 5 minutes after the previous one is NOT a rest (Rayan, 18.152): in a row unless at least 15 minutes separate them, or one whole match for matches shorter than 15 minutes.
 5. Chris: the blocks of courts follow the order of the categories, the men from court 1; his match orders inside a pool; the two finals of a category (main, consolation) line up.
 6. « favorise TOUT LE TEMPS de garder les catégories sur les mêmes terrains » (Rayan).
 7. A match never waits for a referee when a court is free. By default each referee team takes 2 courts (refPair).
 8. When the tester Muse and Chris disagree, Chris wins; an explicit decision of Rayan wins over both.
 9. What the organizer reads must be true and readable at a glance: the capacity forecast is the most important screen and must match the schedule generated.
 10. No feature or setting that adds little; the first-time organizer gives teams, courts and hours and the app chooses the rest.
 11. « il faut VRAIMENT que l'algorithme marche »: the schedule itself comes before any screen.
FORMAT of TASTE.md (English, plain, at most 220 lines): sections « Hard rules » (H1…), « Priorities, in order » , « Preferences » numbered T1, T2 … each one line with who asked and
where it is recorded (file:line or decision number above), « Superseded or not a defect » (what must NOT be reported: three breaks, etc.), « Open questions the records do not answer ».
Last line exactly: END OF CHECKLIST. Return only the path of the file.`, { label: 'taste', phase: 'Taste' })
log('Taste checklist: ' + String(taste).slice(0, 200))

const auditPrompt = L => `${COMMON}
YOUR FOLDER: ${A}/${L.key}/ (create it). RESUME RULE: if ${A}/${L.key}/findings.json already exists and holds "done": true, return its content as your result at once.
YOUR LENS « ${L.key} »: ${L.what}
HOW TO WORK:
 - Generate, READ the whole grid, and judge as the organizer and as Chris would, against TASTE.md. Vary one thing at a time when something looks wrong, to find the smallest tournament that shows it.
 - After every 5 tournaments, write what you have so far to ${A}/${L.key}/findings.json ({"done": false, "findings": [...], "covered": "..."}), so nothing is lost; at the end write it with "done": true.
 - A finding needs: the exact command that reproduces it, what is observed (times, courts), what is expected with the taste item it breaks (T-number, H-number or plain sense), and when you
   claim a better schedule exists, that schedule argued by hand under the hard rules (court-slots, rounds, max matches in a row with the 15-minute rest, a referee team free). Do not
   report what TASTE.md lists as superseded or not a defect. Do not report the same cause twice: keep the smallest case and say how often you saw it.
 - Something the records do not settle (two tastes in conflict, a choice only the owner can make) is kind "question-for-rayan", with the options.
 - At most 8 findings, the most serious first. Zero findings is a valid result if the schedules are right: say in "covered" what you generated and what looked right.
Return the findings and the coverage.`

const verifyPrompt = (L, f) => `${COMMON}
YOUR FOLDER: ${A}/${L.key}/verify/ (create it). RESUME RULE: if ${A}/${L.key}/verdicts.json exists and holds a verdict for every finding id below, return its content at once.
YOU ARE THE SKEPTIC for the lens « ${L.key} ». Another agent reported the findings below. For EACH one, try to refute it:
 1. Run its command yourself. Is what it says observed really in the output?
 2. Is it really against TASTE.md, or is it something the owner decided, a higher priority winning over a lower one, or a hard rule (max in a row, the 15-minute rest, a court's hours, a team that may still be playing never referees) that forces it?
 3. If it claims a better schedule exists, check that schedule against EVERY hard rule by hand, or better, obtain it from the app (another setting, the bench, the other options of ev.report) to prove it is reachable. A better schedule you cannot make sound is not proven: say so.
 4. If it stands, find the root cause in js/sched (file, function, the mechanism: which step makes the bad choice and why the judge does not correct it), by reading the code and, if useful, by small experiments in a COPY of the repo under your folder (cp -r /home/user/sideout <your folder>/repo, then gen.js --repo <copy>); never edit /home/user/sideout.
Verdicts: "confirmed" (a real defect, with root cause and a fix direction that extends an existing mechanism), "refuted" (say why), "owner-decision" (a real choice for the owner: give the options and your recommendation).
Write ${A}/${L.key}/verdicts.json with your result, then return it.
FINDINGS:
${JSON.stringify(f.findings, null, 1)}`

const results = await pipeline(
  LENSES,
  L => agent(auditPrompt(L), { label: 'audit:' + L.key, phase: 'Audit', schema: FINDINGS }),
  (f, L) => {
    if (!f || !f.findings || !f.findings.length) return { lens: L.key, findings: [], verdicts: [], covered: f && f.covered }
    return agent(verifyPrompt(L, f), { label: 'verify:' + L.key, phase: 'Verify', schema: VERDICTS })
      .then(v => ({ lens: L.key, findings: f.findings, verdicts: (v && v.verdicts) || [], covered: f.covered }),
            e => ({ lens: L.key, findings: f.findings, verdicts: [], covered: f.covered, error: String(e && e.message || e) }))
  }
)

const done = results.filter(Boolean)
const dropped = LENSES.filter((L, i) => !results[i]).map(L => L.key)
if (dropped.length) log('Lenses with no result: ' + dropped.join(', '))
const all = done.flatMap(r => r.findings.map(f => {
  const v = r.verdicts.find(x => x.id === f.id)
  return { lens: r.lens, ...f, verdict: v ? v.verdict : 'unverified', evidence: v && v.evidence, rootCause: v && v.rootCause, fixDirection: v && v.fixDirection, severity: (v && v.severity) || f.severity }
}))
const counts = { all: all.length, confirmed: all.filter(x => x.verdict === 'confirmed').length, refuted: all.filter(x => x.verdict === 'refuted').length,
  owner: all.filter(x => x.verdict === 'owner-decision').length, unverified: all.filter(x => x.verdict === 'unverified').length }
log('Findings: ' + JSON.stringify(counts))

phase('Synthesize')
const keep = all.filter(x => x.verdict !== 'refuted')
const SYNTH = {
  type: 'object',
  properties: {
    clusters: { type: 'array', items: { type: 'object', properties: {
      name: { type: 'string' }, rootCause: { type: 'string' }, files: { type: 'string' }, findingIds: { type: 'array', items: { type: 'string' } },
      severity: { type: 'string' }, fixDirection: { type: 'string' }, repro: { type: 'string', description: 'the smallest command that shows it' }, risk: { type: 'string' } },
      required: ['name', 'rootCause', 'findingIds', 'severity', 'fixDirection', 'repro'] } },
    questions: { type: 'array', items: { type: 'object', properties: { question: { type: 'string' }, options: { type: 'string' }, recommendation: { type: 'string' }, findingIds: { type: 'array', items: { type: 'string' } } }, required: ['question', 'options', 'recommendation'] } },
    coverageGaps: { type: 'string' },
  },
  required: ['clusters', 'questions', 'coverageGaps'],
}
const synth = await agent(`${COMMON}
YOUR TASK: the audit is done. Below are the findings that were not refuted (verdict confirmed, owner-decision, or unverified when its verifier failed), from ${done.length} lenses
(${dropped.length ? 'no result from: ' + dropped.join(', ') : 'all lenses answered'}). Group them by ROOT CAUSE in the code (one cluster = one fix), most harmful first by the owner's
order of priorities (the schedule itself before any text): for each cluster the mechanism, the files, the fix direction that extends an existing mechanism (CLAUDE.md rule 5),
the smallest reproducing command, and what the fix risks. Check an unverified finding yourself (run its command) before you keep it. List apart the questions only the owner can answer,
each with options and a recommendation; do not turn into a question what TASTE.md already settles. Say what the audit did not cover.
Write the whole result, readable, to ${A}/FINDINGS.md (English), then return it in the schema.
COVERAGE PER LENS: ${JSON.stringify(done.map(r => ({ lens: r.lens, covered: r.covered, error: r.error })), null, 1)}
FINDINGS: ${JSON.stringify(keep, null, 1)}`, { label: 'synthesize', phase: 'Synthesize', schema: SYNTH })

return { tastePath: A + '/TASTE.md', findingsPath: A + '/FINDINGS.md', counts, dropped, synth, refuted: all.filter(x => x.verdict === 'refuted').map(x => ({ id: x.id, lens: x.lens, title: x.title, why: x.evidence })) }
