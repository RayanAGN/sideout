# 18.153 (second step, after the rest rule): the pop-up « Les éliminatoires manquent de terrains » leaves; the size of the
# bracket becomes a change offered in Capacity / « Pourquoi cet horaire »

## Rayan, 26 Dec. 2026 (phone, test site 18.152; 3 categories on 6 courts, every setting as the app proposed; day ends 17:00, closing 18:00)
After « Régénérer l'horaire » a window « Confirmer »: « Les éliminatoires manquent de terrains : 4 matchs de première ronde pour les
2 terrains libres à ce moment-là, donc 2 commencent plus tard et tout ce qui suit est décalé. Suggestion : envoyer une équipe de
moins aux éliminatoires en Mixte 4×4 Intermédiaire (8 équipes sur 8 y passent, soit 100 %), contre 100 % en Masculin 4×4
Intermédiaire. Voulez-vous faire ça pour un horaire optimisé ? [Couper une équipe] [Garder tel quel] ».
His words: « J'ai suivi les réglages de l'application, d'où vient ce problème, il faudrait que la recommandation de combien
d'équipes à envoyer en éliminatoires viendrait pendant l'étape de la capacité (2e photo: the card of changes with checkboxes,
« Fin 17 h 00 · −30 min · … ») non ? As-tu une meilleure solution ? »

## What is wrong today (read in the code of 18.152)
- offerCut (js/actions.js ~1798, called after a build in js/click-sched.js ~299 and after doBuildPo) asks poShortage
  (js/tournament.js ~148; 18.4, a request of Chris) after every generation, as soon as the first round of one category cannot
  start all together, even when the day ends within the hours and nothing is late.
- It suggests the category where the largest SHARE of teams goes to the bracket, not the one that waits; « 100 %, contre 100 % ».
- « Cut one team » sets d.advAll = n - 1 without looking at the promise (minOf / guarantee): with « 3 pool + 1 playoff » the team
  cut plays 3 matches; 7 teams in a bracket still have 3 first-round matches, so it asks again (offerCut calls itself).
- The capacity step had said the day fits: the organizer who followed the app is told at Generate that the app's choice is a problem.

## The change (lead's design, told to Rayan)
1. The pop-up leaves, with offerCut, poShortage, ui.cutAsked and their strings in both dictionaries (no dead code).
2. One more lever in fitLevers (js/organizer.js) / « Pourquoi cet horaire » (js/justify.js), made like the others (tried for real
   with probeWith, its measured end, its gain, its cost in the organizer's words, applied by the same « Appliquer » with before /
   after and « Annuler », part of « Essayer tous les gains ensemble »): a SMALLER MAIN BRACKET for one category, by sizes that remove
   a round or a wave (8 -> 4, 16 -> 8, 6 -> 4 ...), never « one team less ». Offered only when the trial ends earlier (the rules of
   the other levers decide what « earlier » is worth showing). Its cost says how many teams then play fewer matches than promised
   (probeWith's `kept` / guarantee): « 4 équipes jouent 3 matchs au lieu de 4 »; ranked after the levers that keep the promise
   (Rayan, 18.61: taking teams out of the consolation bothers less than shortening matches; keep the existing ranking logic).
   Check first what fitLevers already offers about consSeats / mainSeats and extend that, not a second mechanism.
3. When the day ends within the hours nothing is said at Generate. In « Pourquoi cet horaire », a first round played in two waves
   may be explained as the other numbered notes are, if that card already explains waits of the playoffs (do not add a new kind
   of note unless it reuses the existing one).
4. Tests: regression --ui pages change on purpose; a check that the lever appears on a day too full and applies; no pop-up after
   Generate. Docs: CLAUDE.md if it names poShortage (known debt 15 lists it among the trial builders).
