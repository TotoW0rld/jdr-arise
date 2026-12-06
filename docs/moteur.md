# Moteur hôte

Code : `src/game/reducer.ts`. Tests : `src/game/game.test.ts`. Ne tourne **que chez l'hôte** (appelé par `apply` dans `session.ts`).

## Fonctionnement de `reduce(state, action, actorId)`

- Clone l'état (`structuredClone`), mute la copie, la renvoie.
- Action refusée → renvoie **la même référence** `state` (pas de diffusion). `deny(texte)` envoie une notification privée à l'acteur.
- `MJ_ONLY` : actions réservées au MJ. Les actions joueur portent sur **son propre** personnage/token.
- `log(kind, text, { to?, toast?, dice?, hidden? })` : journal limité à 80 entrées ; `to` = privé, `toast` = notification à l'écran, `dice` = jet brut (`LogEntry.dice`), `hidden` = jet caché du MJ.
- `placePlayers()` : chaque joueur avec fiche a un token sur la carte active (appelé à `join`, `setCharacter`, `setActiveMap`). `freeCell()` part du centre de la carte et saute les cases occupées et les cases bloquées (`blockedCells`), pas les zones verrouillées. Finit par `unlockAround(map)`.
- `unlockAround(m)` (exploration, voir `carte.md` « Exploration par zones ») : chaque pion de joueur de la carte `m` débloque pour toujours (`unlocked[id] = true`) les zones à état absent à `UNLOCK_RADIUS` cases ou moins (`zonesNear`), journal public « Zone découverte : <nom> » une fois par zone. Appelé par `placePlayers` (donc `join`, `setCharacter`, `setActiveMap`), après un `moveToken` accepté d'un pion de joueur (quel que soit qui le déplace) et par `updateMap` qui allume `explore`. Les caches de `vision.ts` (indexés par objet carte) sont vidés par `forgetZones` après chaque mutation de `unlocked`.
- Variable locale `map` = carte active ; la réassigner si l'action change de carte.

## Actions

**Internes** (émises par `session.ts`) : `join`, `leave`.

**Joueur** :

