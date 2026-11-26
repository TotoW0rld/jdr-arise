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

## Composants de base (`kit.tsx`)

`Win {title?, right?}` fenêtre · `Btn {on?, danger?}` bouton · `Bar {value, max, color, label?, slim?}` jauge (rôle `meter`) · `Modal {title, onClose?, wide?}` · `readFile(file, 'text'|'dataURL')` · `download(nom, data)`.

## Conventions

- Toujours réutiliser `Win`/`Btn`/`Bar` plutôt que recréer un style.
- Accessibilité : `aria-label` sur les boutons-icônes, `role="tablist"/"tab"` pour les onglets, `role="alert"` pour les erreurs.
- Confirmations (`confirm()`) avant toute action destructive (supprimer, quitter, repos long).
