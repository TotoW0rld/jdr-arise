# Design

Code : `src/index.css` (thème + classes), `src/ui/kit.tsx` (composants de base), `index.html` (polices).

## Direction artistique

Esprit « fenêtres Système » (SAO / Solo Leveling) **sobre** : panneaux sombres translucides, liseré fin, deux coins marqués, titres en petites capitales espacées. Pas d'effets néon chargés. PV/MP/XP/Niveau toujours lisibles d'un coup d'œil.

## Polices

`Rajdhani` (texte, `font-sans`), `Share Tech Mono` (chiffres, codes, `font-mono`). Chargées depuis Google Fonts dans `index.html`.

## Couleurs (`@theme` dans `index.css`)

| Token Tailwind | Valeur | Usage |
|---|---|---|
| `accent` | `var(--accent)` | Teinte de classe (défaut `#7cc7ff`) |
| `hp` | `#ef5777` | PV, dégâts, danger |
| `mp` | `#4cc9f0` | Mana |
| `gold` | `#e9c46a` | Or, points d'évolution, avertissements |
| `ink` | `#07090e` | Fond de page |
| `panel` | `#0b0f17` | Fond des fenêtres |
| `line` | `#232b3a` | Bordures |
| `dim` | `#7b8798` | Texte secondaire |

Tour actif (initiative, carte) : `#ffd166` (`TURN_COLOR` dans `src/ui/map.ts`). Monstres : `#e5484d` (`MONSTER_COLOR`).

Décor de carte (mêmes teintes en 2D `Map2D.tsx` `PROP_ICON` et en 3D `Decor3D.tsx`) : feuillage `#2f6b3a` / `#3d8a4a`, tronc `#5a3d26`, rocher `#7a7f87`, pierre de muret `#8a8478`, bois de caisse `#8b5a2b`, mur `#5c6270`, colonne `#b9b4a8`, eau `#3f9bd6` (45 % en 2D, 50 % en 3D), bout de bûche `#a07850`, buisson rouge `#b8433a` (sur feuillage `#2f6b3a`). Liseré de couvert en 2D : or (`gold`) à 75 %, pointillé = partiel, plein = total. Sol neutre du mode scène 3D : `#1a1f29`.

Ambiance des cartes en tuiles (3D, `Map3D.tsx`, détail et valeurs dans `carte.md`) : médiéval terne et usé. Décor désaturé (65 % de la saturation, vers un gris chaud `(1,06 ; 1 ; 0,88)`), pions et étiquettes restent vifs. Soleil bas et chaud `#ffe9d0`, ombres longues et douces. Nuit : lanternes, bougies et feux orange `#ff9a4a` qui scintillent, vision des joueurs bleutée `#cfd8ff`. Vignettage léger vers le fond `#05070b`, de nuit seulement (de jour il assombrissait le ciel). Ciel et brume (`SKY`, `horizon.ts` ; détail dans `carte.md`), la brume = le ciel à l'horizon : plein jour, zénith `#5d82ad`, bande basse `#c2cdd3`, brume légère bleutée `#a9b6be`, soleil `#fff1d8` (halo `#5c4e3a`) ; pénombre (crépuscule), zénith `#1d2540`, lueur basse `#9c6342`, brume chaude sombre `#352a29`, soleil couchant `#ffb070` (halo `#b8653a`) ; grotte (nuit), zénith `#03050a`, bande `#0a0f1b`, brume presque noire `#06080d`, lune et étoiles blanc bleuté. Joueur de nuit : brume et bas du ciel au noir du masque `#05070b`. Horizon (non éclairé, éclairage fixe calé sur le soleil `#ffe9d0` et l'ambiance du mode) : herbe `m-herbe` et collines basses (pentes au soleil plus claires), eau teinte `n-eau`, forêt de sapins sombres `#33422e` / `#3b4a33` (troncs `#4a3a2a`) virant à l'olive. Modèles Kenney du Nature Kit (couleurs unies) ramenés aux teintes ternes du médiéval : herbe olive grisé, eau gris-bleu-vert sombre, feuillages mousse / sapin / roux, bois brun gris (table dans `donnees.md`, `NATURE_COLORS`).

