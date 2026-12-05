# Limites connues et pistes

Recenser ici chaque `// shortcut:` du code (chercher `grep -rn "shortcut:" src`). Retirer la ligne quand c'est corrigé.

## Raccourcis marqués dans le code

| Où | Limite | Quand l'améliorer |
|---|---|---|
| `src/ui/Dice3D.tsx` `RollView` | Un nombre de faces sans modèle (hors d4–d20 et d100) n'affiche aucun dé, seul le journal donne le résultat | Si ces dés servent en jeu (ajouter une pastille) |
| `src/game/vision.ts` `isVisible` | Pas de murs ni de ligne de vue, seule la distance compte | Si les cartes ont des couloirs/murs importants |
| `src/game/reducer.ts` `viewFor` | Les monstres cachés restent dans l'état envoyé aux joueurs (masqués au rendu) | Si la triche devient un sujet |
| `src/net/session.ts` (hello) | Identité = pseudo, sans mot de passe : quiconque tape le pseudo d'un joueur connecté prend sa place (reconnexion) | Si la partie sort du cercle d'amis |
| `src/net/session.ts` (hello) | Toutes les images de carte sont envoyées à la connexion | Si les parties ont beaucoup de cartes |

## Autres limites

- Effets de zone, dégâts sur la durée, boucliers, contres, pourcentages : journalisés, pas appliqués (le MJ ajuste les PV).
- XP de fin de combat partagée à parts égales (division entière).
- Pas de serveur TURN : certains réseaux (entreprise, 4G) peuvent bloquer le pair‑à‑pair. Le relais de signalisation PeerJS public doit être joignable.
- L'onglet de l'hôte doit rester ouvert pendant la partie.
- Carte 3D plate (pas de relief). Pinceau de brouillard en 2D seulement.
- Bundle JS ~1,4 Mo (three.js) : la 3D pourrait être chargée à la demande.

## Pas encore fait

- Bestiaire et catalogue d'objets depuis les docs Drive « Ennemis/boss » et « Objet/Sort/Compétence ». En attente : un ami prépare le bestiaire, le fournir avant de coder.
- Système de maîtrise et capture du Dompteur (doc « Plan Base »).
- Skins de dés (apparence au choix pour les dés 3D), idée à faire plus tard.
