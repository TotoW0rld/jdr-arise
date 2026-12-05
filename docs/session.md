# Journal des sessions

À lire en début de session pour savoir où on en est. À compléter en fin de session (le plus récent en haut, 5 entrées max : supprimer les plus anciennes, git garde l'historique).

Format : date — ce qui a été fait — ce qui reste / prochaine étape.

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
