# Guide complet d'Arise (SYSTÈME)

Ce guide passe en revue chaque écran, bouton, champ et raccourci du jeu. Les libellés en **gras** sont ceux que tu vois à l'écran.

Arise est un jeu de rôle en ligne. Une personne **héberge** la partie dans son navigateur : c'est souvent le Maître du Jeu (MJ). Les autres la rejoignent avec un **code de partie**.

Les marques 🎲 **Joueur** et 👑 **MJ** indiquent ce qui n'est visible que pour l'un des deux.

---

## 1. Accueil

C'est le premier écran : sur un fond animé (grille qui défile, particules, lueur bleue), la ligne « [ CONNEXION AU SYSTÈME ÉTABLIE ] », le titre **SYSTÈME** et le sous-titre « Jeu de rôle en ligne · interface de session ». Les fenêtres apparaissent l'une après l'autre. Si ton système demande de réduire les animations, tout reste immobile. Le bouton **Guide du jeu**, juste dessous, ouvre ce guide dans un nouvel onglet.

### Identité
- **Pseudo** : ton nom dans la partie. Il est obligatoire : sans lui, les boutons restent grisés.
  - Le jeu s'en sert pour te reconnaître à la reconnexion et te rendre ta fiche.
  - Il est mémorisé pour la prochaine fois.

### Créer une partie (tu seras l'hôte)
- Texte d'aide : « Votre navigateur héberge la session et la sauvegarde. Les autres vous rejoignent avec le code généré. »
- **Joueur** / **Maître du Jeu** : ton rôle dans la partie que tu crées (Maître du Jeu par défaut).
- **Créer et obtenir un code** : crée la partie et t'y fait entrer. Le code s'affiche en haut de l'écran de jeu.
- **Reprendre une session**, qui n'apparaît que s'il existe des sauvegardes dans ce navigateur. Chaque ligne affiche le code, la date, le nombre de joueurs et « vous : ‹pseudo› », avec deux boutons :
  - **Reprendre** relance cette partie, avec le même code ;
  - **✕** supprime définitivement la sauvegarde, après la confirmation « Supprimer définitivement la sauvegarde XXXX ? ».
- **Importer une sauvegarde (.json)** : relance une partie à partir d'un fichier exporté (voir Panneau MJ › Session). Si le fichier est illisible, un message rouge s'affiche dessous.

### Rejoindre une partie
- **Code de partie** : tape le code donné par l'hôte. Les lettres passent en majuscules et les symboles sont ignorés. Le dernier code utilisé est prérempli.
- **Joueur** / **Maître du Jeu** : le rôle demandé (Joueur par défaut). Comme l'indique la mention « Le rôle de MJ n'est accordé que si la partie n'en a pas encore. », tu entres comme joueur si la partie a déjà un MJ.
- **Rejoindre**, ou la touche `Entrée` : actif dès que le code fait 4 caractères et que le pseudo est rempli.

### Messages en bas
- **Connexion au relais…** : connexion en cours.
- Un message rouge s'affiche si la connexion échoue, par exemple avec un code inconnu.
- Si le lien direct avec l'hôte ne s'ouvre pas en 15 secondes, le message « Impossible d'établir la connexion directe avec l'hôte… » s'affiche : vos deux réseaux sont trop fermés (souvent la 4G ou un réseau d'entreprise). Essaie depuis un autre réseau, une box en Wi-Fi par exemple.

---

## 2. Écran de partie et barre du haut

La carte occupe tout l'écran, et les fenêtres flottent par-dessus. Entre deux fenêtres, tu peux toujours cliquer sur la carte.

### Barre du haut, de gauche à droite
- **SYSTÈME** : le titre.
- **Le code de partie**, avec la mention **code** : un clic le copie pour l'envoyer aux autres. La mention devient **copié** une seconde et demie. Infobulle : « Copier le code de partie ».
- **Ton rôle** : « Maître du Jeu » ou « Joueur », suivi de « · hôte » si la partie est hébergée chez toi.
- **La liste des participants** : une pastille de couleur (celle de la classe, rose pour un MJ sans fiche, grise sinon), puis le nom du personnage ou le pseudo.
  - La mention **MJ** suit le Maître du Jeu.
  - Une personne déconnectée apparaît pâlie, avec l'infobulle « Hors ligne ». Les personnes connectées ont l'infobulle « Connecté ».
- **2D** / **3D** : change la vue de la carte. Ce choix ne concerne que toi.
- **Journal** : affiche ou cache la colonne de droite (Journal et Dés).
- **Créer ma fiche** : présent seulement si tu n'as pas de fiche. Il ouvre le choix du personnage.
- **Redevenir MJ** : présent seulement pour l'hôte quand il est passé joueur. Il lui rend le rôle de MJ.
- **Guide** : ouvre ce guide dans un nouvel onglet.
- **Quitter** : te fait quitter la partie, après une confirmation :
  - pour l'hôte : « Fermer la partie ? Les joueurs seront déconnectés ; la sauvegarde reste dans ce navigateur. » ;
  - pour les autres : « Quitter la partie ? ».

### Sous la barre
- En combat, **la file d'initiative** s'affiche (voir partie 7).
- Si le MJ a diffusé une mission, un bandeau **Mission** suivi du texte de la mission apparaît.

### Disposition
- **À gauche** : le panneau **Maître du Jeu** (👑 MJ seulement).
- **À droite** : **Journal** et **Dés**, que tu peux cacher avec le bouton **Journal**.
- **En bas** : le HUD de ton personnage si tu as une fiche. Un 👑 MJ sans fiche n'a qu'une petite fenêtre **Déplacement** en bas à droite.
- **Couleur** : l'interface prend la couleur de ta classe.

