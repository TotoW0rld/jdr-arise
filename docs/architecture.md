# Architecture

## Principe

```
Navigateur de l'hôte (créateur)                Navigateurs des joueurs
┌───────────────────────────────┐   WebRTC    ┌──────────────────────┐
│ état complet = source de      │◄──actions───│ interface            │
│ vérité, moteur `reduce`       │───état────► │ (vue filtrée)        │
│ sauvegarde IndexedDB          │             └──────────────────────┘
└───────────────────────────────┘
        ▲ mise en relation par le code de partie (relais PeerJS public)
```

1. L'UI appelle `dispatch(action)` (`src/net/session.ts`).
2. Chez l'hôte : `reduce(state, action, actorId)` (`src/game/reducer.ts`) valide et applique. Chez un joueur : l'action part à l'hôte.
3. L'hôte diffuse à chacun `viewFor(state, playerId)` (sans notes MJ ni messages privés des autres) et sauvegarde.
4. L'UI se redessine via `useSession()`.

Détails réseau → `reseau.md`. Détails moteur → `moteur.md`.

## Arborescence

| Fichier | Rôle | Doc |
|---|---|---|
| `CLAUDE.md` | Index des docs et règles de travail | — |
| `README.md` | Lancement et déploiement (pour humains) | — |
| `lancer.bat` | Lanceur Windows en double-clic (`npm install` si besoin, puis `npm run dev -- --open`) | — |
| `.github/workflows/pages.yml` | Tests + build + publication sur GitHub Pages à chaque push sur `main` | — |
| `.gitattributes` | Fins de ligne LF (CRLF pour `.bat`), pour que les clones Windows restent identiques | — |
| `fiches/FIche_*.html` | Fiches de classe d'origine (source des données) | `donnees.md` |
| `scripts/extract-classes.mjs` | Extraction fiches → `src/data/classes.json` | `donnees.md` |
| `src/data/classes.json` | **Généré** : classes, compétences, spécialisations, table d'XP | `donnees.md` |
| `scripts/kenney.mjs` | Packs Kenney → modèles 3D normalisés dans `public/kenney/` | `donnees.md` |
| `public/kenney/` | **Généré** : modèles `.glb` (CC0) des cartes en tuiles, textures, licences | `donnees.md` |
| `scripts/nature.mjs` | Stylized Nature MegaKit (Quaternius) → arbres, buissons, herbe, rochers dans `public/nature/` | `donnees.md` |
| `public/nature/` | **Généré** : modèles `.glb` (CC0) de végétation, textures partagées, licence | `donnees.md` |
| `src/game/tiles.ts` | Catalogue `TILES` des sols et objets 3D des cartes en tuiles | `donnees.md` |
| `src/game/sampleVillage.ts` | Carte d'exemple en tuiles « Village de l'étage 1 » | `donnees.md` |
| `src/game/tiles.test.ts` | Tests du catalogue et de la carte d'exemple | `donnees.md` |
| `src/main.tsx` | Point d'entrée React | — |
| `src/App.tsx` | Bascule Accueil ↔ Partie selon l'état de session | `interface.md` |
| `src/index.css` | Thème Tailwind, classes `.sys`, `.btn`, `.input`, `.label` | `design.md` |
| `src/game/types.ts` | Types (`GameState`, `Character`, `Token`, `MapDef`…), constantes `CLASSES`, `SLOTS`, `VISION` | `regles.md` |
| `src/game/rules.ts` | Règles pures : stats dérivées, XP, dés, import de fiche | `regles.md` |
| `src/game/reducer.ts` | Moteur hôte : `Action`, `reduce`, `viewFor`, helpers token | `moteur.md` |
| `src/game/vision.ts` | Visibilité : sources de lumière, `isVisible` | `carte.md` |
| `src/game/game.test.ts` | Tests du moteur et des règles | `moteur.md` |
| `src/net/session.ts` | Session PeerJS hôte/joueur, `dispatch`, images de carte | `reseau.md` |
| `src/net/storage.ts` | Sauvegardes IndexedDB, validation d'un fichier importé | `reseau.md` |
| `src/ui/kit.tsx` | Composants de base `Win`, `Btn`, `Bar`, `Modal`, `readFile`, `download` | `design.md` |
| `src/ui/Lobby.tsx` | Accueil : créer / reprendre / rejoindre | `interface.md` |
| `src/ui/Game.tsx` | Écran de partie : mise en page, état d'UI local | `interface.md` |
| `src/ui/Hud.tsx` | HUD joueur : PV/MP/XP, barre d'actions | `interface.md` |
| `src/ui/Sheet.tsx` | Fiche complète + choix/import de personnage | `interface.md` |
| `src/ui/GmPanel.tsx` | Panneau MJ (5 onglets) | `interface.md` |
| `src/ui/Side.tsx` | Journal, dés, initiative, notifications | `interface.md` |
| `src/ui/map.ts` | Types/outils communs aux cartes (`Tool`, `MapProps`, `tokenLook`) | `carte.md` |
| `src/ui/Map2D.tsx` | Carte Canvas 2D | `carte.md` |
| `src/ui/Map3D.tsx` | Carte React Three Fiber | `carte.md` |

## Dépendances

`react`, `react-dom`, `three`, `@react-three/fiber`, `@react-three/drei` (OrbitControls), `peerjs`. Dev : `vite`, `tailwindcss` v4, `vitest`, `oxlint`, `typescript`. Pas de store externe : `useSyncExternalStore` dans `session.ts`.
