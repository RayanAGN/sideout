# Prompt : finir le nettoyage de l'algorithme d'horaire de Sideout

> À envoyer à Claude Code tel quel. Rayan peut modifier la section 3 (décisions) avant de l'envoyer.

## 1. But

Finir le nettoyage de l'algorithme d'horaire (`js/schedule.js` et ce qui l'appelle) pour qu'il respecte **toutes** les demandes
de Rayan, Chris et JF, pour **tous** les tournois qu'un organisateur peut configurer, **et** réorganiser ce code pour le long terme (section 5).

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
6. **Code organisé pour le long terme** (section 5) : un fichier par responsabilité, un seul mécanisme par tâche, test de
   structure vert, et Claude peut expliquer l'organisation à Rayan en mots simples.
7. Tests de non-régression verts, vérification GitHub verte, revue indépendante sans point ouvert.

Si un cas ne peut pas être parfait (contraintes impossibles), choisis la meilleure solution selon l'ordre de priorités de la section 3 et
**dis-le à l'organisateur dans l'app**. Ne dis jamais « c'est fini » si un de ces 7 points n'est pas prouvé : dis ce qui reste.

## 2. Point de départ (ne refais pas ce qui est fait)

- Site de test : 18.92 (`main`). Site live : 18.91. Ne touche jamais à `live` sans que Rayan le dise pour ce push précis.
- Branche `sched-clean` sur GitHub : étapes A, 1, 2, 3 **terminées et vérifiées** (code mort retiré, outils en double
  regroupés, un vérificateur de règles `schedViolations`, un vecteur d'objectif `objective`/`objCmp`, banc d'essai
  `tests/stress.js`). L'ancienne étape 4, non vérifiée, a été annulée (commits `39d949d` et `374fadd`, encore dans
  l'historique : à consulter, pas à reprendre tels quels ; le rapport du relecteur est dans `step4-report.md`).
- Notes dans `sched-clean-notes/` : `decisions.md`, `spec.md` (contrat complet, exigences R1 à R98 avec qui a demandé quoi),
  `map.md` (carte du code actuel), `audit-findings.txt` (bogues F1 à F27 avec comment les reproduire).
- Lis d'abord `CLAUDE.md` du dépôt, puis ces notes. Ne relance ni audit ni cartographie : ils sont faits.

## 3. Demandes à respecter

### Rayan (propriétaire) : décisions du 13 décembre, elles l'emportent sur tout ce qui est plus ancien
- **Le but du produit (Rayan, 15 déc.)** : l'app la plus simple à utiliser. Quelqu'un qui n'a jamais organisé de tournoi entre
  seulement ce qu'il a (équipes, terrains, heures) et l'algorithme **fait les choix pour lui** : poules, format, terrains,
  arbitres. Donc les réglages par défaut doivent donner un bon horaire sans rien toucher, aucun réglage n'est nécessaire pour
  éviter un mauvais horaire, et quand c'est impossible l'app le dit en mots simples avec ce qu'elle a choisi. Le banc d'essai
  mesure ce cas : des tournois où seuls les équipes, les terrains et les heures sont donnés.
- **Priorités** : règles strictes, puis finir le plus tôt possible et dans les heures, puis les finales de chaque catégorie le
  plus tôt possible, puis un arbitre pour chaque match, puis moins de changements de terrain, puis pauses équitables.
- **Pas d'option « Garder les équipes sur leurs terrains »** (Rayan, 15 déc. : elle était prévue le 13, il l'a retirée ;
  Chris ne l'a jamais demandée). L'ordre de priorités ci-dessus est le seul, pour tout le monde. Règle générale : on n'ajoute
  pas une fonctionnalité ou un réglage qui apporte peu de valeur ; l'algorithme fait le bon choix sans qu'on lui demande.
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

## 5. Organisation du code : pas de code spaghetti, pensé pour le long terme

Rayan (14 déc.) : « Je veux PAS DE SPAGHETTI CODE. Je veux que tu puisses m'expliquer comment tu as organisé ton code. Les
prochaines passes doivent être le plus facile possible, même pour un programmeur senior. »

Aujourd'hui tout l'algorithme est dans un seul fichier de 1 400 lignes très denses. La cible : **un dossier `js/sched/`, un
fichier par responsabilité, en couches**. Un fichier n'appelle que les couches au-dessus de lui dans ce tableau, jamais
l'inverse.

| # | Fichier | Sa seule responsabilité | La question à laquelle il répond |
|---|---|---|---|
| 1 | `pools-model.js` | Les poules : plan, formation, qui joue contre qui, dans quel ordre, combien de temps | « Quels matchs de poule existent ? » |
| 2 | `brackets-model.js` | Les tableaux d'éliminatoires : forme, têtes de série, format et durée de chaque ronde | « Quels matchs d'éliminatoires existent ? » |
| 3 | `calendar.js` | Le temps et les terrains : jours, heures de chaque terrain, pauses, heures de début | « Quand et où peut-on jouer ? » |
| 4 | `ledger.js` | Le registre d'occupation (terrains, équipes, arbitres) et **le** vérificateur des règles strictes | « Ce match peut-il aller ici ? L'horaire est-il valide ? » |
| 5 | `referees.js` | **Le seul** attributeur d'arbitres (poules, éliminatoires, « compléter les arbitres ») | « Qui arbitre ce match ? » |
| 6 | `place-pools.js` | **Le seul** placement des matchs de poule | « Où et quand va chaque match de poule ? » |
| 7 | `place-playoffs.js` | Le placement des éliminatoires | « Où et quand va chaque match d'éliminatoires ? » |
| 8 | `objective.js` | **Le seul** classement : l'ordre de priorités de la section 3 (un seul ordre, sans option) | « Lequel de deux horaires est le meilleur ? » |
| 9 | `build.js` | Le chef d'orchestre : génère des candidats, garde le meilleur, essais sans laisser de trace (Capacité, aperçu) | « Comment on fabrique l'horaire ? » |
| 10 | `edits.js` | Les outils après la génération : Ajuster, équipe absente, refaire une catégorie, refaire les éliminatoires, suisse | « Comment on modifie un horaire existant ? » |
| 11 | `report.js` | Les mesures et avertissements montrés à l'organisateur | « Que dit-on à l'organisateur sur cet horaire ? » |

Si, en codant, une autre découpe se révèle meilleure, change le tableau et dis pourquoi : le but est la clarté, pas ce tableau.

**Règles d'organisation (un relecteur les vérifie à chaque passe) :**
1. **Un mécanisme par tâche**, dans un seul fichier. Une tâche qui existe en double est un bogue.
2. **Chaque fichier commence par un en-tête** : à quoi il sert, ce qu'il offre aux autres fichiers, ce qu'il utilise, ce qu'il
   ne fait pas.
3. **Code lisible** dans `js/sched/` : une instruction par ligne, lignes de 140 caractères au plus, fonctions courtes qui font
   une seule chose et dont le nom dit laquelle, pas de fonction géante avec dix fonctions cachées dedans.
4. **Aucun chiffre magique** : chaque poids, seuil ou limite est une constante nommée, avec en commentaire qui l'a demandé et
   pourquoi.
5. **Chaque réglage de l'organisateur est lu à un seul endroit** (une fonction qui porte son nom), jamais interprété
   différemment à deux endroits.
6. **Pas d'état caché** : ce qu'une génération a besoin de retenir voyage dans un objet de contexte passé aux fonctions, pas
   dans des variables globales qui survivent d'une génération à l'autre.
7. **Les règles strictes sont vérifiées par le registre**, pas recopiées dans chaque outil.
8. **Les données ont un contrat écrit** : les champs d'un match, d'une catégorie et d'un tournoi que l'algorithme lit et écrit.
9. **Un test de structure automatique** (`tests/structure.py`, lancé par GitHub avec la non-régression) échoue si : un fichier
   appelle une couche plus basse, une ligne dépasse la limite, une fonction du dossier n'est appelée nulle part, un fichier n'a
   pas son en-tête.
10. **Une seule commande** lance toutes les vérifications (structure, tests unitaires, non-régression, banc d'essai), pour que la prochaine
    personne n'ait pas à deviner.
11. **Des tests unitaires par fichier** (`tests/unit/`, rapides, sans navigateur quand c'est possible) : chaque brique pure a
    ses petits tests. Exemples : l'ordre d'une poule de 6 tient en 6 tours ; la forme d'un tableau à 12 équipes ; « ce
    terrain est-il ouvert à 15 h 30 » ; « cette équipe peut-elle arbitrer ici » ; le classement de deux horaires. Chaque bogue
    corrigé reçoit le test unitaire qui l'aurait attrapé. Quand un test casse, il dit quelle brique est en cause.
12. **Des imports explicites** (passe 5) : chaque fichier de `js/sched/` déclare ce qu'il utilise (`import`) et ce qu'il offre
    (`export`), en modules ES natifs du navigateur, sans étape de compilation. Le reste de l'app continue d'appeler les mêmes
    noms. Le test de structure vérifie alors les imports au lieu de deviner.

**Documentation à livrer (elle fait partie du travail, pas un extra) :**
- Dans `CLAUDE.md` : la carte du dossier `js/sched/` (ce tableau, tenu à jour), le trajet d'une génération du début à la fin
  en 10 lignes, et des **recettes** : « ajouter un réglage », « ajouter une règle stricte », « changer l'ordre des
  priorités », « ajouter un outil après la génération », « reproduire un horaire qu'un organisateur trouve mauvais ».
- Pour Rayan : une page en français simple, « Comment le code de l'horaire est organisé », avec un schéma des couches, ce
  que fait chaque fichier en une phrase, et où regarder pour chaque demande de Chris et de JF.

## 6. Ordre de travail : l'organisation d'abord, puis les corrections

| Passe | Contenu | Bogues de l'audit | Cible mesurée |
|---|---|---|---|
| 0. Organisation | Découper `js/schedule.js` en `js/sched/*.js` selon la section 5, code lisible, en-têtes, contrat des données, test de structure, commande unique, carte dans `CLAUDE.md`. **Aucun changement d'horaire.** | aucun | Non-régression identique. Banc d'essai identique sur les 382 tournois. Test de structure vert. |
| 1. Objectif et arbitres | L'horaire est choisi par l'ordre de priorités. Un seul attributeur d'arbitres, poules et éliminatoires, qui applique le réglage de JF. Un match n'attend jamais un arbitre. Autre filet = départage. | F1, F4, F5, F13, F14, F15, F19, F24, F26 | Attentes avec terrain libre en éliminatoires : 0. Matchs sans arbitre évitables : 0. Tâches d'arbitrage égales. |
| 2. Éliminatoires | Consolation comptée à partir de la finale. Une ronde est jugée par ses matchs principaux. Arbitre qui arbitre trop tôt ou pendant qu'il joue : corrigé. « Refaire les éliminatoires » donne le même résultat que la génération complète. | F9, F10 | Finales alignées. Règles REF_EARLY, REF_PLAYS, TEAM_MAYBE à 0. |
| 3. Heures et durées | Calendrier et registre utilisés par **tous** les outils. Matchs plus longs ou plus courts que le créneau placés à leur vraie durée (plus de grille fixe + retouches). Jour suivant au lieu du soir. Carte Capacité avec la durée et l'heure de départ de la catégorie. | F3, F6, F8, F16, F17, F21, F22, F25 | Toutes les règles strictes à 0, à la création et après chaque outil. Capacité = horaire réel. |
| 4. Poules | Ordre optimisé (poule de 6 en 6 tours). Plafond d'arbitres par catégorie (plus de terrains ne fait plus finir plus tard). Petite catégorie qui joue plusieurs matchs à la fois. « Max 1 match de suite » sans tours perdus. Un seul algorithme de placement. | F7, F11, F12, F18, F20, F23 | Écart à la borne minimale : médiane 0. Tournoi par défaut 9 h à 18 h avec 12 équipes : finit à 18 h. |
| 5. Imports explicites (**reportée**, Rayan, 15 déc. : après la passe 6, quand les horaires sont corrigés) | `js/sched/` passe en modules ES (`import` / `export`), sans compilation. Le hors-ligne (service worker), les tests et les autres fichiers de l'app continuent de marcher. **Aucun changement d'horaire.** | aucun | Empreintes identiques sur les 382 tournois. App testée hors ligne et sur téléphone. |
| 6. Relecture finale | Relecture de structure de tout `js/sched/` par un relecteur qui ne l'a jamais vu : il doit trouver en moins d'une minute où changer 5 choses qu'on lui nomme. Page d'explication pour Rayan. Retrait de `sched-clean-notes/`. | tous | Les 7 points de la section 1 prouvés. |

Chaque correction va dans le fichier dont c'est la responsabilité. Si une correction ne trouve pas sa place, c'est
l'organisation qu'on corrige, pas une exception qu'on ajoute.

## 7. Méthode

- **Un seul auteur par passe**, pour un style uniforme. Il met à jour la carte de `CLAUDE.md` dans le même commit que le code.
- **Deux relecteurs indépendants à la fin de CHAQUE passe**, qui n'ont pas écrit le code, sur un autre modèle :
  1. **Exactitude** : cherche les bogues (cas limites, règle stricte contournée, état qui fuit entre deux générations,
     appelant cassé, demande de la section 3 non respectée). Il lance des tournois précis du banc pour prouver un bogue.
  2. **Structure** : vérifie les règles de la section 5, lit les fonctions touchées en entier, et vérifie que la carte de
     `CLAUDE.md` dit vrai.
  Chaque point trouvé est corrigé ou réfuté avec une preuve, puis relu. On ne passe pas à la passe suivante avec un point
  élevé ou moyen ouvert.
- **Tests unitaires à partir de la passe 1** : l'auteur écrit d'abord le test qui montre le bogue, puis la correction. À la
  passe 1, il ajoute aussi les tests des briques pures déjà en place (poules, tableaux, calendrier).
- **Vérifications à chaque passe** : aucune règle stricte du banc d'essai n'augmente ; chaque tournoi « pire » est expliqué
  par l'ordre de priorités ou corrigé ; non-régression (mise à jour seulement quand le changement est voulu, et dit dans le
  commit) ; tests unitaires et test de structure verts ; temps de génération pas plus long.
- **Économies acceptées par Rayan le 15 décembre** (sa limite d'usage hebdomadaire est le souci principal), sans toucher à
  ce qui protège les horaires : (1) la passe 0 s'arrête après sa 3ᵉ révision, le reste est vérifié à la main ; (2) la passe 5
  (modules ES) est reportée après les corrections : elle ne change aucun horaire et le test de structure vérifie déjà les
  couches ; (3) les relecteurs ne relancent pas le banc d'essai complet, ils lisent celui de l'auteur et lancent seulement les
  tournois qu'ils veulent vérifier. **Jamais coupé** : deux relecteurs indépendants sur les passes 1 à 4, le banc d'essai
  complet à la fin de chaque passe, le test écrit avant chaque correction de bogue.
- **Qualité avant économie** : rien d'autre n'est sauté. On évite seulement le travail en double (pas de flotte d'auteurs, tournois
  nommés pendant le développement, banc complet à la fin de la passe).
- **Publication sur le site de test** : 18.93 après la passe 0 (rien ne change pour l'organisateur, mais on prouve que le
  nouveau découpage marche en vrai), puis une version après chaque passe réussie. Commit et push de la branche à chaque
  étape, pour ne rien perdre.
- Textes en français et en espagnol, commentaires qui disent pourquoi et qui l'a demandé, données fictives seulement.

## 8. Ce que tu me réponds à la fin de chaque passe (en français, mots simples)

1. La version sur le site de test.
2. Un tableau avant / après : tournois avec une infraction, minutes après la fermeture, écart à la borne minimale, matchs sans
   arbitre, attentes avec terrain libre, changements de terrain.
3. Ce qui change pour Chris et pour JF, en une ou deux phrases chacun, avec ses propres tournois en exemple.
4. Ce qui reste imparfait, sans l'adoucir.
5. **Comment le code est organisé maintenant** : quels fichiers ont changé et pourquoi, en 3 à 5 lignes.
6. Une question seulement si c'est un choix de produit. Regroupe les questions.

Données fictives seulement. Jamais de prix. Jamais de mot de passe ni de clé dans le chat ou les fichiers.