Cartes en tuiles en 2D (`Map2D.tsx`, sprites de `scripts/sprites.mjs`, détail dans `carte.md`) : même esprit, sans 3D à l'exécution. Sprites vus de dessus, toits gardés, éclairés une fois pour toutes du nord-ouest (soleil `#ffe9d0` : pentes de toit ouest/nord claires), étalonnage identique à la 3D (saturation 0,65 vers le gris chaud `(1,06 ; 1 ; 0,88)`). Murs : le dessus ouvert des murs est bouché à la génération (trait plein). Ombre portée douce vers le sud-est (noir chaud à 42 %, longueur selon la hauteur de l'objet, 0,45 case au plus). Grille sombre fine `rgba(16,12,8,.25)`. Nuit : halo orange `#ff9a4a` additif discret (30 % au centre) autour des lumières visibles. Pions, anneaux et étiquettes inchangés (vifs).

Pastilles de skin de dés (`DiceSkinPicker.tsx`, `SKIN_SWATCH`) : un dégradé à 135° par skin (classique ivoire, acier gris, obsidienne violet noir, cristal bleu, système `#7cc7ff`→bleu nuit, monarque violet, or, givre bleu pâle, flamme jaune→rouge). Pastille actuelle : liseré et halo `accent`.

Skins de dés 3D (`SKINS` dans `src/ui/dice.ts`, détail dans `carte.md`) — bord / plaque du chiffre / chiffre (contraste chiffre-plaque ≥ 4,5, testé) : classique `#1a2231` / chiffre or `#e9c46a` ; acier `#7d858f` / `#c3c9d0` / `#1b2027` gravé, étincelles `#fff2c0` → `#ff7a1a` ; obsidienne `#09080c` / `#141118` / `#ffb08a`, veines `#d0301c`, halo `#ff3a1a` ; cristal de mana `#2a6fd0` (50 %) / `#0f3270` / `#eef8ff`, halo `#4cc9f0` ; Système `#06142a` (35 %) / `#081a33` / `#cdeeff`, grille `#4cc9f0`, arêtes `#7cc7ff` ; Ombre du Monarque `#0e0818` / `#1c1232` / `#ece0ff`, volutes `#6a32b8`, halo `#8a4dff` ; or royal `#b0841f` / `#ecc35a` / `#3a2408` gravé ; givre `#8fc6ea` / `#e2f4ff` / `#0d2a4a` ; flamme `#4a0c04` / `#6e1606` / `#fff1b0`, feu `#ffd166` → `#d1361b`. Pastilles du sélecteur : `SKIN_SWATCH` (dégradés CSS, même fichier). Bandeaux de résultat (`BANNER`, `Dice3D.tsx`) : fenêtre `.sys`, petit titre « SYSTÈME » en capitales espacées, texte `text-3xl` gras sur une ligne, entrée en resserrant l'espacement des lettres. « RÉUSSITE CRITIQUE » : accent `#7cc7ff`, texte `#e6f6ff`, lueur `#4cc9f0`. « ÉCHEC CRITIQUE » : accent rouge sombre `#c2414b`, texte `#ffdcd8`, lueur `#8f1d24`. Échec : fumée rouge `#b01c1c` → `#2a0505`.

### Teinte de classe

`--accent` est posé sur la racine de `Game.tsx` à partir de `CLASSES[classId].accent` (extrait de la fiche) : Assassin `#ff6b35`, Guerrier `#e8a020`, Healer `#00e896`, Magicien `#00d4ff`, Ranger `#7fff6b`. `--color-accent` est déclaré dans `@theme inline` pour que `text-accent`, `border-accent`… suivent cette variable.

## Classes CSS (`@layer components`)

