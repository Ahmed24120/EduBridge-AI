# Horloge, reprise et cache audio

## Une horloge pour toutes les pages

[AudioPlaybackService](../src/app/core/audio-player.ts) est une instance Angular racine partagée par le lecteur de cours, les réglages, My Revision Lab et le chat. L’ancien nom AudioPlayer reste un alias. Aucun chargement de leçon ne lance la lecture. Une section ou un aperçu prépare son contexte à l’ouverture. Dans le labo et le chat, l’élève choisit d’abord la correction ou la réponse à écouter.

Play arrête la voix du navigateur, prend le cache ou demande un enregistrement et crée une URL Blob. Le média est validé à loadedmetadata avant de déplacer currentTime. L’événement timeupdate fournit la position. Pause appelle pause() sur le même élément. Resume rappelle play() sans toucher à src. Restart est la commande qui ramène explicitement à zéro. Les sauts de dix secondes et le curseur sont bornés à la durée. La vitesse de lecture utilise playbackRate et le volume utilise volume. Les deux sont indépendants des paramètres de synthèse.

Un deuxième clic pendant le chargement ne crée aucune autre demande. Le changement de piste ou de synthèse annule la requête, enregistre la position et révoque l’URL précédente. Les événements retardés sont ignorés par contrôle d’identité de l’élément. Une pause pendant la préparation correspond à une annulation. Les requêtes de catalogue simultanées du même fournisseur sont regroupées. Une erreur de décodage invalide le fichier. Une génération ou une lecture refusée propose de réessayer. Le délai d’attente des métadonnées est de 15 s.

## Lecteur compact et Safari (v3 · 16 décembre)

- **Un seul élément audio** pour toute l'app, créé au premier clic sur Listen et réutilisé pour chaque piste. Un numéro de session (augmenté à chaque nouvelle piste et à chaque arrêt) remplace le contrôle d'identité de l'élément : les événements d'une ancienne piste sont ignorés.
- **Déverrouillage dans le clic** : avant tout `await`, le lecteur joue 30 ms de silence (WAV en data URI) sur cet élément. Safari autorise ensuite le même élément à lire la vraie piste, arrivée plus tard. Vérifié dans WebKit (Playwright) avec la vraie voix Gemini : l'ancienne version affichait « Playback was interrupted », la nouvelle lit tout de suite.
- **Refus du navigateur** : ce n'est plus une erreur. L'état devient « Ready · press Play » (`blocked`), et un nouvel appui lit.
- **États** (`state`) : idle → preparing (« Preparing audio… », `aria-busy`) → ready → playing ↔ paused ; `error` seulement pour une vraie panne (`inline-error`).
- **Interface** : Listen/Pause/Resume, barre de progression en lecture seule (`role="progressbar"`), temps, vitesse, Start over, menu « ⋯ » (voix, voix de l'appareil, une note de confidentialité, langue de l'enregistrement de démo ; choix du fournisseur seulement avec le serveur vocal de développement). Plus de saut de 10 s, de curseur, de volume ni de nom de voix affiché. Le choix Original / Simple explanation / Key ideas est passé au-dessus du texte de la bite (« View »).
- La liste des voix n'est chargée qu'à l'ouverture du menu, et jamais pour un enregistrement de démo (aucun envoi en ligne).

## Persistance sur cet appareil

| Emplacement | Contenu |
| --- | --- |
| edubridge.voice-settings | Langue automatique ou imposée, voix par fournisseur et langue, débit, hauteur, gain, vitesse, volume et surlignage. |
| edubridge.catalog.* | Derniers catalogues publics validés, pour retrouver une piste déjà générée. |
| edubridge.playback.v2.* | Identifiants de document, leçon, section ou bloc de substitution, fournisseur, voix, langue, clé du média, durée, position, vitesse, date et fin. |
| IndexedDB edubridge.speech.v1 / audio | Blob, repères, clé SHA-256, somme de contrôle du son et date. Au plus 16 fichiers et 48 Mio par profil. Les plus anciens partent en premier. |

L’index rapide de reprise utilise le bloc, le texte, les identifiants disponibles et les réglages de synthèse. Il permet d’afficher Resume avant de charger l’audio. La clé cryptographique porte sur le texte, les segments et langues, les voix sélectionnées, leurs versions, le fournisseur, sa version, la hauteur prise en charge, le débit et le gain. La vitesse du lecteur, son volume et le surlignage en sont exclus. Le fichier est contrôlé à la lecture par taille, signature et somme SHA-256. Un décalage enregistré n’est appliqué qu’à une clé compatible et dans la durée du média chargé. Une piste remplacée repart au début avec un avertissement. Les anciennes positions du fournisseur retiré ne sont pas appliquées à ces nouvelles voix.

Le compteur écrit un point environ toutes les deux secondes de progression, à la pause, au déplacement, au changement de section, à la sortie d’un composant, à visibilitychange et à pagehide. La fermeture brutale peut perdre le dernier intervalle. Les fichiers sont propres au profil du navigateur et accessibles aux personnes partageant ce profil. Settings → Voice preview → Voice settings → Clear saved audio and positions permet de les effacer. Un navigateur qui refuse IndexedDB peut lire le son en mémoire mais peut devoir le régénérer après actualisation. Aucune chaîne audio en base64 dans localStorage.

## Suivi de la lecture et accessibilité

Un encadré avec barre et fond reprend la phrase courante depuis le texte de la section. Son choix utilise la position réelle et les bornes validées, y compris après un déplacement ou une reprise. Les indices doivent être strictement croissants et les intervalles ordonnés, sans chevauchement et dans la durée du média. Les trous restent sans surlignage. Le lecteur ne fabrique aucun temps par mot. Les repères sont facultatifs et désactivables. La lecture de l’appareil garde son suivi séparé par paragraphe.

Les boutons et curseurs natifs sont accessibles au clavier. Les changements d’état utilisent role=status sans annoncer chaque fraction de seconde. Le lecteur conserve les variables de thème et les cibles tactiles du produit. La phrase arabe utilise lang et dir=auto. Les boutons de génération et de lecture sont séparés des commandes de synthèse. Les vérifications automatiques sont décrites dans le [rapport](VOICE-QUALITY-REPORT.md).
