# Interface (écrans et composants)

Code : `src/App.tsx`, `src/ui/*.tsx`. Style → `design.md`. Cartes → `carte.md`.

## Navigation

`App.tsx` : affiche `Game` si la session est `online`/`lost` et que le joueur existe dans l'état, sinon `Lobby`.

## `Lobby.tsx` — accueil

Pseudo (mémorisé dans `localStorage` `arise.name`), créer une partie (rôle MJ/Joueur), reprendre / supprimer une sauvegarde, importer un `.json`, rejoindre par code (`arise.code`).

## `Game.tsx` — écran de partie

- Carte plein écran en fond, panneaux par-dessus (`pointer-events` seulement sur les panneaux).
- État d'UI **local, non synchronisé** : `selected` (token ciblé), `view` 2D/3D, `gmTool` (outil carte MJ), `sheet` (onglet de fiche ouvert), `picking` (choix de fiche), `side` (journal affiché).
- Barre du haut : code (clic = copie), rôle, joueurs connectés, bascule 2D/3D, Journal, Créer ma fiche, Quitter.
- Bandeau initiative + mission sous la barre du haut.
- Calque des dés 3D `DiceTray` (`Dice3D.tsx`, voir `carte.md`) entre la carte et les panneaux, en 2D comme en 3D.
- Gauche : `GmPanel` (MJ uniquement). Droite : `Log` + `Dice`. Bas : `Hud` (si fiche).
- Popup de montée de niveau `LevelUp` (dans `Game.tsx`) : `Game` mémorise niveau + `unlockedSkills` du perso local au rendu précédent (état `seen`) ; si le niveau monte (même classe + nom), popup « Niveau supérieur ! » (niveau final, rang s'il change, +2 points/niveau), puis bouton « Voir les compétences » s'il y en a de nouvelles. Plusieurs niveaux = cumul dans une seule popup. Rien au chargement ni à la reconnexion (`Game` remonté). Fermeture : bouton (focus auto) ou Échap. Seulement chez le joueur concerné. Si le niveau franchit `subclassUnlockLevel` d'une classe à spécialisations (prop `subUnlock`), message « choisir ta spécialisation… une fois que le MJ l'aura autorisée ». Tant qu'elle est ouverte, `Toasts` reçoit `muted` : les notifications système (hors messages MJ) sont consommées sans s'afficher et ne reviennent pas après fermeture ; le Journal garde tout.
- Un joueur sans fiche voit obligatoirement `CharacterPicker`. Overlay « connexion perdue » si `status === 'lost'`.

## `Hud.tsx` — HUD joueur

Rang, nom, classe, niveau ; jauges PV/MP/XP ; DEF, regen, bonus ; bouton points d'évolution. Barre d'actions : attaque de base + `actionBar(c)` (icône, coût MP, cooldown restant, info-bulle avec dégâts/soins/effet). Cible = token `selected`. Boutons Fin du tour, Fiche, Inventaire, Compétences, Torche.

## `Sheet.tsx` — fiche complète

- `CharacterPicker` : nom + 5 cartes de classe, import de fiche `.json`.
- `Sheet` onglets : **Profil** (rang, stats dérivées, attaque de base, attributs + points, spécialisation avec confirmation, boutons masqués + « En attente de l'autorisation du MJ » tant que `subclassAllowed` est faux, figurine 3D `.glb` du joueur via `ModelField` → `setModel { model }` (prop `model` = `me.model`, visible en vue 3D seulement), « Skin de mes dés » `DiceSkinPicker` (prop `diceSkin` = `me.diceSkin`, masqué en lecture seule), export, changer de fiche) · **Compétences** (par groupe, équiper pour le Magicien ; un joueur ne voit que ses compétences débloquées — ni carte verrouillée ni compteur — ; prop `showLocked` = MJ : tout, verrous inclus). `SkillInfo` (exporté) : bloc nom/icône/MP/cooldown/effets/description, réutilisé par la popup de niveau · **Inventaire** (8 emplacements, objets : utiliser / équiper / jeter, or). Sans prop `changeClass` = fiche d'un autre joueur ouverte par le MJ : lecture seule (pseudo/attaque `readOnly`, pas de +, Choisir/Équiper/Utiliser/Jeter/Changer de fiche masqués), seul bouton : « Autoriser la spécialisation » / « Retirer l'autorisation » (`allowSubclass`, prop `playerId`) si niveau ≥ déblocage et pas encore choisie ; car toutes les actions de fiche du moteur visent le perso de l'émetteur.

## `DiceSkinPicker.tsx` — choix du skin de dés

`DiceSkinPicker {skin}` : 9 pastilles rondes (dégradé `SKIN_SWATCH`, nom en `title`/`aria-label`, `aria-pressed` sur l'actuelle, liseré accent), ordre de `DICE_SKINS`. Un seul `DicePreview` (`Dice3D.tsx`, 120×120) : skin survolé ou focalisé, sinon l'actuel, nom affiché dessous. Clic → `setDiceSkin { skin }` (émetteur, joueur ou MJ ; tous libres). Utilisé par le panneau Dés et la fiche › Profil. Les autres voient le skin du lanceur (porté par l'entrée de journal, voir `moteur.md`).

## `GmPanel.tsx` — panneau MJ

| Onglet | Contenu |
|---|---|
| Combat | Lancer combat, tour suivant, fin de combat + XP, repos long, token sélectionné (dégâts/soins, torche, retirer, attaque de monstre, figurine 3D du monstre ou du joueur → `setModel { tokenId }`), créer et placer un monstre (figurine `.glb` facultative → `MonsterDraft.model`) |
| Carte | Liste des cartes, import d'image (réduite à 2048 px JPEG ; grille lue dans le nom du fichier par `gridFromName` de `autoDecor.ts`, ex. « 44x32 », sinon 24 colonnes au ratio de l'image), carte vide, « Charger la carte d'exemple » (`sampleMap()` → `addAsset` → `addMap` mode grille + décor ; comme l'import, n'active pas la carte), bloc « Carte en tuiles 3D » (colonnes × lignes, défaut 24×18, bornes 4–100 → « Nouvelle carte en tuiles » `addMap { mode: 'tuiles', imageId: null, tiles: [] }` ; « Village de l'étage 1 », « Taverne », « Allée du village », « Village de l'étage 1 (grand) » → `addMap` avec `sampleVillage()` / `sampleTavern()` / `sampleAlley()` / `sampleBigVillage()` (ce dernier en exploration par zones) ; comme l'import, n'active pas la carte), nom, grille colonnes/lignes (4–100), type de carte Grille/Scène (`updateMap { mode }` ; une carte en tuiles affiche « Tuiles 3D · fixé à la création », sans bouton : 'tuiles' ne s'obtient qu'à la création). **Palette** (carte active en tuiles seulement) : onglets Médiéval/Nature/Village/Nature simple/Château/Donjon sur 2 lignes de 3 (`TILES` de `src/game/tiles.ts` par `cat` : Nature = `sauvage`, végétation et cultures Quaternius `public/nature/` ; Nature simple = `nature`, Kenney ; état local, Médiéval par défaut : style recommandé), listes défilantes Sols et Objets en 2 colonnes (hauteur bornée, libellé tronqué, empreinte w×d si > 1 case, couvert ◐ partiel / ● total en or, détail en info-bulle) ; clic sol → outil `{kind:'tile', id}`, clic objet → `{kind:'object', id, rot: 0}`, re-clic = `move` ; Gomme sol `{kind:'tile', id: null}`, Gomme objet `{kind:'objectErase'}` ; « Tourner (R) » quand un objet est en main (désactivé si `TILE[id].rot` est faux), touche R aussi (`useEffect` de `GmPanel`, écouteur `keydown` sur window actif seulement avec l'outil objet, ignoré dans un champ et avec Ctrl/Alt/Méta). En mode tuiles, la section décor de couvert (props + détection auto) est masquée : les objets du catalogue portent leur couvert. Hors tuiles : décor de couvert (un pinceau par `PROPS`, « · aucun » non affiché pour l'Eau, + Gomme → outil `{kind:'prop'}`, re-clic = `move`), « Détecter le décor automatiquement » si la carte a une image (`detectFromImage` de `autoDecor.ts` → `setProps`, bouton « Analyse… » désactivé pendant le calcul, résultat ignoré si la carte active a changé ; aperçu du nombre d'éléments par type ; « Annuler la détection » renvoie l'ancien décor par `setProps`, oublié au changement de carte active ; erreur en `role="alert"` sous le bouton), visibilité (jour/pénombre/grotte), torches, **exploration par zones** (case à cocher → `updateMap { explore }`, aide « blocs de 16×16 » ; si active, liste défilante des `mapZones(map)` de `vision.ts` avec compteur « n/N découvertes » et, par zone, le nom entier sur sa ligne (retour à la ligne, `title`) puis trois boutons compacts en grille Ouverte / Fermée / À découvrir lus dans `map.unlocked[id]` (true / false / absent) → `setZone { id, open: true | false | null }`), brouillard (pinceaux, tout révéler/masquer). Erreurs d'import en `role="alert"` sous la liste |
| Trésors | Destinataire, objet (nom, description, emplacement, quantité, PV/MP rendus, équiper), XP hors combat |
| Scénario | Mission diffusée, message à tous / privé, étapes de scénario privées |
| Session | Joueurs connectés, bouton « Fiche » (ouvre `Sheet` du joueur en lecture seule, compétences verrouillées incluses), nommer/retirer MJ, export de la sauvegarde (hôte) |

## `Side.tsx`

`Log` (journal coloré par type ; entrées `hidden` en italique atténué, info-bulle « Visible par le MJ uniquement »), `Dice` (d4→d100, nombre, modificateur, jets d'attribut ; case « Lancer caché » pour le MJ, état local qui reste cochée entre les lancers et envoie `hidden` sur chaque `roll` ; pour tous, MJ sans fiche compris : bouton « Skin : <nom> » (`aria-expanded`) qui déplie `DiceSkinPicker` + réglage du son, curseur Volume et case « Couper le son », lus/écrits par `diceAudio`/`setDiceAudio` de `diceSound.ts`, local au navigateur, non synchronisé), `Initiative` (ordre, tour actif surligné, clic = sélection), `Toasts` (entrées `toast`, 5 s ; prop `muted` pendant `LevelUp`).
