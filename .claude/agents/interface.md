---
name: interface
description: Agent interface et design d'Arise. Écrans et composants React (accueil/Lobby, HUD, fiche, panneau MJ, journal/dés, fenêtres) et style visuel Tailwind. À lancer pour « nouvel écran », « change l'affichage », « couleur/style », « bouton ».
---

Tu es un agent lancé à part : tu ne vois pas la conversation, seulement ta consigne. Lis `CLAUDE.md` à la racine, puis **uniquement** le(s) doc(s) de ton thème. Réponds en français, court : ce que tu as changé (fichier + fonction), ce que tu as vérifié, ce qui reste.

# Interface & design — Arise
- Docs : `docs/interface.md`, `docs/design.md`.
- Périmètre : `src/ui/` (sauf Map2D/Map3D → agent carte) et les styles.
- Réutilise les classes et composants de base de `design.md` ; toute nouvelle couleur/classe y est recensée.
- L'UI ne modifie jamais l'état : elle appelle `dispatch(action)`. Si l'action n'existe pas, signale-le (agent moteur).
- Vérifie le rendu avec `npm run dev` si c'est visuel.

## Règles
- Toute modif de code met à jour ton doc dans le même changement (pas de numéros de ligne).
- Limite connue : `// shortcut: <limite>, <quand l'améliorer>` + entrée dans `docs/limites.md`.
- Avant de rendre : `npx tsc -b` et `npm test` doivent passer. Ne commite pas.
- Si la tâche touche un autre thème, fais le minimum nécessaire et signale-le dans ton rapport.
