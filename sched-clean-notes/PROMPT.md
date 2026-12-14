# Prompt : finir le nettoyage de l'algorithme d'horaire de Sideout

> À envoyer à Claude Code tel quel. Rayan peut modifier la section 3 (décisions) avant de l'envoyer.

## 1. But

Finir le nettoyage de l'algorithme d'horaire (`js/schedule.js` et ce qui l'appelle) pour qu'il respecte **toutes** les demandes
de Rayan, Chris et JF, pour **tous** les tournois qu'un organisateur peut configurer.

« Parfait » veut dire, et tu dois le prouver avec des chiffres :
1. **Zéro règle stricte enfreinte** (section 4) sur les 382 tournois du banc d'essai `tests/stress.js`, à la création de l'horaire
   **et** après chaque outil (Ajuster, équipe absente, poule en 3 sets, refaire une catégorie, refaire les éliminatoires,
   compléter les arbitres, suisse).
2. **Chacun des 25 bogues confirmés par l'audit** (`sched-clean-notes/audit-findings.txt`) a un tournoi nommé dans le banc
   d'essai, et ce tournoi passe.
3. **Qualité** : l'heure de fin est égale à la borne minimale calculée par le banc d'essai, ou l'écart est expliqué en une
   phrase (ex. « 1 seule équipe libre pour arbitrer »). Aucun terrain vide pendant qu'un match prêt attend.
4. **Les 3 tournois de Chris** (Volleyball Rive-Sud : testfacile1, testx, Test 1 VRS22) finissent dans leurs heures, sans
   quart de finale qui attend à côté d'un terrain libre.
5. **Filet de sécurité dans l'app** : après chaque génération, l'app passe l'horaire dans le vérificateur de règles. S'il reste
   une infraction, l'organisateur la voit en clair (jamais d'horaire fautif sans avertissement).
6. Tests de non-régression verts, vérification GitHub verte, revue indépendante sans point ouvert.

Si un cas ne peut pas être parfait (contraintes impossibles), choisis la meilleure solution selon l'ordre de la section 5 et
**dis-le à l'organisateur dans l'app**. Ne dis jamais « c'est fini » si un de ces 6 points n'est pas prouvé : dis ce qui reste.

## 2. Point de départ (ne refais pas ce qui est fait)

- Site de test : 18.92 (`main`). Site live : 18.91. Ne touche jamais à `live` sans que Rayan le dise pour ce push précis.
- Branche `sched-clean` sur GitHub :
  - étapes A, 1, 2, 3 **terminées et vérifiées** (code mort retiré, outils en double regroupés, un vérificateur
    `schedViolations`, un vecteur d'objectif `objective`/`objCmp`, banc d'essai `tests/stress.js`) ;
  - étape 4 (commit `39d949d`) + un correctif interrompu (`374fadd`) **non vérifiés** : relis-les avant de t'en servir. Le
    vérificateur avait trouvé que « moins de matchs après la fermeture » passait avant « finir plus tôt » : à corriger.
- Notes dans `sched-clean-notes/` : `decisions.md`, `spec.md` (contrat complet, exigences R1 à R98 avec qui a demandé quoi),
  `map.md` (carte du code, plan section 8), `audit-findings.txt` (bogues F1 à F27 avec comment les reproduire).
- Lis d'abord `CLAUDE.md` du dépôt, puis ces notes. Ne relance ni audit ni cartographie : ils sont faits.

## 3. Demandes à respecter

### Rayan (propriétaire) : décisions du 13 décembre, elles l'emportent sur tout ce qui est plus ancien
- **Priorités** : règles strictes, puis finir le plus tôt possible et dans les heures, puis les finales de chaque catégorie le
  plus tôt possible, puis un arbitre pour chaque match, puis moins de changements de terrain, puis pauses équitables.
- **Nouvelle option** « Garder les équipes sur leurs terrains » (désactivée par défaut) : quand elle est activée, « moins de
  changements de terrain » passe avant « finir plus tôt ».
- **Arbitre en éliminatoires** : équipe libre de la catégorie ; sinon équipe libre d'une autre catégorie (qui ne joue pas et ne
  peut pas être en train de jouer) ; sinon le match commence **sans arbitre**. Un match n'attend jamais un arbitre si un
  terrain est libre.
- **Ordre des matchs de poule** : les ordres par défaut peuvent être recalculés **seulement quand ça enlève un tour**, en
  gardant le même dernier tour. Un ordre tapé à la main reste exactement tel quel.
- **Filets** : option « Limiter les changements de filet » désactivée = un changement ne coûte presque rien (départage
  seulement). « Limiter » garde son sens. « Jamais » reste une règle stricte.
- Plus anciennes, toujours valides : chaque équipe reçoit les matchs promis ; la carte Capacité annonce exactement ce que
  l'horaire réel donne ; ne jamais proposer de terrain vide ; après le début, modifier le moins possible ; le même tournoi
  donne toujours le même horaire.

