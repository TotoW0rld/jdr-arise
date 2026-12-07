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
| Initiative | d20 + ⌊AGI / 10⌋ (joueurs) ; d20 + `init` (monstres) — `initMod` dans `reducer.ts` (`startCombat` automatique, ou `prepareCombat` → `rollInitiative` / saisie MJ → `beginCombat`) |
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
- Attaque de base : `useSkill` avec `skillId: null`, dés de l'arme en main (`Item.dice`, main D. puis main G.) sinon `character.atk` (défaut `1d6`). `power` (⌊FOR ou INT / 10⌋, « chaque 10 de stat = +1 sur le dé ») s'ajoute aux dégâts et soins.
- Une attaque (base ou compétence à dégâts automatiques) exige une cible ; un soin sans cible vise soi.

## Actions en combat

- Attaque de base et compétences : seulement au tour du pion du joueur, `actionsPerTurn` actions par tour (`Character.actionsPerTurn`, 1–5, absent = 1 ; remis à zéro au début de son tour). Objets et déplacement ne comptent pas. Hors combat : libre. Le MJ n'est jamais limité.
- Portée en cases (distance Manhattan, comme les déplacements) : attaque de base = `Item.range` de l'arme, sinon 1 (contact) ; compétence = table `SKILL_RANGE` de `ranges.ts`, sinon 6 ; compétence sans dégâts ni soin = 0 (sur soi).
- Portées des compétences **déduites des descriptions, à valider par le MJ** (aucune valeur chiffrée dans les fiches ni au Drive) : 1 contact ou autour de soi (lames, poings, AoE « ennemis proches »), 2 allonge (Lancier `la1 la4 la6 la7 la8 la11`), 4 charge (`g6 la5 la10`, ranger `tr5 do8`), 6 à distance (shuriken `n2`, flèche de feu `py2`, tirs du ranger), 10 longue portée (Artilleur `ar*`).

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

- Avantage / désavantage (action `roll`, 1d20 seul) : 2 d20, on garde le meilleur / le pire ; critique (20) et échec (1) se lisent sur le dé gardé (`keptDice`).
- Un jet toutes les 3 s au plus par personne (`ROLL_COOLDOWN_MS`).

## Équipement

`SLOTS` : casque, plastron, jambière, botte, bague, collier, main D., main G. Un `Item` a `slot?` (équipable), `hp?`/`mp?` (consommable, dés ou valeur fixe), `dice?` / `range?` (arme : dés et portée de l'attaque de base), `qty`.

Armes prêtes (`ITEM_PRESETS`, dés du Drive « Objet/Sort/Compétence », portées non chiffrées au Drive : 1 contact, 6 « longue portée ») : épée courte 1d6 / 1, dague 1d4 / 1, bâton de mage 1d6 / 6, arc court 1d8 / 6, bouclier en bois 1d8 / 1. Table complète du Drive : `WEAPON_DICE` (`items.ts`).
