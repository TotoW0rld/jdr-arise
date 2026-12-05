# Carte 2D / 3D

Code : `src/ui/map.ts` (commun), `src/ui/Map2D.tsx`, `src/ui/Map3D.tsx`, `src/ui/Decor3D.tsx` (décor 3D), `src/ui/sampleMap.ts` (carte d'exemple), `src/ui/autoDecor.ts` (détection du décor), `src/game/vision.ts`. Actions carte → `moteur.md`.

## Données

`MapDef` (`types.ts`) : `imageId` (image dans `session.assets`, hors état), `cols`/`rows` (grille, 4–80), `vision`, `fog`, `revealed` (chaîne `'0'/'1'` par case, ligne par ligne, index = `y * cols + x`), `lights` (torches fixes), `mode?` (`MapMode` : `'grille'` | `'scene'`, absent = grille), `props?` (`MapProp {x, y, kind, size?}`, décor de couvert, un par case ; `size` 2–4 = élément à l'échelle d'un bloc ancré sur sa case, ex. grand arbre, absent = 1 ; absent = aucun ; posé par `paintProps`, remplacé en bloc par `setProps`). `PROPS` (`types.ts`) : libellé et couvert (`'aucun' | 'partiel' | 'total'`) par `PropKind` — arbre, rocher, muret, caisses, tronc, buisson = partiel ; mur, colonne = total ; eau = aucun (occupe la case comme un autre élément, se peint et se gomme pareil). Le couvert est visuel seulement (ni vision ni combat). Figurines 3D : `Player.model?` / `Monster.model?` = id d'asset `.glb` dans `session.assets` (action `setModel`). `Token` : `x`, `y`, `light` (rayon, 0 = éteinte), `playerId?` ou `monster?`.

## Vision (`vision.ts`)

- `VISION` (`types.ts`) : `jour` rayon ∞ · `penombre` 6 cases · `obscurite` 1,5 case ; `ambient` = lumière 3D. `TORCH_RADIUS` = 5.
- `lightSources(map, tokens)` : torches fixes + tokens porteurs de torche + vision propre de chaque joueur (`Light {x, y, radius}`).
- `lightAt(sources, x, y)` : lumière 0..1 en un point (coordonnées de case, centre = entier), la plus forte des sources : 1 jusqu'à `rayon − LIGHT_EDGE/2`, 0,5 pile au rayon, 0 à `rayon + LIGHT_EDGE/2` (`LIGHT_EDGE` = 1,5 case). Testée dans `game.test.ts`.
- `isVisible(map, tokens, x, y)` : case révélée (si brouillard) ET (plein jour OU `lightAt` ≥ 0,5, c.-à-d. dans le rayon d'une source). Vision partagée par le groupe. Seule source de vérité : le masque d'obscurité et le filtre des monstres/décor en dérivent.
- Pas de mémoire : ce qui sort de la lumière redevient noir (sol, décor, monstres).
- Monstre non visible → non dessiné pour les joueurs (ni pion, ni étiquette, ni jauge). Le MJ voit tout, avec obscurité/brouillard semi-transparents.
- Masque commun 2D/3D `shadeCanvas(map, tokens, isMj)` (`map.ts`) : canvas de `SHADE_K` (4) échantillons par côté de case, plus une marge d'un échantillon tout autour (hors carte = caché), couleur du fond `#05070b`, alpha = caché. Joueur : obscurité = `1 − lightAt` (noir complet hors lumière, en pénombre comme en grotte), brouillard = opaque. MJ : obscurité × 0,35, brouillard 0,4, combinés `1 − (1 − a)(1 − b)`. `null` en plein jour sans brouillard. Lissé à l'affichage : bord doux, y compris au bord du brouillard (¼ de case).

## Commun (`map.ts`)

`Tool` (outil MJ : `move`, `fog {reveal}`, `light`, `monster {monster}`, `prop {prop}` — pinceau décor, `prop: null` = gomme), `MapProps`, `tokenLook(state, token) → {name, color, ratio, bar, dead}`, `TURN_COLOR`, `MONSTER_COLOR`.
- Pinceau (brouillard et décor, 2D et 3D) : `brushCells(map, x, y, big, seen)` donne les cases sous le pinceau (Maj = 3×3) pas encore peintes pendant ce glisser ; `brushAction(tool, cells)` en fait un `fogPaint` ou un `paintProps` (null si aucune case). Seules les cases nouvelles partent sur le réseau.
- `shownProps(map, tokens, isMj)` : décor affiché. Le MJ voit tout ; un joueur ne voit un élément que si sa case est visible (`isVisible`), comme les monstres. Même règle en 2D et en 3D.

## 2D (`Map2D.tsx`)

- Canvas, case = 48 px, vue (zoom molette, déplacement par glisser le fond) cadrée entre la barre du haut et le HUD.
- Ordre de dessin : image → grille → décor → torches → monstres → masque `shadeCanvas` (mémorisé par `useMemo`, étiré sur la carte avec lissage, débordant d'un demi-échantillon pour couvrir le bord anticrénelé de l'image et de la grille) → tokens joueurs → anneaux tour actif / sélection.
- Glisser un token (pointer events, souris + tactile) : MJ = tous (outil `move`), joueur = le sien ; aperçu local, un seul `moveToken` au relâchement. Pinceau brouillard ou décor (outil `fog` / `prop`) : glisser, Maj = 3×3, n'envoie que les nouvelles cases.
- Décor (`PROP_ICON`) : petite forme vue du dessus par type, dessinée au canvas dans la case, plus un liseré or de couvert (pointillé = partiel, plein = total, aucun liseré si couvert `'aucun'`). Eau = aplat bleu semi-transparent pleine case (les cases voisines se fondent) ; tronc = bûche en diagonale ; buisson = disque vert et taches rouges. `size` > 1 : icône et liseré à l'échelle du bloc (`size` × `size` cases), centrés sur la case d'ancrage, traits d'épaisseur constante. Sous le calque obscurité/brouillard : semi-transparent pour le MJ.
- Mode scène : l'image est dessinée telle quelle, grille presque invisible (alpha 0,03). Brouillard, obscurité et décor marchent comme en mode grille.

## 3D (`Map3D.tsx`)

- React Three Fiber : plan texturé (1 case = 1 unité), grille en `lineSegments`, `OrbitControls`.
- Tokens = cylindres colorés, étiquette nom + PV en sprite (`Label`, canvas texture), anneau doré + lumière pour le tour actif.
- Figurines : si `assets[model]` existe (`players[playerId].model` ou `monster.model`), `Figure` charge le `.glb` (`useGLTF` de drei, en cache par URL) et le clone pour le pion (`SkeletonUtils.clone`, matériaux clonés pour l'estomper s'il est mort). Échelle auto par boîte englobante : tient dans 0,85 case, 1,6 case de haut au plus, posé au sol et centré. Étiquette et anneaux inchangés. Pendant le chargement (`Suspense`) ou en cas d'erreur (`Guard`, error boundary locale), on affiche le cylindre. Un `.glb` compressé Draco télécharge le décodeur depuis le CDN de Google (défaut de drei).
- Ombres : `Canvas shadows`, une seule lumière portée (la directionnelle, carte d'ombre 1024², cadrée sur la carte) ; sol, décor et pions les reçoivent/projettent. Les torches n'ont pas d'ombre.
- Décor (`Props3D`, `Decor3D.tsx`) : modèles faits en code, géométries et matériaux partagés (créés une fois au chargement du module) — arbre (tronc + 2 feuillages), rocher (dodécaèdre déformé), muret (pierres basses, orienté selon ses voisins muret), caisses (3 boîtes), mur (bloc 1 × 1,8 × 1), colonne (base, fût, chapiteau), tronc (3 cylindres couchés), buisson (sphères basses, verte + rouges), eau (dalle bleue semi-transparente pleine case à 0,015 au-dessus du sol, sans ombre ni rotation : les cases voisines se raccordent sans joint). Rotation stable par case pour les éléments ronds. `size` > 1 : le groupe de l'élément est mis à l'échelle `size`, centré sur sa case d'ancrage (arbre 3×3 de la détection ancré sur la case centrale du bloc : il couvre exactement le bloc), ombre portée comprise. Pas de clic sur le décor (`raycast` vide). À chaque image (`useFrame`), un élément dont un des trois points de son axe (20 %, 50 %, 85 % de sa hauteur) est à moins de 0,6 case (× `size`, hauteur × `size` aussi) du segment caméra → pion passe sur une variante semi-transparente de son matériau (en cache). L'eau (`h = 0` dans `MODELS`) n'est jamais estompée.
- Pinceau décor : appui sur le sol avec l'outil `prop` (MJ), puis glisser ; réutilise le plan invisible du glisser de pion. Maj = 3×3. Tant que l'outil décor est actif, glisser sur la carte peint : la caméra se tourne en glissant hors de la carte.
- Mode scène (`map.mode === 'scene'`) : le sol devient uni sombre (`#1a1f29`, grille à 0,04), l'image est une toile verticale (1,5 × la largeur de la carte, proportions de l'image) dressée derrière la ligne 0. Caméra face au décor : azimut ±45°, inclinaison 36°–84°, distance bornée, pas de panoramique. Le `Canvas` est recréé au changement de mode (caméra replacée). Brouillard, obscurité et décor restent actifs (comportement le plus simple : rien de spécial au mode scène).
- Lumière : `ambientLight` selon `VISION.ambient` (plancher pour le MJ), `pointLight` par source en pénombre/obscurité. L'éclairage ne fait que l'ambiance : ce qui est caché l'est par le masque.
- Obscurité + brouillard : le même `shadeCanvas` qu'en 2D, en `CanvasTexture` (sRGB, marge recadrée par `repeat`/`offset`) sur un plan à 0,03 au-dessus du sol, `toneMapped={false}` pour avoir exactement la teinte du fond. Couvre sol, image, grille et eau ; décor et monstres hors lumière ne sont pas rendus (`shownProps`, `isVisible`).
- Déplacement : glisser un token (mêmes droits qu'en 2D ; pendant le glisser, un plan invisible géant reçoit move/up, case = intersection du rayon avec le plan y=0, `OrbitControls` désactivés pendant le glisser, aperçu local, un seul `moveToken` au relâchement), ou cliquer un token puis une case (un glisser de caméra ne déplace pas).

## Carte d'exemple (`sampleMap.ts`)

- `sampleMap()` (navigateur) : texture canvas 1536 × 1024 (24 × 16 cases de 64 px) en JPEG 0,85 (data URL ~1–2 M caractères, sous la limite de 8 M d'`addAsset`), plus `props`. Herbe en bruit de valeur (deux verts, plaques sèches, touffes, fleurs), chemin de terre sinueux (gauche → droite), ruisseau (haut → bas) avec un pont de planches au croisement, dallage en ruine au nord-ouest, zone pierreuse au sud-est.
- Tout est déterministe (graine fixe `SEED`, pas de `Math.random`).
- Parties pures, testées par `src/ui/sampleMap.test.ts` : `ground(u, v)` (nature du sol), `blocked(x, y)` (case touchée par chemin, pont ou ruisseau), `sampleProps()` (colonnes, pan de mur et muret sur les ruines, bosquets, rochers des berges et de la zone pierreuse, caisses au bord du chemin ; jamais sur une case `blocked`).

## Détection automatique du décor (`autoDecor.ts`)

Le MJ importe une battle map vue du dessus, cale la grille, puis « Détecter le décor automatiquement » (panneau MJ, voir `interface.md`) appelle `detectFromImage` puis `setProps` ; il corrige ensuite au pinceau Décor.
- `detectFromImage(dataUrl, cols, rows, t?)` (DOM) : décode l'image, la dessine entière sur un canvas (réduite à 2048 px de côté au plus, ce qui ne change pas le calage puisque toute l'image couvre toute la grille), `getImageData`, puis `detectDecor`.
- `detectDecor(px, cols, rows, t?)` (pur, testé par `src/ui/autoDecor.test.ts`) : 6 × 6 échantillons par case, chacun converti en HSV et classé par `THRESHOLDS.pixel` (première classe qui correspond, dans l'ordre) : eau (bleu clair/cyan), canopée (vert bleuté sombre), buisson (rouge saturé), bois (brun), rocher (gris peu saturé). Le reste (herbe jaune-vert, chemin beige, traits noirs) = sol. La case prend la première classe dont la proportion atteint `THRESHOLDS.part`.
- Tous les seuils par défaut vivent dans `THRESHOLDS` (exporté) ; un 4ᵉ paramètre optionnel permet d'en passer d'autres.
- Lissage : une case de sol entre deux cases d'eau (gauche/droite ou haut/bas) devient de l'eau ; une case d'eau ou de rocher sans voisine (8 voisins) de même classe est retirée ; un buisson touchant l'eau (4 voisins) est retiré (planches rouges d'un pont : on garde le passage).
- Classes → décor : eau → `eau`, rocher → `rocher`, buisson → `buisson`, une case chacun. Canopée et bois se posent par blocs alignés sur la grille (bloc tronqué au bord compris), quand plus de la moitié des cases du bloc sont de la classe : canopée = un `arbre` `size: 3` par bloc 3×3, ancré sur la case centrale du bloc (au bord, ancrage décalé vers l'intérieur pour que tout le bloc tienne ; `fitSize` réduit la taille si la grille est trop petite) ; bois = un `tronc` (sans `size`) par bloc 2×2, sur la case la plus boisée. Les autres cases de canopée et de bois restent vides. Un élément par case : l'arbre passe d'abord, puis le tronc, puis eau/rocher/buisson sur les cases libres. Le pinceau pose toujours sans `size`. Règle commune `fitSize(x, y, size, cols, rows)` (`reducer.ts`) : un élément centré sur sa case ne dépasse jamais la grille ; appliquée par `cleanProps` (moteur), `shownProps` (rendu 2D/3D, couvre aussi une sauvegarde importée) et la détection.
- Au plus 2000 éléments (limite de `setProps`).
- Calage : en 2D (`drawImage` sur cols × rows cases de 48 px) comme en 3D (plan cols × rows texturé), l'image est étirée pour couvrir exactement la grille. Les cases sont carrées à l'écran ; si le rapport de l'image diffère de cols/rows, l'image est légèrement déformée (795 × 555 en 44 × 32 : cases de 18,07 × 17,34 px dans l'image, soit 4 % d'étirement vertical). La détection utilise le même découpage (`x · largeur / cols`), donc reste alignée.
- Canopée : `h` 100–200, `v` ≤ 0,6. Plus large (`h` 210, `v` 0,62, `s` 0,08), on avale les cailloux bleutés et l'ombre des berges.
- Essai réel (battle map forestière 795 × 555, grille 44 × 32), version case par case : 116 troncs, 74 eau, 65 rochers, 52 buissons, 13 arbres. Avec les blocs (arbre 3×3, tronc 2×2) et la canopée élargie : 75 eau, 61 rochers, 52 buissons, 18 troncs, 9 grands arbres qui couvrent toute la canopée du coin haut gauche. Ruisseau, berges de cailloux, tas de bois, buissons rouges et canopée bien repérés ; une ou deux planches du pont prises pour des buissons, quelques graviers de bord de chemin pris pour des rochers.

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