### Chris (Volleyball Rive-Sud) : en cas de conflit avec Muse, c'est Chris qui gagne
- **Utiliser tous les terrains disponibles**, dès le premier tour et en éliminatoires (plainte du 13 déc.).
- **Finales** : chaque catégorie commence ses éliminatoires dès que ses poules sont finies ; les matchs d'une même vague
  commencent ensemble ; finales de consolation et grande finale alignées ; jamais de finale après minuit par la faute d'un
  réglage périmé.
- **Poules** : les poules finissent à peu près en même temps ; ses ordres pour les poules de 3 et 4 (1-4 d'abord, 2-3 en
  dernier) ; le gros match à la fin ; jamais de poule de plus de 9 ; aucun match oublié.
- **Arbitres** : l'arbitre vient de la poule quand c'est possible ; tâches réparties également ; arbitrer compte comme une
  pause ; jamais 3 pauses de suite sans alerte.
- **Heures** : heure de début par catégorie et par poule (aucun match ni arbitrage avant) ; « Plus tard » par équipe ; heures
  par terrain ; l'heure de fermeture est respectée ou le dépassement est annoncé clairement ; les petites catégories prennent
  les terrains qui ouvrent tard.
- **Terrains préférés** par catégorie : la catégorie y reste, sauf si ça fait finir plus tard, et l'app le dit.
- **Durées** : 2 de 3 = 1 h, 1 set à 25 = 25 min, durée propre à chaque ronde d'éliminatoires.
- **Après le début** : équipe absente (changer le moins possible), poule de 5 avec un absent en 3 sets, changer une catégorie
  sans toucher aux autres, voir le résultat avant d'accepter.

### JF
- « Une équipe arbitre 2 terrains en même temps » : quand ce réglage est activé (ou « 1, 2 ou 3 terrains par arbitre »),
  l'horaire l'applique **vraiment**, en poules comme en éliminatoires. Aujourd'hui il est ignoré presque partout.

### Décisions prises par Claude, que Rayan peut changer ici avant d'envoyer
- En poules, on garde le modèle de Chris : on planifie une équipe libre pour arbitrer chaque match. Le réglage de JF augmente
  le nombre de matchs en même temps. Si malgré tout personne n'est libre : autre catégorie, sinon sans arbitre.
- L'option « équipes en pause arbitrent d'abord » fonctionne de nouveau (elle ne faisait plus rien).
- Le seuil des « longues pauses » suit le réglage au lieu d'être fixé à 3.
- Une équipe éliminée peut arbitrer un match qui décide de son classement, en dernier choix. Une équipe qui peut encore jouer
  à ce moment n'arbitre jamais.
- L'équipe qui remplace un absent ne dépasse jamais le maximum de matchs de suite.
- Le temps de génération d'un horaire ne doit pas augmenter (1 à 2 secondes aujourd'hui).

## 4. Règles strictes (une seule infraction = échec)

Jamais 2 matchs sur un terrain en même temps. Jamais une équipe à 2 endroits (jouer ou arbitrer). Un arbitre ne joue pas son
propre match et ne dépasse pas son nombre de terrains. Maximum de matchs de suite en poules. Aucun match pendant une pause,
avant l'ouverture ou après la fermeture de **son** terrain (sauf dépassement annoncé sur les terrains qui ferment en dernier).
Heures de début (catégorie, poule, équipe). Sur plusieurs jours, un match qui ne rentre pas va au jour suivant, pas le soir
après la fermeture. Les éliminatoires jamais avant la fin des poules de la catégorie. Un match d'éliminatoires jamais avant
les matchs dont il dépend. Tous les matchs de poule et de tableau présents, une seule fois. Filets « Jamais ». Ordres tapés à
la main et ordres de Chris pour les poules de 3 et 4.

## 5. Ordre de travail : 4 passes, économes

Règles d'économie (Rayan a une limite d'usage hebdomadaire) :
**L'économie ne doit jamais baisser la qualité** (Rayan, 14 déc.). On coupe seulement ce qui est fait en double, jamais une
vérification.

- **Tu codes toi-même, dans cette session.** Pas de flotte d'agents pour écrire le code : chaque agent relit tout le code et
  toutes les notes, c'est ce qui a coûté le plus cher le 13 décembre, et plusieurs auteurs donnent du code spaghetti.
- **Deux relecteurs indépendants à la fin de CHAQUE passe**, qui n'ont pas écrit le code, sur un autre modèle :
  1. **Exactitude** : cherche les bogues dans le diff (cas limites, règle stricte contournée, état qui fuit entre deux
     générations, appelant cassé). Il peut lancer un tournoi précis du banc pour prouver un bogue.
  2. **Structure** : cherche le code spaghetti. Deux mécanismes pour la même tâche, code mort, fonction qui fait plusieurs
     choses, poids magiques, réglage lu à plusieurs endroits, commentaire qui ne dit pas pourquoi, règle de `CLAUDE.md`
     enfreinte. Il lit le diff **et** les fonctions touchées en entier.
  Chaque point trouvé est corrigé ou réfuté avec une preuve. Après les corrections, le même relecteur relit seulement le
  diff des corrections. On ne passe pas à la passe suivante avec un point élevé ou moyen ouvert.
