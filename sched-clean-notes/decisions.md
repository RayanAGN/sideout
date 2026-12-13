# Owner decisions for the schedule clean-up (Rayan, 13 Dec. 2026) — binding for every step

Asked directly:
- O1 Objective order: hard rules first (no team/court/referee double booking, max matches in a row, pauses, court hours, start
  times, notBefore), then finish as early as possible / within the hours, then each category's finals as early as possible, then
  every match refereed, then fewer court changes, then fair breaks.
  NEW OPTION (Rayan): the organizer can choose to put "teams change courts as little as possible" BEFORE finishing early.
  Key `ev.rules.keepCourts` (bool, default false). UI: a toggle next to "Limit net changes" in the schedule settings.
  FR « Garder les équipes sur leurs terrains » / hint « Les équipes changent de terrain le moins possible, même si la journée
  finit un peu plus tard. » (EN key "Keep teams on their courts" / "Teams change courts as little as possible, even if the day
  ends a little later."; ES in js/lang.js). Measure = number of times a team's consecutive duties (play, and referee) on the same
  day are on different courts.
- O2 Referee (pools and playoffs alike): a match NEVER waits for a referee when a court is free. Tiers: a free team of the pool /
  bracket, then a free team of the category, then a free team of another category (one that is not playing then AND cannot be
  playing then, i.e. not possibly in its own undecided bracket/swiss match), else no referee (shown as « sans arbitre »).
- O3 Default pool orders (SEQ_4G, SEQ_DEF, crossed orders...) may be re-optimised to use the fewest rounds, keeping the rest rule
  (max in a row), a free referee from the pool each round when refs come from the pool, and the same last round as the standard
  order. An order the organizer typed himself (plan row `seq`) stays strict.
- O4 With "Limit net changes" OFF (netMode ''), a net height change costs almost nothing: only a tie-breaker. 'few' keeps its
  meaning (strong cost); 'never' stays a hard block.

Decided by the lead (Rayan said « je te fais confiance »):
- L1 refPreferBreak ("Give referee duty to teams with 2 breaks in a row") comes back in the one referee assigner.
- L2 rules.maxBreak is the real threshold for a long break (today mostly a constant): use it everywhere breaks are measured.
- L3 A team whose seeding is decided by a match may still referee it (eliminated teams), at a cost (today -80); a team that may
  still be PLAYING then never referees.
- L4 refPair ("each team takes 2 courts") implies 2 courts per referee team even if refCourts is 1.
- L5 An absent-team replacement never breaks max in a row. notBefore applies after midnight too.
- L6 After the start, played and live matches stay; only the rest is placed again (as today).
- L7 Preferred courts stay soft but strong (leave them only when the day/category would end later). netMode 'never' stays hard.
- L8 Build time must not get worse (about 1-2 s per full build today on the 3 VRS tournaments); the background delay search stays.
- L9 A category start time (startAt) is a hard rule; a court's opening/closing hours are hard (a match after the last closing is
  allowed only when nothing else fits and is flagged as after hours, as today).
- L10 golden.json is re-recorded only from the step that changes behaviour on purpose, and only after the bench shows the change is
  an improvement or a hard-rule fix (the lead approves).

Already in the code (keep): placePlayoffs tries holding / not holding courts claimed by later categories (Chris, K1);
planOf ignores plan rows when the plan does not hold exactly the category's teams (Chris, Test 1 VRS22).

Files: spec /tmp/claude-0/clean/spec.md, map /tmp/claude-0/clean/map.md (§8 = the plan), audit findings
/tmp/claude-0/clean/audit-findings.txt, bench tests/stress.js (baseline /tmp/claude-0/clean/bench-base.json).