### Fenêtres qui peuvent s'ouvrir
- **Sélection de la fiche** : obligatoire pour un joueur sans fiche, qui ne peut pas la fermer. Le MJ peut s'en passer.
- **Niveau supérieur !** (voir partie 3).
- **Connexion à l'hôte perdue** : le texte « Nouvelle tentative toutes les 3 secondes… » s'affiche, et le jeu se reconnecte tout seul. Le bouton **Retour à l'accueil** abandonne la partie.
- **Fermer une fenêtre** : la croix **✕** en haut à droite, ou un clic dans le fond sombre autour de la fenêtre.

---

## 3. La fiche de personnage

### Choisir sa fiche (« Sélection de la fiche »)
- **Nom du personnage** : prérempli avec ton pseudo.
- **5 cartes de classe** : **Assassin**, **Guerrier**, **Healer**, **Magicien**, **Ranger**.
  - Chaque carte montre les 6 attributs de départ (FOR, VIT, AGI, SPI, INT, LUK). Les points forts sont en couleur.
  - En dessous, la carte liste les voies de spécialisation, par exemple « Voies (niv. 20) : Protecteur, Berserker, Lancier, Sentinelle ». Pour le Magicien, elle indique « 6 emplacements de sorts » et ses écoles.
  - Un clic sur une carte crée le personnage.
- **Importer une fiche (.json)** : reprend une fiche exportée. L'aide précise : « Export de cette application, ou JSON.stringify(localStorage) depuis une fiche HTML sauvegardée. » Une erreur s'affiche en rouge si le fichier ne convient pas.

| Classe | Voies de spécialisation (niveau 20) |
|---|---|
| Assassin | Voleur, Ninja, Empoisonneur, Voleur Arcanique |
| Guerrier | Protecteur, Berserker, Lancier, Sentinelle |
| Healer | Prêtre, Ensorceleur, Sage |
| Ranger | Traqueur, Dompteur, Artilleur |
| Magicien | Pas de voie : 6 emplacements de sorts à équiper |

### Ouvrir la fiche
Utilise les boutons **Fiche**, **Inventaire** ou **Compétences** du HUD. La fenêtre s'intitule « Fiche — ‹nom› · ‹classe› » et a trois onglets : **Profil**, **Compétences** et **Inventaire & équipement**.

### Onglet Profil
- **Pseudo** : le nom du personnage. Il est enregistré quand tu cliques ailleurs.
- **Rang** : la lettre de rang (F à S) dans un carré de couleur, le titre du rang, puis « Niveau N · XP x / y ».
- **Statistiques calculées** :
  - **PV max** et **MP max** ;
  - **DEF**, qui est retirée des dégâts que tu reçois ;
  - **Regen +N MP/tour** ;
  - **Bonus dégâts/soins +N** ;
  - **Crédits** : ton argent.
- **Attaque de base (dés)** : par exemple « 1d6 ». Tu peux la modifier, et c'est elle que lance le bouton **Attaque** du HUD.
- **Personnage 3D** : ton apparence en vue 3D. Les choix sont **Magicien (Arise)**, **Rôdeur**, **Rôdeuse**, **Paysan**, **Paysanne**, ou **Aucun (pion simple)** pour un simple cylindre.
- **Importer ma figurine 3D (.glb)** : tu peux aussi utiliser ton propre modèle 3D. Le bouton devient alors **Remplacer la figurine**, et **Retirer la figurine** apparaît. Le message « Figurine chargée (visible en vue 3D seulement). » confirme l'import.
- **Skin de mes dés** : voir partie 6.
- **Exporter la fiche** : télécharge ta fiche en fichier .json.
- **Changer de fiche…** : rouvre le choix de classe.
- **Attributs** : Force, Vitalité, Agilité, Esprit, Intelligence, Chance.
  - Si tu as des points d'évolution, la mention « · N point(s) à répartir » s'affiche.
  - Un bouton **+** sous chaque attribut y ajoute 1 point.
- **Spécialisation**, pour toutes les classes sauf le Magicien :
  - avant le niveau 20, la fiche affiche « Disponible au niveau 20 (niv. N actuellement). » ;
  - au niveau 20, tant que le MJ n'a pas autorisé, elle affiche « En attente de l'autorisation du MJ » ;
  - une fois autorisée, chaque voie a un bouton **Choisir**. Le bouton est remplacé par **Confirmer** / **Annuler**, avec l'avertissement « ⚠ Ce choix est définitif. » ;
  - une fois la voie choisie, la fiche affiche son nom, son icône et son passif.

### Onglet Compétences
- Les compétences sont rangées par groupe. Chaque carte affiche :
  - l'icône et le nom ;
  - le coût en MP et la recharge en tours, par exemple « 3 MP · 2T » ;
  - les dégâts en rouge, les soins en vert et l'effet ;
  - la description ;
  - le « Rang N ».
- 🎲 **Joueur** : tu ne vois que tes compétences débloquées, pour garder la surprise.
- 👑 **MJ** : il voit aussi les compétences verrouillées, marquées « 🔒 Niveau N ».
- **Magicien** : une ligne « x / 6 sorts équipés dans la barre d'actions ». Chaque sort débloqué a un bouton **Équiper** / **Retirer**, et seuls les sorts équipés vont dans la barre d'actions.

### Onglet Inventaire & équipement
- **Équipement** : 8 emplacements, **Casque**, **Plastron**, **Jambière**, **Botte**, **Bague**, **Collier**, **Main D.**, **Main G.**
  - Un emplacement vide affiche « — vide — ».
  - Un emplacement rempli affiche le nom de l'objet, ses dés et sa portée si c'est une arme (« ⚔ 1d8, portée 6 cases »), sa description et un bouton **Retirer**, qui renvoie l'objet dans l'inventaire.
