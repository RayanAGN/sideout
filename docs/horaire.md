# Comment le code de l'horaire est organisé

Cette page explique, en mots simples, où se trouve chaque partie du code qui fabrique l'horaire d'un tournoi, et où aller pour
changer quelque chose. Les détails techniques (noms exacts, recettes pas à pas) sont dans `CLAUDE.md`, section « The schedule
generator ».

## L'image d'ensemble

Tout l'horaire est dans le dossier `js/sched/` : 12 fichiers, chacun avec un seul travail, rangés en couches. Un fichier ne se sert
que des fichiers placés **au-dessus** de lui ; jamais l'inverse. La vérification `python3 tests/structure.py` refuse tout appel qui
remonte dans le mauvais sens.

```
  contract         les données et les réglages (un seul lecteur par réglage)
  pools-model      quels matchs de poule existent
  brackets-model   quels matchs d'éliminatoires existent
  calendar         quand et où on peut jouer
  ledger           les règles strictes, et qui est occupé quand
  objective        LE juge : lequel de deux horaires est le meilleur
  referees         qui arbitre (un seul attributeur)
  place-pools      où et quand va chaque match de poule
  place-playoffs   où et quand va chaque match d'éliminatoires
  build            le chef d'orchestre : fabrique des candidats, garde le meilleur
  edits            les outils après la génération (Ajuster, équipe absente...)
  report           ce qu'on dit à l'organisateur sur son horaire
```

Chaque fichier commence par un en-tête : à quoi il sert (`For`), ce qu'il offre aux autres (`Offers`), ce qu'il prend des fichiers
au-dessus (`Uses`), ce qu'il ne fait pas (`Does not`). La vérification de structure s'assure que cet en-tête dit vrai.

## Les 12 fichiers

