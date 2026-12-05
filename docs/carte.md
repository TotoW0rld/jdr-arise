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
- Glisser un token (pointer events, souris + tactile) : MJ = tous (outil `move`), joueur = le sien ; aperçu local, un seul `moveToken` au relâchement. Pinceau brouillard : glisser, Maj = 3×3, n'envoie que les nouvelles cases.

## 3D (`Map3D.tsx`)

- React Three Fiber : plan texturé (1 case = 1 unité), grille en `lineSegments`, `OrbitControls`.
- Tokens = cylindres colorés, étiquette nom + PV en sprite (`Label`, canvas texture), anneau doré + lumière pour le tour actif.
- Lumière : `ambientLight` selon `VISION.ambient` (plancher pour le MJ), `pointLight` par source en pénombre/obscurité.
- Brouillard : `DataTexture` cols×rows (lignes inversées), `NearestFilter`.
- Déplacement : glisser un token (mêmes droits qu'en 2D ; pendant le glisser, un plan invisible géant reçoit move/up, case = intersection du rayon avec le plan y=0, `OrbitControls` désactivés pendant le glisser, aperçu local, un seul `moveToken` au relâchement), ou cliquer un token puis une case (un glisser de caméra ne déplace pas).

## Dés 3D (`Dice3D.tsx`, `dice.ts`)

- `DiceTray({ log })` (monté dans `Game.tsx`) : calque `<Canvas>` R3F transparent, plein écran, `pointer-events: none`, entre la carte et les panneaux. Le même pour la vue 2D et la vue 3D. Le canvas n'existe que s'il y a un dé à l'écran.
- Anime les entrées du journal qui ont `dice` (posé par le `case 'roll'` du moteur ; `viewFor` retire déjà les jets cachés des autres joueurs). Au montage, on retient le plus grand `id` du journal : l'historique n'est pas rejoué. Les jets enchaînés partent avec 0,25 s d'écart et se rangent sur 3 rangées.
- Les valeurs reçues sont la vérité : l'animation ne tire rien. Le dé tombe et rebondit en tournant (script, pas de physique), puis passe par `slerp` à `restQuaternion(kind, label)`. Il reste 3 s à l'arrêt, puis disparaît en fondu. Il y a au plus 20 dés par jet, 10 par ligne, et le total (`somme + mod`) s'affiche en or sous la ligne.
- `dice.ts` (pur, testé par `src/ui/dice.test.ts`) :
  - `dieModel(kind)` : géométrie three (Tetrahedron, Box, Octahedron, Dodecahedron, Icosahedron ; d10 = trapézoèdre pentagonal construit à la main). Les triangles sont regroupés par face, avec un groupe et des UV par face, et les étiquettes vont dans `labels`.
  - `splitRoll(sides, value)` : d100 = `d00` (00–90) + `d0` (0–9), et 100 donne « 00 » + « 0 ». Un nombre de faces non standard renvoie `null` et aucun dé n'est affiché.
  - `restQuaternion` : construit l'orientation à partir de la normale de la face et de son axe « haut ». La face portant la valeur regarde la caméra du calque (`CAMERA`), chiffre à l'endroit.
  - `facingLabel` : sert à la vérification dans le test.
- Chiffres : une `CanvasTexture` par étiquette, en cache (fond `#1a2231`, chiffre or `#e9c46a`, 6 et 9 soulignés).