- **Inventaire dimensionnel** : tes crédits sont affichés à droite.
  - Vide, il affiche « Inventaire vide. Le MJ attribue les objets et le butin. »
  - Chaque objet montre son nom, « ×N » s'il y en a plusieurs, son emplacement, les dés et la portée d'une arme, « +… PV », « +… MP » et sa description.
  - Il a trois boutons :
    - **Utiliser** : pour les objets qui rendent des PV ou des MP ;
    - **Équiper** : pour les objets qui ont un emplacement ;
    - **✕** : jette l'objet, après la confirmation « Jeter ‹objet› ? ».
- **Pastille « 3D »** : elle signale un objet qui se voit sur ton personnage en vue 3D. Infobulle : « Visible sur le personnage 3D ».

### Fiche d'un autre joueur (👑 MJ)
Elle s'ouvre depuis Panneau MJ › Session › **Fiche**. Elle est en lecture seule, avec les compétences verrouillées visibles.

Son seul bouton est **Autoriser la spécialisation** / **Retirer l'autorisation**. Il apparaît quand le joueur a atteint le niveau requis et n'a pas encore choisi de voie, et le joueur reçoit une notification.

### Popup « Niveau supérieur ! »
Elle s'ouvre chez le joueur qui monte de niveau. Elle affiche :
- « Niveau N » ;
- le nouveau rang s'il change, par exemple « Rang E — Le Chasseur Certifié » ;
- « +N points d'évolution · PV et MP restaurés » ;
- au passage du niveau 20, la phrase « Tu peux désormais choisir ta spécialisation dans ta Fiche (onglet Profil), une fois que le MJ l'aura autorisée. »

Le bouton **Voir les compétences** affiche les nouvelles compétences débloquées, puis **Fermer**. La touche `Échap` ferme aussi la popup.

Si tu gagnes plusieurs niveaux d'un coup, tout est regroupé dans une seule popup. Pendant qu'elle est ouverte, les notifications du système ne s'affichent pas, mais elles restent dans le Journal. Les messages du MJ, eux, s'affichent quand même.

---

## 4. Le HUD (bas de l'écran) et le déplacement

### Fenêtre personnage, à gauche
- La lettre de rang dans un carré de couleur. Son infobulle donne « Rang X — titre ».
- Le nom, la classe (et la voie si elle est choisie), et le **Niveau**.
- Les barres **PV** (rouge) et **MP** (bleue), avec « valeur / max ».
- Une fine barre d'XP avec « XP x / y » (« MAX » au niveau maximum), puis « DEF N · +N MP/tour · +N dégâts ».
- **N point(s) d'évolution à répartir** : ce bouton doré apparaît s'il te reste des points, et ouvre la fiche sur Profil.

