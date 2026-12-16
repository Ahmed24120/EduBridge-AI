# Comparatif des voix sans abonnement

État observé le 16 décembre 2026. Le connecteur précédent a été retiré. Aucune clé commerciale de synthèse, carte bancaire ou inscription élève n’est requise.

| Critère | Edge-TTS | Piper | Voix de l’appareil |
| --- | --- | --- | --- |
| Exécution | Service Microsoft Edge non officiel | Modèles ONNX sur le CPU de l’hôte | Web Speech API du navigateur |
| Données transmises | Passage à lire envoyé à Microsoft | Passage envoyé au seul hôte Piper | Dépend du système et de la voix |
| Format | MP3 24 kHz, 48 kbit/s | WAV mono 16 bits ramené à 22 050 Hz | Aucune piste exportée |
| Réglages disponibles | Voix, débit, gain, hauteur | Voix, débit, gain | Vitesse de lecture de l’appareil |
| Synchronisation | Bornes de phrase du flux après validation | Nombre de trames par phrase | Progression par paragraphe |
| Continuité | Catalogue et service susceptibles de changer | Modèles à installer, ressources CPU et mémoire | Voix variables, aucun retour garanti à une seconde donnée |

Les deux premiers utilisent le même lecteur et son cache privé. Edge est proposé initialement. Piper est préférable lorsque le texte doit rester sur une machine contrôlée. Les logiciels installables gratuitement ne garantissent ni un hébergement gratuit ni l’accès durable au service Microsoft.

## Catalogue vérifié et licences

Le [paquet edge-tts](https://pypi.org/project/edge-tts/) 7.4.2 déclare LGPL-3.0-only AND MIT. La licence du client ne constitue pas une licence du service en ligne. Voir le [projet](https://github.com/rany2/edge-tts) et vérifier les conditions applicables au déploiement envisagé. Sur 86 voix pour les trois langues lors du relevé, sept candidats sur neuf étaient présents. Les voix françaises Denise et Henri étaient absentes. Yves et Yvette étaient présentes et ont été synthétisées. La liste reste dynamique.

Le [paquet piper-tts](https://pypi.org/project/piper-tts/) 1.9.2 est sous GPL-3.0-or-later. Voir le [code et ses licences](https://github.com/OHF-Voice/piper1-gpl) et les [instructions voix](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/VOICES.md). Le [dépôt des voix](https://huggingface.co/rhasspy/piper-voices) affiche MIT globalement. Les fiches individuelles décrivent aussi les jeux d’entraînement et parfois des poids parents. Elles ne garantissent pas toutes une licence autonome explicite des poids. Conserver les notices, vérifier les obligations d’attribution, les droits des voix et la fourniture du code correspondant si les logiciels couverts sont distribués. Aucun modèle ni binaire n’est versionné ici.

| Fiche consultée | Origine et licence déclarées sur la fiche | Choix local |
| --- | --- | --- |
| [ar_JO-clartts-medium](https://huggingface.co/rhasspy/piper-voices/blob/main/ar/ar_JO/clartts/medium/MODEL_CARD) | ClArTTS, CC BY 4.0, base rdh CC0. Narrateur masculin de textes classiques. | Arabe par défaut. Aucune voix féminine locale vérifiée. |
| [fr_FR-siwis-medium](https://huggingface.co/rhasspy/piper-voices/blob/main/fr/fr_FR/siwis/medium/MODEL_CARD) | SIWIS, CC BY 4.0. Base hifi_tts_92. | Français par défaut, phonème nasal présent. |
| [fr_FR-siwis-low](https://huggingface.co/rhasspy/piper-voices/blob/main/fr/fr_FR/siwis/low/MODEL_CARD) | SIWIS, CC BY 4.0, base Ryan low. | Comparaison uniquement. |
| [fr_FR-gilles-low](https://huggingface.co/rhasspy/piper-voices/blob/main/fr/fr_FR/gilles/low/MODEL_CARD) | French single speaker, CC0, base Ryan low. | Comparaison uniquement. |
| [en_US-ljspeech-medium](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/ljspeech/medium/MODEL_CARD) | LJ Speech, jeu déclaré du domaine public. | Anglais par défaut. |
| [en_US-joe-medium](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/joe/medium/MODEL_CARD) | OHF Voice, CC0. | Seconde voix anglaise. |

Les deux modèles français low citent la [base Ryan](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/ryan/low/MODEL_CARD), dont le jeu est déclaré CC BY-NC-SA 4.0. Examiner cette filiation avant toute redistribution ou usage commercial. Les modèles du comparatif restent locaux. Les voix présélectionnées sont des choix techniques révisables. Aucun classement de naturel n’a été établi. Voir les [mesures et le protocole d’écoute](VOICE-QUALITY-REPORT.md).

## Plan B si la voix Gemini ne convient pas (V3-2 · 16 décembre · recherche seulement, rien d'intégré)

Voix actuelle : Gemini TTS, voix Achernar (« Soft ») par défaut, 3 autres au choix : Vindemiatrix (« Gentle »), Sulafat (« Warm »), Despina (« Smooth »). Descripteurs relevés dans la documentation Google le 16 décembre ; la documentation ne donne pas de genre de voix. Pauses `<short pause>` (documentée) et `<long pause>` (pas vue dans la page, mais un vrai appel a donné un silence de 1,36 s contre 0,68 s).

| Option | Ce qui est confirmé | Non vérifié | Coût pour nous |
|---|---|---|---|
| Gemini TTS (actuel) | Même clé que le reste de l'app, déjà déployé, EN/FR/AR testés en vrai | Quota gratuit exact des modèles TTS | Rien de plus |
| Google Cloud TTS, Chirp 3 HD | Page de prix Google : tranche « 0 à 1 million de caractères », puis 30 $ par million | Arabe et français en Chirp 3 HD ; compte de facturation obligatoire (probable) | Projet Google Cloud + facturation, nouvelle clé dans les secrets, nouvelle branche dans `narrate` |
| ElevenLabs, offre gratuite | 10 000 crédits par mois ; usage non commercial avec attribution | Qualité en arabe ; environ 10 min d'audio par mois (chiffre de guides tiers) | Compte + clé ; quota trop petit pour une démo publique |
| Edge-TTS | Déjà dans le code (serveur Python) | Service non officiel, peut changer sans prévenir | Héberger le serveur Python ; voix Microsoft (refusée par la propriétaire) |
| Piper | Déjà dans le code, modèles libres, CPU | — | Héberger le serveur Python |
| Voix de l'appareil | Toujours disponible (bouton « Use device voice ») | Qualité selon l'appareil | Rien |

Proposition : garder Gemini. Si Google répond souvent 429 pendant les essais, Chirp 3 HD est l'option la plus proche (même fournisseur), à décider par ahmed avant tout code. Sources : [prix Google Cloud TTS](https://cloud.google.com/text-to-speech/pricing), [facturation ElevenLabs](https://elevenlabs.io/docs/overview/administration/billing), [prix ElevenLabs](https://www.elevenlabs.io/pricing).