| Action | Effet |
|---|---|
| `setCharacter {character}` | Choisit/importe une fiche (validée par `importCharacter`) |
| `patchChar {name?, atk?}` | Renomme, change l'attaque de base |
| `spendPoint {attr}` | Dépense un point d'évolution |
| `chooseSubclass {id}` | Spécialisation (niveau requis + `subclassAllowed` du MJ, définitif) |
| `toggleSlot {skillId}` | Équipe/retire un sort (Magicien) |
| `useSkill {skillId \| null, targetId?}` | MP, cooldown, dégâts/soins auto sur la cible (soin : soi par défaut) |
| `equip {itemId}` / `unequip {slot}` | Équipement |
| `useItem {itemId}` / `dropItem {itemId}` | Consommable / jeter |
| `roll {sides, count, mod, label?, hidden?}` | Jet de dés ; l'entrée de journal porte `dice {sides, values, mod, skin?}` (valeurs tirées par le moteur, l'animation 3D ne tire rien ; `skin` = `Player.diceSkin` du lanceur au moment du jet, absent = classique : tout le monde voit le skin de celui qui lance). `hidden` (MJ seulement, ignoré pour un joueur) → entrée privée `to: actorId`, `hidden: true`, texte « (caché) » : filtrée par `viewFor` pour les joueurs, visible de tous les MJ |
| `moveToken {tokenId, x, y}` | Son token (MJ : tous). Joueur vers une case de `lockedCells` (zone pas débloquée) → refusé, « Zone inexplorée » (vérifié en premier : ne trahit pas un objet plein caché) ; vers une case de `blockedCells` (carte en tuiles) → refusé, « Case infranchissable » ; le MJ passe partout. Un pion de joueur déplacé débloque les zones proches (`unlockAround`). Pas d'autre limite de déplacement (ni distance, ni tour de combat) |
| `setLight {tokenId, on}` | Torche portée |
| `endTurn` | Fin de son tour (MJ : passe n'importe quel tour) |
| `setModel {tokenId?, model}` | Figurine 3D : `model` = id d'asset (≤ 40 car., dans `session.assets`, existence non vérifiée) ou `null` pour retirer. Joueur : son `Player.model` (tokenId ignoré). MJ : `tokenId` monstre → `Monster.model`, token joueur → `Player.model` du joueur, sans tokenId → le sien |
| `setDiceSkin {skin}` | Skin de dés de l'émetteur, joueur ou MJ (`Player.diceSkin`, `DiceSkin` / `DICE_SKINS` de `types.ts`, tous libres) ; skin inconnu ignoré ; `'classique'` retire le champ. Sauvegardé avec la partie |

**MJ** :

| Action | Effet |
|---|---|
| `setRole {playerId, role}` | Délègue / retire le rôle MJ (hôte ou MJ) |
| `addMonster {monster, x, y}` / `removeToken` | Monstres (`monster.model?` : id de figurine, validé comme pour `setModel`) |
| `applyHp {tokenId, delta}` | Dégâts (<0) / soins (>0) manuels |
| `monsterAttack {tokenId, targetId}` | Jet d'attaque du monstre, défense déduite |
| `startCombat` / `endCombat {xp?}` | Initiative ; fin = XP de `combat.xpPool` (ou montant forcé) partagée à parts égales |
| `giveXp {playerId, amount}` | XP hors combat |
| `allowSubclass {playerId, allowed}` | Autorise (ou retire) le choix de spécialisation : `Character.subclassAllowed`, journal privé au joueur |
| `giveItem {playerId, item, equip?}` | Trésor dans l'inventaire ou équipé directement |
| `rest` | Repos long pour tous |
| `addMap` / `updateMap` / `setActiveMap` / `removeMap` | Cartes (pas de changement pendant un combat). Grille 4–100 × 4–100. `addMap {name, imageId, cols, rows, mode?, props?, tiles?, objects?, explore?, zones?}` n'active **pas** la carte (passer par `setActiveMap`) ; `props` filtrés par `cleanProps` (type connu, case dans la grille, un par case, 2000 max) ; `mode: 'tuiles'` force `imageId: null` ; `tiles` / `objects` filtrés par `cleanTiles` / `cleanObjects` (mêmes règles que les actions ci-dessous, objets gardés dans l'ordre reçu) ; `explore: true` → exploration avec `unlocked: {}` ; `zones` filtrées par `cleanZones`. `updateMap.patch.mode` validé ; `patch.explore` booléen (l'allumer débloque autour des pions) ; redimensionner retire torches, décor et objets hors grille, garde les sols aux mêmes (x, y), rogne les zones (`cleanZones`, `unlocked` gardé) |
| `fogPaint {cells, reveal}` / `fogAll {reveal}` | Brouillard |
| `paintProps {cells, kind}` | Décor de couvert sur la carte active : index `y * cols + x`, 10000 cases max par action, `kind` pose/remplace, `null` retire |
| `setProps {props}` | Remplace **tout** le décor de la carte active par `props` filtrés par `cleanProps` (comme `addMap`, `size` gardé seulement si entier 2–4, 2000 max : une carte 44 × 32 tient). Sert à appliquer ou annuler la détection automatique du décor (l'UI garde l'ancienne liste) |
| `paintTiles {cells, id}` | Sol des cartes en tuiles (carte active) : index `y * cols + x`, 10000 cases max, `id` = `TileDef` de `kind: 'sol'`, `null` efface ; id inconnu ou non-sol → action ignorée |
| `placeObject {x, y, id, rot}` | Objet 3D (carte active) : `id` = `TileDef` de `kind: 'objet'`, `rot` entier ramené à 0–3 (impair échange `w`/`d`) ; refusé si l'empreinte sort de la grille, chevauche un objet, id inconnu ou 2000 objets déjà posés |
| `removeObject {x, y}` | Retire l'objet dont l'empreinte (`objectCells`) couvre la case |
| `toggleLight {x, y}` | Torche fixe |
| `setZone {id, open}` | Zone d'exploration de la carte active (`id` hors `mapZones` → ignorée) : `true` débloquée, `false` fermée (porte close : interdite et pas de déblocage à l'approche), `null` reverrouillée (clé retirée ; pas de redéblocage immédiat même si un pion est à côté, il attend le prochain déplacement). Aucun journal (le MJ ne trahit pas une porte fermée) |
| `setQuest {text}` / `message {to?, text}` / `setScenario {scenario}` | Mission, messages, notes privées MJ |

## Combat

`state.combat = { order: [{tokenId, init}], turn, round, xpPool }`. `activeTokenId(state)` = token dont c'est le tour. Un monstre à 0 PV ajoute son `xp` à `xpPool`. Fin de tour d'un joueur → `endTurnTick`.

## Helpers exportés

`initialState(code, hostId)`, `viewFor(state, playerId)`, `activeMap`, `tokenName`, `tokenHp → [hp, max]`, `activeTokenId`, `fitSize`. Cartes en tuiles : `objectCells(o, def, cols)`, `cleanTiles(list, cols, rows)`, `cleanObjects(list, cols, rows)` (validation contre `TILE`, réutilisable par les générateurs), `blockedCells(map) → Set<number>` (cases interdites aux pions des joueurs, voir `carte.md` « Mode tuiles » ; l'UI peut s'en servir pour l'aperçu). Exploration : `cleanZones(list, cols, rows) → MapZone[]` (64 zones max, id texte unique non vide ≤ 24 car., nom ≤ 40, vide → id, 32 rectangles max de 4 entiers, `w`/`h` ≥ 1, rognés à la grille ; rectangle dehors et zone vide retirés). `addMonster` (MJ seulement) n'est pas filtré : le MJ pose où il veut.

## Ajouter une action

1. L'ajouter au type `Action` (et à `MJ_ONLY` si réservée au MJ).
2. Ajouter le `case` dans `reduce` ; valider toute donnée reçue (elle vient du réseau).
3. Un test dans `game.test.ts` si la logique n'est pas triviale.
4. Mettre à jour le tableau ci-dessus.
