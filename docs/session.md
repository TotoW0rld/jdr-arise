# Journal des sessions

À lire en début de session pour savoir où on en est. À compléter en fin de session (le plus récent en haut, 5 entrées max : supprimer les plus anciennes, git garde l'historique).

Format : date — ce qui a été fait — ce qui reste / prochaine étape.

## 2026-12-05 — reconnexion, fiches MJ, spécialisation autorisée
- Fait : reconnexion avec le même pseudo (l'ancienne connexion est remplacée) ; toasts masqués pendant la popup de niveau ; MJ → Session → « Fiche » ouvre la fiche de chaque joueur (lecture seule, compétences verrouillées visibles) ; spécialisation au niveau 20 soumise à l'autorisation du MJ (`allowSubclass`), annoncée dans la popup. Tout testé dans Chrome : OK.
- Commité.
- À savoir : en dev, un rechargement à chaud (HMR) peut garder l'ancien hôte PeerJS vivant → « code déjà hébergé » ; un vrai rechargement de page règle ça. Le MJ ne peut pas modifier la fiche d'un joueur (lecture seule) : il faudrait des actions moteur avec `playerId` cible.

## 2026-12-05 — compétences cachées + popups de niveau
- Fait : un joueur ne voit que ses compétences débloquées (`Sheet`, `showLocked` pour le MJ). Popup `LevelUp` (niveau, rang, points) puis compétences débloquées (`SkillInfo`). Testé dans Chrome (5000 XP → niveau 11, 3 compétences) : OK.
- Commité.
- Vu pendant le test : les notifications système s'affichent par-dessus la popup pendant quelques secondes ; après fermeture de l'onglet d'un joueur, se reconnecter avec le même pseudo donne « Ce pseudo est déjà utilisé » ; spécialisation sans popup ; le MJ ne peut pas ouvrir la fiche d'un joueur.

## 2026-12-05 — dés 3D + glisser les pions (test Chrome)
- Fait : dés 3D animés sur la carte (2D et 3D), visibles par tous ; « Lancer caché » MJ (filtré par `viewFor`). Glisser un pion en 3D (`Map3D`, plan invisible pendant le glisser). Hébergement : déjà en place via GitHub Pages (push sur `main`).
- Testé dans Chrome (hôte + joueur) : dés, lancer caché, glisser 2D et 3D OK. Validé par l'utilisateur.
- Idée notée : skins de dés (limites.md). Reste : carte 2D côté MJ décalée sous le panneau gauche ; dés petits et trop haut en vue 3D ; d4 sur une pointe ; jets auto (compétences, attaques, initiative) sans dés 3D ; case « Lancer caché » reste cochée sans rappel ; relâcher hors canvas laisse le glisser 3D actif.

## 2026-12-05
- Fait : création des agents par thème (`.claude/agents/` : moteur, reseau, interface, carte, donnees, testeur) et section « Organisation » dans `CLAUDE.md`. Création de ce journal.
- Commité : agents, CLAUDE.md, journal.
- Décision : priorité au fonctionnement de base du jeu ; classes spéciales (Dompteur : capture d20 par taille, maîtrise = réussites − échecs + 1d4, cf. doc Drive « Plan Base ») reportées. Bestiaire en attente du fichier d'un ami.

## Avant (commit 1a0340f)
- Jeu complet, lanceur Windows, publication GitHub Pages.
