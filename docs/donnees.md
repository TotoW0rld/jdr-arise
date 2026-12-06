# Données : fiches, extraction, Drive

Code : `fiches/`, `scripts/extract-classes.mjs`, `src/data/classes.json` (généré), `importCharacter` dans `src/game/rules.ts`.
Modèles 3D des cartes en tuiles : `scripts/kenney.mjs`, `scripts/medieval.mjs` et `scripts/nature.mjs`, `public/kenney/`, `public/medieval/` et `public/nature/` (générés), `src/game/tiles.ts` (catalogue `TILES`), `src/game/sampleVillage.ts`, `src/game/sampleTavern.ts`, `src/game/sampleAlley.ts`, `src/game/sampleBigVillage.ts`, `src/game/tiles.test.ts`. Sprites 2D : `scripts/sprites.mjs` (+ `scripts/sprites.html`, `scripts/sprites-page.js`), `public/sprites/` (générés). Personnages animés : `scripts/characters.mjs` (+ `scripts/characters.html`, rendu de contrôle), `public/characters/` (généré). Objets 3D portés : `scripts/items.mjs`, `public/items/` (généré).

## Sources Google Drive

| Dossier | Id | Contenu |
|---|---|---|
| Projet JDR : Arise | `1znBbkHR6f7XTbt6YcJg_7gASZ21Aa7Jh` | Racine |
| Fiche Classe | `1UJoWaAhSu3qACHUReWBHjTuOu9EQN5j_` | Les 5 `FIche_*.html` |
| Maitre du Jeu | `1fkNKWtECv-JP2PuT3jF4SnO6Z7SbcP5G` | « Statistique » (intégré), « Plan Base » (lore), « Ennemis/boss » et « Objet/Sort/Compétence » (**pas encore intégrés**) |

Lire via le connecteur Drive. L'export arrive échappé façon markdown (`\<`, `\_`, espaces en fin de ligne) avec des emojis en mojibake Latin‑1 : nettoyer avant de déposer dans `fiches/`.

## Extraction (`npm run extract`)

`scripts/extract-classes.mjs` lit chaque `fiches/FIche_*.html` et récupère les blocs JS littéraux : `CLASSE_INFO`, `CD_BY_LEVEL`, `SKILL_DB`/`SPELL_DB`, `SUBCLASS_DB`, `xpCosts`, `SUBCLASS_UNLOCK_LEVEL`, `equippedSlots` (→ `slotLimit`), première couleur de `:root` (→ `accent`). Refuse tout bloc contenant du code (`=>`, `function`, gabarits). Vérifie que la table d'XP est identique partout et qu'il y a 5 classes.

Sortie `src/data/classes.json` : `{ xpCosts, classes: { <id>: ClassDef } }`. Actuellement : Assassin 54 compétences / 4 spécialisations, Guerrier 54/4, Healer 42/3, Magicien 48 sorts / 5 écoles / 6 emplacements, Ranger 42/3.

## Import de fiche (`importCharacter`)

Accepte :
1. l'export JSON de l'application (clé `classId`) ;
2. un dump `localStorage` d'une fiche HTML (clé `hasSave`, ex. `v1_HEALER`) : dans la fiche ouverte, console → `copy(JSON.stringify(localStorage))`.

Correspondance des clés de fiche : `char_name, char_lv, char_xp, attr_*, curHP, curMP, bonusPoints, chosenSubclass, cooldowns, equippedSlots, inv_text, inv_gold, stat_atk`, emplacements `eq_head→casque, eq_torso→plastron, eq_legs→jambiere, eq_feet→botte, eq_acc1→bague, eq_acc2→collier, eq_mainD/eq_mainG→mains`. Tout est borné/validé ; classe inconnue → erreur.

## Modèles 3D Kenney (cartes en tuiles)