### Fenêtre Actions, au centre
- **Le titre indique ta cible** : « Cible : ‹nom› », ou « Aucune cible — clique sur un pion de la carte ». Pour choisir une cible, clique sur un pion de la carte ou sur un nom dans la file d'initiative.
- **À toi de jouer** clignote à droite quand c'est ton tour en combat.
- **⚔️ Attaque** : lance ton attaque de base sur la cible. Les dés indiqués dessous sont ceux de l'arme en main (par exemple 1d8 pour un arc), sinon ceux de ta fiche. Elle ne coûte pas de mana.
- **Une case par compétence** : icône, nom, et coût en MP en haut à droite (en rouge si tu n'as pas assez de mana).
  - Si la compétence est en recharge, la case est assombrie avec le nombre de tours restants.
  - **Un soin sans cible te soigne toi-même.**
- **Infobulle** : dès que tu survoles une case (ou que tu l'atteins avec `Tab`), une fenêtre s'ouvre juste au-dessus. Elle reste toujours dans l'écran. `Échap` la ferme.
  - Compétence : nom, groupe, niveau, **Coût** en MP, **Recharge** en tours (et « encore N » si elle recharge), **Dégâts** ou **Soin** (dés), **Portée**, **Effet** et description. Si l'effet n'est pas automatique, elle précise « Effet à arbitrer par le MJ (pas d'application automatique). »
  - Attaque : **Dégâts** (dés de l'arme, avec son nom), **Portée**.
  - **Portée** : « Contact » (case voisine), « N cases », ou « Soi » (compétence sans dégâts ni soin, sur toi).
- **Aperçu de portée** : pendant le survol, les cases à portée sont teintées sur la carte autour de ton pion (pas pour « Soi »).
- 🎲 **En combat** : une seule action par tour (attaque **ou** compétence), et seulement à ton tour. Sinon les cases sont grisées et l'infobulle commence par la raison en rouge : « Ce n'est pas ton tour » ou « Plus d'action ce tour ». Se déplacer et utiliser un objet ne comptent pas. 👑 Le MJ n'a pas cette limite.
- **Refus possibles**, affichés en notification :
  - « Choisis une cible » : une attaque ou une compétence de dégâts sans cible ;
  - « Hors de portée (N cases) » : la cible est trop loin (N = ta portée) ;
  - « Ce n'est pas ton tour », « Plus d'action ce tour » ;
  - « Mana insuffisant », ou « ‹compétence› : encore N tour(s) ».

### Fenêtre de droite
- **Déplacement** : le choix du mode, détaillé plus bas.
- **⏳ Fin du tour** :
  - **En combat** : actif seulement à ton tour, il passe au suivant. Sinon le message « Ce n'est pas ton tour » s'affiche.
  - **Hors combat** : il fait passer un tour à ton personnage. Les MP se régénèrent et les recharges baissent d'un tour, avec dans le journal « ‹nom› termine son tour (+N MP) ».
- **Fiche**, **Inventaire**, **Compétences** : ouvrent la fiche sur le bon onglet.
- **🔥 Torche** : allume ou éteint une torche portée par ton pion, qui éclaire 5 cases autour de toi. Le bouton est surligné quand elle est allumée.

### Les modes de déplacement
Les trois boutons sont **🚶 Marche**, **🏃 Course** et **🤫 Silence**. Le choix reste mémorisé dans ton navigateur.

| Mode | Touche | Effet |
|---|---|---|
| Marche | `1` | 1 PM par case en combat |
| Course | `2` | Même coût que la marche, mais le pion court plus vite à l'écran |
| Marche silencieuse | `3` | Le pion avance accroupi, plus lentement. Le MJ est prévenu en privé : « X avance en marche silencieuse » |

En combat, **PM n / max** s'affiche à côté de « Déplacement » : ce sont tes points de mouvement restants ce tour, en rouge à 0. 👑 Le MJ voit ceux du pion dont c'est le tour, et le nom du pion en infobulle.

### Se déplacer
- **Pour aller quelque part, clique sur une case** : ton pion y va à pied, par le chemin le plus court en 4 directions (pas de diagonale).
- **Aperçu au survol** : des pastilles montrent le chemin, la dernière en plus gros. Leur couleur dépend du mode :

| Pastilles | Signification |
|---|---|
| Bleu clair | Marche |
| Ambre | Course |
| Mauve | Silence |
| Rouge | Chemin impossible, ou trop de PM |

- **En combat** :
  - les cases que tu peux atteindre sont teintées ;
  - une étiquette « coût / PM » s'affiche au bout du chemin ;
  - tes PM reviennent au maximum au début de chacun de tes tours.
- **Hors combat** : aucune limite de distance.
- **Messages possibles** :
  - « Pas assez de PM (N restants) » ;
  - « Zone inexplorée » ;
  - « Case infranchissable » (murs, maisons, arbres, eau sans pont…) ;
  - « En combat, cliquez une case : le chemin coûte des PM ».
- **Si un pion que tu ne voyais pas bloque le chemin** (dans le noir ou le brouillard), ton pion s'arrête juste avant lui. Tu lis alors « Déplacement interrompu », et seules les cases parcourues sont payées.
- 👑 **MJ** : il peut déplacer n'importe quel pion de la même façon (sélectionne-le puis clique sur une case). Il peut aussi **glisser** un pion pour le téléporter, ce qui ne coûte pas de PM et passe partout.

---

## 5. La carte (2D et 3D)

### Souris

| Geste | Vue 2D | Vue 3D |
|---|---|---|
| Clic sur une case libre | Déplacer le pion sélectionné, ou le tien | Pareil |
| Clic sur un pion que tu vois | Le sélectionner, pour en faire ta cible | Pareil |
| Clic dans le vide ou hors chemin | Désélectionner | Désélectionner |
| Glisser avec le clic gauche sur le fond | Faire défiler la carte | Tourner la caméra autour de la carte |
| Glisser avec le clic droit | — | Faire glisser la caméra (panoramique) |
| Molette | Zoomer vers la souris | Rapprocher ou éloigner la caméra |
| 👑 Glisser un pion | Le téléporter | Le téléporter |

- **Un pion caché n'est pas cliquable.** Un pion que tu ne vois pas (noir, brouillard) compte comme une case vide.
- **Le pion dont c'est le tour** porte un anneau doré, et une lumière en 3D.
- **Au-dessus de chaque pion** s'affichent son nom et une jauge de PV.
- **Un pion à 0 PV** est « à terre » : pâli en 2D, couché au sol en 3D. Il se relève s'il est soigné.

### Les vues
- **2D** : carte vue du dessus, comme un plateau.
- **3D** : vue en perspective, avec personnages animés, ombres, ciel, brume et horizon sur les cartes en tuiles.
- **Grande carte** (plus de 40 cases de côté), 🎲 côté joueur : la vue se centre sur ton groupe et le suit quand il bouge. Le MJ voit toute la carte.
- **Mode scène**, réglé par le MJ : l'image sert de décor de fond. En 3D, la caméra reste face au décor, sans panoramique et avec un angle limité.

### Lumière, obscurité, brouillard

| Visibilité (réglée par le MJ) | Tu vois… |
|---|---|
| Plein jour | Tout |
| Pénombre | Jusqu'à 6 cases autour de chaque personnage, et ce qu'éclairent les torches et les lanternes |
| Grotte sombre | 1 case seulement, sauf autour d'une torche (5 cases) |

- **La vision est partagée par tout le groupe.**
- **Ce qui sort de la lumière redevient noir** : la carte ne garde pas de souvenir.
- **Brouillard de guerre** : les zones masquées par le MJ sont opaques pour les joueurs.
- **Ce qui est dans le noir est invisible** : monstres, décor et objets cachés n'apparaissent pas.
- 👑 **Le MJ voit tout**, avec le noir et le brouillard en semi-transparence.

### Exploration par zones
Le MJ active cette option sur une carte.
- Une zone se découvre quand un pion de joueur arrive à 3 cases ou moins. Le journal affiche « Zone découverte : ‹nom› ».
- Une zone non découverte est entièrement noire et interdite.
- En 3D, 🎲 un joueur ne voit que la zone où se trouve son pion. Au changement de zone, l'image passe de l'une à l'autre en fondu.
- En 2D, il voit toutes les zones déjà découvertes.

### Animations (vue 3D, personnages 3D)
- **Déplacement** : les personnages marchent, courent ou avancent accroupis selon le mode. Un personnage en marche silencieuse reste accroupi quelques secondes après l'arrêt.
- **Gestes de combat** :
  - **sort** : geste de lancer ;
  - **attaque** : coup d'épée si le personnage tient une arme, coup de poing sinon ;
  - **coup reçu** : à la poitrine ou à la tête ;
  - **objet utilisé** : geste d'interaction ;
  - **0 PV** : le personnage tombe, puis se relève en fondu s'il est soigné.
- **Tout le monde voit les mêmes animations.** En revanche, un jet caché du MJ ne déclenche rien chez les joueurs.

### Équipement visible (vue 3D)
- **Les armes équipées apparaissent dans les mains** des personnages 3D prédéfinis (Magicien, Rôdeur, Rôdeuse, Paysan, Paysanne) :
  - **Épée**, **Dague** et **Bâton de mage** se tiennent en main droite ;
  - **Arc** et **Bouclier** en main gauche.
- **Équiper ou retirer un objet** le fait apparaître ou disparaître aussitôt.
- **Les monstres** ne portent rien et frappent au poing.

---

## 6. Les dés

Ils se trouvent dans la fenêtre **Dés**, à droite.
- **Normal** / **Avantage** / **Désavantage** : en haut de la fenêtre. Avec **Avantage**, le jeu lance 2 d20 et garde le meilleur ; avec **Désavantage**, il garde le pire. Les deux dés s'affichent dans le journal, par exemple « avantage : 5 / 17 → 17 ».
  - Ça ne s'applique qu'aux jets d'un seul d20 : le bouton **d20** (avec **Nombre** à 1, il est alors surligné avec ▲ ou ▼) et les jets d'attribut.
  - Si **Nombre** est plus grand que 1, une ligne dorée prévient : « Nombre > 1 : s'applique seulement aux jets d'attribut. »
  - Le choix reste actif jusqu'à ce que tu reviennes sur **Normal**.
- **d4**, **d6**, **d8**, **d10**, **d12**, **d20**, **d100** : un clic lance le dé.
- **Recharge** : après un lancer, tous les boutons de dés (attributs compris) sont grisés 3 secondes, avec une fine jauge qui se vide sous les dés. Si tu relances trop vite quand même, le message « Attends avant de relancer » s'affiche.
- **Nombre** : combien de dés lancer, de 1 à 20.
- **Modificateur** : ajouté au total. Il peut être négatif.
- 👑 **Lancer caché** : le jet n'est visible que par le MJ.
  - Il apparaît dans son journal en italique pâle, précédé de « (caché) », avec l'infobulle « Visible par le MJ uniquement ».
  - Les joueurs ne voient ni le dé, ni le résultat, ni l'effet.
  - La case reste cochée entre deux lancers.
- **Jet d'attribut · d20 + 1 par tranche de 10** : **FOR**, **VIT**, **AGI**, **SPI**, **INT**, **LUK**. Ces boutons lancent un d20, plus 1 par tranche de 10 points dans l'attribut, plus le modificateur. L'infobulle donne le nom complet de l'attribut et sa valeur.
- **Skin : ‹nom› ▾** : déplie le choix du skin et le réglage du son.
  - **9 pastilles rondes** : **Classique**, **Acier**, **Obsidienne**, **Cristal de mana**, **Système**, **Ombre du Monarque**, **Or royal**, **Givre**, **Flamme**.
  - Le survol d'une pastille montre un aperçu 3D, et le clic la choisit.
  - Tout le monde voit tes dés avec ton skin.
  - **Volume** (curseur) et **Couper le son** ne s'appliquent que dans ton navigateur.

### À l'écran
- Les dés 3D tombent, roulent, puis montrent leur résultat. Le total s'affiche en or sous la ligne de dés.
- Plusieurs jets rapides se rangent sur 3 lignes.
- **Réussite et échec critiques** n'existent que pour un jet d'un seul dé :
  - **RÉUSSITE CRITIQUE** : la valeur maximale, par exemple 20 sur un d20. Un éclair, une onde de choc et un bandeau « SYSTÈME » s'affichent ;
  - **ÉCHEC CRITIQUE** : un 1. Le dé s'assombrit, de la fumée rouge apparaît, avec un bandeau rouge sombre.
- **Chaque skin a ses propres effets**, par exemple des particules.

---

## 7. Journal, initiative, notifications

### Journal
Il est en haut à droite et défile automatiquement. Vide, il affiche « — En attente d'actions — ».

Ses lignes sont colorées par type :

| Couleur | Type de ligne |
|---|---|
| Doré | Jets de dés |
| Couleur de ta classe | Attaques et compétences |
| Gris | Messages du système (connexions, tours, XP…) |
| Rose | Messages du MJ |
| Rouge | Dégâts et soins |

Exemples de lignes :
- « Aria — ⚔️ Attaque : 1d6 → 4 [4] sur Gobelin »
- « Gobelin subit 4 dégâts »
- « X récupère N PV »
- « Tour de X (round N) »
- « Combat engagé ! Initiative : … »
- « Combat terminé — N XP répartis entre N participant(s) »
- « Nouvelle carte : … »
- « Repos long — PV/MP restaurés, cooldowns réinitialisés »

### Lancer ton initiative (🎲 Joueur)
Quand le MJ prépare un combat, un encart **Initiative** apparaît sous la barre du haut : « Lance ton initiative » et le bouton **🎲 Lancer** (d20 + Agilité ÷ 10). Ensuite l'encart affiche ta valeur et « En attente du MJ », jusqu'au début du combat. Tu ne peux lancer qu'une fois ; si le MJ efface ta valeur, le bouton revient.

### File d'initiative
Elle n'apparaît qu'en combat, sous la barre du haut.
- **Round N**, puis chaque combattant dans l'ordre avec son score d'initiative.
- Celui dont c'est le tour est encadré d'or lumineux.
- Les combattants à 0 PV sont barrés et pâlis.
- Un clic sur un nom sélectionne ce pion, qui devient ta cible.

### Notifications
Elles s'affichent en haut au centre pendant 5 secondes, 4 au plus à la fois.
- **Notification système**, par exemple :
  - « Aria reçoit Épée courte (équipé) » ;
  - « X gagne N XP » ;
  - « X atteint le NIVEAU N ! +N points d'évolution » ;
  - « Compétence débloquée : … » ;
  - « Voie de spécialisation disponible — ouvrez votre fiche » ;
  - « Le MJ t'autorise à choisir ta spécialisation » ;
  - « X subit N dégâts — à terre ! ».
  - Les refus apparaissent aussi en notification, comme « Mana insuffisant » ou « Pas assez de PM ». Seul le joueur concerné les voit ; le MJ les retrouve dans le Journal.
- **Message du Maître du Jeu** : messages et missions envoyés par le MJ.

---

## 8. Panneau MJ (👑)

Il se trouve à gauche, sous le titre **Maître du Jeu**, et a 5 onglets : **Combat**, **Carte**, **Trésors**, **Scénario** et **Session**.

**Outils de carte** (torche, monstre, pinceaux, tuiles…) : le bouton de l'outil en cours est surligné, et un bandeau « Outil : ‹nom› · Échap pour quitter » s'affiche sous les onglets. Pour revenir au déplacement normal des pions : clique à nouveau sur le bouton de l'outil, appuie sur `Échap`, clique sur ✕ dans le bandeau, ou change d'onglet.

### Onglet Combat
- **⚔ Lancer le combat (initiative)** : ouvre la fenêtre **Initiative** et demande à chaque joueur de lancer la sienne (ils reçoivent « Lance ton initiative »). Une ligne par pion de la carte (joueurs avec fiche, monstres vivants), dans l'ordre :
  - le nom, « Monstre » ou « Joueur · ‹pseudo› », et « en attente » tant qu'il n'y a pas de valeur ;
  - un champ pour **saisir ou corriger** la valeur (validé avec `Entrée` ou en cliquant ailleurs ; vide = effacer) ;
  - **🎲** : lance pour ce pion (d20 + Agilité ÷ 10 pour un joueur, d20 + Init pour un monstre) ;
  - **✕** : efface la valeur, le joueur peut relancer ;
  - **↑** / **↓** : change l'ordre à la main. Sans ça, l'ordre suit les valeurs, du plus haut au plus bas ;
  - **Commencer le combat** : démarre dans l'ordre affiché. Les valeurs manquantes sont tirées automatiquement ;
  - **Tout tirer automatiquement** : tire tout de suite pour tout le monde et démarre ;
  - **Annuler** : abandonne la préparation, sans combat.
  - **✕** en haut de la fenêtre la ferme sans annuler : le bouton **⚔ Initiative en cours (ouvrir)** la rouvre. Elle se rouvre aussi d'elle-même si tu recharges la page.
- En combat, ce bouton est remplacé par :
  - **Tour suivant ›** : passe au combattant suivant ;
  - **XP à répartir** et **Fin du combat**. Le champ montre en grisé la cagnotte, que tu peux remplacer par un autre montant. Le combat se termine, l'XP est partagée et les monstres à 0 PV sont retirés de la carte ;
  - le texte « Cagnotte : N XP (monstres vaincus), partagée entre les joueurs engagés. »
- **🌙 Repos long** : remet PV, MP et recharges à fond pour tous, après la confirmation « Repos long : restaurer PV/MP et cooldowns de tous les joueurs ? ».
- **Token sélectionné** : sans sélection, il affiche « Cliquez un token sur la carte ou dans la liste. ». Avec un pion sélectionné :
  - son nom et ses PV ;
  - un champ de montant, avec **− Dégâts** et **+ Soin** ;
  - **🔥 Torche** : allume ou éteint la torche de ce pion ;
  - **Retirer** : pour un monstre seulement, l'enlève de la carte ;
  - **Importer une figurine** / **Remplacer la figurine** / **Retirer la figurine** : un modèle 3D pour ce monstre ou ce joueur ;
  - **Attaquer (1d6) →** : pour un monstre, un bouton par joueur présent sur la carte. Le monstre attaque ce joueur avec ses dés.
- **Nouveau monstre** :
  - les champs **Nom**, **PV**, **Init**, **XP** (rapportée à la mort) et **Attaque** (dés, par exemple 1d6) ;
  - **Figurine 3D (.glb, facultatif)** ;
  - **Placer sur la carte** : le bouton devient « Cliquez une case de la carte… (annuler) », et chaque clic sur une case pose un monstre. Clique à nouveau sur le bouton pour arrêter.

### Onglet Carte
**Cartes**
- La liste des cartes : un clic sur un nom la rend active pour tout le monde. **✕** supprime une carte inactive et ses monstres, après la confirmation « Supprimer la carte « X » et ses monstres ? ».
- **Importer une image** : une nouvelle carte à partir d'une image. Si le nom du fichier contient par exemple « 44x32 », la grille est réglée sur 44 × 32.
- **Carte vide** : une grille vierge de 24 × 16.
- **Charger la carte d'exemple** : ajoute la carte d'exemple, avec son décor.
- **Carte en tuiles 3D**, une carte que tu construis case par case :
  - **Colonnes**, **Lignes** (de 4 à 100), puis **Nouvelle carte en tuiles** ;
  - des cartes prêtes : **Village de l'étage 1 (exemple)**, **Taverne (exemple)**, **Allée du village (exemple)**, **Village de l'étage 1 (grand)** (80 × 80, avec exploration par zones).
- **Une carte ajoutée n'est pas activée tout de suite** : clique sur son nom pour l'activer.

**Carte active**
- **Nom**, **Grille : colonnes**, **Grille : lignes** (de 4 à 100). Ces réglages réinitialisent le brouillard :
  - sur une carte image, ils servent à caler la grille sur l'image ;
  - sur une carte en tuiles, agrandir garde tout en place et réduire retire ce qui dépasse.
- **Type de carte** :
  - **Grille (combat)** ou **Scène (lieu)**. En mode scène, « l'image sert de décor de fond, sans grille de combat » ;
  - une carte en tuiles affiche « Tuiles 3D · fixé à la création ».

**Palette** (cartes en tuiles seulement)
- **Catégories** : **Médiéval**, **Nature**, **Village**, **Nature simple**, **Château**, **Donjon**.
- **Sols** et **Objets** : un clic prend l'élément en main, un second clic le repose.
  - Si l'élément occupe plusieurs cases, il porte la mention « 2×3 ».
  - **◐** signale un couvert partiel, **●** un couvert total.
  - L'infobulle donne le nom, la taille et le couvert.
- **Gomme sol** et **Gomme objet**.
- **⟳ Tourner (R) · 0°** : ce bouton n'apparaît que lorsqu'un objet est en main. Il fait un quart de tour, tout comme la touche `R`.
- Aide : « Sol : glisser pour peindre, Maj = 3×3. Objet : clic pour poser, R pour tourner. »
- **Le fantôme de l'objet** suit la souris. Il devient rouge si l'objet ne rentre pas, parce qu'il chevauche un autre objet ou sort de la carte.

**Décor (couvert)** (cartes image seulement)
- Des pinceaux : **Arbre**, **Rocher**, **Muret**, **Caisses**, **Mur**, **Colonne**, **Eau**, **Tronc**, **Buisson**, et une **Gomme**. Chaque bouton indique son couvert : partiel ou total.
- Aide : « Glissez sur la carte pour peindre, Maj = 3×3. Couvert visuel seulement. »
- **Détecter le décor automatiquement** : n'apparaît que si la carte a une image.
  - Pendant l'analyse, le bouton affiche « Analyse… ».
  - Le résultat donne le nombre d'éléments trouvés par type.
  - **Annuler la détection** remet l'ancien décor.
  - Le jeu demande de régler colonnes et lignes avant, et la détection remplace tout le décor.

**Visibilité des joueurs**
- **Plein jour**, **Pénombre**, **Grotte sombre**.
- **🔥 Poser / retirer une torche** : un clic sur une case pose ou retire une torche fixe.
- Aide : « Pénombre : vision à 6 cases. Grotte sombre : 1 case, sauf torche (rayon 5). »

**Exploration par zones**
- Une case à cocher active l'option. Aide : « Les joueurs ne voient et n'atteignent une zone qu'en s'en approchant. Sans zones définies : blocs de 16×16. »
- Le titre **Zones · n/N découvertes** est suivi de la liste des zones. Chacune a trois boutons :
  - **Ouverte** : découverte pour toujours ;
  - **Fermée** : interdite, même de près ;
  - **À découvrir** : se découvre quand un pion de joueur approche.

**Brouillard de guerre**
- **Brouillard désactivé** / **Brouillard actif** active ou désactive le brouillard.
- Quand il est actif :
  - **Pinceau : révéler** et **Pinceau : masquer** : glisse sur la carte, en 2D comme en 3D, avec `Maj` pour un pinceau 3 × 3 ;
  - **Tout révéler** et **Tout masquer**.

### Onglet Trésors
Sans joueur ayant une fiche, il affiche « Aucun joueur n'a encore de fiche. ».
- **Destinataire** : le joueur qui reçoit, sous la forme « Personnage (pseudo) ».
- **Équiper directement (objets avec emplacement)** : l'objet donné est équipé tout de suite.
- **Objets prêts (modèle 3D)** : **Épée courte**, **Dague**, **Bâton de mage**, **Arc court**, **Bouclier en bois**. Un clic donne l'objet, qui se voit ensuite sur le personnage 3D. L'infobulle donne ses dés et sa portée.
- **Objet / butin**, un objet sur mesure :
  - **Nom** (obligatoire) et **Description** ;
  - **Modèle 3D** : **Aucun**, **Épée**, **Dague**, **Bâton de mage**, **Arc** ou **Bouclier**. Choisir un modèle préremplit le nom s'il est vide et impose l'emplacement, avec l'indication « Emplacement imposé par le modèle 3D (Main D.) » ;
  - **Emplacement** : « — aucun (objet) — » ou l'un des 8 emplacements ;
  - **Quantité** ;
  - **Rend PV**, par exemple 2d4, et **Rend MP**, par exemple 10 : remplis l'un des deux pour un objet utilisable ;
  - **Dés de l'arme**, par exemple 1d8 : le champ propose la table des armes (Épée longue 1d8, Dague 1d4, Arc 1d8…). Équipée en main, l'arme remplace les dés de l'attaque de base ;
  - **Portée (cases)** : de 1 (contact) à 30. Vide = contact ;
  - **Donner à ‹personnage›**, ou la touche `Entrée`.
- **XP hors combat** et **Attribuer** : donne de l'XP au destinataire.

### Onglet Scénario
- **Mission en cours (affichée aux joueurs)** et **Diffuser la mission** : le texte s'affiche dans le bandeau **Mission** et en notification.
- **Message / directive** :
  - destinataire **Tous les joueurs** ou un joueur précis, puis **Envoyer** ;
  - les joueurs reçoivent une notification « Message du Maître du Jeu ».
- **Étapes du scénario (privé MJ)** : tes notes, que toi seul vois.
  - Coche une étape pour la barrer, ou clique sur **✕** pour la supprimer.
  - Le champ « Nouvelle étape, note, rencontre… » et **Ajouter** créent une nouvelle étape.

### Onglet Session
- **La liste des participants** :
  - une pastille verte pour « Connecté », grise pour « Hors ligne » ;
  - « · hôte » après le nom de l'hôte ;
  - **Fiche** : la fiche du joueur en lecture seule ;
  - **Nommer MJ** / **MJ → Joueur** : change le rôle. Il faut toujours au moins un MJ : le bouton **MJ → Joueur** n'apparaît pas pour le dernier MJ.
- **Exporter la sauvegarde (.json)** : réservé à l'hôte. Les autres voient « La partie est sauvegardée automatiquement chez l'hôte ; lui seul peut l'exporter. »

---

## 9. Raccourcis clavier

| Touche | Effet | Qui |
|---|---|---|
| `1` | Mode Marche | Tous |
| `2` | Mode Course | Tous |
| `3` | Mode Marche silencieuse | Tous |
| `R` | Tourner d'un quart de tour l'objet en main (palette des tuiles) | 👑 MJ |
| `Maj` (pendant un glisser) | Pinceau 3 × 3 (brouillard, décor, sols) | 👑 MJ |
| `Échap` | Fermer la popup « Niveau supérieur ! » | Tous |
| `Échap` | Fermer l'infobulle d'une action du HUD | Tous |
| `Échap` | Quitter l'outil de carte en cours (torche, monstre, pinceau…) | 👑 MJ |
| `Entrée` | Valider un formulaire : Rejoindre, Donner, Envoyer, Ajouter | Tous |

Les touches `1`, `2`, `3` et `R` sont ignorées quand tu écris dans un champ ou que tu tiens `Ctrl`, `Alt` ou `Cmd`.

---

## 10. Règles visibles en jeu

- **Attributs** : chaque tranche de 10 points donne +1 au dé concerné.
- **Statistiques** :

| Statistique | Calcul |
|---|---|
| PV max | 10 + Vitalité × 2 |
| MP max | Esprit × 4 |
| DEF | Vitalité ÷ 10, retirée des dégâts reçus |
| Régénération | 10 % des MP max à chaque fin de tour |
| Bonus dégâts/soins | Intelligence ÷ 10 (Healer, Magicien) ou Force ÷ 10 (autres classes) |

- **Points de mouvement (PM)** : 3 + 1 par tranche de 10 en Agilité, et 1 PM par case quel que soit le mode.
  - Ils reviennent au maximum à chacun de tes tours.
  - Hors combat, il n'y a pas de limite.
  - Un monstre a 3 PM.
- **Initiative** : d20 + Agilité ÷ 10 pour un joueur, d20 + Init pour un monstre.
- **Actions en combat** : 1 action par tour (attaque de base **ou** compétence), à ton tour seulement. Se déplacer et utiliser un objet ne comptent pas.
- **Portée** en cases, comptée comme les déplacements (pas de diagonale) : attaque de base = portée de l'arme, sinon contact ; compétence de dégâts ou de soin = 1 (corps à corps), 2 (allonge), 4 (charge), 6 (distance) ou 10 (longue portée), selon la compétence ; les autres compétences se lancent sur toi. Ces portées sont provisoires, le MJ peut arbitrer.
- **Avantage / désavantage** : 2 d20, le meilleur ou le pire est gardé.
- **Dés** : un jet toutes les 3 secondes au plus par personne.
- **Compétences** : elles coûtent des MP et ont une recharge en tours.
  - Seuls les effets qui commencent par des dés (« 3d6 ») s'appliquent tout seuls. Les autres (bouclier, pourcentages…) sont écrits au journal, et c'est le MJ qui tranche.
  - Le Magicien équipe jusqu'à 6 sorts.
- **Critiques** : uniquement pour un jet d'un seul dé. La valeur maximale donne une réussite critique, un 1 un échec critique.
- **Niveaux** :
  - à chaque niveau : +1 dans chaque attribut, +2 points d'évolution à répartir, PV et MP restaurés ;
  - niveau maximum : 100.
- **Rangs** :

| Rang | Niveaux | Titre |
|---|---|---|
| F | 1–10 | Le Débutant |
| E | 11–25 | Le Chasseur Certifié |
| D | 26–40 | L'Expert local |
| C | 41–60 | Le Pilier |
| B | 61–75 | L'Élite |
| A | 76–90 | Le Maître |
| S | 91+ | Le Monarque |

- **Spécialisation** : au niveau 20, avec l'accord du MJ. **Ce choix est définitif.**
- **À 0 PV** :
  - un joueur est « à terre », et un soin le relève ;
  - un monstre reste sur la carte jusqu'à la fin du combat. Son XP s'ajoute alors à la cagnotte.
- **Repos long** (MJ) : PV, MP et recharges sont remis à fond.

---

## 11. Pas encore fait (ou limité)

- **Armure en 3D** : armures et casques ne se voient pas encore sur le personnage.
- **Armes des monstres** : les monstres n'ont pas d'inventaire, donc pas d'arme visible.
- **Coup d'épée** : en 3D, l'épée part tout droit vers l'avant, pas en diagonale.
- **Ligne de vue** : il n'y a ni murs ni ligne de vue pour la vision. Seule la distance à la lumière compte.
- **Couvert** : le couvert du décor (◐, ●) est indicatif. Il ne change ni la vision ni les dés.
- **Portes** : elles restent fermées en 3D, sans animation.
- **Fondu en 2D** : la découverte d'une zone est instantanée, sans fondu.
- **Sélection en 3D** : un pion d'une autre zone que celle affichée n'est pas sélectionnable.
- **Identité** : le pseudo n'a pas de mot de passe. Quelqu'un qui tape le pseudo d'un joueur prend sa place.
- **Bestiaire et catalogue d'objets** : à venir.
- **Maîtrise et capture du Dompteur** : à venir.