| Classe | Rôle |
|---|---|
| `.sys` | Fenêtre Système (fond, liseré teinté, coins `::before/::after`) |
| `.sys-title` | Barre de titre d'une fenêtre |
| `.btn`, `.btn-on`, `.btn-danger` | Boutons (actif / destructif) |
| `.input` | Champs de saisie |
| `.label` | Petit libellé en capitales |

Bandeau d'outil carte actif (`GmPanel`) : liseré `accent`, fond `accent` 10 % (`bg-accent/10`), `<kbd>` Échap en `font-mono`.

Accueil (`Lobby.tsx`, aucune nouvelle couleur : `accent`, `hp`, `mp`). Seuls `transform`/`opacity` bougent en boucle ; tout s'arrête sous `prefers-reduced-motion`.

| Classe | Rôle |
|---|---|
| `.sys-bg` | Calque fixe du fond animé (enfants en `position: absolute`) |
| `.sys-glow` | Lueur radiale `accent` 20 %, pulsée (`sys-pulse`, 6 s) |
| `.sys-floor` | Sol quadrillé en perspective (`::before`, cases 48 px, trait `accent` 30 %), défile vers l'avant (`sys-scroll`, 3,2 s), fondu en haut par masque |
| `.sys-scanlines` | Lignes de balayage blanches 2,5 % + vignettage noir |
| `.sys-in` | Apparition : fondu + révélation de haut en bas (`clip-path`), délai `--d` |
| `.sys-scan` | Trait `accent` lumineux qui balaie une fenêtre `.sys` à son apparition (même `--d`) |
| `.sys-letter` | Lettre du titre qui tombe floutée puis se fixe, délai `--d` |
| `.sys-glitch` | Lueur `accent` du titre + glitch bref toutes les 7 s (décalage `hp` / `mp`) |
| `.sys-caret` | Curseur `_` clignotant après le texte |

Infobulle riche et recharge des dés (aucune nouvelle couleur : `accent`, `hp`, `mp`, `gold`) :

| Classe | Rôle |
|---|---|
| `.tip` | Infobulle `Tip` (avec `.sys`) : `position: fixed`, rendue dans `<body>` (portail), 16 rem, ombre portée, `z-index` 60, cachée (`visibility`) tant que `Tip` ne l'a pas placée |
| `.roll-cd` | Jauge de recharge des dés : trait `accent` 2 px qui se vide (`transform: scaleX`, durée `--cd` = `ROLL_COOLDOWN_MS`), par paliers sous `prefers-reduced-motion` |

Pastille « 3D » d'un objet à modèle 3D (`Mark3D`, `Sheet.tsx`) : `font-mono` 10 px, liseré `accent` à 60 %, texte `accent` (aucune nouvelle couleur).

## Composants de base (`kit.tsx`)

`Win {title?, right?}` fenêtre · `Btn {on?, danger?}` bouton · `Bar {value, max, color, label?, slim?}` jauge (rôle `meter`) · `Modal {title, onClose?, wide?}` · `readFile(file, 'text'|'dataURL')` · `download(nom, data)` · `Tip {id, tip, onOpen?, className?}` infobulle riche immédiate (survol + focus, Échap ferme), placée au-dessus du déclencheur (dessous si pas la place) et recalée dans la fenêtre, recopie `--accent` du déclencheur ; le déclencheur porte `aria-describedby={id}` · `ModelField {label, model?, onChange}` import/retrait d'une figurine `.glb` (`addModel`, 5 Mo max ; erreur en `role="alert"`), utilisé par le panneau MJ et la fiche.

## Conventions

- Toujours réutiliser `Win`/`Btn`/`Bar`/`Tip` plutôt que recréer un style.
- Accessibilité : `aria-label` sur les boutons-icônes, `role="tablist"/"tab"` pour les onglets, `role="alert"` pour les erreurs.
- Confirmations (`confirm()`) avant toute action destructive (supprimer, quitter, repos long).