Provenance : packs de [Kenney](https://kenney.nl), licence **CC0** (domaine public, crédit facultatif). Le `License.txt` de chaque pack est copié dans son dossier.

| Pack | Version (License.txt) | Page (adresse habituelle, non vérifiée hors ligne) | Dossier |
|---|---|---|---|
| Fantasy Town Kit | 2.0 | https://kenney.nl/assets/fantasy-town-kit | `public/kenney/fantasy-town-kit/` |
| Nature Kit | 2.1 | https://kenney.nl/assets/nature-kit | `public/kenney/nature-kit/` |
| Castle Kit | 2.0 | https://kenney.nl/assets/castle-kit | `public/kenney/castle-kit/` |
| Modular Dungeon Kit | 2.1 | https://kenney.nl/assets/modular-dungeon-kit | `public/kenney/modular-dungeon-kit/` |
| Mini Dungeon | 2.0 | https://kenney.nl/assets/mini-dungeon | `public/kenney/mini-dungeon/` |
| Survival Kit | 2.0 | https://kenney.nl/assets/survival-kit | `public/kenney/survival-kit/` |

**Ce qui est copié** : une sélection de 91 modèles (~2,8 Mo de `.glb`, 3,0 Mo avec textures et licences ; budget ≤ 4 Mo) sur ~720, pour les cartes village (étage de la tour), extérieur (forêt, lac) et donjon : sols, murs et portes, maisons, arbres, rochers, buissons, étals, fontaine, clôtures, escaliers, ponton, couloirs et salle de donjon ; mobilier du Mini Dungeon (tonneau, coffre, table, chaise, jarre, piège, éboulis, étai et charpente de bois, bannière, panoplie d'armes) ; caisses du Survival Kit (`box`, `box-large`). Tonneau et coffre : ceux du Mini Dungeon (bois cerclé, plus proches du Fantasy Town) plutôt que ceux du Survival Kit (fût rouge). Feux de camp du Survival Kit non pris (`n-feu` suffit). Les packs complets pèsent des dizaines de Mo : seul ce qui sert est servi aux joueurs. Aucun pack n'a de torche murale (substituts : `v-lanterne`, `n-feu`).

**`public/kenney/` est généré** : ne pas l'éditer (seule exception : `--recolor`, voir « Couleurs du Nature Kit »), relancer `node scripts/kenney.mjs <dossier>` où `<dossier>` contient les six packs dézippés (`fantasy-town-kit/`, `nature-kit/`, `castle-kit/`, `modular-dungeon-kit/`, `mini-dungeon/`, `survival-kit/`). Le script vide et réécrit `public/kenney/`, puis affiche chaque modèle avec sa taille et sa boîte englobante (à comparer à l'empreinte du catalogue).

### Ce que fait le script

`build` réécrit chaque modèle (ou assemble plusieurs pièces) en un `.glb` normalisé, sans dépendance :
- **Échelle** : 1 case = 1 unité. Fantasy Town, Nature et Castle sont déjà à 1 unité par case (une dalle fait 1 × 1, un mur du village 1 de haut, un rempart 1,31). Le Modular Dungeon Kit est à **4 unités par case** (dalle 4 × 4, murs 4,15 de haut) : échelle 0,25. Le Mini Dungeon est à 1 unité par case (dalle 1 × 1, mur 1,1). Le Survival Kit est à **0,5 unité par case** (plancher, clôture, structure 0,5) : échelle 2 (caisse 0,5 × 0,5 × 0,5, grande caisse 0,5 × 1).
- **Hauteur** : posé sur y = 0. Le sol du Nature Kit est à y = −0,05 dans le pack : relevé de 0,05. Chemins et eau du Nature Kit restent 0,05 plus bas que l'herbe (comme dans le pack).
- **Origine au centre de l'empreinte** (en x et z). Murs, clôtures, haies : le pack les pose sur le bord +x de la case ; ils sont recentrés dans leur case et tournés pour courir le long de x, face avant (porte, volets) vers +z.
- **Avant = +z (sud) à rot 0** : porte des maisons, face des murs, bas des escaliers (on monte vers le nord). Couloir droit : murs au nord et au sud (passage est‑ouest) ; angle : murs au sud et à l'est ; T : mur au sud ; cul‑de‑sac : ouvert à l'est. Ces sens viennent d'une analyse des sommets, pas d'un rendu : à confirmer à l'œil.
- **Métal à 0** sur tous les matériaux : le Nature Kit (export UniGLTF, couleurs unies) a `metallicFactor: 1`, rendu presque noir sans carte d'environnement.
- **Couleurs du Nature Kit** (`build`, pièces marquées `nature` par `part`) : le pack recopie les couleurs sRGB de son `.mtl` (`Kd`) telles quelles dans `baseColorFactor`, qui est **linéaire** en glTF ; three les éclaircissait (tout délavé). Ses facteurs sont convertis de sRGB en linéaire (`srgbToLinear`), puis `NATURE_COLORS` remplace **chaque** matériau du pack par une teinte terne accordée aux modèles médiévaux texturés (les couleurs vives d'origine faisaient « jouet » à côté). Eau opaque et mate, comme le reste. Les autres packs ne sont pas touchés : couleur par texture, facteur absent (blanc), sauf l'eau des fontaines du Fantasy Town (`[0.19, 0.72, 1, 0.6]`, valeur linéaire d'origine Blender, laissée telle quelle).
  - **Étalonnage** : chaque facteur est calculé pour qu'une face au sol, dans le rendu des sprites 2D (lumière de `sprites-page.js`, ACES, désaturation 0,65 vers le gris chaud de `shadePatch`), sorte en la couleur « après » de la table. Modèle ajusté sur les sprites précédents (écart moyen 1,4 sur 255), puis vérifié en remesurant les sprites (moyenne des pixels opaques). Repères médiévaux mesurés de la même façon : `m-herbe` 85,85,58, `m-terre` 167,157,110, `m-tonneau` 105,75,56, `m-caisse` 114,81,56. La 3D a la même chaîne (même désaturation, lumière proche) : Kenney et médiéval restent cohérents entre eux.
  - **Retoucher sans les packs** : modifier `NATURE_COLORS` puis `node scripts/kenney.mjs --recolor` (réécrit seulement les facteurs des matériaux nommés dans les `.glb` déjà générés de `public/kenney/nature-kit/`, géométrie inchangée, idempotent), puis `npm run sprites`. Une régénération complète depuis les packs donne le même résultat.

  | Matériau | Utilisé par | Avant (sprite, face au sol) | Après | Facteur linéaire |
  |---|---|---|---|---|
  | `grass` | sol `n-herbe`, rives (côté terre), buisson, dessus des rochers, tige des fleurs | 153,182,112 vert vif | **92,100,62** vert olive grisé (mesuré 96,104,68) | 0.099, 0.139, 0.05 |
  | `water` | `n-eau`, rives | 119,154,186 bleu | **58,76,80** gris-bleu-vert sombre (mesuré 66,81,83) | 0.046, 0.095, 0.12 |
  | `dirt` | chemin, rives, rochers | 189,161,126 | **160,140,104** terre battue | 0.301, 0.223, 0.108 |
  | `dirtDark` | berge des rives | 153,125,96 | **118,100,78** | 0.171, 0.127, 0.08 |
  | `leafsGreen` | chêne, arbre, nénuphar | 130,167,95 | **72,92,52** vert mousse | 0.064, 0.129, 0.039 |
  | `leafsDark` | pin, sapin, nénuphar | 88,129,78 | **48,66,52** vert sapin | 0.037, 0.081, 0.057 |
  | `leafsFall` | arbre d'automne, barque | 220,169,106 | **150,100,58** roux terne | 0.315, 0.116, 0.029 |
  | `woodBark` | écorce (arbres, souche, tronc, bûches, pont) | 208,153,112 | **112,92,74** brun gris | 0.16, 0.111, 0.077 |
  | `woodBarkDark` | écorce des pins, jarre | 195,137,110 | **84,70,60** | 0.103, 0.077, 0.064 |
  | `woodBirch` | tronc de l'arbre d'automne | 230,221,206 | **196,190,176** | 0.459, 0.471, 0.417 |
  | `wood` | planches (pont, barque, barrière, jarre, tente) | 221,168,127 | **140,112,84** | 0.242, 0.147, 0.081 |
  | `woodDark` | barrière | 188,125,91 | **100,80,62** | 0.137, 0.091, 0.059 |
  | `woodInner` | cœur coupé (souche, tronc, bûches) | 225,211,191 | **178,154,118** | 0.395, 0.266, 0.133 |
  | `colorRed` | fleurs, champignons, nénuphar, tente | 197,94,89 | **140,62,52** rouge brique | 0.318, 0.051, 0.036 |
  | `stone` | pont, feu de camp, colonne | 207,213,204 (cyan pâle dans le pack) | **150,148,140** | 0.228, 0.254, 0.256 |
  | `stoneDark` | colonne | 181,187,180 | **110,109,104** | 0.133, 0.149, 0.155 |
  | `_defaultMat` | pied des champignons, grand rocher, colonne | 231,225,214 (blanc) | **205,200,188** blanc cassé | 0.532, 0.564, 0.529 |

- **Mini Dungeon** : bannière suspendue au bord nord de sa case, face au sud (à poser au pied d'un mur) ; `armes` = lance, épée et deux boucliers assemblés contre le bord nord de la case. Coffre et piège ont une animation (ignorée).
- **Assemblages** (`house`, tour) : maisons du village construites avec les pièces modulaires du Fantasy Town Kit (murs posés sur le bord des cases, porte au milieu de la façade sud, toit pyramidal étiré sur l'empreinte) : `maison-pierre` 2 × 2, `maison-bois` 2 × 2 à étage, `maison-longue` 3 × 2, `grande-maison` 3 × 3 ; `tour` du château = base + étage à fenêtres + toit. Une pièce répétée partage ses maillages dans le fichier.
- **Rives** : un sol ne tourne pas (`tiles` ne stocke que l'id), d'où une variante par côté (`rive-n/e/s/o`, terre du côté nommé) et par coin extérieur (`rive-no/ne/se/so`).
- Animations ignorées (portes du donjon figées fermées).

### Textures

Les `.glb` des packs Fantasy Town, Castle, Dungeon, Mini Dungeon et Survival référencent une texture **externe** `Textures/colormap.png` (une par pack, 7 à 28 Ko ; le Nature Kit n'a que des couleurs unies). Choix : garder la référence externe et copier `colormap.png` au même chemin relatif (`public/kenney/<pack>/Textures/colormap.png`). Le chargeur glTF résout l'URI par rapport à l'URL du `.glb`, donc ça marche servi par Vite depuis `public/` avec `base: './'`, et la texture est téléchargée une fois par pack au lieu d'être embarquée dans chaque fichier. Le script vérifie que chaque image référencée existe. Vérifié (avant l'ajout du Mini Dungeon et du Survival Kit) : les 78 fichiers se chargent avec le `GLTFLoader` de three côté Node (images résolues vers des fichiers présents).

Côté rendu : charger avec `import.meta.env.BASE_URL + def.file` ; un `.glb` chargé depuis un blob perdrait sa texture.

### Catalogue (`src/game/tiles.ts`)

`TILES` : une ligne par entrée, contrat `TileDef`. Ids préfixés par catégorie (`v-` village, `n-` nature Kenney, `c-` château, `d-` donjon, `m-` médiéval et `sauvage`, ce dernier = végétation Quaternius et cultures), **stables** (ils sont dans les sauvegardes : ne pas renommer). `kind: 'sol'` = 1 × 1, sans rotation, peint au pinceau (`MapDef.tiles`) ; `kind: 'objet'` = posé avec `rot` (quarts de tour), empreinte `w` × `d` en cases avant rotation (rot impair : échangées), `(x, y)` = coin haut‑gauche de l'empreinte. Le modèle se place au centre de l'empreinte : `(x + w'/2, 0, y + d'/2)` en coordonnées de la carte 3D. Rotation conseillée : `rotation.y = −rot × π/2` (sens horaire vu de dessus, nord en haut). `scale`/`y` : inutilisés (tout est normalisé dans le fichier), réservés à une retouche sans relancer le script. Quelques modèles débordent légèrement de leur empreinte (toits, arbres, rochers) : c'est voulu.

Catégories (`TileCat`) → onglets de la palette (`TILE_CATS` de `src/ui/GmPanel.tsx`, dans cet ordre) : `medieval` « Médiéval », `sauvage` « Nature » (tout `nature/…` : végétation Quaternius et cultures), `village` « Village », `nature` « Nature simple » (Kenney), `chateau` « Château », `donjon` « Donjon ». Seuls la palette et `tiles.test.ts` (préfixe et dossier attendus par catégorie) lisent `cat` : la changer ne casse aucune carte (les ids restent).

`sampleVillage()` (`src/game/sampleVillage.ts`) : « Village de l'étage 1 », 24 × 18, fait à la main (place pavée et fontaine, 6 maisons, étals, lanternes, lac au sud avec ponton et barque).

`sampleBigVillage()` (`src/game/sampleBigVillage.ts`) : « Village de l'étage 1 (grand) », 80 × 80, tuiles médiévales, `explore: true` avec 10 zones nommées. Lac à l'est (x ≥ 64, rives `n-rive-*`, rectangle faute de coin intérieur), place du marché au centre (puits, étals, 4 lanternes ; la case (40, 40) reste libre pour l'apparition des pions), rues nord et est pavées, ouest et sud en terre, traverses en y 16–17 et y 62–63. Taverne en murs (x 48–59, y 28–37, porte au sud, cheminée sur le mur est), forge dans le quartier ouest, ferme et verger au sud, champs en sillons au sud-ouest (cultures, voir « Cultures »), forêt à l'ouest tirée par un PRNG à graine fixe (mulberry32 : déterministe). 1 528 objets dont 31 lumineux.

| Zone (`id`) | Rectangles [x, y, w, h] |
|---|---|
| Place du marché (`place`) | [32, 32, 16, 16] |
| Taverne du Lac (`taverne`) | [48, 26, 14, 22] |
| Ruelles nord (`nord`) | [26, 0, 22, 32] |
| Clos des pêcheurs (`clos`) | [48, 0, 14, 26] |
| Quartier des artisans (`artisans`) | [14, 32, 18, 20] |
| Lisière de la forêt (`foret`) | [0, 0, 26, 32], [0, 32, 14, 20] |
| Champs du sud (`champs`) | [0, 52, 32, 28] |
| Faubourg sud (`faubourg`) | [32, 48, 30, 32] |
| Rive du lac (`rive`) | [62, 0, 18, 32], [62, 48, 18, 32] |
| Ponton (`ponton`) | [62, 32, 18, 16] |

`src/game/tiles.test.ts` vérifie : ids uniques, fichiers présents dans `public/` et sprite 2D `public/sprites/<id>.webp` pour chaque entrée, champs valides (dont `light`/`lightY`), et que chaque carte d'exemple (`sampleVillage`, `sampleTavern`, `sampleAlley`, `sampleBigVillage`) n'utilise que des ids connus du bon `kind`, sans objet hors grille ni chevauchement, et que `cleanObjects` n'en refuse aucun. Pour `sampleBigVillage` en plus : 80 × 80, 6 à 10 zones couvrant chaque case une fois, ≤ 1600 objets (dont ~360 cultures) et ≤ 60 lumières, (40, 40) hors de `blockedCells`, et un parcours en largeur depuis (40, 40) atteint chaque zone.

### Ajouter un modèle

1. Choisir dans le `Preview.png` / `Previews/` du pack ; mesurer avec le script (ou ajouter la recette et lire sa ligne de sortie).
2. Ajouter une recette dans `RECIPES` de `scripts/kenney.mjs` : `one(pack, 'nom-kenney', { s, r, center })` ; `center: true` pour une pièce posée sur un bord, `r` pour remettre l'avant vers +z.
3. Relancer `node scripts/kenney.mjs <dossier>` et vérifier la boîte affichée.
4. Ajouter la ligne dans `TILES` (`w`/`d` = boîte arrondie en cases, `height` = y max), puis `npm test`.

## Modèles 3D médiévaux (catégorie « Médiéval », ids `m-`)

Style RPG médiéval terne et usé (SAO / Solo Leveling) : modèles texturés (couleur, normale, ORM), à côté des tuiles Kenney (couleurs unies, inchangées).

| Source | Version | Licence | Page | Utilisé pour |
|---|---|---|---|---|
| Quaternius, Medieval Village MegaKit | Standard (gratuite) | CC0 | https://quaternius.com | murs, portes, fenêtres, toits, escaliers, poteaux, cheminée de toit |
| Quaternius, Fantasy Props MegaKit | Standard (gratuite) | CC0 | https://quaternius.com | mobilier et accessoires (tonneaux, tables, chaises, bougies, lustre, lanternes, étals…) |
| ambientCG (Lennart Demes) | 1K-JPG | CC0 | https://ambientcg.com | 10 sols : PavingStones070/133, WoodFloor043/051, Planks021, Ground037, Grass004, Rock030, Bricks074/075A ; UnevenBrick et plâtre des pièces générées |

Les licences sont copiées dans `public/medieval/License-*.txt`.

**`public/medieval/` est généré** : ne pas l'éditer. Relancer `node scripts/medieval.mjs <sources> <outils>` :
- `<sources>` contient `quaternius/village/Medieval Village MegaKit[Standard]/`, `quaternius/props/` et `textures/x/<Nom>/` (dossiers ambientCG dézippés) ;
- `<outils>` est un dossier **hors du dépôt** où `sharp` est installé (`npm i sharp --prefix <outils>`), pas une dépendance du projet.

Le script vide et réécrit `public/medieval/`, puis affiche chaque modèle avec sa taille, sa boîte englobante et « roof » s'il a un nœud de toit. Il est déterministe : deux exécutions donnent les mêmes octets.

**Poids** (budget ≤ 10 Mo) : 74 `.glb` = 6,0 Mo ; `textures/` = 62 JPEG, 2,5 Mo ; total `public/medieval/` 8,9 Mo.

### Ce que fait le script

- **Échelle : 1 case = 1 m = 1 unité.** Quaternius est en mètres : on le garde tel quel (échelle 1).
  - Repères : module de mur 2 m × 3,12 m (2 cases), porte 2,1 m, table 0,8 m, tonneau 0,9 m, chaise 1,1 m.
  - Un pion fait 0,95 m et une figurine au plus 1,6 m : un personnage a la taille d'un humain à côté d'une porte ou d'une table.
- **Contrat de `scripts/kenney.mjs`** : origine au centre de l'empreinte, posé sur y = 0, avant vers +z (sud) à rot 0.
  - Murs : face extérieure vers +z, épaisseur 0,4 centrée dans leur rangée de cases.
  - Objets accrochés (lanterne murale, torche, bannière, étagère) : dos 0,1 au-delà du bord nord de leur case, face au sud. Posés au pied d'un mur, ils s'y accrochent.
- **Textures partagées** : JPEG externes dans `public/medieval/textures/`, URI relative (`textures/X.jpg`), jamais embarquées ni dupliquées.
  - Tailles : couleur 1024 (sols 512), normale 512, rugosité / ORM 256.
  - **ORM** construit pour les sols ambientCG : R = occlusion, G = rugosité, B = 0. Le canal G est décalé pour une moyenne d'au moins `ROUGH_MIN` (0,8 : sols mats, variation gardée) ; les sources sortaient entre 0,26 (herbe, bois ciré) et 0,69. Le rendu ne force plus la rugosité.
  - **Ternissement** (`GRADE`, saturation et luminosité baissées) : tuiles de toit, bois, plâtre, herbe, planches, dalles.
- **Matériaux** :
  - `metallicFactor` est toujours explicite : 1 pour les métaux du kit (`MI_Trim_Metal`, `MI_MetalOrnaments`), 0 partout ailleurs.
  - `occlusionTexture` est déclarée dès qu'il y a un ORM, avec le même fichier que `metallicRoughnessTexture`.
  - Pas d'alpha MASK.
- **Nettoyage** : attributs `TEXCOORD_1`, `JOINTS_0` et `WEIGHTS_0` retirés (coffre figé fermé). Maillages, matériaux et textures dédupliqués par fichier.
- **Pièces générées** (`quad`, `box`, `ring`, UV proportionnels au monde) :
  - les 10 dalles de sol, 1 × 1, UV 0..1 ;
  - murs de 1 case, angle (L), jonction en T, cheminée (mur de 3 cases et foyer en saillie), puits, tapis.
- **Maisons** (`house`) assemblées en un seul `.glb` à partir des modules du Medieval Village :
  - modules sur le pourtour, étirés pour couvrir le côté ; porte au milieu de la façade sud ; fenêtres en alternance ; poteaux d'angle ; plancher intérieur ;
  - un niveau tous les 3 m ;
  - toit `Roof_RoundTiles_4x4` (faîte le long du grand côté, débord d'environ 0,76 m), pignons et cheminée.
  - Les six maisons :

    | Id | Empreinte | Description |
    |---|---|---|
    | `m-maison-colombage` | 4 × 4 | plâtre à croisillons |
    | `m-maison-pierre` | 4 × 3 | |
    | `m-maison-etage` | 4 × 4 | pierre puis colombage, balcon |
    | `m-maison-longue` | 6 × 4 | auvent |
    | `m-grande-maison` | 6 × 5 | 2 niveaux |
    | `m-masure` | 3 × 3 | |
- **Nœud `roof`** : toit, pignons et cheminée de chaque maison sont regroupés sous un nœud enfant de la racine, nommé exactement `roof`. C'est le nom que le rendu masque en vue de dessus et à l'intérieur ; le renommer casse ce masquage.

### Catalogue médiéval

Ids `m-`, catégorie `medieval` (« Médiéval »), fichiers `medieval/<nom>.glb`.

| Type | Entrées |
|---|---|
| Sols (`kind: 'sol'`) | 10 : pavés, dalles, plancher sombre, plancher clair, planches, terre, herbe, roche, briques, pierres irrégulières |
| Structures | 16 : murs pierre / plâtre / colombage, avec ou sans fenêtre (2 cases), murs de 1 case, angle, T, porte ouverte / fermée, arche, escalier (2 × 5, on monte vers le nord), marches, clôture, grille |
| Maisons | 6 (voir le tableau ci-dessus) |
| Taverne | 6 : cheminée 3 × 2, comptoir, étagère à bouteilles, table garnie (chopes, assiettes, bougies), table, tapis 2 × 3 |
| Mobilier et lumières | 36 |

- `solid` sur les murs, les maisons et les objets pleins.
- `light` sur : bougie, chandelier, chandelier sur pied, lustre, lanterne murale, lanterne sur poteau, torche, cheminée, table garnie.
- **`lightY`** (nouveau champ optionnel de `TileDef`) : hauteur de la flamme en mètres, quand elle n'est pas à ~1,4. À utiliser à la place de la hauteur par défaut :

  | Objet | `lightY` |
  |---|---|
  | bougie | 0,3 |
  | chandelier de table | 0,5 |
  | foyer | 0,5 |
  | table garnie | 1,2 |
  | chandelier sur pied | 1,3 |
  | lanterne murale | 1,9 |
  | torche | 1,9 |
  | lanterne sur poteau | 2 |
  | lustre | 2 |

- La lanterne sur poteau a un bras qui déborde d'environ 0,8 vers +z ; les maisons débordent de leur toit. Le reste tient dans l'empreinte.

Cartes d'exemple, faites à la main sans aléatoire :
- `sampleTavern()` : « Taverne », 20 × 16. Murs de pierre, porte au sud, réserve au nord, comptoir en L avec étagères et tonneaux, cheminée à l'ouest avec tapis, 5 tables garnies, une table à bancs, 3 lustres, torches, escalier, coin de stockage.
- `sampleAlley()` : « Allée du village », 28 × 18. Rue pavée sinueuse avec placette (puits, étals), 9 maisons, lanternes, forge, chariot dans une ruelle, jardin clos, clôtures.

### Ajouter un modèle médiéval

1. Trouver la pièce dans `glTF/` du kit et ajouter une recette dans `RECIPES` de `scripts/medieval.mjs` :
   - `one('nom', P('Nom_Quaternius'), { r, s, p })` ;
   - ou `{ out, parts: [...] }` pour un assemblage ; `group: 'roof'` pour une partie de toit.
2. Relancer le script et lire la boîte affichée.
3. Ajouter la ligne `m-` dans `TILES` : `w`/`d` = boîte arrondie, `height` = y max. Ajouter `light`/`lightY` pour une flamme.
4. Lancer `npm test`.
5. Relancer `npm run sprites` (sprite 2D du nouveau modèle).

## Modèles 3D nature (Quaternius, `public/nature/`)

Végétation texturée qui remplace les arbres, buissons et rochers Kenney (qui font « jouet ») dans le grand village. Au catalogue `TILES` sous des ids `m-…` (catégorie `sauvage`, onglet « Nature »), voir « Catalogue et habillage » plus bas. Le même script génère aussi les cultures des champs (voir « Cultures »).

| Source | Version | Licence | Page | Utilisé pour |
|---|---|---|---|---|
| Quaternius, Stylized Nature MegaKit | Standard (gratuite, 68 modèles sur 116) | CC0 | https://quaternius.com | arbres, buissons, herbe, fleurs, fougère, champignons, rochers, cailloux, pierres de chemin |

Licence copiée dans `public/nature/License-Quaternius-Stylized-Nature.txt`.

**`public/nature/` est généré** : ne pas l'éditer. Relancer `node scripts/nature.mjs <pack> <outils>` :
- `<pack>` = dossier dézippé du kit (contient `glTF/` et `License_Standard.txt`) ;
- `<outils>` = dossier hors du dépôt où `sharp` est installé (comme pour le médiéval).

Le script vide et réécrit `public/nature/`, puis affiche chaque modèle avec sa taille, ses triangles et sa boîte englobante. Déterministe : deux exécutions donnent les mêmes octets (vérifié par empreintes SHA-256).

**Poids** (budget ≈ 6 Mo) : 47 `.glb` = 3,24 Mo (dont cultures 150 Ko) ; `textures/` = 15 fichiers, 0,79 Mo (dont `Cultures.png` 110 Ko) ; total 4,03 Mo.

### Ce que fait le script

- **Échelle réelle, 1 case = 1 m.** Le kit est en mètres pour les arbres : échelle 1 (feuillus 6,8 à 9,2 m, pins 7 à 10 m, arbre mort 9,2 m). Les arbres tordus (16 à 19 m dans le pack) sont ramenés à 11,5 m (0,62 et 0,74 : la hauteur du catalogue doit rester sous 12). Herbe, fleurs, fougère et champignons sont géants dans le pack (herbe de 1 à 1,8 m) : réduits (herbe 0,3, fleurs 0,25, fougère 0,3, champignons 0,5).
- **Centre** : un arbre est centré sur le pied de son tronc (moyenne des sommets d'écorce sous 0,5 m) : la case bloquante est le tronc, le houppier déborde de 2 à 5 m. Le reste est centré sur sa boîte ; un assemblage d'habillage est recentré en bloc sur sa boîte (`recenter`).
- **Hauteur** : le sol du pack reste à y = 0 ; racines et base des rochers sont enterrées de 0,01 à 0,34 m, comme dans le pack (pas de coupe visible au pied).
- **Un nœud** `root` par fichier, avec un enfant par pièce (échelle, rotation, position) ; une même pièce répétée réutilise son maillage (`build`).
- **Un maillage** Attribut `COLOR_0` retiré : c'est un masque de vent pour le shader du pack (gris, jusqu'à 0,24 pour la fougère), three l'aurait multiplié à la couleur.
- **Matériaux** : métal 0, rugosité 0,85, double face partout. Feuilles et fleurs en `alphaMode: MASK` (`alphaCutoff` 0,5). L'herbe est en lames modélisées sur une texture opaque en bandes de couleur : double face, sans alpha. Écorce opaque (le pack la déclarait MASK sans alpha).
- **Vue à la première personne prévue** : tout est en 3D complète (pas de plan visible seulement de dessus). Écorces en 1024 avec carte de normales en 512 (relief du tronc de près) ; feuillages en 1024.
- **Textures partagées** dans `public/nature/textures/`, URI relatives, une fois chacune :

  | Texture | Format | Taille | Utilisée par |
  |---|---|---|---|
  | `Bark_NormalTree`, `Bark_TwistedTree`, `Bark_DeadTree` | JPEG | 1024 | troncs |
  | `Bark_NormalTree_Normal`, `Bark_DeadTree_Normal` | JPEG | 512 | normales (le pack a la même pour l'arbre tordu et l'arbre mort) |
  | `Leaves_NormalTree_C`, `Leaf_Pine_C`, `Leaves_TwistedTree`, `Leaves` | PNG à palette (alpha) | 1024 | feuillus et buisson fleuri, pins, arbres tordus et buisson, fougère et tiges des fleurs |
  | `Flowers` | PNG à palette (alpha) | 512 | fleurs, buisson fleuri |
  | `Rocks_Diffuse` | JPEG | 1024 | rochers |
  | `PathRocks_Diffuse`, `Mushrooms` | JPEG | 512 | cailloux, pierres de chemin, champignons |
  | `Grass` | JPEG | 256 | herbe (`grassBand` : la colonne verte recopiée sur toute la largeur, voir plus bas) |
  | `Cultures` | PNG à palette (alpha) | 1024 × 512 | blé, chaume, vigne, choux (atlas peint par le script, voir « Cultures ») |

  PNG retenu pour l'alpha (lu par `GLTFLoader` sans extension, contrairement au WebP qui demande `EXT_texture_webp`).
- **Couleurs ternies** (`GRADE`, saturation et luminosité baissées) : le pack est très saturé (feuilles à bleu 0). Le feuillage des arbres tordus est rouge vif dans le pack : on prend son masque blanc (`Leaves_TwistedTree`, en niveaux de gris) teinté par `baseColorFactor` vert olive (72, 92, 42 sRGB) ; le buisson simple réutilise ce masque en plus sombre (62, 84, 40). Écorce des feuillus ternie davantage (saturation 0,45, luminosité 0,7) : rouge-rose vue de dessus sinon.
- **Herbe** (`grassBand`, `GRADE.Grass` saturation 0,6, luminosité 0,75) : les touffes ne lisent que la bande verte de `Grass.png` (x 84–111 sur 512), le reste de l'image est blanc (et orange) ; de loin, les mip-maps mélangeaient ce blanc et les bords herbeux paraissaient blanchâtres. La colonne verte (dégradé vertical) est recopiée sur toute la largeur, sauf la bande olive x < 28 des herbes folles. Sprites mesurés (moyenne des pixels opaques) : `m-bord-herbe-1` 114,115,92 → **80,88,50**, `m-herbes-hautes` 65,73,42, pour `m-herbe` 85,85,58.

### Modèles

Taille = boîte en m (= cases), houppier compris ; triangles du pack (inchangés).

| Fichier | Modèle du pack | Échelle | Triangles | Hauteur | Emprise au sol (x × z) |
|---|---|---|---|---|---|
| `feuillu-1` | CommonTree_3 | 1 | 3 505 | 9,2 | 4,1 × 4,3 |
| `feuillu-2` | CommonTree_4 | 1 | 4 066 | 9,2 | 3,8 × 3,8 |
| `feuillu-3` | CommonTree_5 | 1 | 3 182 | 6,8 | 3,7 × 4,2 |
| `pin-1` | Pine_1 | 1 | 3 947 | 7,1 | 4,9 × 4,5 |
| `pin-2` | Pine_4 | 1 | 3 370 | 10 | 5,8 × 5,4 |
| `pin-3` | Pine_5 | 1 | 1 646 | 8,5 | 6,4 × 6,2 |
| `arbre-tordu-1` | TwistedTree_2 | 0,62 | 9 134 | 11,6 | 6,6 × 5,7 |
| `arbre-tordu-2` | TwistedTree_5 | 0,74 | 10 104 | 11,4 | 7 × 7 |
| `arbre-mort` | DeadTree_1 | 1 | 6 169 | 9,2 | 6,2 × 5,8 |
| `buisson` | Bush_Common | 1 | 900 | 1,35 | 1,9 × 2 |
| `buisson-fleuri` | Bush_Common_Flowers (violet) | 0,7 | 1 368 | 0,95 | 1,3 × 1,4 |
| `touffe-courte`, `touffe-haute` | Grass_Common_Short / Tall | 0,3 | 155 / 326 | 0,4 / 0,55 | 0,2 / 0,3 |
| `touffe-folle`, `touffe-folle-haute` | Grass_Wispy_Short / Tall | 0,3 | 494 / 622 | 0,3 / 0,5 | 0,4 / 0,5 |
| `fleurs-roses`, `fleurs-jaunes` | Flower_3_Group / Flower_4_Group | 0,25 | 755 / 1 690 | 0,5 / 0,6 | 0,4 |
| `fougere` | Fern_1 | 0,3 | 288 | 0,73 | 2,7 × 2,5 |
| `champignons` | Mushroom_Common | 0,5 | 880 | 0,22 | 0,3 × 0,4 |
| `rocher-1`, `rocher-2`, `rocher-3` | Rock_Medium_1 / 2 / 3 | 1 / 0,6 / 0,8 | 342 / 244 / 522 | 2 / 1,1 / 1,6 | 3,2 / 1,8 / 2,7 |
| `rocher-4` | Rock_Medium_2 | 0,35 | 244 | 0,65 | 1,1 × 0,9 |
| `caillou-1`, `caillou-2`, `caillou-3` | Pebble_Round_1 / Round_3 / Square_2 | 1 | 136 / 128 / 78 | 0,1 à 0,14 | 0,3 à 0,5 |
| `dalles-chemin` | RockPath_Square_Small_1 | 1 | 783 | 0,14 | 1 × 1 |
| `galets-chemin` | RockPath_Round_Small_1 | 1 | 998 | 0,1 | 1,1 × 1,5 |

Pas retenus : les autres variantes d'arbres (CommonTree_1/2 et Pine_2/3 plus lourds, TwistedTree_1/3/4, DeadTree_2 à 5 de 11 à 16 m), Clover, Plant, Petal, Mushroom_Laetiporus (champignon de tronc, 3 216 triangles), les autres pierres de chemin et `Rocks_Desert_Diffuse`.

### Habillage (assemblages d'une case)

`sow(sortie, graine, pièces)` sème 4 ou 5 pièces du pack dans une case de 1 × 1 m (à ±0,38 m du centre, 0,22 m au moins entre deux, échelle ±15 %, rotation libre) avec un PRNG `mulberry32` à graine fixe : déterministe. Une case de bordure = **un seul objet** du catalogue, donc instancié comme les autres ; les touffes de même matériau fusionnent au rendu. Seules les touffes les plus légères (`Grass_Common_Short` 155 et `Tall` 326 triangles) servent : les herbes folles (494 à 622) coûtaient trop sur ~650 cases.

| Fichier | Contenu | Triangles |
|---|---|---|
| `bord-herbe-1` | 5 touffes | 946 |
| `bord-herbe-2` | 4 touffes + galet | 919 |
| `bord-herbe-3` | 4 touffes + fleur rose | 1 076 |
| `herbes-hautes` | 4 touffes, surtout hautes (rive du lac) | 1 133 |
| `massif-fleurs-1`, `massif-fleurs-2` | fleurs roses / jaunes + touffe | 1 480 / 1 724 |
| `fougeres` | 2 petites fougères + 2 touffes | 886 |
| `eboulis-1`, `eboulis-2` | petit rocher et cailloux (+ touffe) / galets | 741 / 762 |

### Catalogue et habillage

Dans `TILES` (`src/game/tiles.ts`, bloc « végétation » à la fin) : ids `m-<fichier>`, fichiers `nature/<fichier>.glb`, catégorie `sauvage` (onglet « Nature »). Ids `m-` gardés depuis l'époque où ils étaient dans l'onglet Médiéval (sauvegardes) ; `n-` est celui de Kenney et `v-` celui du village Kenney.

| Ids | Empreinte | Plein | Couvert | `pad` |
|---|---|---|---|---|
| `m-feuillu-1..3`, `m-pin-1..3`, `m-arbre-tordu-1..2`, `m-arbre-mort` | 1 × 1 (le tronc) | oui | partiel | 1,8 à 4,3 (houppier) |
| `m-rocher-1`, `m-rocher-3` | 3 × 3 | oui | total | |
| `m-rocher-2` / `m-rocher-4` | 2 × 2 / 1 × 1 | oui | partiel | |
| `m-buisson`, `m-buisson-fleuri` | 1 × 1 | non | partiel | |
| `m-touffe-*`, `m-fleurs-*`, `m-fougere`, `m-champignons`, `m-caillou-1..3`, `m-dalles-chemin`, `m-galets-chemin` | 1 × 1 | non | aucun | |
| `m-bord-herbe-1..3`, `m-herbes-hautes`, `m-massif-fleurs-1..2`, `m-fougeres`, `m-eboulis-1..2` | 1 × 1 | non | aucun | |
| `m-ble-1..3`, `m-vigne-1..3` | 1 × 1 | non | partiel (1 à 1,5 m : cachent un pion accroupi ; information de palette, sans effet de jeu) | |
| `m-choux-1..2`, `m-chaume-1..2` | 1 × 1 | non | aucun | |

`TileDef.pad` : marge du sprite 2D en cases autour de l'empreinte quand le modèle déborde de plus de `SPRITE_PAD` (1,25) ; vaut le débord mesuré par `npm run sprites` + ~0,1. Testé : 1,25 < `pad` ≤ 5.

**Grand village** (`sampleBigVillage`) : les arbres, buissons, rochers, fleurs et champignons Kenney posés à la main sont remplacés (table `SWAP`, variante tirée de la position ; quatre emplacements donnés à des arbres lourds par `HEAVY`). Restent Kenney : bois, tronc, souche, feu, tente, barque, nénuphars (sans équivalent). Forêt à l'ouest : un arbre plein seulement s'il n'y a aucun objet plein à 1 case autour et ni à 2 cases en ligne (houppiers qui se touchent, jamais de case enfermée), pins à l'ouest, feuillus vers le village ; sous-bois (fougères, buissons, champignons, éboulis) ; trois arbres lourds de plus et quelques petits rochers. Verger : `m-feuillu-3` toutes les 4 cases. Champs : voir « Cultures ». Habillage déterministe (même PRNG) sur l'herbe libre : rive du lac 40 %, pied des murs, maisons et clôtures 40 % (`built` : objets pleins hors végétation), bords des chemins 25 % (pas dans les champs), lisière de la forêt 50 %, 3 % ailleurs. Tests (`tiles.test.ts`) : aucune case franchissable isolée, une case atteinte devant chaque maison côté porte.

Comptes (grand village) : 1 528 objets, ~2,02 M triangles d'objets si tout est monté (MJ dézoomé) : habillage 641 objets / 675 k, cultures 363 / 75 k, arbres 103 / 359 k (dont 6 lourds), autre nature 182 / 168 k, médiéval 211 / 732 k, Kenney 28 / 4 k. Par zone (objets / triangles) : forêt 492 / 643 k, nord 111 / 319 k, faubourg 136 / 251 k, clos 62 / 157 k, champs 452 / 153 k, artisans 49 / 148 k, taverne 77 / 138 k, rive 101 / 131 k, place 25 / 50 k, ponton 23 / 23 k.

### Cultures (générées en code)

Les packs n'ont aucune culture (seulement `Carrot` et `FarmCrate_*` dans les props, `Plant_1`/`Plant_7` dans la nature) : `scripts/nature.mjs` les construit (`wheat`, `cabbages`, `vine`, `stubble`, liste `CROPS`, écriture `cropGlb`), une case de 1 × 1 m par modèle, à taille réelle, variantes tirées d'un `mulberry32` à graine fixe (déterministe, vérifié par empreintes). Un seul matériau `Cultures` (atlas `textures/Cultures.png` 1024 × 512 peint par `paintAtlas`, alpha découpé `MASK` 0,5, rugosité 0,9, **simple face**) : un appel de dessin par modèle.

- **Cartes croisées** (blé, chaume, feuillage de vigne) : rectangles verticaux texturés, chacun en **deux faces explicites** (enroulements opposés) à normales relevées vers le ciel (moitié normale de la carte, moitié verticale) : champ éclairé de façon homogène, sans dos noir (un matériau double face retournerait la normale vers le bas). Technique standard qui tient à hauteur d'yeux (vérifié par un rendu en perspective à 1,7 m) ; pas de plan horizontal.
- **Atlas** (512 px par mètre pour les cartes) : blé [0, 0, 512, 512] = 1 × 1 m (~180 tiges, base sombre, feuilles sèches, épis penchés en grains alternés, paille dorée terne) ; vigne [512, 0, 512, 256] = 1 × 0,5 m (feuilles à 5 lobes pointus de 10 à 15 cm, sarments, grappes noires) ; chaume [512, 256, 512, 128] (tiges coupées, pousses vertes) ; aplats 128 × 128 en bas à droite (feuille de chou nervurée vert-bleu, cœur de chou, piquet, écorce de cep). Pixels transparents à la couleur moyenne de la région (pas de liseré noir dans les mip-maps).

| Fichier | Contenu | Triangles | Hauteur | Emprise |
|---|---|---|---|---|
| `ble-1..3` | 16 touffes de 3 cartes de 34 cm, en étoile, penchées de ±10° | 192 | 1,05 | 1,2 × 1,2 (déborde de 0,1 à 0,14 sur les voisines) |
| `choux-1..2` | 4 choux en rangs à 50 cm : tête en sphère 8 × 5 aplatie (~20 cm) + 6 feuilles évasées (deux faces) | 448 | 0,22 | 1 × 1 |
| `vigne-1..3` | échalas carré de 4,5 cm × 1,45 m, cep court, 10 cartes de feuillage étagées de 0,2 à 1,4 m (rang le long de x) | 74 | 1,45 | 0,8 × 0,5 |
| `chaume-1..2` | 16 touffes de 2 cartes de 40 × 18 cm | 128 | 0,21 | 1,2 × 1,2 |

Vigne et non carottes : `Carrot` (634 triangles, une carotte arrachée) n'est pas une culture en terre, et `Prop_Vine*` du pack village est un lierre de mur ; conduite médiévale sur échalas (un pied par piquet) plutôt que sur fil.

**Grand village** (`sampleBigVillage`, bloc « cultures ») : sur les sillons de terre (x 2–29, bandes de 2 sillons y 53–54, 56–57, 59–60, 66–67, 69–70, 72–73, 75–76 ; les rangées d'herbe entre deux bandes restent des passages), parcelles de 14 × 2 cases (moitié ouest x < 16, moitié est) selon `PLOTS` : 8 de blé, 2 de choux, 2 de vigne, 1 de chaume, 1 laissée en labour nu. Variante et rotation tirées d'un hachage de la position (pas du PRNG partagé : forêt et habillage inchangés) ; vigne à rot 0 ou 2 (rangs le long des sillons) ; cases des épouvantails sautées. Total : 363 cases (blé 224, choux 55, vigne 56, chaume 28), ~75 k triangles (blé 43 k, choux 25 k, vigne 4 k, chaume 4 k), non bloquantes.

### Ajouter un modèle nature

1. Ajouter `one(sortie, 'Nom_Quaternius', échelle, { tree: true })` (`tree` : centrer sur le tronc) ou `sow(sortie, graine, [[nom, échelle], …])` dans `R` de `scripts/nature.mjs`. Un matériau inconnu de `MATS` fait échouer le script. Une culture : fonction de géométrie (`card`, `tube`, `flat2` de `newMesh`) ajoutée à `CROPS`, nouvelle région peinte dans `paintAtlas` si besoin.
2. Relancer le script, lire triangles et boîte.
3. Ligne `m-` dans `TILES`, `cat: 'sauvage'` (`pad` si le débord dépasse 1,25), `npm run sprites`, `npm test` (vérifie aussi le sprite).

## Personnages animés (Quaternius, `public/characters/`)

Pions 3D animés : un `.glb` par personnage (maillage skinné, sans clip) et `anims.glb` (les clips seuls, partagés par tous).

| Source | Version | Licence | Utilisé pour | Licence copiée |
|---|---|---|---|---|
| Quaternius, Universal Animation Library | Standard, fichier `Unreal-Godot/UAL1_Standard.glb` (sans root motion ; pas la version `_RM`) | CC0 | clips | `License-Quaternius-Universal-Animation-Library.txt` |
| Quaternius, Universal Base Characters | Standard, `Base Characters/Godot - UE/Superhero_{Male,Female}_FullBody.gltf`, `Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/` | CC0 | tête, yeux, sourcils, cheveux, barbe, squelette de référence | `License-Quaternius-Universal-Base-Characters.txt` |
| Quaternius, Modular Character Outfits - Fantasy | Standard (Ranger et Peasant seulement), `Exports/glTF (Godot-Unreal)/Modular Parts/` | CC0 | tenues, mains | `License-Quaternius-Modular-Character-Outfits-Fantasy.txt` |

**`public/characters/` est généré** : ne pas l'éditer. Relancer `node scripts/characters.mjs <Q> <outils> [--shot <dossier>]` :
- `<Q>` = dossier qui contient les trois packs dézippés : `anim/Universal Animation Library[Standard]/`, `base/Universal Base Characters[Standard]/`, `outfits/Modular Character Outfits - Fantasy[Standard]/` ;
- `<outils>` = dossier hors du dépôt où `sharp` est installé (comme pour le médiéval et la nature) ;
- `--shot <dossier>` : rendu de contrôle (voir « Vérification »).

Le script vide et réécrit `public/characters/`, vérifie le contrat (ci-dessous) et affiche chaque fichier avec sa taille, ses triangles, son échelle et la hauteur des pieds par clip. Déterministe : deux exécutions donnent les mêmes octets (vérifié par empreintes SHA-256).

### Contrat (pour le code qui charge les pions)

- **Ids** : `mage`, `rodeur-h`, `rodeur-f`, `paysan-h`, `paysan-f` → `public/characters/<id>.glb`.
- **Unité** : 1 unité = 1 m, taille réelle (1,69 à 1,72 m). **Pieds à y = 0** au repos (−3 à −6 mm). **Regard vers +Z** (vérifié : yeux 7 à 8 cm devant l'os `Head`) ; la droite du personnage est en −X.
- **Structure** : scène = nœud `Armature` (sans transformation) → os `root` (rotation −90° autour de X, passage Z-haut → Y-haut) et un nœud maillage nommé comme l'id. Un seul maillage skinné, une primitive par matériau (4 appels de dessin) : tenue (`Mage`, `Ranger` ou `Peasant`), `Peau`, `Yeux`, `Cheveux_1` ou `Cheveux_2`. Aucun clip dans les personnages.
- **Squelette** : 65 os, noms identiques à `anims.glb` (vérifié par le script pour chaque piste de chaque clip) : `root`, `pelvis`, `spine_01` à `spine_03`, `neck_01`, `Head`, `clavicle_*`, `upperarm_*`, `lowerarm_*`, `hand_*`, doigts (`thumb_01_*` … `pinky_04_leaf_*`), `thigh_*`, `calf_*`, `foot_*`, `ball_*`, `ball_leaf_*` (`*` = `l` ou `r`).
- **Mains** (pour un objet tenu, ex. bâton) : `hand_r` (main droite) et `hand_l` (main gauche). La pose de repos est un **T** (bras à l'horizontale, mains à y ≈ 1,34 m, x ≈ ∓0,61 m). Repère local de `hand_r` au repos, en coordonnées monde : +Y = vers les doigts (−X monde, le long du bras), +X = vers le haut (dos de la main, la paume regarde −X local = le sol), +Z = vers l'avant (+Z monde) : un bâton tenu au poing est le long de ±Z local. `hand_l` en miroir : +Y vers +X monde, +X vers le bas, +Z vers l'avant. En `Idle_Loop`, les mains pendent (y ≈ 0,9 m), doigts vers le bas.
- **Clips** (`anims.glb`, à appliquer par nom avec un `AnimationMixer` sur la scène du personnage) :

  | Clip | Durée (s) | Clip | Durée (s) |
  |---|---|---|---|
  | `Idle_Loop` | 2,50 | `Spell_Simple_Shoot` | 0,50 |
  | `Walk_Loop` | 1,33 | `Sword_Attack` (attaque à l'arme) | 1,53 |
  | `Jog_Fwd_Loop` | 0,93 | `Punch_Cross` (coup de poing) | 1,00 |
  | `Sprint_Loop` | 0,67 | `Hit_Chest` | 0,33 |
  | `Crouch_Idle_Loop` | 2,93 | `Hit_Head` | 0,43 |
  | `Crouch_Fwd_Loop` | 2,00 | `Death01` | 2,40 |
  | `Spell_Simple_Enter` | 0,53 | `Interact` | 2,00 |
  | `Spell_Simple_Idle_Loop` | 2,10 |  |  |

  Sur place (pas de root motion : le code déplace le pion). Sort : `Spell_Simple_Enter` → `Spell_Simple_Idle_Loop` → `Spell_Simple_Shoot`. Le pack n'a **aucun clip de relevé** après `Death01` (ni « get up ») : à faire jouer à l'envers ou en fondu vers `Idle_Loop`. Autres clips du pack non pris (43 au total) : `A_TPose`, `Dance_Loop`, `Driving_Loop`, `Fixing_Kneeling`, `Idle_Talking_Loop`, `Idle_Torch_Loop`, `Jump_Start`/`Jump_Loop`/`Jump_Land`, `PickUp_Table`, `Pistol_*` (6), `Punch_Jab`, `Push_Loop`, `Roll`, `Sitting_*` (4), `Spell_Simple_Exit`, `Swim_*` (2), `Sword_Idle`, `Walk_Formal_Loop` : les ajouter à `CLIPS`.

### Ce que fait le script

- **Pièces** (`CHARS`) : tête du corps de base (triangles dont les 3 sommets sont liés à ≥ 50 % à `Head` + `neck_01` : le reste du corps est sous la tenue, Readme du pack), yeux, sourcils, pièces de tenue du même sexe (corps, bras avec mains, jambes, pieds, capuche, épaulière), cheveux (+ barbe pour `paysan-h`). Une pièce du pack peut avoir 8 influences par sommet : toutes servent à la cuisson, les 4 plus fortes sont gardées.
- **Un squelette par personnage** (`bake`) : chaque pièce est cuite dans la pose de repos de son fichier puis liée au squelette du corps de base de même sexe, matrices de liaison recalculées (les mains des tenues ont des os décalés de 4 mm : sans cuisson elles se déformeraient). Les primitives de même matériau sont fusionnées.
- **Échelle** (`legLength`) : les clips donnent la translation absolue du bassin (mannequin). Les jambes des personnages étant 5 à 7 % plus longues, les pieds s'enfonçaient de 4 à 5 cm à l'arrêt : os et sommets × K (0,935 homme, 0,947 femme) pour ramener cuisse + mollet à la longueur du mannequin. Hauteur des pieds mesurée à mi-clip : `Idle_Loop` 0 à +1,1 cm, `Walk_Loop` +2 cm, accroupi +0,5 à +3,2 cm (le mannequin lui-même : 0).
- **Clips** (`buildAnims`, `reduce`) : rotations de tous les os (quaternions en int16 normalisé), translation du bassin seulement ; translations des autres os retirées (chaque personnage garde ses longueurs d'os), échelles (toutes à 1) retirées ; clés interpolables retirées (écart ≤ 0,002 rad ou 1 mm), piste constante = 1 clé : 42 966 → 8 450 clés. Toutes les données dans une seule vue de tampon. Vérifié sur le mannequin du pack : même hauteur de pieds avec les clips réduits qu'avec les originaux.
- **Compression** (glTF de base, sans extension) : poids en uint8 normalisé, UV en uint16 normalisé quand ils sont dans [0, 1] (yeux de l'homme en flottants), os en uint8.
- **Matériaux** : tenue avec couleur 1024 + ORM 512 (occlusion, rugosité, métal du pack : rivets et boucles métalliques, l'environnement `RoomEnvironment` de `Map3D` les éclaire), double face ; peau rugosité 0,6 ; cheveux = texture grise du pack teintée par `baseColorFactor` (`hairColor` de chaque recette).
- **Textures partagées** dans `public/characters/textures/`, URI relatives, une fois chacune : `Ranger.jpg`, `Peasant.jpg`, `Mage.jpg` (1024), `Ranger_ORM.jpg`, `Peasant_ORM.jpg` (512, l'ORM Ranger sert aussi au magicien), `Skin_Male.jpg`, `Skin_Female.jpg` (1024, peau « Regular » du pack des tenues : même dépliage de tête que le corps de base, sert à la tête et aux mains), `Hair_1.jpg`, `Hair_2.jpg` (512), `Eye.jpg` (256), `Mage_Emissive.png` (1024, PNG à palette 4 couleurs). JPEG partout ailleurs (aucun alpha utile).

### Personnages

| Id | Base | Pièces | Cheveux | Triangles | Taille |
|---|---|---|---|---|---|
| `mage` | femme | Ranger sans épaulière, capuche, recoloré (texture `Mage`) | `Hair_Long`, noir bleuté | 33 764 | 1,30 Mo |
| `rodeur-h` | homme | Ranger tête nue, épaulière | `Hair_SimpleParted`, châtain | 27 107 | 1,01 Mo |
| `rodeur-f` | femme | Ranger, capuche, épaulières | `Hair_Long`, brun | 35 140 | 1,34 Mo |
| `paysan-h` | homme | Peasant | `Hair_Buzzed` + `Hair_Beard`, brun | 19 354 | 0,59 Mo |
| `paysan-f` | femme | Peasant | `Hair_Buns`, roux | 22 120 | 0,75 Mo |

`anims.glb` 0,26 Mo (0,07 Mo gzip) ; `textures/` 11 fichiers, 0,53 Mo ; total 5,8 Mo. Un personnage chargé = son `.glb` + ses 4 à 6 textures + `anims.glb`.

**Magicien** (en attente de validation par l'utilisateur ; ambiance Solo Leveling / SAO, ni chapeau pointu ni barbe) : rôdeuse à capuche, tissu vert → bleu nuit, cuir brun → anthracite, métal en gris froid (`mageTextures`, par teinte et saturation sur la texture Ranger). **Liseré** cyan `#4cc9f0` : bord (3 px à 1024) des zones de tissu du dépliage = bords de la capuche, du gilet, de la ceinture et quelques coutures ; peint en cyan dans `Mage.jpg` et seul allumé dans `Mage_Emissive.png` (`emissiveFactor` 1). Femme : la capuche du pack est faite pour elle (aperçu du pack), silhouette plus fine qui lit « lanceur de sorts » ; `Hair_Long` noir dépasse de la capuche et encadre le visage. **Pas de cape** : la version Standard du pack de tenues n'a que Ranger et Peasant, aucune cape ni manteau long. Bâton : objet `items/baton-mage.glb` (« Bâton de mage »), affiché seulement s'il est équipé (voir `carte.md`, objets portés).

### Vérification

- Dans le script (`check`, three `GLTFLoader` dans Node, textures retirées) : `anims.glb` a 15 clips et aucun maillage ; chaque personnage : aucun clip, maillage skinné à 65 os, `hand_r` et `hand_l` présents, tous les os de toutes les pistes présents, regard vers +Z ; skinning CPU (`getVertexPosition`) à mi-durée de chaque clip : boîte < 3 m, pieds à moins de 2 cm du sol en `Idle_Loop` et de 4 cm en marche, accroupi et `Interact`.
- `--shot <dossier>` : petit serveur HTTP local + Chrome headless (rendu logiciel, profil jetable) sur `scripts/characters.html` ; écrit `personnages.png` (les cinq en `Idle_Loop`) et `mage.png` (visage, trois quarts, dos, `Walk_Loop`, `Spell_Simple_Shoot`).

### Ajouter un personnage

Ajouter une entrée à `CHARS` (sexe `h`/`f`, tenue `Ranger`/`Peasant`/`Mage`, pièces du même sexe, cheveux du même sexe : `Hair_Buzzed`, `Hair_SimpleParted`, `Hair_Beard` homme ; `Hair_Long`, `Hair_Buns`, `Hair_BuzzedFemale` femme), relancer le script, regarder le rendu `--shot`.

## Objets 3D (`public/items/`)

Armes et bouclier tenus en main par les pions 3D (référencés par `src/game/items.ts`). Un `.glb` autonome par objet (textures embarquées), noms fixes.

| Fichier | Source | Taille | Triangles | Dimensions X × Y × Z (m) | Matériaux |
|---|---|---|---|---|---|
| `epee.glb` | Quaternius Fantasy Props MegaKit, `Sword_Bronze` × 0,8, tournée de 90° autour de Y, lame recolorée acier (couleurs par sommet), poignée de cuir gardée | 139,6 Ko | 1 540 | 0,05 × 0,91 × 0,21 | 1 (trim `Props` : couleur 512, normale et ORM 256) |
| `dague.glb` | faite en code (`dagger`) : lame à section losange, garde ronde en fer, poignée de cuir à bourrelets, pommeau | 29,9 Ko | 968 | 0,03 × 0,35 × 0,09 | 2 (métal, cuir), couleurs par sommet |
| `baton-mage.glb` | copie exacte de l'ancien `makeStaff` (bâton fait en code dans `src/ui/pawns.ts`, retiré), fait en code (`staff`) | 6,4 Ko | 78 | 0,11 × 2,00 × 0,11 | 3 (bois, métal, cristal émissif) |
| `arc.glb` | fait en code (`bow`) : arc droit bandé, branches d'if qui s'affinent, poignée de cuir, embouts de corne, corde | 21,8 Ko | 1 050 | 0,03 × 1,30 × 0,15 | 1, couleurs par sommet |
| `bouclier.glb` | Quaternius Fantasy Props MegaKit, `Shield_Wooden` × 0,9 | 137,2 Ko | 1 404 | 0,55 × 0,56 × 0,16 | 3 (trims `Furniture` 512, `Metal` 256, `Props` 128) |

Licence : Fantasy Props MegaKit, version Standard, **CC0**, copiée dans `public/items/License-Quaternius-Fantasy-Props-MegaKit.txt`. Dague, arc et bâton : faits ici, sans source.

**`public/items/` est généré** : ne pas l'éditer. Relancer `node scripts/items.mjs <kit> <outils>` :
- `<kit>` = Fantasy Props MegaKit dézippé (contient `Exports/glTF/` et `License_Standard.txt`), le même que `quaternius/props/` du médiéval ;
- `<outils>` = dossier hors du dépôt où `sharp` est installé (comme pour le médiéval).

Le script vide et réécrit `public/items/`, vérifie la convention (ci-dessous) et affiche chaque objet avec sa taille, ses triangles, sa boîte et la coupe à y = 0. Déterministe : deux exécutions donnent les mêmes octets (vérifié par empreintes SHA-256).

### Convention (pour le code qui accroche les objets)

Identique pour tous les objets : un seul réglage d'accroche par main, aucun par objet.
- **Unités** : 1 unité = 1 m, taille réelle.
- **Origine** = centre du poing fermé (milieu de la poignée).
- **Axe principal** le long de +Y local, pointe / haut vers +Y. Épée et dague : lame vers +Y, pommeau vers −Y. Bâton : cristal vers +Y, prise à 0,85 m du bas de la hampe (comme l'ancien `makeStaff`, sabot compris : 0,92 m sous la main, 1,09 m au-dessus). Arc : prise au milieu.
- **Lames** : plat de la lame dans le plan YZ, tranchants vers ±Z, épaisseur en X. La garde est donc le long de Z.
- **Arc** : corps dans le plan YZ, dos (face extérieure) vers +Z, branches qui reculent vers −Z, corde côté −Z (z ≈ −0,13 m) ; largeur des branches en X.
- **Bouclier** : origine au milieu de la sangle de prise (verticale, le long de Y), face extérieure (umbo) vers +Z, haut vers +Y ; planche de z ≈ 0,02 à 0,16 m.
- **Structure** : un seul nœud (racine de la scène) nommé comme le fichier (`epee`, `dague`, `baton-mage`, `arc`, `bouclier`), qui porte le maillage ; une primitive par matériau ; ni lumière, ni caméra, ni animation.
- **Matériaux** : PBR simples. Trims du kit : `metallicFactor` 1, le métal vient du canal B de l'ORM (acier, cerclage, clous ; bois et cuir à 0), ORM aussi en occlusion, double face. Faits en code : couleurs par sommet (`COLOR_0`) et facteurs.
- **Cristal du bâton** : `emissiveFactor` `#12a6ff` × 1,3 via `KHR_materials_emissive_strength` (lu par le `GLTFLoader` de three). Le halo de l'ancien `makeStaff` n'est pas repris ; la pulsation est faite au rendu (`GLOWS`, `src/ui/pawns.ts`).
- **Repère pour accrocher** (rappel du contrat des personnages) : dans `hand_r` au repos, +Y = vers les doigts, +X = dos de la main, +Z = vers l'avant ; un objet tenu au poing a son +Y le long de ±Z de la main. `grip` (`src/ui/pawns.ts`) place le point de prise à (∓0,035 ; 0,08 ; 0) dans la main, avec une pose par os (`GRIP`, voir `carte.md`).

### Contrôles du script (`check`)

Chaque `.glb` est relu par le `GLTFLoader` de three dans Node (images retirées) : un seul nœud racine au nom du fichier, aucun clip, caméra ni lumière, ≤ 150 Ko, origine dans la boîte. Objets longs : longueur en Y dans la plage attendue (épée 0,85–0,95, dague 0,33–0,38, bâton 1,95–2,05, arc 1,25–1,35), largeur X < 12 cm, pointe vers +Y ; coupe par le plan y = 0 (à moins de 6 cm de l'axe, la corde est ignorée) ≤ 5 cm et centrée à 5 mm près (l'origine est bien dans une poignée). Bouclier : Ø 0,55 m ± 2 cm, face vers +Z. Rendu vérifié à l'œil (Chrome headless, trois vues par objet) : plats des lames dans YZ, corde côté −Z, umbo vers +Z, sangle derrière.

### Armure (`armure-cuir.glb`) : non faite

Demandée comme tenue complète de rechange (un `SkinnedMesh` `tenue` sur le squelette de 65 os des personnages, ≤ 300 Ko). Pas faisable proprement avec les pièces disponibles :
- **Poids** : tenue Ranger seule (corps, bras, jambes, bottes, épaulière, sans peau) 19 300 triangles / 18 400 sommets homme, 23 000 / 22 400 femme, soit ~0,8 et ~0,95 Mo à l'encodage des personnages (les bottes font la moitié). Peasant homme : 9 000 / 6 400, ~0,28 Mo sans texture, mais une tenue de paysan recolorée ne lit pas « armure ». Il faudrait décimer (aucun outil installé, rien à télécharger).
- **Mains et peau** : la tenue ne remplace que la primitive de tenue du personnage, or `paysan-f` a ses mains dans la matière de tenue (elles disparaîtraient) et `paysan-h` a les avant-bras nus dans la primitive de peau (ils traverseraient les manches). Il faudrait séparer mains et avant-bras du personnage (une primitive à part) dans `scripts/characters.mjs`.

## Sprites 2D (`npm run sprites`)

Vue 2D des cartes en tuiles (`Map2D`, voir `carte.md` « Cartes en tuiles en 2D ») : une image vue de dessus par entrée de `TILES`, `public/sprites/<id>.webp`. **`public/sprites/` est généré** : ne pas l'éditer, relancer `npm run sprites` (= `node scripts/sprites.mjs`) après tout ajout ou changement de modèle dans `public/kenney/`, `public/medieval/`, `public/nature/` ou `TILES`. Aucune dépendance en plus : vite (du projet) et Chrome du système.

- `scripts/sprites.mjs` vide `public/sprites/`, lance un vite temporaire sur le port **5181** (`configFile: false`, cache `node_modules/.vite-sprites`, distinct du serveur de dev) qui sert `scripts/sprites.html`, puis Chrome headless (`/usr/bin/google-chrome --headless=new`, ou la variable `CHROME`) avec un profil jetable dans le dossier temporaire (jamais le profil de l'utilisateur) et le rendu logiciel swiftshader. La page renvoie chaque image par `POST /__sprite`, le script l'écrit et affiche taille et « débord » (dépassement du modèle hors de son empreinte, en cases : doit rester ≤ `SPRITE_PAD`, ou ≤ `pad` du modèle), puis tout s'arrête sur `POST /__done`. Durée : quelques minutes (rendu logiciel). Code de sortie 1 si un modèle échoue.
- `scripts/sprites-page.js` (hors bundle de l'app, importe `TILES` et `SPRITE_PX` / `SPRITE_PAD` de `src/ui/tiles2d.ts`) : three, `OrthographicCamera` strictement de dessus (nord en haut, est à droite), `SPRITE_PX` (64) px par case, rendu ×2 puis réduit (bords nets). Sol : 64 × 64 opaque (fond `#2b2721` si le modèle ne couvre pas la case). Objet : (w + 2 × marge) × (d + 2 × marge) cases à rot 0 (marge = `pad` du modèle, sinon 1,25), fond transparent, toits gardés. Lumière fixe : ambiante 0,3, `RoomEnvironment` 0,3 (sans lui le métal PBR rend noir), soleil `#ffe9d0` × 1,7 venant du nord-ouest ; tone mapping ACES. Puis, sur les pixels : murs (`cover: 'total'`, portes, arches) dont le dessus ouvert donne deux traits → trous de ≤ 0,35 case bouchés ligne puis colonne avec la couleur des bords assombrie ; étalonnage terne de la 3D (saturation 0,65 vers le gris chaud `(1,06 ; 1 ; 0,88)`, comme `shadePatch`). WebP qualité 0,86.
- Déterministe : même ordre, même lumière, rendu logiciel, aucun aléa ; relancer donne les mêmes fichiers.
- Taille : 212 sprites, ~493 Kio (budget 3 Mo). Deux exécutions vérifiées identiques octet pour octet.

## Poids des assets

Budget vérifié par `src/data/budget.test.ts`, lancé par `npm test` (vitest, sans dépendance : lecture des en-têtes en Node).

### État des lieux (décembre 2026)

| Dossier de `public/` | Taille totale | .glb | Plus gros .glb |
|---|---|---|---|
| `medieval/` | 8,5 Mio | 74 | `maison-etage.glb` 432 Kio |
| `characters/` | 5,5 Mio | 6 | `rodeur-f.glb` 1 312 Kio |
| `nature/` | 4,0 Mio | 47 | `arbre-tordu-2.glb` 551 Kio |
| `kenney/` (6 kits) | 2,8 Mio | 91 | `modular-dungeon-kit/room-small.glb` 403 Kio |
| `sprites/` | 0,5 Mio | 0 (212 .webp) | — |
| `sounds/` | 0,4 Mio | 0 | — |
| **Total** | **21,8 Mio** | **218** (17,1 Mio de .glb) | |

Textures séparées (.jpg/.png hors sprites) : ~3,8 Mio, toutes ≤ 1024 px. Aucune image n'est embarquée dans les .glb (elles pointent toutes vers des fichiers `textures/` partagés). Aucun `.zip` dans `public/` (le test échoue s'il en apparaît un : tout ce qui est dans `public/` est copié tel quel dans `dist/` et servi).

### Budgets

| Quoi | Budget |
|---|---|
| `public/items/` objet, arme | 150 Kio par .glb |
| `public/items/armure-*` | 300 Kio par .glb |
| `public/monsters/` | 1 Mio par .glb |
| `public/characters/` | 1,5 Mio par .glb |
| Décor : `medieval/`, `kenney/`, `nature/` et tout autre dossier | 500 Kio par .glb |
| Toute texture (.png/.jpg/.webp/.ktx2 de `public/`, et image embarquée dans un .glb) | 1024 px de côté max |

Le poids d'un .glb est la taille du fichier : les textures partagées (fichiers à part) ne comptent pas dedans, elles sont vérifiées comme fichiers. Les sprites 2D (`public/sprites/`) sont des images séparées (une par tuile, pas un atlas) : ils suivent la règle des 1024 px comme les autres textures (le plus grand fait 614 px).

### Comment marche le test

- Parcourt tout `public/` (un dossier absent, comme `items/` ou `monsters/` tant qu'ils n'existent pas, ne gêne pas).
- `glbBudget(chemin)` donne le budget selon le dossier ; `imageSize(octets)` lit largeur × hauteur dans l'en-tête PNG, JPEG (marqueur SOF), WebP (VP8 / VP8L / VP8X) ou KTX2 ; `glbImages(octets)` lit le chunk JSON du .glb et, pour chaque image en `bufferView` (ou `data:`), mesure l'image dans le chunk BIN. Un format d'image non reconnu fait aussi échouer.
- `EXCEPTIONS` (en tête du test) : fichier → poids (`octets`) ou côté (`px`) toléré + raison. Un fichier listé passe jusqu'à cette valeur et échoue s'il grossit ; tout nouveau dépassement échoue.
- Exception actuelle : `nature/arbre-tordu-2.glb`, 563 892 octets (551 Kio > 500 Kio) : modèle Quaternius brut, ~31 000 sommets non compressés.

### Pour plus tard (non appliqué : demande des dépendances)

- **Compression de géométrie** avec `gltf-transform` (`@gltf-transform/cli`, hors bundle) : `meshopt` (+ quantification) divise en général les .glb par 3 à 5 (17 Mio → ~4-5 Mio), décodeur léger (`MeshoptDecoder` de three, ~20 Ko) et rapide, compatible animations (bon choix pour `characters/`). `Draco` compresse un peu plus la géométrie statique (÷ 5 à 10) mais décodeur WASM ~300 Ko et décodage plus lent ; ne compresse pas les animations.
- **Textures KTX2/Basis** (`gltf-transform uastc`/`etc1s` ou `toktx`) : sur disque, à peu près le même poids que les JPEG actuels (ETC1S un peu moins, UASTC plus) ; le gain est en **mémoire GPU** et au chargement : une 1024² RGBA décompressée occupe ~5,3 Mo avec mipmaps, en KTX2 ~0,7 à 1,4 Mo (÷ 4 à 8), sans décodage JPEG sur le fil principal. Demande `KTX2Loader` + transcodeur Basis (~500 Ko WASM).
- Après compression, abaisser les budgets ci-dessus en conséquence.
