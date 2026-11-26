# Carte 2D / 3D

Code : `src/ui/map.ts` (commun), `src/ui/Map2D.tsx`, `src/ui/Map3D.tsx`, `src/game/vision.ts`. Actions carte → `moteur.md`.

## Données

`MapDef` (`types.ts`) : `imageId` (image dans `session.assets`, hors état), `cols`/`rows` (grille, 4–80), `vision`, `fog`, `revealed` (chaîne `'0'/'1'` par case, ligne par ligne, index = `y * cols + x`), `lights` (torches fixes). `Token` : `x`, `y`, `light` (rayon, 0 = éteinte), `playerId?` ou `monster?`.

## Vision (`vision.ts`)

- `VISION` (`types.ts`) : `jour` rayon ∞ · `penombre` 6 cases · `obscurite` 1,5 case ; `ambient` = lumière 3D. `TORCH_RADIUS` = 5.
- `lightSources(map, tokens)` : torches fixes + tokens porteurs de torche + vision propre de chaque joueur.
- `isVisible(map, tokens, x, y)` : case révélée (si brouillard) ET dans le rayon d'une source. Vision partagée par le groupe.
- Monstre non visible → non dessiné pour les joueurs. Le MJ voit tout, avec obscurité/brouillard semi-transparents.

## Commun (`map.ts`)

`Tool` (outil MJ : `move`, `fog {reveal}`, `light`, `monster {monster}`), `MapProps`, `tokenLook(state, token) → {name, color, ratio, bar, dead}`, `TURN_COLOR`, `MONSTER_COLOR`.

## 2D (`Map2D.tsx`)

- Canvas, case = 48 px, vue (zoom molette, déplacement par glisser le fond) cadrée entre la barre du haut et le HUD.
- Ordre de dessin : image → grille → torches → monstres → calque obscurité + brouillard (canvas caché, `destination-out` en dégradés radiaux) → tokens joueurs → anneaux tour actif / sélection.
- Glisser un token : MJ = tous, joueur = le sien. Pinceau brouillard : glisser, Maj = 3×3, n'envoie que les nouvelles cases.

## 3D (`Map3D.tsx`)

- React Three Fiber : plan texturé (1 case = 1 unité), grille en `lineSegments`, `OrbitControls`.
- Tokens = cylindres colorés, étiquette nom + PV en sprite (`Label`, canvas texture), anneau doré + lumière pour le tour actif.
- Lumière : `ambientLight` selon `VISION.ambient` (plancher pour le MJ), `pointLight` par source en pénombre/obscurité.
- Brouillard : `DataTexture` cols×rows (lignes inversées), `NearestFilter`.
- Déplacement : cliquer un token puis une case (un glisser de caméra ne déplace pas).
