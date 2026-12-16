# Moteur pédagogique et tuteur contextuel

## Parcours et contrats

L'application Angular reste utilisable avec les deux leçons embarquées. Les pages Learn, Lesson, Review et Chat partagent les mêmes références de leçon et de section. Le modèle intervient pour générer du contenu. Le navigateur décide si un choix est juste, classe les difficultés et conserve les tentatives.

| Étape | Responsabilité |
| --- | --- |
| Import | TextExtractor accepte PDF, PNG ou JPG de 10 Mio maximum. La fonction extract-text demande une transcription avec titres de leçons, sous-titres et marqueurs [[page N]]. Le fichier n'est pas enregistré par l'application. |
| Document | study-document.ts identifie les titres de premier niveau et les intitulés numérotés reconnus en français, arabe ou anglais. Le sélecteur permet de choisir le point de départ. L'élève corrige les titres dans la transcription avant de poursuivre. |
| Analyse | LessonParts envoie la leçon choisie. Le serveur prépare la partie demandée, jusqu'à 8 000 caractères. Les sections sont formées de paragraphes contigus. Le nombre de parties et le cours suivant gouvernent la navigation. |
| Évaluation | Le client demande bankVersion 5. La validation contrôle quatre choix distincts, un seul choix juste, les explications des distracteurs, la compétence, la difficulté, l'objectif, les limites des sources et les doublons de formulation normalisée. Un quiz d'au moins trois questions doit couvrir au moins deux compétences. Les sorties plus anciennes restent lisibles. |
| Révision | Les tentatives gardent date, choix et résultat. Les variantes gardent aussi leur question complète. Le carnet rattache les tentatives à la question de départ. Une erreur la rend à revoir, une réussite la fait passer en apprentissage et trois réussites consécutives la marquent maîtrisée. La prochaine date suit les intervalles de 1, 3 et 7 jours. |
| Aide | Le labo ouvre TutorPanel sur une erreur précise. La route /chat ouvre le même composant sur la leçon active ou sur une conversation sélectionnée. Le retour à la leçon conserve le cours en cours. |
| Lecture | AudioPlaybackService lit les pistes de la section, du labo et du chat. SpeechSource utilise le service Python local en développement et la passerelle narrate en production. Le lecteur HTML mesure la durée, la position et la vitesse. Les commandes de dix secondes utilisent le temps du média. La lecture du navigateur reste accessible indépendamment. |

La hiérarchie associe un identifiant de document, un index de leçon et des parties analysées. Chaque partie possède son identifiant de leçon issu du hachage du contenu et du contrat d'analyse. Un couple section et indice de paragraphe référence le texte. La numérotation des paragraphes commence à zéro dans le code et à un à l'écran. Les pages reposent sur la transcription. Une correspondance ambiguë reste sans numéro. Les titres absents, les pages scannées et les tableaux complexes nécessitent une vérification humaine. La limite totale de 60 000 caractères s'applique aussi aux marqueurs. Une coupure détectée est signalée.

## Construction du contexte

