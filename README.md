# SYSTÈME — JDR en ligne (Arise)

L'hôte crée la partie dans son navigateur, les autres rejoignent avec un **code**. Fiches des 5 classes, HUD joueur, panneau MJ, carte 2D/3D avec brouillard de guerre.

## Jouer (aucune installation)

Version en ligne, mise à jour à chaque push sur `main` : **https://totow0rld.github.io/jdr-arise/**

Les sauvegardes restent dans le navigateur de chaque PC : pour changer de PC, exporter la partie (onglet MJ « Session ») puis l'importer depuis l'accueil.

## Lancer en local

Windows : installer [Node.js](https://nodejs.org), puis double-cliquer sur `lancer.bat` (installe les dépendances au premier lancement et ouvre le navigateur).

Linux / macOS / terminal Windows :

```bash
npm install
npm run dev        # http://localhost:5173
npm test
npm run build      # site statique dans dist/
```

Pour jouer à distance, tout le monde doit ouvrir **la même adresse** : déposez `dist/` sur un hébergement statique (GitHub Pages, Netlify, Cloudflare Pages…). Aucun serveur de jeu à installer.

## Documentation

Index : [`CLAUDE.md`](CLAUDE.md). Un fichier par thème dans [`docs/`](docs/) : architecture, règles, moteur, réseau, design, interface, carte, données, limites.
