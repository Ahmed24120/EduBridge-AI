# Synthèse vocale pour EduBridge AI

Vérification documentaire du 16 décembre 2026. Montants indicatifs en dollars américains. Le contrat, la région et l'activation de la facturation sur le compte déterminent les coûts réels.

| Service | Langues et conditions | Coût de référence |
| --- | --- | --- |
| Azure Speech Neural | Le catalogue propose ar-SA-HamedNeural, fr-FR-DeniseNeural et en-US-JennyNeural. Vérifier les voix dans la région de la ressource. | F0 offre 500 000 caractères par mois. Microsoft illustre le calcul avec 15 USD par million. Vérifier le devis S0 régional. [Catalogue](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support) · [Tarifs](https://azure.microsoft.com/en-us/pricing/details/speech/) · [Calcul Microsoft](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/speech-services-quotas-and-limits) |
| Google Cloud Text-to-Speech | Arabe standard moderne ar-XA, français fr-FR et anglais en-US. Les familles disponibles varient selon la langue. | Standard et WaveNet offrent 4 millions de caractères par mois puis 4 USD par million. Chirp 3 HD offre 1 million puis 30 USD par million. [Tarifs](https://cloud.google.com/text-to-speech/pricing) · [Voix](https://cloud.google.com/text-to-speech/docs/voices) |
| ElevenLabs | Multilingual v2 inclut notamment arabe, anglais et français. Les crédits varient selon le modèle. | Le plan Free annonce 10 000 crédits. Vérifier le solde API du compte. Prix catalogue par millier de caractères de 0,08 USD pour Multilingual v2 et 0,04 USD pour Flash / Turbo. [Plans](https://elevenlabs.io/pricing) · [API](https://elevenlabs.io/pricing/api) · [Modèles](https://elevenlabs.io/docs/overview/models) |

## Choix et synchronisation

Le premier adaptateur utilise Azure. Les trois voix demandées sont identifiables par locale, le serveur peut regrouper des phrases en SSML et renvoyer un MP3 sans dépendance au SDK côté client. Les phrases très courtes et les changements de langue au milieu d'une phrase peuvent être mal classés. Le sélecteur impose une langue à toute la section. Les voix du navigateur restent accessibles pour les démos.

Le SDK Speech fournit des événements de limites de mots. La réponse binaire de cette intégration REST ne les expose pas. Le lecteur indique que le suivi précis est indisponible. Il utilise la durée, la position et les événements du média. La voix de l'appareil signale le paragraphe en cours. [REST](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/rest-text-to-speech) · [Événements du SDK](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-speech-synthesis)

## Épreuve d'écoute reproductible

Employer le même passage dans chaque langue, à vitesse normale et sur le même casque. Écouter la prononciation de 25, de la température, du vocabulaire scientifique et la pause avant la question. Pour chaque langue, faire relire par une personne qui la maîtrise, en alternant les fournisseurs sans annoncer leur nom.

| Voix | Texte | Prononciation et naturel |
| --- | --- | --- |
| ar-SA-HamedNeural | عند درجة حرارة 25 مئوية، يتبخر الماء ببطء. لماذا يرتفع بخار الماء؟ | À écouter |
| fr-FR-DeniseNeural | À 25 degrés Celsius, l’eau s’évapore lentement. Pourquoi la vapeur d’eau monte-t-elle ? | À écouter |
| en-US-JennyNeural | At 25 degrees Celsius, water evaporates slowly. Why does water vapour rise? | À écouter |

La vérification automatisée couvre la sélection des identifiants, l'échappement XML et les commandes du lecteur. Les identifiants Azure et une écoute humaine sont requis pour conclure sur la qualité. Aucune préférence acoustique n'a été établie.