1. ContextBuilderService retrouve le cours actif et la section, ou l'original de la question conservée. Les démos sont relues depuis le bundle. Une archive manquante peut être remplacée par les paragraphes de la question. Sans texte exploitable, l'élève est invité à choisir une leçon.
2. Le service conserve la section complète. Le texte de la demande est rapproché des autres paragraphes par mots communs. Les comparaisons, les mentions de la section précédente ou suivante et les termes plus pertinents ailleurs peuvent ajouter jusqu'à trois extraits. La recherche dans les parties longues se limite au cours choisi. Le rapprochement lexical peut manquer un synonyme ou une question dans une autre langue.
3. Les échecs, le choix, la réponse attendue, le raisonnement et le type de difficulté accompagnent la question lorsqu'ils existent. Les cinq dernières tentatives et quatre derniers échanges utiles bornent la requête. En mode test, les formulations déjà utilisées sont exclues. Le schéma refuse une section de plus de 8 000 caractères, un message de plus de 500 caractères ou un objet de plus de 24 000 octets UTF-8. Le plafond en octets sert de garde conservatrice pour l'entrée. Aucune coupe au milieu d'un extrait.
4. La fonction tutor valide ContextualTutorRequest. L'instruction pédagogique est fixe et transmise séparément. Les données externes restent dans une chaîne JSON. Aucune clé de fournisseur dans la requête du navigateur. Le modèle doit distinguer rappel du cours et connaissance générale et demander une clarification si la source manque.
5. LlmClient sélectionne le fournisseur existant. Gemini reste prioritaire quand GEMINI_API_KEY est configurée. GEMINI_MODELS permet le choix des modèles. Claude reste disponible dans la configuration alternative existante. Les plafonds de sortie sont de 1 400 jetons pour une aide et 2 600 pour un exercice. Une sortie mal formée peut être régénérée une fois. Les refus et indisponibilités terminent la génération. Le navigateur limite une demande à 90 secondes.
6. TutorResponse contrôle réponse, idée, exemple, pertinence, référence, question de vérification, confiance et ancrage. Une référence doit apparaître textuellement dans la section ou les extraits. Ce contrôle de présence ne prouve pas le raisonnement du modèle. L'interface utilise l'interpolation Angular. Les cartes de test masquent la correction jusqu'à validation.
7. Le guide hors ligne des démos se sert des traductions et explications embarquées. Son exercice demande de reconnaître la bonne explication. Le mode IA en ligne est explicite. La fonction historique ask reste disponible pour les anciens clients.

## Stockage, limites et sécurité

Les clés locales edubridge.document, edubridge.source.*, edubridge.lesson.*, edubridge.resume, edubridge.mistakes, edubridge.conversations, edubridge.voice-settings et edubridge.playback.v2.* contiennent respectivement le document courant, les sources longues, les leçons analysées, le point de reprise, les tentatives, les conversations, les langues et les positions. Le navigateur recharge les données validées. Le carnet convertit une ancienne erreur en première tentative connue sans en inventer d'autres. Les échanges sont liés à un identifiant de conversation et une date de création et de mise à jour. Ils peuvent être supprimés depuis Chat.

L'historique est propre au navigateur. Les appareils partagés donnent accès à ces données aux personnes qui utilisent le même profil. La capacité dépend du navigateur. En cas de saturation, conserver l'onglet ouvert si le message de sauvegarde apparaît. Les pistes restent dans le cache IndexedDB du profil, borné à 16 fichiers et 48 Mio. Une éviction ou un refus du navigateur peut nécessiter une nouvelle synthèse. Les points de reprise sont enregistrés toutes les deux secondes de progression environ, à la pause, lors d'un déplacement, au changement de visibilité et à la fermeture. Le lecteur local dépend des capacités de speechSynthesis. Les repères en secondes concernent le média généré.

Le compteur PostgreSQL existant accepte un nom de fonction libre. Le RPC atomique try_consume_llm_call, le sel quotidien et les politiques RLS restent en vigueur. Le serveur refuse la génération si la vérification du quota échoue. Les fonctions tutor et narrate ne remplissent pas le cache. L'analyse continue d'utiliser le cache partagé avec un espace de clés v5. Les fournisseurs externes traitent le contenu transmis selon les conditions du compte. Aucun compte élève ni nouvelle migration SQL.

## Déploiement

1. Vérifier la référence du projet Supabase utilisé par AI_FUNCTIONS_URL dans src/app/core/ai-api.ts. Pour une nouvelle installation, suivre la procédure de [configuration Supabase](../supabase/README.md) et appliquer la migration d'usage existante. Vérifier les origines de production et de développement dans ALLOWED_ORIGINS.
2. Dans les secrets des Edge Functions, conserver IP_HASH_SALT et les clés du fournisseur déjà sélectionné. Les valeurs par défaut sont 40 requêtes par visiteur et par heure et 200 par jour au total, configurables par LLM_PER_HOUR et LLM_DAILY_CAP. Pour la synthèse distante, suivre [le déploiement du service vocal](TTS-DEPLOYMENT.md). Les secrets de passerelle restent uniquement sur les serveurs. Aucune de ces valeurs privées ne va dans Angular.
3. Depuis le dépôt authentifié auprès du bon projet, publier les fonctions avant le client. La configuration sans JWT reprend celle de l'application publique avec quotas côté serveur. Les fonctions adapt-section, explain et ask doivent également être présentes sur une installation neuve.