1. **`contract.js`** : la description des données que l'horaire lit et écrit, et une petite fonction par réglage de l'organisateur
   (par exemple `maxPlay` pour « maximum de matchs de suite », `refCap` pour « terrains par équipe d'arbitres »). Un réglage n'est
   jamais lu ailleurs que par sa fonction.
2. **`pools-model.js`** : les poules d'une catégorie avant qu'elles aient une heure : combien de poules et de quelle taille, qui va
   dans quelle poule, qui joue contre qui et dans quel ordre (les ordres de Chris), qui passe aux éliminatoires.
3. **`brackets-model.js`** : les tableaux d'éliminatoires : leur forme, les places, la ronde de chaque match, le format et la durée de
   chaque ronde.
4. **`calendar.js`** : le temps et les terrains : les jours, les heures de chaque terrain, les pauses, la grille des créneaux, les
   heures de début, les hauteurs de filet. C'est le seul endroit du générateur qui écrit le nom d'un terrain (« Court 3 ») ; les pages l'écrivent encore elles-mêmes.
5. **`ledger.js`** : les règles strictes (ce qu'un horaire ne doit jamais faire) et le registre de qui est occupé quand. Une fonction
   par famille de règles, toutes listées dans `RULE_FAMILIES`.
6. **`objective.js`** : le juge. Il range deux horaires selon l'ordre de priorités de Rayan, un seul ordre pour tout le monde, sans
   option.
7. **`referees.js`** : le seul attributeur d'arbitres, pour les poules, les éliminatoires et « compléter les arbitres ».
8. **`place-pools.js`** : place chaque match de poule sur un créneau et un terrain, sans jamais mettre plus de matchs en même temps
   que les équipes libres peuvent arbitrer.
9. **`place-playoffs.js`** : place chaque match d'éliminatoires. Un match n'attend jamais un arbitre.
10. **`build.js`** : une génération complète : il essaie plusieurs façons de placer les poules, complète les meilleures et garde celle
    que le juge préfère. Il sait aussi faire un essai qui ne laisse aucune trace (carte Capacité, aperçu).
11. **`edits.js`** : les outils sur un horaire qui existe déjà : Ajuster, équipe absente, poule de 5 en 3 sets, refaire une catégorie,
    refaire les éliminatoires, rondes suisses. Ceux qui déplacent des matchs passent par un filet de sécurité (`keepRules`) : si le
    changement briserait une règle stricte, rien ne change et l'organisateur est averti.
12. **`report.js`** : ce qu'on dit à l'organisateur : les avertissements (pauses, terrains demandés, filets) et la recherche, en
    arrière-plan, d'une heure de début plus tardive qui donnerait un meilleur horaire.

## Le chemin d'une génération (le bouton « Générer »)

1. Les poules qui ne sont pas encore tirées sont tirées (`makePools`). La même liste d'équipes et les mêmes réglages donnent
   toujours le même horaire.
2. Le calendrier transforme les jours, les heures des terrains et les pauses en une grille de créneaux (`slotsOf`).
3. Les placeurs de poules proposent plusieurs façons de placer les matchs : un terrain par poule (`packPools`) ou les colonnes de
   Chris (`packTape`).
4. Le juge fait un premier tri rapide de ces propositions (`quickScore`), et les meilleures sont retouchées (`polish`).
5. Pour les meilleures, on fabrique l'horaire complet : chaque match de poule reçoit sa vraie heure (`retimePools`), les
   éliminatoires sont placées (`placePlayoffs`), puis les arbitres sont nommés (`assignRefs`).
   Tout cela (étapes 3 à 5, `searchSchedules`) se fait en visant 2 matchs de suite au plus. Seulement si « Autoriser 3 matchs de
   suite » est coché et que le meilleur horaire finit encore après la fermeture (`lastResort`), la recherche est refaite en
   visant 3 matchs de suite : c'est le dernier recours.
6. Le juge compare les horaires complets (`objCmp`) et garde le meilleur (`bestOf`). Les autres bons choix sont offerts à
   l'organisateur dans « Choix faits pour cet horaire ».
7. Les pages expliquent le résultat (fin après la fermeture, pauses, terrains demandés, filets), et `findDelays` cherche en
   arrière-plan si faire commencer une catégorie plus tard aiderait.

## Si tu veux changer… → va dans…

| Si tu veux changer… | Qui l'a demandé | Va dans… |
|---|---|---|
| L'ordre des priorités (finir tôt, finales, arbitres, terrains, pauses) | Rayan, 13 déc. | `objective.js` : `OBJ_KEYS` (l'ordre) et `objCmp` |
| Qui arbitre en premier : sa poule, puis sa catégorie, puis une autre catégorie, sinon personne | Chris, 7 déc. ; Rayan, 13 déc. | `referees.js` : `refChoices`, `nameChoice`, `serveWave`, les points `REF_RANK` |
| Les tâches d'arbitrage réparties également | Chris | `referees.js` : `evenDuties` |
| « Une équipe arbitre 2 terrains en même temps » (1, 2 ou 3 terrains) | JF, 12 déc. | `contract.js` : `refCap`, `refRoom`, `refCover` ; `referees.js` : `serveWave` |
| Une nouvelle règle stricte, par exemple « aucune équipe ne joue avant 9 h 30 le jour 2 » | (exemple) | `ledger.js` : une fonction dans `RULE_FAMILIES` (comme `rulesStartTimes`) et la réponse de `earliestOn` ; `calendar.js` : `startFloor` et `tooEarly` pour que les placeurs la respectent ; le banc d'essai la vérifie (`B.check` dans `tests/stress.js`) |
| La durée d'une demi-finale ou d'une autre ronde | Chris (2 de 3 = 1 h, 1 set à 25 = 25 min, durée propre à chaque ronde) | `brackets-model.js` : `roundMin` (la durée tapée `d.rdur.sf`, sinon celle du tournoi, sinon le format) et `rFmt` (le format de la ronde) |
| Ce que coûte « Limiter les changements de filet » contre la fin de la journée | Rayan, 13 et 15 déc. | `objective.js` : `NET_FEW` et `netMinutes` ; pour le placement des poules, `place-pools.js` : `POOL_COURT_COST.netFew` |
| Pourquoi « Refaire les éliminatoires » ne refuse jamais | Décision de Claude, 15 déc. | `edits.js` : `rebuildPlayoffs` ne passe pas par le filet de sécurité `keepRules` (dette connue) ; il renomme lui-même un arbitre de poule qui ne peut plus arbitrer |
| Pourquoi un outil a refusé (« rien n'a été changé ») | Rayan, 13 déc. | `edits.js` : `keepRules` (le filet de sécurité) ; le texte montré est `refusedNote` dans `js/actions.js`. « Refaire les éliminatoires » (`rebuildPlayoffs`) ne passe pas par ce filet |
| Chaque catégorie sur son bloc de terrains, la plus petite partageant le bloc d'une autre ; l'horaire propre est recommandé, le plus rapide reste une option s'il respecte les réglages de l'organisateur | Rayan, 19 déc. (grilles de Chris) | `objective.js` : `STRAY`, `STRAY_MAX_MIN`, `strayMatches` ; `place-pools.js` : `pairSplits` ; `build.js` : `blockFirst`, `otherOptions` ; test : `tests/unit/chris.test.js` (ressemblance Chris) |
| Utiliser tous les terrains dès le premier tour et en éliminatoires | Chris, 13 déc. | `place-pools.js` : `POOL_COURT_COST.idle` ; `objective.js` : le terme `idle` de `MINOR` ; `place-playoffs.js` : `courtWaits`, `moreCourts` |
| Les éliminatoires d'une catégorie dès que ses poules sont finies, une vague qui commence ensemble | Chris | `place-playoffs.js` : `placePlayoffs` (les catégories servies dans l'ordre où leurs poules finissent), `startTogether` |
| La finale de consolation alignée sur la grande finale | Chris | `brackets-model.js` : `playRounds` ; `place-playoffs.js` : `roundOver` |
| Les ordres des poules de 3 et 4 (1-4 d'abord, 2-3 en dernier), le gros match à la fin | Chris | `pools-model.js` : `autoPairs`, `SEQ_DEF`, `SEQ_4G`, `poolPairs` |
| Recalculer un ordre par défaut seulement quand ça enlève un tour (même dernier tour) | Rayan, 13 déc. | `pools-model.js` : `SEQ_4G` |
| Un ordre tapé à la main reste tel quel | Rayan | `pools-model.js` : `poolSpec` ; `place-pools.js` : `packPools`, `packTape` |
| Jamais une poule de plus de 9 équipes | Chris, 8 déc. | `pools-model.js` : `PLAN_POOLS.most` |
| Chaque équipe reçoit les matchs promis | Rayan | `contract.js` : `minOf` ; `pools-model.js` : `autoPlan`, `coverAll` |
| L'heure de début d'une catégorie ou d'une poule, « Plus tard » pour une équipe | Chris | `contract.js` : `startAtOf` ; `calendar.js` : `startSlot`, `startFloor`, `tooEarly` ; `ledger.js` : `rulesStartTimes` |
| Les heures de chaque terrain, les pauses, la fermeture | Chris | `calendar.js` : `courtWin`, `pausesOn`, `courtFit`, `closesLast`, `dayCloses` ; `ledger.js` : `overHours` |
| Les petites catégories sur les terrains qui ouvrent tard | Chris | `place-pools.js` : `poolJobs` (la catégorie qui commence plus tard choisit en premier et prend les terrains qui ouvrent plus tard) |
| Les terrains préférés d'une catégorie | Chris | `contract.js` : `prefOf` ; `objective.js` : le terme `pref` ; `report.js` : `prefOut` (ce que l'app dit) |
| Le repos après 2 matchs de suite (un match entier ou une pause de l'organisateur, jamais une attente de 5, 10 ou 15 minutes) | Rayan, 23 et 26 déc. | `ledger.js` : `restedAt`, `backToBack`, `IN_ROW_GAP` (la règle stricte : `rulesInRow`) |
| Un ordre de Chris ne change que pour un vrai gain (la journée, une finale, un arbitre) et garde sa dernière ronde ; sa dernière ronde ne bouge que pour une règle stricte ou pour finir moins tard après la fermeture ; un ordre saisi, jamais | Rayan, 13 déc. | `build.js` : `keepOrders`, `ORDER_WORTH` ; `place-pools.js` : `tighten`, `lastRoundOf` |
| « Autoriser 3 matchs de suite » (la case des Règles de l'horaire ; même cochée, un 3e match de suite est un dernier recours) | Rayan, 26 déc. | `contract.js` : `maxPlay`, `IDEAL_IN_ROW`, `idealInRow`, `thirdsAllowed`, `inRowAim` ; `objective.js` : le terme `thirds` ; `build.js` : `lastResort` ; `report.js` : `thirdRuns` (ce que l'app dit) ; la case : `row3Tog` dans `js/organizer.js` |
| « Jamais 3 pauses de suite » (arbitrer compte comme une pause) | Chris | `objective.js` : `breakRuns` ; `contract.js` : `maxBreak` ; `report.js` : `fairness` |
| « Équipes avec 2 pauses de suite arbitrent d'abord » | Rayan | `contract.js` : `refRest` ; `referees.js` : le point `rest` de `REF_RANK` |
| Équipe absente, poule de 5 en 3 sets, refaire une catégorie, Ajuster, voir le résultat avant d'accepter | Chris | `edits.js` : `absentTeam`, `absent3Plan`, `relayPlan`/`relayApply`, `adjustPlan`/`adjustApply` ; l'essai sans trace : `simulate` dans `build.js` |
| La carte Capacité annonce exactement ce que l'horaire donnera | Rayan | `build.js` : `simulate` (utilisé par `capProbe` de `js/organizer.js`) |
| « Jamais changer les filets » | Rayan, 15 déc. | `calendar.js` : `netAllow`, `keepNets` ; `ledger.js` : `netOut` |

## L'ordre de priorités de Rayan

Quand toutes les règles ne peuvent pas être respectées en même temps, le juge (`objective.js`) garde, dans cet ordre :

1. Les règles strictes (jamais 2 matchs sur un terrain, jamais une équipe à 2 endroits, heures, ordres, filets « Jamais »...).
2. Finir dans les heures : le moins de minutes après la fermeture.
3. Le moins de 3es matchs de suite, quand l'organisateur a coché « Autoriser 3 matchs de suite » (Rayan, 26 déc. : « ça ne
   devrait JAMAIS ARRIVER »). Un 3e match de suite n'est donc gardé que s'il enlève des minutes après la fermeture, jamais
   pour avoir seulement moins de matchs après la fermeture (ce nombre ne départage que des horaires égaux jusqu'ici) ; il est
   joué dès qu'un terrain est libre après le 2e, sans pause ajoutée (avec des matchs de durées différentes ou des terrains aux
   heures différentes, ce peut être quelques minutes après la fin du 2e). Case décochée, c'est une règle stricte (point 1).
4. Finir la journée le plus tôt possible (un changement de filet compte comme du temps quand « Limiter » est choisi, et un match
   de poule joué hors du bloc de terrains de sa catégorie aussi : 1/8 de créneau, 30 min au plus en tout, Rayan, 19 déc.).
5. Les finales de chaque catégorie le plus tôt possible.
6. Les terrains demandés par une catégorie.
7. Un arbitre pour chaque match.
8. Chaque catégorie, puis chaque équipe, sur les mêmes terrains.
9. Les filets, puis les pauses équitables, puis de petits départages.

## Comment vérifier un changement

- `tools/check.sh` (environ 2 minutes) : tout le code se lit, la structure est respectée, les tests unitaires passent, le test de
  non-régression et une partie du banc d'essai donnent exactement les mêmes horaires. Il doit finir par « check: all good ».
- `tools/check.sh --full` : la même chose avec tout le banc d'essai (environ 5 minutes de plus), avant de fusionner.
- Les tests unitaires : `node --test tests/unit/`, un fichier de tests par fichier de `js/sched/`, en moins de 15 secondes.
- Le banc d'essai : `TZ=America/Toronto node tests/stress.js` fabrique 417 tournois (les vrais tournois de Chris, des cas trouvés en
  testant, des organisateurs débutants qui ne touchent à aucun réglage, et 300 tournois au hasard) et vérifie chaque règle stricte
  après la génération et après chaque outil. Sa référence est `tests/bench-baseline.json` : un changement d'organisation ne doit
  changer aucun horaire ; un changement voulu met la référence à jour dans le même envoi, en disant quels tournois ont changé et
  pourquoi.

