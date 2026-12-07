# Moteur hôte

Code : `src/game/reducer.ts`. Tests : `src/game/game.test.ts`. Ne tourne **que chez l'hôte** (appelé par `apply` dans `session.ts`).

## Fonctionnement de `reduce(state, action, actorId)`

- Clone l'état (`structuredClone`), mute la copie, la renvoie.
- Action refusée → renvoie **la même référence** `state` (pas de diffusion), ou `deny(texte)` : notification privée à l'acteur (`to: actorId`, `toast`). Tout refus avec message passe par `deny` : aucune entrée de refus n'est publique (l'UI du MJ n'affiche pas les toasts `to` d'un autre).
- `MJ_ONLY` : actions réservées au MJ. Les actions joueur portent sur **son propre** personnage/token.
- `log(kind, text, { to?, toast?, dice?, hidden?, fx? })` : journal limité à 80 entrées ; `to` = privé, `toast` = notification à l'écran, `dice` = jet brut (`LogEntry.dice`), `hidden` = visible des MJ seulement (`viewFor` le retire pour tout joueur, même avec `to`) : jet caché du MJ, marche silencieuse ; `fx` = animations de combat (voir « Animations de combat »).
- `changeHp(t, delta)` : PV bornés à 0..max ; une perte de PV journalise « <nom> subit N dégâts » avec `fx: hit` sur le pion (utilisé par `useSkill`, `monsterAttack`, `applyHp`).
- `placePlayers()` : chaque joueur avec fiche a un token sur la carte active (appelé à `join`, `setCharacter`, `setActiveMap`). `freeCell()` part du centre de la carte et saute les cases occupées et les cases bloquées (`blockedCells`), pas les zones verrouillées. Finit par `unlockAround(map)`.
- `unlockAround(m)` (exploration, voir `carte.md` « Exploration par zones ») : chaque pion de joueur de la carte `m` débloque pour toujours (`unlocked[id] = true`) les zones à état absent à `UNLOCK_RADIUS` cases ou moins (`zonesNear`), journal public « Zone découverte : <nom> » une fois par zone. Appelé par `placePlayers` (donc `join`, `setCharacter`, `setActiveMap`), après un `moveToken` ou `moveAlong` accepté d'un pion de joueur (quel que soit qui le déplace) et par `updateMap` qui allume `explore`. Les caches de `vision.ts` (indexés par objet carte) sont vidés par `forgetZones` après chaque mutation de `unlocked`.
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
| `useSkill {skillId \| null, targetId?}` | Attaque de base (`null`) ou compétence. Refus, dans l'ordre : combat et pas le tour du pion du joueur → « Ce n'est pas ton tour » ; combat et `combat.acts[pion]` ≥ `actionsPerTurn` (défaut 1) → « Plus d'action ce tour » ; cooldown ; « Mana insuffisant » ; dégâts appliqués automatiquement (`skillEffect` `dmg`, ou attaque de base) sans cible → « Choisis une cible » (un soin sans cible vise soi) ; cible plus loin que `skillRange` (distance `cellDistance`, `ranges.ts`) → « Hors de portée (N cases) ». Le MJ n'a ni tour, ni limite d'actions, ni portée. Puis MP, cooldown, `acts + 1` (en combat), dégâts/soins (`power` ajouté, défense de la cible retirée). Attaque de base : dés de `weaponOf(c)` (main D. puis main G., premier objet avec `dice` ou `range`) sinon `character.atk`, journal « ⚔️ Attaque (<arme>) ». Entrée du sort : `fx` du lanceur `spell` (compétence) ; attaque de base `attack` si une arme est en main (`mainD` ou `mainG` : objet dont `itemModel(model)?.kind !== 'bouclier'`, donc aussi un objet sans modèle créé par le MJ), sinon `punch` (mains vides ou bouclier seul). Utiliser un objet et se déplacer ne comptent pas comme action |
| `equip {itemId}` / `unequip {slot}` | Équipement |
| `useItem {itemId}` / `dropItem {itemId}` | Consommable (`fx: interact` sur le pion du joueur s'il est sur la carte active) / jeter |
| `roll {sides, count, mod, label?, hidden?, adv?}` | Jet de dés ; l'entrée de journal porte `dice {sides, values, mod, skin?, kept?}` (valeurs tirées par le moteur, l'animation 3D ne tire rien ; `skin` = `Player.diceSkin` du lanceur au moment du jet, absent = classique : tout le monde voit le skin de celui qui lance). `hidden` (MJ seulement, ignoré pour un joueur) → entrée privée `to: actorId`, `hidden: true`, texte « (caché) » : filtrée par `viewFor` pour les joueurs, visible de tous les MJ. `adv: 'avantage' \| 'desavantage'`, seulement pour `count 1, sides 20` (ignoré sinon) : 2 d20 tirés, `values` = les deux, `kept` = index du meilleur (avantage) ou du pire (désavantage), le premier à égalité ; texte « Ana lance 1d20+3 — avantage : 5 / 17 → 17 (+3 = 20) ». Critique / échec se lisent sur `keptDice(dice)` (`rules.ts`). Cooldown : `ROLL_COOLDOWN_MS` (3 s, `rules.ts`) entre deux `roll` d'une même personne, MJ compris → « Attends avant de relancer » ; horloge `Date.now()` de l'hôte stockée dans `Player.rolledAt` (une horloge qui recule ne bloque pas) |
| `rollInitiative` | Pendant la préparation (`prepareCombat`) : son pion lance d20 + ⌊AGI / 10⌋, entrée `roll` avec `dice`, valeur dans `initiative.entries`. Une fois : « Initiative déjà lancée » (le MJ peut effacer avec `setInitiative null`) ; pas de préparation ou pion absent → « Pas d'initiative à lancer » |
| `moveToken {tokenId, x, y}` | Son token (MJ : tous). Joueur vers une case de `lockedCells` (zone pas débloquée) → refusé, « Zone inexplorée » (vérifié en premier : ne trahit pas un objet plein caché) ; vers une case de `blockedCells` (carte en tuiles) → refusé, « Case infranchissable » ; le MJ passe partout. Un pion de joueur déplacé débloque les zones proches (`unlockAround`). Retire `Token.walk` (téléportation : pas d'animation de marche). Joueur pendant un combat → refusé, « En combat, cliquez une case : le chemin coûte des PM » (le glisser ne compte ni PM ni tour : en combat le joueur passe par `moveAlong`). Sinon pas de limite (ni distance) ; le MJ glisse librement, combat compris |
| `moveAlong {tokenId, path, mode}` | Déplacement case par case (à la Dofus). Droits comme `moveToken`. `mode` hors `MOVE_MODES` → « Mode de déplacement inconnu ». `path` = cases du départ (compris, = position actuelle) à l'arrivée, validé par `checkPath` (`path.ts`) contre les pions **vus** par l'acteur (`seenTokens` de `vision.ts` : tous pour le MJ) : « Chemin invalide » (pas non adjacent en 4 directions, hors grille, mauvais départ, plus de `MAX_PATH` = 200 pas), puis par case « Zone inexplorée » (joueur), « Case infranchissable » (`blockedCells`, MJ compris), « Case occupée » (autre pion vu). Combat : un joueur seulement pendant son tour (« Ce n'est pas ton tour ») et `pathCost` du chemin **demandé** ≤ `combat.pm[tokenId]` (« Pas assez de PM (n restants) »). Puis le chemin est parcouru : à la première case occupée par n'importe quel autre pion (un pion caché au joueur), le pion s'arrête sur la case d'avant. Bloqué dès la première case → rien (même état, ni marche, ni PM, ni journal). Effet : position = dernière case atteinte, `walk = { path (tronqué), mode, seq: ancien seq + 1 }` (les clients rejouent l'animation quand `seq` change), PM déduits = `pathCost` du chemin parcouru (le MJ n'est pas limité mais déplacer le token dont c'est le tour lui retire ses PM, jamais sous 0), `unlockAround` pour un pion de joueur. Chemin tronqué → journal privé neutre « Déplacement interrompu » (`to` l'acteur, sans nom ni raison). Mode `silence` par un joueur : journal `hidden` « <nom> avance en marche silencieuse » (MJ seulement). Le MJ voit tout : un pion sur le chemin est refusé « Case occupée », jamais tronqué |
| `setLight {tokenId, on}` | Torche portée |
| `endTurn` | Fin de son tour (MJ : passe n'importe quel tour) |
| `setModel {tokenId?, model}` | Figurine 3D : `model` = `perso:<id>` d'un personnage prédéfini (`CHARACTERS` de `characters.ts`, id inconnu → ignoré, pas d'asset), id d'asset (≤ 40 car., dans `session.assets`, existence non vérifiée) ou `null` pour retirer. Joueur : son `Player.model` (tokenId ignoré). MJ : `tokenId` monstre → `Monster.model`, token joueur → `Player.model` du joueur, sans tokenId → le sien |
| `setDiceSkin {skin}` | Skin de dés de l'émetteur, joueur ou MJ (`Player.diceSkin`, `DiceSkin` / `DICE_SKINS` de `types.ts`, tous libres) ; skin inconnu ignoré ; `'classique'` retire le champ. Sauvegardé avec la partie |

**MJ** :

| Action | Effet |
|---|---|
| `setRole {playerId, role}` | Délègue / retire le rôle MJ (hôte ou MJ). Refusé si on retire le dernier MJ (« Il faut au moins un MJ ») ; l'hôte peut toujours se renommer MJ, même redevenu joueur |
| `addMonster {monster, x, y}` / `removeToken` | Monstres (`monster.model?` : id de figurine, validé comme pour `setModel`) |
| `applyHp {tokenId, delta}` | Dégâts (<0, `fx: hit` via `changeHp`) / soins (>0) manuels |
| `monsterAttack {tokenId, targetId}` | Jet d'attaque du monstre (`fx: attack` sur le monstre), défense déduite |
| `startCombat` / `endCombat {xp?}` | `startCombat` = « Tout tirer automatiquement » : initiative tirée pour tous les combattants (`fighters` : joueurs avec fiche de la carte active, même à 0 PV, et monstres vivants), tri décroissant, supprime une préparation en cours. Fin = XP de `combat.xpPool` (ou montant forcé) partagée à parts égales entre les joueurs de l'ordre |
| `prepareCombat` | Initiative saisie : `state.initiative = { entries: { [tokenId]: null } }` pour les `fighters`, notification privée « Lance ton initiative » à chaque joueur. Refus : combat en cours, aucun combattant |
| `setInitiative {tokenId, value}` / `rollInitiativeFor {tokenId}` | Saisie ou correction (`value` entier −99..999, `null` efface : le joueur peut relancer) ; jet d20 + bonus pour un pion de la liste (monstre : `init`), journalisé comme `rollInitiative`. Pion hors liste → ignoré |
| `beginCombat {order?}` / `cancelInitiative` | Démarre avec les valeurs saisies (manquantes tirées automatiquement, pions sortis de la carte active retirés), tri décroissant, ou `order` (ids dans l'ordre choisi par le MJ ; les pions absents de la liste suivent, triés) ; supprime `initiative`. `cancelInitiative` la supprime sans combat |
| `giveXp {playerId, amount}` | XP hors combat |
| `allowSubclass {playerId, allowed}` | Autorise (ou retire) le choix de spécialisation : `Character.subclassAllowed`, journal privé au joueur |
| `giveItem {playerId, item, equip?}` | Trésor dans l'inventaire ou équipé directement (`item` filtré par `sanitizeItem`, voir « Équipement 3D » ; `dice` et `range` d'arme acceptés) |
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

`state.combat = { order: [{tokenId, init}], turn, round, xpPool, pm?, acts? }` ; `state.initiative?` = préparation (`prepareCombat`), visible des joueurs avec toutes les valeurs. `activeTokenId(state)` = token dont c'est le tour. Un monstre à 0 PV ajoute son `xp` à `xpPool` (soigné au-dessus de 0 : retiré de la cagnotte). Fin de tour d'un joueur → `endTurnTick`.

PV à 0 (état, pas d'action dédiée) : le pion reste sur la carte, monstre comme joueur. Un joueur à 0 PV entre quand même dans l'initiative (sinon, mis au sol avant le combat puis soigné, il n'aurait jamais de tour : ni `moveAlong` ni action jusqu'à `endCombat`) ; un monstre à 0 PV n'y entre pas. Son tour est sauté (`advanceTurn`, et `begin` démarre au premier combattant debout). Un soin le relève (PV > 0) : son tour revient au passage suivant. `endCombat` retire les monstres à 0 PV de la carte active ; hors combat, un monstre à 0 PV reste jusqu'à `removeToken`. Un joueur à 0 PV : journal « à terre ! » avec notification, sa fiche reste.

### Animations de combat (`LogEntry.fx`)

`Fx = 'spell' | 'attack' | 'punch' | 'hit' | 'interact'` (`types.ts`), `LogEntry.fx?: { tokenId, fx }[]`. Les clients jouent les `fx` des nouvelles entrées de journal qu'ils reçoivent : tout le monde voit la même chose, et une entrée `hidden` (retirée par `viewFor`) ne déclenche rien chez les joueurs. Posés par : `useSkill` (lanceur), `monsterAttack` (monstre), `changeHp` sur une perte de PV (`hit` sur l'entrée « subit N dégâts », juste après celle de l'attaque), `useItem` (`interact`). Aucun pour `roll`. La mort n'est pas un fx : l'UI lit PV ≤ 0.

Points de mouvement : `combat.pm[tokenId]` = PM restants (règles dans `regles.md`). `refillPm()` remet le token actif à `pmMax` et ses actions `combat.acts[tokenId]` à 0 (`maxPm` de la fiche, `PM_BASE` pour un monstre) à chaque début de tour : `startCombat`, `advanceTurn` (donc `endTurn`), `removeToken` du token dont c'était le tour. Seul `moveAlong` dépense des PM ; PM absents (ancienne sauvegarde) = `pmMax`.

## Chemins (`path.ts`)

Pur, partagé par l'UI (survol) et l'hôte. 4 directions, un pas = une case. Case interdite : hors grille, `blockedCells` (pour tous), autre pion de la carte (le sien exclu), `lockedCells` pour un joueur.

- `findPath(map, tokens, from, to, { tokenId, isMj, maxCost?, mode? }) → [x, y][] | null` : plus court chemin, départ compris ; null si impossible, arrivée = départ, plus cher que `maxCost` ou plus long que `MAX_PATH`. Parcours en largeur (tous les pas coûtent pareil : même résultat qu'A*) sur tableaux typés, < 20 ms sur 100 × 100.
- `reachable(map, tokens, from, budget, { tokenId, isMj, mode }) → Map<y * cols + x, coût>` : cases atteignables (départ exclu), pour les colorer en combat.
- `stepCost(mode)` (`STEP_COST`, 1 pour tous les modes), `pathCost(path, mode)` = pas × coût du mode.
- `checkPath(map, tokens, path, { tokenId, isMj }) → string | null` : validation hôte de `moveAlong` (messages ci-dessus). `tokens` = ceux que l'acteur voit (`seenTokens`) : l'hôte tronque ensuite le chemin au premier pion caché.

`path.ts` importe `blockedCells` de `reducer.ts` qui importe `checkPath` : import circulaire sans risque (aucun appel au chargement).

## Portées (`ranges.ts`)

Distance = `cellDistance(a, b)` = Manhattan (|dx| + |dy|), la métrique des déplacements (`path.ts` : 4 directions, un pas = une case ; une diagonale coûterait 2 pas). `skillRange(c, skillId | null)` (pour l'aperçu UI) : `null` → `weaponOf(c)?.range ?? 1` ; compétence sans `dmg` ni `heal` → 0 (sur soi) ; sinon `SKILL_RANGE[classId][skillId] ?? SKILL_RANGE_DEFAULT` (6). `SKILL_RANGE` est indexé par classe car les ids ne sont uniques que dans leur classe (`e1`… existe chez l'assassin et le healer). Valeurs déduites des descriptions (voir `regles.md`). `monsterAttack` n'a ni portée ni tour : le MJ arbitre.

## Personnages prédéfinis (`characters.ts`)

`CHARACTERS` (id → `{ label, file }`, fichiers `.glb` dans `public/characters/`), `CharacterId`, `ANIMS_FILE` (animations partagées), `presetOf(model) → CharacterId | null` (lit `perso:<id>`). Aucune fiche ni joueur d'exemple n'est lié aux cartes d'exemple : pas de figurine par défaut, le joueur choisit dans sa fiche.

## Équipement 3D (`items.ts`)

`ITEM_MODELS` (id → `{ name, file, slot, kind }`, fichiers `.glb` dans `public/items/`), `ItemModelId`, `ItemKind = 'arme' | 'bouclier'` (pas encore d'armure 3D : voir limites.md), `itemModel(id) → def | undefined` (id inconnu → undefined, `Object.hasOwn`). `Item.model?: ItemModelId` = modèle porté par le personnage. `sanitizeItem` (`rules.ts`) garde `model` seulement s'il est dans `ITEM_MODELS` et force alors `slot` au slot du catalogue ; tout objet entrant y passe (`giveItem`, `importCharacter`). `importCharacter` : un objet à modèle trouvé dans un autre slot d'équipement retourne dans l'inventaire. Les sauvegardes sont rechargées telles quelles (pas de `sanitizeItem`) : un `model` inconnu y est sans effet, `itemModel` renvoie undefined. `ITEM_PRESETS: Omit<Item, 'id'>[]` = objets prêts à donner par le MJ (`giveItem`), un par modèle, avec `dice` / `range` (voir `regles.md` « Équipement »). `WEAPON_DICE` = table des dés d'armes du Drive, référence pour le MJ. `sanitizeItem` garde `dice` si c'est une expression de dés valide, `range` entier 1–30. Pas d'équipement de départ.

## Helpers exportés

`initialState(code, hostId)`, `viewFor(state, playerId)` (laisse `initiative`) (retire notes MJ, journaux privés des autres et entrées `hidden`), `activeMap`, `tokenName`, `tokenHp → [hp, max]`, `activeTokenId`, `fitSize`. `vision.ts` : `seenTokens(map, tokens, playerId, isMj) → Token[]` (MJ : tous ; joueur : ses pions + ceux de la carte dont la case est `isVisible`), pour l'aperçu de chemin côté UI et `moveAlong`. Cartes en tuiles : `objectCells(o, def, cols)`, `cleanTiles(list, cols, rows)`, `cleanObjects(list, cols, rows)` (validation contre `TILE`, réutilisable par les générateurs), `blockedCells(map) → Set<number>` (cases interdites aux pions des joueurs, voir `carte.md` « Mode tuiles » ; l'UI peut s'en servir pour l'aperçu). Exploration : `cleanZones(list, cols, rows) → MapZone[]` (64 zones max, id texte unique non vide ≤ 24 car., nom ≤ 40, vide → id, 32 rectangles max de 4 entiers, `w`/`h` ≥ 1, rognés à la grille ; rectangle dehors et zone vide retirés). `addMonster` (MJ seulement) n'est pas filtré : le MJ pose où il veut.

## Ajouter une action

1. L'ajouter au type `Action` (et à `MJ_ONLY` si réservée au MJ).
2. Ajouter le `case` dans `reduce` ; valider toute donnée reçue (elle vient du réseau).
3. Un test dans `game.test.ts` si la logique n'est pas triviale.
4. Mettre à jour le tableau ci-dessus.
