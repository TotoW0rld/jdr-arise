# Réseau et sauvegarde

Code : `src/net/session.ts`, `src/net/storage.ts`.

## Connexion par code

- `newCode()` : 6 caractères sans ambiguïté (pas de 0/O/1/I).
- Hôte : `hostGame(name, role, save?)` crée un `Peer` d'identifiant `jdr-arise-v1-<CODE>` sur le relais public PeerJS. Code déjà pris → erreur « déjà hébergé ».
- Joueur : `joinGame(code, name, role)` se connecte à cet identifiant, envoie `hello`. Le relais ne sert qu'à la mise en relation, le jeu passe en WebRTC direct.
- Perte de connexion côté joueur → statut `lost`, nouvelle tentative toutes les 3 s.
- `leaveGame()` ferme tout. En dev, `import.meta.hot.dispose` libère le Peer au rechargement à chaud.

## Messages (`Msg`)

| Message | Sens | Contenu |
|---|---|---|
| `hello {name, role}` | joueur → hôte | Première demande |
| `action {action}` | joueur → hôte | Une `Action` (voir `moteur.md`) |
| `state {state}` | hôte → joueur | Vue filtrée `viewFor` |
| `asset {id, data}` | deux sens | Image de carte (data URL) ; seul un MJ peut en envoyer |
| `error {text}` | hôte → joueur | Refus (ex. pseudo déjà pris) |

## État de session (`useSession()`)

`{ status: 'idle'|'connecting'|'online'|'lost'|'error', error?, isHost, me, state, assets }`. `me` = identifiant joueur = pseudo normalisé (minuscules, 24 car.).

## API pour l'UI

`dispatch(action)`, `addAsset(dataUrl) → id` (image ≤ 8 M caractères), `currentSave()`, `hostGame`, `joinGame`, `leaveGame`, `newCode`.

## Sauvegarde

- Hôte : sauvegarde automatique 800 ms après chaque changement dans IndexedDB (base `jdr-arise`, magasin `saves`, clé = code).
- `Save = { state, assets, savedAt }` (assets = images utilisées par les cartes).
- `listSaves`, `deleteSave`, `saveGame`, `parseSave(text)` (valide un fichier `.json` importé).
- Export : onglet MJ « Session » (hôte uniquement). Import / reprise : accueil.

## Sécurité

L'hôte valide tout (`reduce` dans un try/catch, permissions, bornes). Les images reçues sont vérifiées (`isImage`). Voir `limites.md` pour l'identité par pseudo.
