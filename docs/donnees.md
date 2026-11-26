# Données : fiches, extraction, Drive

Code : `fiches/`, `scripts/extract-classes.mjs`, `src/data/classes.json` (généré), `importCharacter` dans `src/game/rules.ts`.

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
