# SYSTÈME — JDR en ligne (Arise)

Application web de JDR en ligne : l'hôte héberge la partie dans son navigateur, les joueurs rejoignent par code (WebRTC/PeerJS).
Stack : Vite + React 19 + TypeScript + Tailwind v4, three / React Three Fiber, PeerJS, Vitest. Langue du projet : **français**.

## Règle d'or : lire le bon doc, pas tout le code

Avant de chercher dans le code, ouvre **uniquement** le doc du thème concerné. Chaque doc dit quels fichiers lire.

| Je travaille sur… | Lire |
|---|---|
| **Début de session : où on en est** | `docs/session.md` (toujours en premier) |
| Vue d'ensemble, où est quel fichier | `docs/architecture.md` |
| Règles du jeu : stats, PV/MP, XP, niveaux, rangs, dés, compétences | `docs/regles.md` |
| Moteur hôte : actions, permissions, combat, inventaire | `docs/moteur.md` |
| Réseau, code de partie, connexion, sauvegarde | `docs/reseau.md` |
| Style visuel, couleurs, classes CSS, composants de base | `docs/design.md` |
| Écrans et composants : accueil, HUD, fiche, panneau MJ, journal/dés | `docs/interface.md` |
| Carte 2D/3D, brouillard, obscurité, torches, tokens | `docs/carte.md` |
| Fiches HTML, extraction des classes, Google Drive, import de fiche | `docs/donnees.md` |
| Limites connues, raccourcis, idées non faites | `docs/limites.md` |
| Guide utilisateur (texte des écrans, pour les joueurs) | `docs/guide.md` (puis `npm run guide`) |

## Commandes

```bash
npm run dev       # http://localhost:5173
npm test          # tests du moteur (src/game/game.test.ts)
npx tsc -b        # vérification des types
npm run lint      # oxlint
npm run build     # site statique dans dist/
npm run extract   # fiches/*.html → src/data/classes.json
```

## Règles de travail

- **Fin de session / fin de tâche** : ajouter une entrée en haut de `docs/session.md` (fait, pas commité, prochaine étape).- **Un thème = un doc.** Toute modification de code met à jour le doc du thème dans le même changement (nouvelle action → `moteur.md`, nouvelle couleur → `design.md`, etc.). Pas de nouveau `.md` hors de `docs/` ; si un thème nouveau apparaît, créer `docs/<theme>.md` et l'ajouter au tableau ci-dessus.
- Pas de numéros de ligne dans les docs (ils dérivent) : citer fichier + nom de fonction / `case`.
- Logique de jeu = `src/game/` (pur, testé). Réseau = `src/net/`. Affichage = `src/ui/`. L'UI ne modifie jamais l'état directement : elle appelle `dispatch(action)`.
- Une limite connue dans le code se marque `// shortcut: <limite>, <quand l'améliorer>` et se recense dans `docs/limites.md`.
- `src/data/classes.json` est généré : ne pas l'éditer à la main.

## Organisation : orchestrateur + agents

- **Terminal 1 (discussion)** : il discute, fait les petites tâches et **délègue** le reste aux agents de `.claude/agents/`. Il orchestre et ne code pas les gros changements lui-même.
- **Terminal 2 (Opus, effort élevé)** : il prend les grosses tâches transverses.
- Agents par thème : `moteur` (src/game + règles), `reseau` (src/net), `interface` (src/ui + design), `carte` (Map2D/3D, brouillard, lumière), `donnees` (fiches, classes.json), `testeur` (tsc/lint/tests/build, à lancer après chaque changement).
- Une tâche qui touche plusieurs thèmes est découpée en un agent par thème, puis passée au `testeur`.
