# Les écrans

Captures : `screenshots/<ecran>-<etat>-<theme>-<largeur>.jpg`, thèmes `light`, `dark`, `high-contrast`, largeurs `390` (téléphone) et `1440` (ordinateur). Chaque état existe dans les 6 combinaisons ; les liens ci-dessous donnent la version claire, à remplacer par `dark` ou `high-contrast` pour les autres thèmes.

Comment les captures ont été faites : build de production local de la branche `hadrami` (commit `adf8245`), Microsoft Edge (Chromium) piloté par Playwright, stockage vide au départ, contenu de démo uniquement. **Aucun appel réel à l'IA** : toute requête vers Supabase est retenue 2,5 s (état « chargement »), puis coupée (état « erreur »). Les états « résultat » qui demandent l'IA (un texte collé analysé, un fichier lu) ne sont donc **pas** capturés (voir la fin de ce fichier).

Données sur l'appareil (clés `localStorage` préfixées `edubridge.`) : `theme`, `reading` (taille, interligne), `help-language`, `speech-rate`, `voice-settings`, `resume` (leçon en cours), `barrier-map` et `insights` (10 dernières leçons), `mistakes` (questions à revoir), `words` (300 mots au plus), `conversations` (chat), `lesson.*`, `source.*`, `catalog.*`, `course`, `document`, `ask-hidden`. IndexedDB : `edubridge.speech.v1` (audio déjà écouté) et le magasin des cours à plusieurs documents. Rien n'est envoyé à un serveur sauf les demandes à l'IA.

Les 7 fonctions IA (toutes sur Supabase, clé Gemini côté serveur seulement) : `analyze-lesson` (découpage et questions d'un texte collé), `adapt-section` (autre explication d'un texte collé), `explain` (bulle de mot hors glossaire), `extract-text` (PDF ou photo → texte), `ask` et `tutor` (assistant ancré dans la leçon), `narrate` (voix Gemini).

---

## 1. Learn (accueil)

- **Route** `/` · **Composant** `src/app/pages/home/home.ts` (+ `home.html`, `home.scss`)
- **À quoi il sert** : point de départ. Il montre une seule prochaine action (reprendre, réviser ou commencer) et les leçons de démo.
- **Ce que l'élève peut faire** : « Start a lesson » (ou « Continue » s'il y a une leçon en cours, ou « Review my words » si des mots sont dus) ; ouvrir une des 3 leçons de démo (*The water cycle*, *Adding fractions*, *كيف تصنع النباتات غذاءها*) ; lien « EduBridge AI Chat ». Le héros et les 3 cartes « 01 Paste or import · 02 Check & re-explain · 03 Review, even offline » sont du texte, sans bouton.
- **Données** : démo embarquée dans le bundle ; leçon en cours et mots dus lus dans `localStorage`.
- **Sans IA** : tout l'écran. **Exige l'IA** : rien.
- **États** : vide (aucune leçon en cours) · résultat (« Continue where you left off ») · hors ligne (bandeau en haut, tout reste utilisable). Pas d'état chargement ni erreur (rien n'est demandé au réseau).
- **Captures** : [vide 390](screenshots/learn-empty-light-390.jpg) · [vide 1440](screenshots/learn-empty-light-1440.jpg) · [reprise 390](screenshots/learn-continue-light-390.jpg) · [reprise 1440](screenshots/learn-continue-light-1440.jpg)

## 2. Start (nouvelle leçon)

