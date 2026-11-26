# Moteur hôte

Code : `src/game/reducer.ts`. Tests : `src/game/game.test.ts`. Ne tourne **que chez l'hôte** (appelé par `apply` dans `session.ts`).

## Fonctionnement de `reduce(state, action, actorId)`

- Clone l'état (`structuredClone`), mute la copie, la renvoie.
- Action refusée → renvoie **la même référence** `state` (pas de diffusion). `deny(texte)` envoie une notification privée à l'acteur.
- `MJ_ONLY` : actions réservées au MJ. Les actions joueur portent sur **son propre** personnage/token.
- `log(kind, text, { to?, toast? })` : journal limité à 80 entrées ; `to` = privé, `toast` = notification à l'écran.
- `placePlayers()` : chaque joueur avec fiche a un token sur la carte active (appelé à `join`, `setCharacter`, `setActiveMap`). `freeCell()` part du centre de la carte.
- Variable locale `map` = carte active ; la réassigner si l'action change de carte.

## Actions

**Internes** (émises par `session.ts`) : `join`, `leave`.

**Joueur** :

| Action | Effet |
|---|---|
| `setCharacter {character}` | Choisit/importe une fiche (validée par `importCharacter`) |
| `patchChar {name?, atk?}` | Renomme, change l'attaque de base |
| `spendPoint {attr}` | Dépense un point d'évolution |
| `chooseSubclass {id}` | Spécialisation (niveau requis, définitif) |
| `toggleSlot {skillId}` | Équipe/retire un sort (Magicien) |
| `useSkill {skillId \| null, targetId?}` | MP, cooldown, dégâts/soins auto sur la cible (soin : soi par défaut) |
| `equip {itemId}` / `unequip {slot}` | Équipement |
| `useItem {itemId}` / `dropItem {itemId}` | Consommable / jeter |
| `roll {sides, count, mod, label?}` | Jet de dés public |
| `moveToken {tokenId, x, y}` | Son token (MJ : tous) |
| `setLight {tokenId, on}` | Torche portée |
| `endTurn` | Fin de son tour (MJ : passe n'importe quel tour) |

**MJ** :

| Action | Effet |
|---|---|
| `setRole {playerId, role}` | Délègue / retire le rôle MJ (hôte ou MJ) |
| `addMonster {monster, x, y}` / `removeToken` | Monstres |
| `applyHp {tokenId, delta}` | Dégâts (<0) / soins (>0) manuels |
| `monsterAttack {tokenId, targetId}` | Jet d'attaque du monstre, défense déduite |
| `startCombat` / `endCombat {xp?}` | Initiative ; fin = XP de `combat.xpPool` (ou montant forcé) partagée à parts égales |
| `giveXp {playerId, amount}` | XP hors combat |
| `giveItem {playerId, item, equip?}` | Trésor dans l'inventaire ou équipé directement |
| `rest` | Repos long pour tous |
| `addMap` / `updateMap` / `setActiveMap` / `removeMap` | Cartes (pas de changement pendant un combat) |
| `fogPaint {cells, reveal}` / `fogAll {reveal}` | Brouillard |
| `toggleLight {x, y}` | Torche fixe |
| `setQuest {text}` / `message {to?, text}` / `setScenario {scenario}` | Mission, messages, notes privées MJ |

## Combat

`state.combat = { order: [{tokenId, init}], turn, round, xpPool }`. `activeTokenId(state)` = token dont c'est le tour. Un monstre à 0 PV ajoute son `xp` à `xpPool`. Fin de tour d'un joueur → `endTurnTick`.

## Helpers exportés

`initialState(code, hostId)`, `viewFor(state, playerId)`, `activeMap`, `tokenName`, `tokenHp → [hp, max]`, `activeTokenId`.

## Ajouter une action

1. L'ajouter au type `Action` (et à `MJ_ONLY` si réservée au MJ).
2. Ajouter le `case` dans `reduce` ; valider toute donnée reçue (elle vient du réseau).
3. Un test dans `game.test.ts` si la logique n'est pas triviale.
4. Mettre à jour le tableau ci-dessus.
