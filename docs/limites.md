# Limites connues et pistes

Recenser ici chaque `// shortcut:` du code (chercher `grep -rn "shortcut:" src`). Retirer la ligne quand c'est corrigé.

## Raccourcis marqués dans le code

| Où | Limite | Quand l'améliorer |
|---|---|---|
| `src/ui/dice.ts` `totalText` | Avantage / désavantage : le moteur n'envoie que `dice.kept`, le mot affiché sous les dés se déduit des valeurs ; à égalité (ex. 9 / 9) aucun mot | Si le moteur ajoute le type (`adv`) à `LogEntry.dice` |
| `src/ui/Dice3D.tsx` `RollView` | Un nombre de faces sans modèle (hors d4–d20 et d100) n'affiche aucun dé, seul le journal donne le résultat | Si ces dés servent en jeu (ajouter une pastille) |
| `src/game/vision.ts` `isVisible` | Pas de murs ni de ligne de vue, seule la distance compte | Si les cartes ont des couloirs/murs importants |
| `src/game/types.ts` `PROPS` | Couvert visuel seulement, n'affecte ni la vision ni le combat | Si les règles de couvert sont jouées |
| `src/game/reducer.ts` `viewFor` | Les monstres, décor et objets cachés (brouillard, obscurité, zones d'exploration verrouillées) restent dans l'état envoyé aux joueurs (masqués au rendu) | Si la triche devient un sujet |
| `src/net/session.ts` (hello) | Identité = pseudo, sans mot de passe : quiconque tape le pseudo d'un joueur connecté prend sa place (reconnexion) | Si la partie sort du cercle d'amis |
| `src/net/storage.ts` (`savedHost`) | À la reprise, un hôte qui jouait en « Joueur » avec un MJ distant reprend l'identité de ce MJ (on privilégie le MJ pour réparer les sauvegardes où l'hôte avait pris la fiche d'un joueur) | Si des hôtes jouent sans être MJ : enregistrer l'hôte à part |
| `src/net/ice.ts` | Identifiants TURN visibles dans le bundle (site statique sans serveur) : n'importe qui peut les réutiliser et consommer le quota | Si le quota est abusé : identifiants temporaires servis par une petite fonction (API du fournisseur TURN) |
| `src/net/session.ts` (hello) | Toutes les images de carte et figurines sont envoyées à la connexion | Si les parties ont beaucoup de cartes |
| `src/net/session.ts` (réception `asset`) | Pas de quota de figurines : un joueur peut envoyer autant de `.glb` de 5 Mo qu'il veut (mémoire de l'hôte, sauvegarde si référencées) | Si un joueur en abuse |
| `src/ui/autoDecor.ts` `detectDecor` | Détection du décor approximative, par couleurs seulement (pas de formes) : planches rouges prises pour des buissons, gravier pour des rochers, etc. Le MJ corrige au pinceau | Si les cartes importées sont très variées (seuils par carte, ou vraie reconnaissance de formes) |
| `src/ui/Decor3D.tsx` `Props3D` | Un mesh par pièce de décor (pas d'`InstancedMesh`) | Si une carte dépasse quelques centaines d'éléments de décor |
| `src/ui/Map3D.tsx` (toile du mode scène) | En mode scène, la toile de fond verticale n'est pas couverte par le masque d'obscurité : seul l'éclairage l'assombrit | Si le mode scène sert en pénombre/grotte (masquer ou noircir la toile pour les joueurs) |
| `scripts/characters.mjs` `buildCharacter` | 19 000 à 35 000 triangles par personnage (bottes du rôdeur : 9 000), sans niveau de détail | Si les i/s baissent avec beaucoup de pions : décimer, ou retirer bottes/brassards |
| `scripts/characters.mjs` `buildCharacter` (échelle K) | Pieds à ±2 cm du sol à l'arrêt, jusqu'à +3 cm accroupi ou en marche (os des jambes pas exactement proportionnels au mannequin des clips) | Si ça se voit de près : caler les pieds en code (IK ou décalage par clip) |
| `scripts/characters.mjs` (textures) | Personnages sans carte de normales ni rugosité de peau (relief peint dans la couleur du pack) | Si la vue rapprochée paraît plate : normales en 512 |
| `scripts/items.mjs` (`trim`) | Objets du kit (épée, bouclier) : normales des trim sheets réduites à 256 px (biseaux un peu flous de très près) pour tenir 150 Ko | Si la vue rapprochée le demande : normales en 512 (budget à relever) |
| `src/ui/pawns.ts` `GRIP` (casque) | Os `head` prévu pour le casque (`HOLD`) mais sans pose calée (identité) : aucun modèle de casque | Au premier modèle de casque |
| `src/ui/pawns.ts` `GRIP` (prise) | Une pose d'objet par os, calée sur l'attente (bâton, arc, bouclier verticaux) : `Sword_Attack` est faite pour une prise le long de ±Z de la main, la lame balaie vers l'avant au lieu de trancher en diagonale | Si le coup d'épée se voit mal : pose par clip, ou clips d'arme dédiés |
| `src/game/items.ts` `ITEM_MODELS` | Pas d'armure 3D : la tenue Ranger pèse 0,8–0,95 Mo (budget 300 Ko) et la remplacer ferait disparaître les mains de `paysan-f` (dans le maillage de tenue) | Séparer mains et avant-bras dans `scripts/characters.mjs`, puis simplifier/compresser une tenue (meshopt) |
| `scripts/kenney.mjs` (`build`) | Animations des modèles ignorées : les portes du donjon restent figées fermées | Si une porte doit s'ouvrir en jeu |
| `scripts/kenney.mjs` (rives) | Pas de coin intérieur de rive (`ground_riverCornerSmall`) : un lac concave garde un angle droit | Si l'éditeur de cartes en tuiles en a besoin |
| `src/game/reducer.ts` `blockedCells` | Couloirs et salle du donjon franchissables en entier : les murs internes au modèle ne bloquent pas les pions | Si les donjons en tuiles servent en jeu (découper l'empreinte en cases sol/mur selon la rotation) |
| `src/ui/Map3D.tsx` `Lamp` | Hauteur et décalage branchés (`TileDef.lightY`, `lightOff`) ; reste : avec ombre, une géométrie à plus de 0,4 du point lumineux (hotte de cheminée) peut boucher la lumière | Si un objet éclaire mal : ajuster `lightY`/`lightOff` de l'objet |
| `src/ui/Map3D.tsx` (lumières) | Pool fixe de 8 lumières 3D (les plus proches des pions) et 2 ombres de lumière : une carte très éclairée perd les halos lointains (la visibilité, elle, ne change pas) | Si une grande taverne en a besoin ou si le GPU suit |
| `src/ui/Tiles3D.tsx` `Instances` | Objets instanciés : un `InstancedMesh` par partie de modèle couvre tous les objets montés de ce modèle (sphère englobante large : pas d'élimination hors champ par objet, pas de tri avant-arrière, plus de surdessin) ; le sol est regroupé et ses matrices recalculées à chaque changement de `map.tiles` | Si le GPU sature en sommets ou en surdessin : un groupe par bloc ; si peindre le sol rame |
| `src/ui/Tiles3D.tsx` `Tiles3D` (blocs) | Vue rasante (un coin de l'écran au-dessus de l'horizon) : aucun tri, tous les blocs d'objets sont montés | Si une grande carte rame caméra basse : borner le rayon à la fin de la brume (`Haze`, `fog.far`) |
| `src/ui/Map3D.tsx` `shadowSlots` | Grande carte (`BIG_MAP`) : aucune ombre de lampe (mesuré avant instanciation : 2 cubes d'ombre = 37 → 51 i/s joueur, 15 → 29 MJ de nuit sur le grand village ; les ombres sont maintenant à la demande, mais chaque pas de l'ombre glissante du soleil recalculerait aussi les cubes) | Si les lampes ont leur propre déclencheur d'ombre (ou si la mesure le permet) |
| `src/ui/Map3D.tsx` `SunFollow` | Grande carte : ombre du soleil seulement sur 40 × 40 cases autour de la cible des contrôles (MJ dézoomé, horizon : pas d'ombre au-delà) | Si ça se voit : ombres en cascades |
| `src/ui/pawns.ts` `Motion.step` (ombres) | Pion qui marche : ombre recalculée une image sur quatre (~15/s ; recalcul de la carte d'ombre du grand village 5–8 ms), en retard d'1/8 de case en marche, 1/4 en course | Si ça se voit : ombre propre aux pions (disque au sol ou lumière dédiée) |
| `src/ui/pawns.ts` `Motion.step` (attente) | Pion animé à l'arrêt : son ombre n'est pas recalculée (figée sur la pose du dernier recalcul) | Si ça se voit de près : recalcul lent (1–2/s) quand des pions animés sont à l'écran |
| `src/ui/pawns.ts` `Motion.step` (mixers) | Tous les mixers avancent à chaque image, même pour un pion hors champ | Si beaucoup de pions : sauter ceux hors du frustum |
| `src/ui/Map3D.tsx` `pickable` | 3D joueur, carte à zones : un pion vu par le moteur (`seenTokens`) mais dans une autre zone que celle affichée n'est pas sélectionnable ; il reste contourné par le chemin et sa case n'a pas d'aperçu, ce qui l'indique (la 2D, elle, l'affiche) | Si la 2D cache aussi les autres zones : filtrer `seen` comme `shown` et laisser l'hôte tronquer |
| `src/ui/Pawn3D.tsx` `CLIP_NAMES` | Vitesse des clips non calée sur `WALK_SPEED` (pieds qui glissent un peu) | Caler `timeScale` sur la vitesse si ça se voit |
| `src/ui/Map2D.tsx` (caméra qui suit) | La caméra 2D du joueur vise la position d'état (arrivée) et pas le pion qui glisse le long du chemin | Si l'écart se voit sur les longs trajets |
| `src/ui/Map3D.tsx` `fromZone` | Fondu de zone : une seule zone quittée gardée montée ; aller-retour A → B → A pendant les 0,5 s du fondu : les objets de B disparaissent d'un coup (le masque, lui, fond) | Si ça se voit : garder la liste des zones en cours d'effacement |
| `src/ui/Horizon3D.tsx` `Horizon3D` | Herbe médiévale (`m-herbe`) autour de toute carte en tuiles, même un village Kenney | Si ça jure : prendre le sol le plus fréquent du bord |
| `src/ui/Horizon3D.tsx` `Horizon3D` | L'horizon ne reçoit pas d'ombre : l'ombre d'un arbre du bord s'arrête au bord de la carte | Si ça se voit et que la mesure le permet |
| `src/ui/Horizon3D.tsx` `treeGeometry` | Forêt lointaine en sapins low-poly (cônes), pas d'imposteurs rendus depuis les arbres Quaternius | Quand la vue à la première personne les montrera de près |
| `src/ui/Horizon3D.tsx` `horizonMaterial` | Horizon non éclairé : éclairage fixe par sommet (soleil + ambiance du mode), pas de halo des lampes ni de reflet d'environnement au-delà de la carte (MJ de nuit : une lanterne au bord n'éclaire pas l'herbe hors carte) | Si ça se voit et que le GPU suit |
| `src/ui/Map3D.tsx` (horizon) | Joueur de jour sur une carte à zones ou à brouillard : l'horizon (et l'eau du bord) se voit au-delà des zones cachées et montre le bord de la carte | Si ça gâche la découverte : masquer l'horizon côté joueur comme de nuit |
| `src/ui/Map2D.tsx` (masque) | Pas de fondu au déblocage d'une zone en 2D (cartes image et en tuiles ; la 3D en a un) : la zone apparaît d'un coup | Si le saut gêne en jeu |
| `src/ui/tiles2d.ts` `mapBlocks` | Côté joueur, seuls les objets ancrés en zone verrouillée sont retirés du fond 2D : un objet sous le brouillard du MJ déborde encore (marge de sprite `SPRITE_PAD` 1,25 case, jusqu'à ~4 cases pour les houppiers d'arbres via `TileDef.pad` ≤ 4,3, plus l'ombre) sur les cases révélées voisines | Si le MJ cache des bâtiments au brouillard : filtrer aussi `revealed` |
| `src/game/ranges.ts` `SKILL_RANGE` | Portées des compétences déduites des descriptions (aucune valeur chiffrée dans les fiches ni au Drive), défaut 6 | Quand le MJ fixe les portées : remplir la table |
| `src/game/items.ts` `ITEM_PRESETS` | Portées des armes non chiffrées au Drive (1 contact, 6 « longue portée ») | Si le Drive ou le MJ donne des portées |
| `scripts/sprites-page.js` `closeGaps` | Murs vus de dessus : les trous de ≤ 0,35 case entre pixels opaques sont bouchés (un vrai interstice étroit le serait aussi) | Si un sprite de mur ou de porte en est abîmé : capot géométrique sur le modèle |

## Autres limites

- Effets de zone, dégâts sur la durée, boucliers, contres, pourcentages : journalisés, pas appliqués (le MJ ajuste les PV).
- XP de fin de combat partagée à parts égales (division entière) ; un joueur resté à 0 PV tout le combat en reçoit aussi (il est dans l'ordre d'initiative).
- Combat : un joueur qui choisit sa fiche ou un monstre posé après le début du combat n'est pas dans l'ordre d'initiative (le joueur ne peut ni agir ni se déplacer jusqu'à `endCombat`).
- Portée : distance à vol d'oiseau en 4 directions, sans ligne de vue ni obstacle. Une AoE ne touche que la cible choisie.
- Cooldown des jets (`roll`) mesuré à l'horloge de l'hôte, pas à celle du joueur : le décompte affiché côté joueur peut différer de quelques centaines de ms.
- Pas de serveur TURN : certains réseaux (entreprise, 4G) peuvent bloquer le pair‑à‑pair. Le relais de signalisation PeerJS public doit être joignable.
- L'onglet de l'hôte doit rester ouvert pendant la partie.
- Carte 3D plate (pas de relief).
- Décor 3D : la transparence « cache un pion » teste seulement la distance de trois points de l'axe vertical de l'élément au segment caméra → pion (un mur long peut cacher un pion sans s'estomper).
- 3D joueur, carte à zones : il ne voit que la zone de son pion ; passage dans une autre zone en fondu de 0,5 s (modèles préchargés), les pions des autres joueurs basculent d'un coup. La 2D, elle, montre toutes les zones débloquées.
- 3D : la `pointLight` du tour actif est toujours montée (intensité 0 hors tour actif visible) pour garder un nombre de lumières constant : une lumière de plus par fragment, même en plein jour hors combat.
- 2D, cartes en tuiles : un objet ancré dans une zone verrouillée n'est pas dessiné, même s'il déborde sur une zone débloquée (la 3D le montre si une case de son empreinte est visible).
- Décor à `size` > 1 (grand arbre 3×3 de la détection) : un élément = une case d'ancrage. Un joueur le voit si la case d'ancrage est visible (`shownProps`) et le pinceau ne gomme que cette case.
- Mode scène 3D : toile de fond plane (pas incurvée), sans brouillard propre ; le brouillard ne couvre que le sol.
- Figurines `.glb` compressées Draco : le décodeur vient du CDN de Google (hors ligne → cylindre de repli).
- Bundle JS ~1,4 Mo (three.js) : la 3D pourrait être chargée à la demande.
- Catalogue des tuiles (`src/game/tiles.ts`) : pas de torche murale dans les packs Kenney retenus (lanterne et feu de camp à la place). Piocher dans un autre pack Kenney CC0 si besoin.
- Modèles Kenney : orientation (avant vers +z, sens des couloirs et escaliers) établie par analyse des sommets, pas vérifiée dans un rendu.
- Nature Kit Kenney à côté du médiéval : couleurs réétalonnées en teintes ternes (`NATURE_COLORS`, `docs/donnees.md`), mais les formes restent low-poly à couleurs unies (arbres, buissons, eau sans texture ni reflet). Remplacer par un vrai pack d'arbres et de végétation texturés quand il y en aura un ; l'eau n'a pas d'équivalent médiéval texturé.
- Étalonnage du Nature Kit calculé sur le rendu des sprites 2D (lumière de `sprites-page.js`), pas mesuré dans la 3D (`Map3D`, lumière proche) : à revoir à l'œil en 3D si une teinte détonne.
- Ombre d'un objet partiellement visible : projetée en entier, y compris par ses parties hors vision du joueur.
- Sols médiévaux (`scripts/medieval.mjs`) : texture ambientCG répétée à chaque case (UV 0..1), motif visible sur une grande place ; passer à des UV monde dans `Tiles3D` si ça gêne.
- Coffre médiéval (`m-coffre`) : squelette retiré, figé fermé.
- `MI_MetalOrnaments` (Quaternius) : seule une rugosité grise sert de métal (métal partiel) ; lui faire un ORM si les ornements paraissent ternes.
- Murs médiévaux : les jonctions se font avec des pièces 1 case (`m-angle`, `m-mur-t`, `m-mur-pierre-1`) posées à la main ; pas de raccord automatique, un oubli laisse un trou.
- Cheminée médiévale (`m-cheminee`, 3 × 2) : foyer en saillie d'une case, toute l'empreinte est pleine (on ne s'assoit pas devant le foyer dans la case du milieu).
- Maisons médiévales : intérieur vide (plancher seul), pas d'étage praticable ; débord de toit de ~0,76 m hors empreinte.
- `public/medieval/` : `sharp` nécessaire pour relancer le script, à installer hors du dépôt (pas une dépendance du projet).
- Nature Quaternius (`scripts/nature.mjs`) : arbres tordus (9 000 à 10 000 triangles) et arbre mort (6 000) au-dessus du budget de 3 000 par arbre, sans niveau de détail ; les réserver à quelques exemplaires, ou les décimer si les i/s baissent en forêt. Mêmes remarques que le médiéval pour `sharp`.
- Nature Quaternius : feuillages en alpha découpé (MASK) avec mipmaps : les houppiers s'éclaircissent au loin. Passer à l'alpha-to-coverage ou à une mip d'alpha corrigée si ça se voit.
- Cultures (`scripts/nature.mjs`, `wheat`/`stubble`/`vine`) : cartes en alpha découpé sans niveau de détail ; un champ de blé (224 cases × 48 cartes, ombres comprises) coûte surtout en remplissage quand la caméra est basse dedans, pas en triangles (75 k en tout). Pas mesuré en i/s dans le navigateur. Si le MJ ou la vue basse passent sous 60 i/s : passer le blé de 4 × 4 à 3 × 3 touffes (108 triangles), ou ne pas lui faire projeter d'ombre au-delà d'une distance.
- Sprite 2D du blé : vu strictement de dessus, des cartes presque verticales se lisent comme un enchevêtrement de tiges (texture de champ une fois les cases jointes, pas des épis) ; peindre un sprite dédié si la vue 2D des champs déplaît.
- Grand village (`sampleBigVillage`) : ~2,02 M triangles d'objets si tout est monté (MJ dézoomé), dont 675 k d'habillage (641 cases de touffes, fleurs, éboulis), 359 k d'arbres et 75 k de cultures (363 cases). Pas mesuré en i/s dans le navigateur. Si le MJ passe sous 60 i/s : ne pas monter l'habillage (`m-bord-herbe-*`, `m-herbes-hautes`, `m-massif-fleurs-*`, `m-fougeres`, `m-eboulis-*`) au-delà d'une distance de caméra, puis imposteurs pour les arbres lointains (voir la section suivante).

## Pour une vue à la première personne plus tard : ce qu'il faudrait

Les modèles nature sont déjà en 3D complète, à taille réelle (1 case = 1 m), feuilles et herbe double face. Il manque :
- **LOD et imposteurs** pour les arbres lointains (un plan orienté vers la caméra au-delà de ~40 m, modèle décimé entre 15 et 40 m) ; les arbres tordus et l'arbre mort en priorité.
- **Ciel** (dôme ou `Sky` de three) et soleil cohérent avec l'heure ; aujourd'hui un fond uni vu de dessus.
- **Brouillard de distance** (`scene.fog`) pour fondre le bout de la carte et cacher l'apparition des blocs.
- **Collisions** à hauteur d'yeux : aujourd'hui seules les cases (`blockedCells`) bloquent, un houppier ou un toit qui déborde est traversé.
- **Intérieurs des maisons** : les maisons médiévales sont des coques pleines (sauf la taverne en murs posés).
- **Sol au-delà de la carte** : rien après la 80ᵉ case ; prolonger l'herbe et des arbres de décor non jouables.
- **Chargement par distance** plutôt que par zone ou par bloc vu de dessus : monter les blocs autour du joueur, dans le cône de vue.

## Pas encore fait

- Bestiaire et catalogue d'objets depuis les docs Drive « Ennemis/boss » et « Objet/Sort/Compétence ». En attente : un ami prépare le bestiaire, le fournir avant de coder.
- Système de maîtrise et capture du Dompteur (doc « Plan Base »).
