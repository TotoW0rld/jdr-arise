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
- Un joueur sans fiche voit obligatoirement `CharacterPicker`. Overlay « connexion perdue » si `status === 'lost'`.

## `Hud.tsx` — HUD joueur

Rang, nom, classe, niveau ; jauges PV/MP/XP ; DEF, regen, bonus ; bouton points d'évolution. Barre d'actions : attaque de base + `actionBar(c)` (icône, coût MP, cooldown restant, info-bulle avec dégâts/soins/effet). Cible = token `selected`. Boutons Fin du tour, Fiche, Inventaire, Compétences, Torche.

## `Sheet.tsx` — fiche complète

- `CharacterPicker` : nom + 5 cartes de classe, import de fiche `.json`.
- `Sheet` onglets : **Profil** (rang, stats dérivées, attaque de base, attributs + points, spécialisation avec confirmation, export, changer de fiche) · **Compétences** (par groupe, verrouillées/débloquées, équiper pour le Magicien) · **Inventaire** (8 emplacements, objets : utiliser / équiper / jeter, or).

## `GmPanel.tsx` — panneau MJ

| Onglet | Contenu |
|---|---|
| Combat | Lancer combat, tour suivant, fin de combat + XP, repos long, token sélectionné (dégâts/soins, torche, retirer, attaque de monstre), créer et placer un monstre |
| Carte | Liste des cartes, import d'image (réduite à 2048 px JPEG), carte vide, nom, grille colonnes/lignes, visibilité (jour/pénombre/grotte), torches, brouillard (pinceaux, tout révéler/masquer) |
| Trésors | Destinataire, objet (nom, description, emplacement, quantité, PV/MP rendus, équiper), XP hors combat |
| Scénario | Mission diffusée, message à tous / privé, étapes de scénario privées |
| Session | Joueurs connectés, nommer/retirer MJ, export de la sauvegarde (hôte) |

## `Side.tsx`

`Log` (journal coloré par type ; entrées `hidden` en italique atténué, info-bulle « Visible par le MJ uniquement »), `Dice` (d4→d100, nombre, modificateur, jets d'attribut ; case « Lancer caché » pour le MJ, état local qui reste cochée entre les lancers et envoie `hidden` sur chaque `roll`), `Initiative` (ordre, tour actif surligné, clic = sélection), `Toasts` (entrées `toast`, 5 s).