- **Route** `/start` · **Composant** `src/app/pages/start/start.ts`
- **À quoi il sert** : l'élève apporte son propre cours. Le texte collé ou extrait reste visible et modifiable avant l'analyse.
- **Ce que l'élève peut faire** : coller un texte (60 000 caractères au plus) ; « Import a PDF or photo » (jusqu'à 9 fichiers PDF, JPG ou PNG de 10 Mo au plus, glisser-déposer possible) ; « Take a photo » (écrans tactiles seulement) ; choisir « Text language » (détectée) et « My language » (langue d'aide, arabe par défaut) ; type de chaque fichier (Lesson, Exam, Exercises, Notes) ; « Start this lesson ». Sous la zone : « Free AI service: Google may read what you send. Do not send faces, names or personal information. »
- **Données** : texte de l'élève (mémoire, puis `localStorage` pour la reprise) ; cours à plusieurs documents dans IndexedDB.
- **Sans IA** : saisie, choix des langues, ouverture d'une leçon déjà enregistrée ou d'une démo. **Exige l'IA** : l'analyse (`analyze-lesson`) et la lecture de fichier (`extract-text`).
- **États** : vide · chargement (« Preparing your lesson… » ; « Reading your file… This can take up to a minute. ») · erreur (« We couldn't reach the AI. Your text is safe. » + « Try again » / « Use a demo lesson ») · hors ligne (bouton et imports désactivés avec la raison, brouillon gardé) · résultat = ouverture de la leçon (non capturé, demande l'IA).
- **Captures** : [vide](screenshots/start-empty-light-390.jpg) · [chargement](screenshots/start-loading-light-390.jpg) · [erreur (simulée)](screenshots/start-error-light-390.jpg) · [import en cours](screenshots/start-import-loading-light-390.jpg) · [import en erreur (simulée)](screenshots/start-import-error-light-390.jpg) · [vide 1440](screenshots/start-empty-light-1440.jpg)

## 3. Lesson (la boucle)

- **Route** `/lesson` · **Composants** `src/app/pages/lesson/lesson-page.ts`, `section-reader.ts` (lecture), `question-card.ts` (QCM), `adaptation-view.ts` + `adaptations/` (4 vues), `section-result.ts`, `lesson-map.ts` (fin), `section-audio.ts` (lecteur), mots cliquables `src/app/shared/words/`. Logique : `src/app/flow/lesson-flow.ts` (machine d'états), `classify-barrier.ts`.
- **À quoi il sert** : le cœur du produit. Lire une bite, vérifier par un QCM, voir la partie autrement si besoin, revérifier, et finir par la carte des obstacles.
- **Ce que l'élève peut faire** : cliquer n'importe quel mot (bulle : traduction, « What it means here », « Explain this sentence ») ; vue « Original / Simple explanation / Key ideas » ; « Listen » (Play/Pause/Resume, vitesse, Start over, menu « ⋯ » avec la voix de l'appareil) ; « I didn't get this » + 4 raisons ; « Check my understanding » ; QCM (« Show a hint », puis « Remove one wrong answer ») ; « Submit », « Next question », « Try again », « Next bite » ; « Ask about this part » ; « Close lesson ». Plan des bites à gauche dès 1024 px, assistant à droite dès 1280 px.
- **Données** : leçons de démo embarquées (texte, questions, 4 adaptations, traductions, glossaire de 31 mots, enregistrements MP3) ; texte collé analysé par l'IA ; progrès dans `localStorage`.
- **Sans IA** : toute une leçon de démo, y compris bulles (glossaire), audio préparé, adaptations, carte de fin. **Exige l'IA** : les questions et adaptations d'un texte collé, la bulle d'un mot hors glossaire, la voix d'un texte collé (Gemini), « Simplify with AI ».
- **États** : leçon ouverte · bulle de mot · lecture audio (« Playing » + barres) · bonne réponse · mauvaise réponse expliquée (« Not this one » + la bonne réponse marquée) · adaptation (badge d'obstacle + phrase honnête) · « Barrier cleared » · fin (« This lesson in 3 lines » + carte) · leçon arabe RTL · erreur IA (carte d'erreur ; non capturée : en démo il n'y a pas d'appel) · hors ligne (« This part needs internet. Your progress is saved. » pour un texte collé ; non capturé).
- **Captures** : [leçon ouverte](screenshots/lesson-demo-open-light-1440.jpg) · [bulle de mot](screenshots/lesson-word-bubble-light-390.jpg) · [audio en lecture](screenshots/lesson-audio-playing-light-390.jpg) · [bonne réponse](screenshots/lesson-quiz-right-light-390.jpg) · [mauvaise réponse expliquée](screenshots/lesson-quiz-wrong-explained-light-390.jpg) · [adaptation](screenshots/lesson-adaptation-light-390.jpg) · [obstacle franchi](screenshots/lesson-barrier-cleared-light-390.jpg) · [fin de leçon](screenshots/lesson-end-summary-light-390.jpg) · [arabe RTL](screenshots/lesson-arabic-rtl-light-390.jpg) · [arabe, mauvaise réponse](screenshots/lesson-arabic-wrong-explained-light-1440.jpg)

## 4. Chat (EduBridge AI Chat et panneau « Ask »)

- **Route** `/chat` · **Composants** `src/app/pages/chat/chat-page.ts`, `tutor-panel.ts` (le panneau), `ask-dock.ts` (colonne ou feuille dans la leçon et Review)
- **À quoi il sert** : poser une question **sur la leçon étudiée**. Ce n'est pas un chatbot général : la réponse vient du texte de la leçon, dit quand elle n'y est pas et refuse ce qui n'a rien à voir.
- **Ce que l'élève peut faire** : choisir une leçon (« Continue studying ») ; « Explain differently », « Give me an example », « Test me again » ; écrire une question ; choisir la langue de réponse ; joindre une photo ou un PDF pour une seule question ; « Use online AI for this demo ».
- **Données** : conversations dans `localStorage` (par leçon) ; « guide hors ligne » préparé pour les démos.
- **Sans IA** : sur une leçon de démo, le guide hors ligne répond aux 3 actions rapides. **Exige l'IA** : toute question libre, toute leçon collée, la pièce jointe.
- **États** : vide (aucune leçon) · résultat (liste des leçons ; réponse du guide hors ligne) · chargement (« Thinking… », non capturé) · erreur (« Try again », non capturé) · hors ligne (envoi désactivé avec la raison, non capturé).
- **Captures** : [vide](screenshots/chat-empty-light-390.jpg) · [leçon à reprendre](screenshots/chat-result-light-390.jpg) · [réponse du guide hors ligne, feuille 390](screenshots/chat-demo-guide-answer-light-390.jpg) · [colonne à droite, 1440](screenshots/chat-demo-guide-answer-light-1440.jpg)

## 5. Review (My Revision Lab)

- **Route** `/review` · **Composant** `src/app/pages/review/review-hub.ts`
- **À quoi il sert** : retrouver les erreurs et les mots, sans connexion. Ce qui est dû est proposé en premier.
- **Ce que l'élève peut faire** : « Practise my questions » ; ouvrir l'historique d'une question ; « See all my words » ; « Ask AI » sur une question ; « Previous conversations ».
- **Données** : `localStorage` (`mistakes`, `words`, `conversations`).
- **Sans IA** : tout. **Exige l'IA** : « Ask AI ».
- **États** : vide (« No question to fix. Wrong answers from your lessons will come here. ») · résultat · hors ligne (bandeau, tout marche). Pas de chargement ni d'erreur réseau.
- **Captures** : [vide](screenshots/review-empty-light-390.jpg) · [résultat](screenshots/review-result-light-1440.jpg) · [hors ligne](screenshots/review-offline-light-390.jpg)

## 6. Review questions (pratique des erreurs)

- **Route** `/review/questions` · **Composant** `src/app/pages/review/practice-page.ts`
- **À quoi il sert** : refaire les questions ratées, réponses mélangées à nouveau. Une question réussie revient après 1, 3 puis 7 jours.
- **Ce que l'élève peut faire** : choisir une réponse, « Check », « Next question », « Ask about this question ».
- **Données** : `localStorage` (`mistakes`).
- **Sans IA** : tout. **États** : vide · carte · « Fixed! » / « Not yet » + explication · fin (« You fixed 3 of 5 »).
- **Captures** : [vide](screenshots/review-questions-empty-light-390.jpg) · [carte](screenshots/review-questions-card-light-390.jpg) · [carte 1440](screenshots/review-questions-card-light-1440.jpg)

## 7. Words (mes mots) et révision des mots

- **Routes** `/words` et `/words/review` · **Composants** `src/app/pages/words/words-page.ts`, `review-page.ts`
- **À quoi il sert** : chaque mot consulté dans une bulle est gardé avec sa traduction et son sens ; révision en cartes « Do you remember? ».
- **Ce que l'élève peut faire** : « Review my words », « Remove <mot> » ; en révision : « Show answer », « Not yet », « Yes, I remember ».
- **Données** : `localStorage` (`words`, 300 mots au plus). **Sans IA** : tout.
- **États** : vide · liste · carte · réponse affichée · fin (« Review done »).
- **Captures** : [vide](screenshots/words-empty-light-390.jpg) · [liste](screenshots/words-result-light-390.jpg) · [carte](screenshots/words-review-card-light-390.jpg) · [réponse](screenshots/words-review-answer-light-390.jpg)

## 8. Insights

- **Route** `/insights` (`/map` y redirige) · **Composant** `src/app/pages/insights/insights-page.ts`
- **À quoi il sert** : ce qui a été difficile et ce qui a été franchi, sur les 10 dernières leçons. Aucun score, aucun pourcentage, aucun diagnostic.
- **Données** : `localStorage` (`insights`, `barrier-map`). **Sans IA** : tout.
- **États** : vide (« Finish a lesson to see here… ») · résultat (« Understood after another explanation · What helped: Hard words », carte de la dernière leçon). Le contenu n'apparaît qu'après une leçon **terminée**.
- **Captures** : [vide](screenshots/insights-empty-light-390.jpg) · [résultat](screenshots/insights-result-light-1440.jpg) · [résultat sombre](screenshots/insights-result-dark-1440.jpg)

## 9. Settings

- **Route** `/settings` · **Composant** `src/app/pages/settings/settings-page.ts`
- **À quoi il sert** : régler la lecture et la voix, et effacer ses données.
- **Ce que l'élève peut faire** : taille du texte (18 à 26 px) et interligne (curseurs) ; thème Light / Dark / High contrast ; voix (4 voix Gemini, « Calm teacher style ») et aperçu ; vitesse de la voix de l'appareil ; langue d'aide ; « Delete my data on this device » (avec confirmation) ; « About ».
- **Données** : `localStorage`. **Sans IA** : tout, sauf l'aperçu de voix Gemini.
- **États** : résultat · « Offline ready » / « Almost ready » (état du mode hors ligne) · confirmation de suppression (non capturée).
- **Captures** : [390](screenshots/settings-result-light-390.jpg) · [1440](screenshots/settings-result-light-1440.jpg) · [contraste élevé](screenshots/settings-result-high-contrast-1440.jpg)

## Autres éléments

- **Bandeau de connexion** (toutes les pages) : « You're offline. You can review what's saved on this device. Go to Review » puis « You're back online. ». Capture : [hors ligne](screenshots/review-offline-dark-390.jpg).
- **Bandeau de mise à jour** « A new version is ready. Reload » : non capturé (demande un vrai Service Worker et un nouveau déploiement).
- **Sortie de secours** `/?reset-offline=1` : pas un écran (recharge sans le Service Worker).

## États non capturés, et pourquoi

| Écran · état | Raison |
|---|---|
| Start · résultat (texte collé analysé, fichier lu) | Demande un vrai appel à Gemini : non fait, pour ne pas consommer le quota partagé ni envoyer de texte, et parce que le quota gratuit était épuisé cette nuit |
| Lesson · erreur IA, hors ligne | En démo il n'y a aucun appel ; l'état n'existe que pour un texte collé (demande d'abord un résultat IA) |
| Lesson · voix Gemini d'un texte collé | Demande l'IA (quota) |
| Chat · réponse de l'IA en ligne, « Thinking… », erreur, pièce jointe | Demande l'IA ; seul le guide hors ligne est capturé |
| Settings · confirmation de suppression, « Offline ready » | Le Service Worker était bloqué pendant les captures (sinon il contourne la simulation du réseau) ; la confirmation n'a pas été ouverte |
| Bandeau « A new version is ready » | Demande deux déploiements successifs |
| Practice · fin, Words · « Review done » | Pas capturés (un seul passage du parcours) |