## Ce qui reste à faire

Dans l'horaire :

- Les textes disent « 3 pauses de suite » même si le réglage du nombre de pauses a une autre valeur (aucun écran ne le change).
- Avec « Autoriser 3 matchs de suite » coché, les outils qui replacent un match après la génération (refaire une catégorie,
  Ajuster, équipe absente, rondes suisses) placent d'abord avec 2 matchs de suite au plus, et avec 3 seulement si la journée
  finirait autrement après la fermeture ; l'équipe qui remplace une équipe absente ne joue jamais un 3e match de suite. Quand
  ils passent à 3, ils placent chaque match le plus tôt possible : ils ne cherchent pas le moins de 3es matchs de suite, comme
  le fait le juge à la génération. « Ajuster » garde à son heure un match qui respecte la règle stricte (le moins de
  changements une fois commencé). La page Horaire dit quand une équipe joue 3 matchs de suite.
- Les placeurs de poules comptent les arbitres en équipes, alors qu'une équipe ne couvre que des terrains côte à côte : quelques
  matchs de poule restent sans arbitre dans de gros tournois (moins depuis la 18.107 : une équipe qui arbitre au même moment
  peut prendre le match si l'autre match trouve quelqu'un d'autre).
- Pendant qu'un tableau se joue, aucune équipe de sa catégorie n'arbitre, et les placeurs de poules ne le voient pas.
- Les placeurs gardent leurs propres poids (nommés, mais souvent sans raison connue) ; le juge ne fait que choisir entre leurs
  propositions.
- La mémoire d'une génération (`BUILD`) est une variable globale plutôt qu'un argument.
- Les placeurs comptent qui est occupé à leur façon au lieu d'utiliser le registre commun (`busyBook`).
- « Refaire les éliminatoires » et les rondes suisses ne passent pas par le filet de sécurité.
- « Ajuster » est refusé dans un tournoi du banc d'essai (filets « Jamais », pas de place sur son filet), et l'organisateur est
  averti.
- Après une génération, l'app montre la fin après la fermeture, les pauses, les terrains et les filets, et les outils disent quelle
  règle ils briseraient ; aucune page ne liste toutes les règles strictes vérifiées.
- Quatre fonctions longues (de 60 à 79 lignes, la limite est 80) font encore plus d'une chose.
- Une ligne de la répartition automatique des terrains lit les terrains préférés sans passer par leur lecteur.
- Les deux placeurs de poules gardent un ordre fixe de deux façons différentes.
- « Ne jamais changer les filets » répartit les terrains selon le nombre de matchs seulement, sans regarder les terrains demandés ni
  ceux qui ferment tôt. Essayé puis retiré en 18.157 : il faut d'abord garder la répartition avec l'horaire, sinon un réglage changé
  après coup la déplace sous les matchs.
- Les imports explicites entre fichiers sont reportés (Rayan, 15 déc.).

Dans le reste de l'app (la semaine suivante, décidé par Rayan) : les pages lisent encore quelques réglages elles-mêmes, les essais
de la carte Capacité et de l'aperçu vivent dans les pages, le grand `onClick` est un seul aiguillage, l'équipe absente est offerte à
deux endroits, les styles sont dans `index.html`, et les pages n'ont pas de tests unitaires.
