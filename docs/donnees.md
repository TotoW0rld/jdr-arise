# Données : fiches, extraction, Drive

Code : `fiches/`, `scripts/extract-classes.mjs`, `src/data/classes.json` (généré), `importCharacter` dans `src/game/rules.ts`.
Modèles 3D des cartes en tuiles : `scripts/kenney.mjs`, `public/kenney/` (généré), `src/game/tiles.ts` (catalogue `TILES`), `src/game/sampleVillage.ts`, `src/game/tiles.test.ts`.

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

**Ce qui est copié** : une sélection de 78 modèles (~2,5 Mo de `.glb`, 2,6 Mo avec textures et licences) sur ~610, pour les cartes village (étage de la tour), extérieur (forêt, lac) et donjon : sols, murs et portes, maisons, arbres, rochers, buissons, étals, fontaine, clôtures, escaliers, ponton, couloirs et salle de donjon. Les packs complets pèsent des dizaines de Mo : seul ce qui sert est servi aux joueurs. Aucun des quatre packs n'a de tonneau, caisse, coffre ni torche murale (substituts : `n-jarre`, `n-bois`, `v-lanterne`, `n-feu`).

**`public/kenney/` est généré** : ne pas l'éditer, relancer `node scripts/kenney.mjs <dossier>` où `<dossier>` contient les quatre packs dézippés (`fantasy-town-kit/`, `nature-kit/`, `castle-kit/`, `modular-dungeon-kit/`). Le script vide et réécrit `public/kenney/`, puis affiche chaque modèle avec sa taille et sa boîte englobante (à comparer à l'empreinte du catalogue).

### Ce que fait le script

`build` réécrit chaque modèle (ou assemble plusieurs pièces) en un `.glb` normalisé, sans dépendance :
- **Échelle** : 1 case = 1 unité. Fantasy Town, Nature et Castle sont déjà à 1 unité par case (une dalle fait 1 × 1, un mur du village 1 de haut, un rempart 1,31). Le Modular Dungeon Kit est à **4 unités par case** (dalle 4 × 4, murs 4,15 de haut) : échelle 0,25.
- **Hauteur** : posé sur y = 0. Le sol du Nature Kit est à y = −0,05 dans le pack : relevé de 0,05. Chemins et eau du Nature Kit restent 0,05 plus bas que l'herbe (comme dans le pack).
- **Origine au centre de l'empreinte** (en x et z). Murs, clôtures, haies : le pack les pose sur le bord +x de la case ; ils sont recentrés dans leur case et tournés pour courir le long de x, face avant (porte, volets) vers +z.
- **Avant = +z (sud) à rot 0** : porte des maisons, face des murs, bas des escaliers (on monte vers le nord). Couloir droit : murs au nord et au sud (passage est‑ouest) ; angle : murs au sud et à l'est ; T : mur au sud ; cul‑de‑sac : ouvert à l'est. Ces sens viennent d'une analyse des sommets, pas d'un rendu : à confirmer à l'œil.
- **Métal à 0** sur tous les matériaux : le Nature Kit (export UniGLTF, couleurs unies) a `metallicFactor: 1`, rendu presque noir sans carte d'environnement.
- **Assemblages** (`house`, tour) : maisons du village construites avec les pièces modulaires du Fantasy Town Kit (murs posés sur le bord des cases, porte au milieu de la façade sud, toit pyramidal étiré sur l'empreinte) : `maison-pierre` 2 × 2, `maison-bois` 2 × 2 à étage, `maison-longue` 3 × 2, `grande-maison` 3 × 3 ; `tour` du château = base + étage à fenêtres + toit. Une pièce répétée partage ses maillages dans le fichier.
- **Rives** : un sol ne tourne pas (`tiles` ne stocke que l'id), d'où une variante par côté (`rive-n/e/s/o`, terre du côté nommé) et par coin extérieur (`rive-no/ne/se/so`).
- Animations ignorées (portes du donjon figées fermées).

### Textures

Les `.glb` des packs Fantasy Town, Castle et Dungeon référencent une texture **externe** `Textures/colormap.png` (une par pack, 7 à 28 Ko ; le Nature Kit n'a que des couleurs unies). Choix : garder la référence externe et copier `colormap.png` au même chemin relatif (`public/kenney/<pack>/Textures/colormap.png`). Le chargeur glTF résout l'URI par rapport à l'URL du `.glb`, donc ça marche servi par Vite depuis `public/` avec `base: './'`, et la texture est téléchargée une fois par pack au lieu d'être embarquée dans chaque fichier. Le script vérifie que chaque image référencée existe. Vérifié : les 78 fichiers se chargent avec le `GLTFLoader` de three côté Node (images résolues vers des fichiers présents).

Côté rendu : charger avec `import.meta.env.BASE_URL + def.file` ; un `.glb` chargé depuis un blob perdrait sa texture.

### Catalogue (`src/game/tiles.ts`)

`TILES` : une ligne par entrée, contrat `TileDef`. Ids préfixés par catégorie (`v-` village, `n-` nature, `c-` château, `d-` donjon), **stables** (ils sont dans les sauvegardes : ne pas renommer). `kind: 'sol'` = 1 × 1, sans rotation, peint au pinceau (`MapDef.tiles`) ; `kind: 'objet'` = posé avec `rot` (quarts de tour), empreinte `w` × `d` en cases avant rotation (rot impair : échangées), `(x, y)` = coin haut‑gauche de l'empreinte. Le modèle se place au centre de l'empreinte : `(x + w'/2, 0, y + d'/2)` en coordonnées de la carte 3D. Rotation conseillée : `rotation.y = −rot × π/2` (sens horaire vu de dessus, nord en haut). `scale`/`y` : inutilisés (tout est normalisé dans le fichier), réservés à une retouche sans relancer le script. Quelques modèles débordent légèrement de leur empreinte (toits, arbres, rochers) : c'est voulu.

`sampleVillage()` (`src/game/sampleVillage.ts`) : « Village de l'étage 1 », 24 × 18, fait à la main (place pavée et fontaine, 6 maisons, étals, lanternes, lac au sud avec ponton et barque).

`src/game/tiles.test.ts` vérifie : ids uniques, fichiers présents dans `public/`, champs valides, et que `sampleVillage` n'utilise que des ids connus du bon `kind`, sans objet hors grille ni chevauchement.

### Ajouter un modèle

1. Choisir dans le `Preview.png` / `Previews/` du pack ; mesurer avec le script (ou ajouter la recette et lire sa ligne de sortie).
2. Ajouter une recette dans `RECIPES` de `scripts/kenney.mjs` : `one(pack, 'nom-kenney', { s, r, center })` ; `center: true` pour une pièce posée sur un bord, `r` pour remettre l'avant vers +z.
3. Relancer `node scripts/kenney.mjs <dossier>` et vérifier la boîte affichée.
4. Ajouter la ligne dans `TILES` (`w`/`d` = boîte arrondie en cases, `height` = y max), puis `npm test`.
