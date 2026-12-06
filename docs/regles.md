# Règles du jeu

Code : `src/game/rules.ts` (fonctions pures), `src/game/types.ts` (types et constantes). Source : fiches HTML (`donnees.md`) et doc Drive « Statistique ».

## Attributs

`for` Force · `vit` Vitalité · `agi` Agilité · `spi` Esprit · `int` Intelligence · `luk` Chance (`ATTRS` dans `types.ts`).
Règle Drive : **chaque tranche de 10 points = +1 sur le dé** concerné.

## Stats dérivées (`rules.ts`)

| Fonction | Formule |
|---|---|
| `maxHp` | 10 + VIT × 2 |
| `maxMp` | ESP × 4 |
| `defense` | ⌊VIT / 10⌋ — retirée des dégâts reçus par un personnage |
| `mpRegen` | arrondi(maxMP × 10 %) par fin de tour |
| `power` | ⌊INT / 10⌋ (Healer, Magicien) sinon ⌊FOR / 10⌋ — ajouté aux dégâts/soins des compétences |
| `maxPm` | 3 + ⌊AGI / 10⌋ — points de mouvement par tour de combat |
| Initiative | d20 + ⌊AGI / 10⌋ (joueurs) ; d20 + `init` (monstres) — dans `reducer.ts` `startCombat` |
| Jet d'attribut | d20 + ⌊attr / 10⌋ + modificateur (`Dice` dans `Side.tsx`) |

## Progression

- `xpNeeded(level)` = `XP_COSTS[level - 1]` (table commune aux 5 fiches, niveau max 100).
- `gainXp` : par niveau gagné → +1 à chaque attribut, +2 points d'évolution, PV/MP restaurés. Retourne les compétences débloquées.
- Points d'évolution : action `spendPoint` (+1 à un attribut).
- `rank(level)` : F 1–10 · E 11–25 · D 26–40 · C 41–60 · B 61–75 · A 76–90 · S 91+.
- Spécialisation au niveau `subclassUnlockLevel` (20), **irréversible** (`chooseSubclass`), seulement après autorisation du MJ (`allowSubclass` → `subclassAllowed`, absent = non). Magicien : pas de spécialisation, 5 écoles, sorts équipés dans `slotLimit` (6) emplacements (`toggleSlot`).

## Compétences

- Type `Skill` : `cost` (MP), `cd` (tours), `dmg` / `heal` / `effect` (texte de la fiche), `unlockAt`, `group` (`base` ou id de spécialisation).
- Cooldown par rang de compétence `{1:1, 2:2, 3:3, 4:4, 5:5}` ; le Magicien a son propre `cd` par sort.
- `unlockedSkills` : niveau atteint ET (`base` ou spécialisation choisie). `actionBar` : sorts équipés (Magicien) sinon tous les débloqués.
- `skillEffect` : n'applique automatiquement que si le texte **commence** par des dés (`3d6 AoE`, `2×1d4`). Bouclier, contre, pourcentages → journalisé seulement, le MJ arbitre.
- Attaque de base : `character.atk` (défaut `1d6`), `useSkill` avec `skillId: null`.

## Déplacement en combat

Constantes dans `rules.ts`, à changer en un endroit : `PM_BASE = 3`, `PM_PER_AGI = 10` (+1 PM par tranche de 10 d'Agilité), `STEP_COST` (PM par case : 1 pour tous les modes). Monstre : `PM_BASE`.
- Déplacement en 4 directions, une case = un pas (`path.ts`, `moveAlong` dans `moteur.md`).
- PM remis au maximum au début du tour de chaque token, dépensés seulement pendant son tour. Hors combat : aucune limite.
- Modes (`MOVE_MODES` de `types.ts`) : Marche, Course, Marche silencieuse ; tous à 1 PM par case, la différence est visuelle (silence : accroupi, plus lent) et le MJ est averti de la marche silencieuse par un journal privé.
- Un pion caché au joueur (brouillard, obscurité) ne refuse pas son chemin : le pion s'arrête sur la case d'avant et ne paie que les cases parcourues.

## Tours, repos

- `endTurnTick` : regen MP, cooldowns −1.
- `fullRest` (action MJ `rest`) : PV/MP pleins, cooldowns remis à zéro.

## Dés

`rollDice(expr)` : accepte `NdM`, sommes `NdM+NdM`, répétitions `2×1d4`, valeur fixe `10`. Renvoie `null` si l'expression ne commence pas par des dés. Plafonds : 20 répétitions, 100 dés, 1000 faces.

## Équipement

`SLOTS` : casque, plastron, jambière, botte, bague, collier, main D., main G. Un `Item` a `slot?` (équipable), `hp?`/`mp?` (consommable, dés ou valeur fixe), `qty`.
