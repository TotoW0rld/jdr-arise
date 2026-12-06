# Limites connues et pistes

Recenser ici chaque `// shortcut:` du code (chercher `grep -rn "shortcut:" src`). Retirer la ligne quand c'est corrigé.

## Raccourcis marqués dans le code

| Où | Limite | Quand l'améliorer |
|---|---|---|
| `src/ui/Dice3D.tsx` `RollView` | Un nombre de faces sans modèle (hors d4–d20 et d100) n'affiche aucun dé, seul le journal donne le résultat | Si ces dés servent en jeu (ajouter une pastille) |
| `src/game/vision.ts` `isVisible` | Pas de murs ni de ligne de vue, seule la distance compte | Si les cartes ont des couloirs/murs importants |
| `src/game/types.ts` `PROPS` | Couvert visuel seulement, n'affecte ni la vision ni le combat | Si les règles de couvert sont jouées |
| `src/game/reducer.ts` `viewFor` | Les monstres cachés restent dans l'état envoyé aux joueurs (masqués au rendu) | Si la triche devient un sujet |
| `src/net/session.ts` (hello) | Identité = pseudo, sans mot de passe : quiconque tape le pseudo d'un joueur connecté prend sa place (reconnexion) | Si la partie sort du cercle d'amis |
| `src/net/session.ts` (hello) | Toutes les images de carte et figurines sont envoyées à la connexion | Si les parties ont beaucoup de cartes |
| `src/net/session.ts` (réception `asset`) | Pas de quota de figurines : un joueur peut envoyer autant de `.glb` de 5 Mo qu'il veut (mémoire de l'hôte, sauvegarde si référencées) | Si un joueur en abuse |
| `src/ui/autoDecor.ts` `detectDecor` | Détection du décor approximative, par couleurs seulement (pas de formes) : planches rouges prises pour des buissons, gravier pour des rochers, etc. Le MJ corrige au pinceau | Si les cartes importées sont très variées (seuils par carte, ou vraie reconnaissance de formes) |
| `src/ui/Decor3D.tsx` `Props3D` | Un mesh par pièce de décor (pas d'`InstancedMesh`) | Si une carte dépasse quelques centaines d'éléments de décor |
| `src/ui/Map3D.tsx` (toile du mode scène) | En mode scène, la toile de fond verticale n'est pas couverte par le masque d'obscurité : seul l'éclairage l'assombrit | Si le mode scène sert en pénombre/grotte (masquer ou noircir la toile pour les joueurs) |
| `scripts/kenney.mjs` (`build`) | Animations des modèles ignorées : les portes du donjon restent figées fermées | Si une porte doit s'ouvrir en jeu |
| `scripts/kenney.mjs` (rives) | Pas de coin intérieur de rive (`ground_riverCornerSmall`) : un lac concave garde un angle droit | Si l'éditeur de cartes en tuiles en a besoin |
| `src/game/reducer.ts` `blockedCells` | Couloirs et salle du donjon franchissables en entier : les murs internes au modèle ne bloquent pas les pions | Si les donjons en tuiles servent en jeu (découper l'empreinte en cases sol/mur selon la rotation) |
| `src/ui/Map3D.tsx` `OrbitControls` (vue de dessus) | Zoom fixe ×1,17 par événement molette (three-stdlib ignore `deltaY`) : au pavé tactile, beaucoup de petits événements, zoom plus rapide qu'en Map2D | Si quelqu'un s'en plaint : zoom maison proportionnel à `deltaY` |
| `src/ui/Map3D.tsx` `Lamp` | Hauteur et décalage branchés (`TileDef.lightY`, `lightOff`) ; reste : avec ombre, une géométrie à plus de 0,4 du point lumineux (hotte de cheminée) peut boucher la lumière | Si un objet éclaire mal : ajuster `lightY`/`lightOff` de l'objet |
| `src/ui/Map3D.tsx` (lumières) | Au plus 10 lumières 3D (les plus proches des pions) et 2 ombres de lumière : une carte très éclairée perd les halos lointains (la visibilité, elle, ne change pas) | Si une grande taverne en a besoin ou si le GPU suit |
| `src/ui/Tiles3D.tsx` `Tiles3D` | Objets en tuiles non instanciés (un clone par objet, pour l'estomper seul) ; le sol est regroupé et ses matrices recalculées à chaque changement de `map.tiles` | Si une carte dépasse quelques centaines d'objets ou si peindre le sol rame |

## Autres limites

- Effets de zone, dégâts sur la durée, boucliers, contres, pourcentages : journalisés, pas appliqués (le MJ ajuste les PV).
- XP de fin de combat partagée à parts égales (division entière).
- Pas de serveur TURN : certains réseaux (entreprise, 4G) peuvent bloquer le pair‑à‑pair. Le relais de signalisation PeerJS public doit être joignable.
- L'onglet de l'hôte doit rester ouvert pendant la partie.
- Carte 3D plate (pas de relief).
- Décor 3D : la transparence « cache un pion » teste seulement la distance de trois points de l'axe vertical de l'élément au segment caméra → pion (un mur long peut cacher un pion sans s'estomper).
- Vue 2D des cartes en tuiles : au début d'un glisser de pion, la caméra peut glisser d'un ou deux pixels (`OrbitControls` reçoit l'appui avant d'être désactivé ; amortissement).
- Décor à `size` > 1 (grand arbre 3×3 de la détection) : un élément = une case d'ancrage. Un joueur le voit si la case d'ancrage est visible (`shownProps`) et le pinceau ne gomme que cette case.
- Mode scène 3D : toile de fond plane (pas incurvée), sans brouillard propre ; le brouillard ne couvre que le sol.
- Figurines `.glb` compressées Draco : le décodeur vient du CDN de Google (hors ligne → cylindre de repli).
- Bundle JS ~1,4 Mo (three.js) : la 3D pourrait être chargée à la demande.
- Catalogue des tuiles (`src/game/tiles.ts`) : pas de torche murale dans les packs Kenney retenus (lanterne et feu de camp à la place). Piocher dans un autre pack Kenney CC0 si besoin.
- Modèles Kenney : orientation (avant vers +z, sens des couloirs et escaliers) établie par analyse des sommets, pas vérifiée dans un rendu.
- Cartes en tuiles de nuit : l'herbe Kenney, très claire, sature sous une lanterne (halo jaune-vert uniforme) ; les sols texturés plus sombres du pack médiéval rendent mieux.
- Ombre d'un objet partiellement visible : projetée en entier, y compris par ses parties hors vision du joueur.
- Sols médiévaux (`scripts/medieval.mjs`) : texture ambientCG répétée à chaque case (UV 0..1), motif visible sur une grande place ; passer à des UV monde dans `Tiles3D` si ça gêne.
- Coffre médiéval (`m-coffre`) : squelette retiré, figé fermé.
- `MI_MetalOrnaments` (Quaternius) : seule une rugosité grise sert de métal (métal partiel) ; lui faire un ORM si les ornements paraissent ternes.
- Murs médiévaux : les jonctions se font avec des pièces 1 case (`m-angle`, `m-mur-t`, `m-mur-pierre-1`) posées à la main ; pas de raccord automatique, un oubli laisse un trou.
- Cheminée médiévale (`m-cheminee`, 3 × 2) : foyer en saillie d'une case, toute l'empreinte est pleine (on ne s'assoit pas devant le foyer dans la case du milieu).
- Maisons médiévales : intérieur vide (plancher seul), pas d'étage praticable ; débord de toit de ~0,76 m hors empreinte.
- `public/medieval/` : `sharp` nécessaire pour relancer le script, à installer hors du dépôt (pas une dépendance du projet).

## Pas encore fait

- Bestiaire et catalogue d'objets depuis les docs Drive « Ennemis/boss » et « Objet/Sort/Compétence ». En attente : un ami prépare le bestiaire, le fournir avant de coder.
- Système de maîtrise et capture du Dompteur (doc « Plan Base »).
- Skins de dés (apparence au choix pour les dés 3D), idée à faire plus tard.
