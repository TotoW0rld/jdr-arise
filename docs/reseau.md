# Réseau et sauvegarde

Code : `src/net/session.ts`, `src/net/storage.ts`, `src/net/assets.ts` (validation des assets, testée par `src/net/assets.test.ts`).

## Connexion par code

- `newCode()` : 6 caractères sans ambiguïté (pas de 0/O/1/I).
- Hôte : `hostGame(name, role, save?)` crée un `Peer` d'identifiant `jdr-arise-v1-<CODE>` sur le relais public PeerJS. Code déjà pris → erreur « déjà hébergé ».
- Joueur : `joinGame(code, name, role)` se connecte à cet identifiant, envoie `hello`. Le relais ne sert qu'à la mise en relation, le jeu passe en WebRTC direct.
- Reconnexion : un `hello` avec un pseudo déjà connecté remplace l'ancienne connexion (fermée sans `leave`) et retrouve la même fiche. Seuls le pseudo vide et celui du MJ hôte sont refusés. À `pagehide`, le `Peer` est détruit pour fermer la connexion aussitôt.
- Perte de connexion côté joueur → statut `lost`, nouvelle tentative toutes les 3 s.
- Délai de connexion (`JOIN_TIMEOUT`, 15 s, dans `joinGame`) : le relais peut trouver l'hôte (pas d'erreur `peer-unavailable`) sans que le lien WebRTC ne s'ouvre jamais (NAT symétrique, 4G, sans TURN). Passé ce délai : statut `error` avec un message clair à la connexion, ou nouvelle tentative si la partie était déjà en cours. L'état ICE est écrit dans la console (`[réseau] état ICE`, erreurs du lien) pour le diagnostic.

## Serveurs ICE (`src/net/ice.ts`)

- `rtcConfig()` est passé aux deux `Peer` (`hostGame` et `joinGame`) : STUN Google, plus un relais TURN si `VITE_TURN_URLS` (URLs séparées par des virgules), `VITE_TURN_USERNAME` et `VITE_TURN_CREDENTIAL` sont définies au build. Vides : STUN seul (`hasTurn` faux).
- En local : copier `.env.example` en `.env.local` (non commité, `*.local` dans `.gitignore`) et le remplir, puis relancer `npm run dev`.
- GitHub Pages : créer les trois **secrets du dépôt** du même nom (Settings › Secrets and variables › Actions). `.github/workflows/pages.yml` les passe à `npm run build` ; absents = STUN seul.
- Test du relais : ajouter `?relay` à l'URL (des deux côtés) force `iceTransportPolicy: 'relay'`, donc uniquement TURN : si la partie se rejoint ainsi, le relais fonctionne.
- Les identifiants TURN finissent dans le bundle (site statique, voir limites.md).
- `leaveGame()` ferme tout. En dev, `import.meta.hot.dispose` libère le Peer au rechargement à chaud.

## Messages (`Msg`)

| Message | Sens | Contenu |
|---|---|---|
| `hello {name, role}` | joueur → hôte | Première demande |
| `action {action}` | joueur → hôte | Une `Action` (voir `moteur.md`) |
| `state {state}` | hôte → joueur | Vue filtrée `viewFor` |
| `asset {id, data}` | deux sens | Image de carte ou figurine `.glb` (data URL), voir « Assets » |
| `error {text}` | hôte → joueur | Refus (pseudo vide ou pseudo de l'hôte) |

## État de session (`useSession()`)

`{ status: 'idle'|'connecting'|'online'|'lost'|'error', error?, isHost, me, state, assets }`. `me` = identifiant joueur = pseudo normalisé (minuscules, 24 car.).

## API pour l'UI

`dispatch(action)`, `addAsset(dataUrl) → id` (image ≤ 8 M caractères), `addModel(file) → Promise<id>` (figurine `.glb`, erreurs « Figurine trop lourde (5 Mo max) » / « Fichier .glb invalide »), `MAX_MODEL_BYTES`, `currentSave()`, `hostGame`, `joinGame`, `leaveGame`, `newCode`.

## Assets (images et figurines)

Stockés dans `session.assets` (id → data URL), hors état : l'état ne garde que l'id (`maps[*].imageId`, `players[*].model`, `tokens[*].monster.model`). Validation dans `src/net/assets.ts` :

- `isImage` : `data:image/…`, ≤ `MAX_ASSET` (8 M caractères).
- `isModel` : `data:model/gltf-binary;base64,` dont le base64 commence par `Z2xURg` (octets « glTF »), taille binaire (longueur base64 × 3/4 − remplissage) ≤ `MAX_MODEL_BYTES` (5 Mio ≈ 7 M caractères, sous `MAX_ASSET`).
- `isAssetId` : chaîne de 1 à 40 caractères.

Qui peut envoyer quoi (vérifié par l'hôte à la réception d'un `asset`) : image = MJ seulement ; figurine = tout joueur présent dans `state.players`, et seulement sous un id encore inconnu (pas d'écrasement). Un joueur ne garde que les assets valides (image ou figurine) reçus de l'hôte. `addModel` force le préfixe glTF binaire (le navigateur donne souvent `application/octet-stream`), vérifie les octets magiques puis partage comme `addAsset`.

## Sauvegarde

- Hôte : sauvegarde automatique 800 ms après chaque changement dans IndexedDB (base `jdr-arise`, magasin `saves`, clé = code).
- `Save = { state, assets, savedAt }` : `currentSave()` garde les assets référencés par les cartes, les joueurs (`model`) et les monstres des tokens (`monster.model`). Les nouveaux arrivants reçoivent ces mêmes assets. Format inchangé : les anciennes sauvegardes (sans figurines) restent valides, `parseSave` accepte tout dictionnaire d'assets.
- `listSaves`, `deleteSave`, `saveGame`, `parseSave(text)` (valide un fichier `.json` importé).
- Reprise (`hostGame` avec `save`) : l'hôte reprend l'identité donnée par `savedHost(save)` (`storage.ts`, testée par `storage.test.ts`), pas le pseudo tapé (les onglets d'un navigateur partagent le pseudo, qui peut être celui d'un joueur). Ordre : joueur `hostId` s'il est MJ, sinon le premier MJ de la partie (répare une sauvegarde où l'hôte avait pris la fiche d'un joueur), sinon `hostId` s'il est dans `players`, sinon (sauvegarde sans joueur ou hôte inconnu) le pseudo tapé. L'accueil affiche « vous : <nom> » à côté de chaque sauvegarde. Le joueur dont le pseudo était tapé peut ensuite rejoindre normalement.
- Export : onglet MJ « Session » (hôte uniquement). Import / reprise : accueil.

## Sécurité

L'hôte valide tout (`reduce` dans un try/catch, permissions, bornes). Les assets reçus sont vérifiés (`isImage` / `isModel`, voir « Assets »). Voir `limites.md` pour l'identité par pseudo.