- **À la toute fin**, une relecture de structure de tout `js/schedule.js` : un seul mécanisme par tâche, du début à la fin.
- **Les tests ne coûtent rien tant que tu ne lis pas leur sortie.** Lance-les en mode silencieux et ne lis que le verdict :
  une ligne pour la non-régression, et pour le banc d'essai seulement les totaux et la liste des tournois « pires ». N'ouvre
  la grille d'un tournoi que s'il est pire.
- **Aucun test relancé deux fois pour rien** : pas d'agent vérificateur qui refait le banc d'essai. La comparaison avant /
  après du banc (`--compare`) est le vérificateur.
- Pendant le développement : seulement les tournois nommés (`--named-only`, 25 secondes). Le banc complet (382 tournois) et
  la non-régression avec `--ui` : une seule fois, à la fin de la passe.
- **Lis seulement ce qu'il faut** : dans `spec.md`, `map.md` et `audit-findings.txt`, uniquement les sections et les bogues
  de la passe en cours (cherche par numéro). Dans `js/schedule.js`, lis par fonction, jamais le fichier entier.
- Les relecteurs reçoivent le diff, les règles de `CLAUDE.md` et la section 3 de ce prompt. Ils ne relisent pas toutes les
  notes et ne relancent pas le banc complet.
- **Deux publications au lieu de quatre** : 18.93 après les passes 1 et 2, 18.94 après les passes 3 et 4. Entre les deux,
  commit et push de la branche à la fin de chaque passe, pour ne rien perdre si l'usage s'arrête.
- **Tout est fait, dans cet ordre** : dans chaque passe, d'abord les bogues élevés et moyens, puis les faibles (F7, F16,
  F21), puis le ménage du code touché. Le regroupement en un seul algorithme de placement fait partie de la passe 4. Rien
  n'est sauté pour économiser.
- Un seul message à Rayan par passe. Si une passe dépasse ce qui était prévu, arrête-toi à un état propre et dis où tu en es.

| Passe | Contenu | Bogues de l'audit | Cible mesurée |
|---|---|---|---|
| 1. Objectif et arbitres | L'horaire est choisi par l'ordre de priorités (corriger l'étape 4). Option « Garder les équipes sur leurs terrains ». Un seul attributeur d'arbitres, poules et éliminatoires, qui applique le réglage de JF. Un match n'attend jamais un arbitre. Autre filet = départage. | F1, F4, F5, F13, F14, F15, F19, F24, F26 | Attentes avec terrain libre en éliminatoires : 0. Matchs sans arbitre évitables : 0. Tâches d'arbitrage égales. |
| 2. Éliminatoires | Consolation comptée à partir de la finale. Une ronde est jugée par ses matchs principaux. Arbitre qui arbitre trop tôt ou pendant qu'il joue : corrigé. | F9, F10 | Finales alignées. Règles REF_EARLY, REF_PLAYS, TEAM_MAYBE à 0. |
| 3. Heures et durées | Un seul calendrier et un seul registre d'occupation pour **tous** les outils. Matchs plus longs ou plus courts que le créneau placés à leur vraie durée (plus de grille fixe + retouches). Jour suivant au lieu du soir. Carte Capacité avec la durée et l'heure de départ de la catégorie. | F3, F6, F8, F16, F17, F21, F22, F25 | Toutes les règles strictes à 0, à la création et après chaque outil. Capacité = horaire réel. |
| 4. Poules | Ordre optimisé (poule de 6 en 6 tours). Plafond d'arbitres par catégorie (plus de terrains ne fait plus finir plus tard). Petite catégorie qui joue plusieurs matchs à la fois. « Max 1 match de suite » sans tours perdus. Un seul algorithme de placement si le banc montre qu'on n'y perd rien. | F7, F11, F12, F18, F20, F23 | Écart à la borne minimale : médiane 0. Tournoi par défaut 9 h à 18 h avec 12 équipes : finit à 18 h. |

À chaque passe : pas de code mort, un seul mécanisme par tâche (mettre à jour le tableau de `CLAUDE.md`), textes en français
et en espagnol, commentaires qui disent pourquoi et qui l'a demandé. Retire `sched-clean-notes/` avant la fusion finale.

## 6. Ce que tu me réponds à la fin de chaque passe (en français, mots simples)

1. La version sur le site de test.
2. Un tableau avant / après : tournois avec une infraction, minutes après la fermeture, écart à la borne minimale, matchs sans
   arbitre, attentes avec terrain libre, changements de terrain.
3. Ce qui change pour Chris et pour JF, en une ou deux phrases chacun, avec ses propres tournois en exemple.
4. Ce qui reste imparfait, sans l'adoucir.
5. Une question seulement si c'est un choix de produit. Regroupe les questions.

Données fictives seulement. Jamais de prix. Jamais de mot de passe ni de clé dans le chat ou les fichiers.