```sh
npm ci
npm run functions:sync
npm run test:functions
npx supabase functions deploy extract-text --no-verify-jwt
npx supabase functions deploy analyze-lesson --no-verify-jwt
npx supabase functions deploy tutor --no-verify-jwt
npx supabase functions deploy narrate --no-verify-jwt
npm test -- --watch=false
npm run lint
npm run build
```

4. Publier dist/edubridge-ai/browser avec la réécriture SPA du dépôt. Vérifier le parcours avec un document non personnel, puis contrôler un MP3 Edge, un WAV Piper et la reprise dans les trois langues. Un 429 invite à attendre. Un échec de fournisseur laisse la reprise disponible et propose la voix de l'appareil. Après une régression, redéployer le client précédent puis les fonctions précédentes. Les anciennes clés de cache restent distinctes.

## Démonstration et vérifications

Démarrer l'application avec npm start sous Node 22.22.3 ou une version prise en charge par le dépôt. Le test navigateur utilise une installation de Chrome, ffmpeg, pdftotext et trois paquets isolés. À la racine du dépôt, dans un second terminal, exécuter les commandes suivantes.

```sh
qa_dir=$(mktemp -d)
npm install --prefix "$qa_dir" playwright-core axe-core pdfkit
NODE_PATH="$qa_dir/node_modules" node tests/learning-engine.cjs
```

CHROME_PATH et EDUBRIDGE_URL permettent de changer les valeurs par défaut /usr/bin/google-chrome et http://localhost:4200. Le test écrit ses captures dans un répertoire temporaire affiché au démarrage. Il intercepte les appels distants et vérifie les octets du PDF reçu. Poppler fournit la transcription de test. Les réponses de l'analyse et du tuteur sont des fixtures et le lecteur utilise une piste silencieuse de 45 secondes.

| Scénario à rejouer | Résultat vérifiable |
| --- | --- |
| 1 · Importer le PDF de deux pages | Deux leçons dans le sélecteur. La première affiche ses sections et ses pages. |
| 2 · Répondre à la première question par le choix erroné | Explication, bonne réponse, paragraphe et page. Après actualisation à la question 2, la réponse précédente reste disponible. |
| 3 · Ouvrir Review, Answer history puis Ask AI | Le choix incorrect est présent dans le contexte. Give me an example montre un exemple. Test me again propose une variante validée. |
| 4 · Rouvrir le fil dans Chat et poser une deuxième question | Les deux échanges subsistent après navigation et actualisation. La demande contient l'échange précédent. |
| 5 · Ouvrir le texte arabe puis Play, Forward 10 s et Pause | La langue automatique est ar. Après actualisation, Resume repart du temps sauvegardé et Restart revient au début. |
| 6 · Refaire le contrôle sur les textes français et anglais | Les langues détectées sont fr et en, avec des positions indépendantes. |

Vérification du 16 décembre 2026 sur la branche mohameden. 306 tests Angular, 95 tests Supabase et 15 tests Python réussis. Compilation et lint réussis. Chrome a vérifié huit états dans trois thèmes et deux largeurs (360 et 1280 pixels), mouvement réduit activé. Aucun débordement horizontal, exception de page ou violation détectée par les règles axe exécutées. Les tests couvrent aussi les réponses mal formées, le refus de citations inventées, l'injection dans les données et les limites d'usage. Une évaluation avec lecteur d'écran, la transcription réelle, la qualité pédagogique des sorties distantes et l'écoute du fournisseur nécessitent encore une vérification humaine. Voir [comparatif vocal](TTS-COMPARISON.md).

Le test [neural-audio.cjs](../tests/neural-audio.cjs) complète ces parcours en utilisant les moteurs réels et en vérifiant la reprise à 35 s. Voir le [rapport](VOICE-QUALITY-REPORT.md). Gemini reste la source pédagogique des explications demandées en ligne. Le moteur vocal ne modifie ni le contexte de la conversation ni le texte du cours.
