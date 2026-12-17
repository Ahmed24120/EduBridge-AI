# Parcours idéal d'un jury (3 minutes)

Principe : tout le parcours principal marche **sans l'IA** (leçons de démo embarquées). L'IA n'arrive qu'à la fin, en option, pour montrer qu'un élève peut apporter son propre cours.

Les captures sont celles de `screenshots/` (thème clair ; mêmes noms en `dark` et `high-contrast`). Elles viennent de la branche `hadrami` : sur le site public actuel (`main`, `98b9233`), la leçon arabe et le verre ne sont pas encore là.

| # | Temps | Écran | Action du jury | Ce qu'on voit | Capture |
|---|---|---|---|---|---|
| 1 | 0:00–0:15 | Learn | Ouvrir https://edubridge-ai.pages.dev | Le titre « Every lesson, made readable. », la boucle en 3 cartes, une seule action principale | [learn-empty-light-1440](screenshots/learn-empty-light-1440.jpg) |
| 2 | 0:15–0:30 | Lesson | Cliquer « The water cycle » | « Bite 1 of 4 · about 1 min », mots à surveiller, texte | [lesson-demo-open-light-1440](screenshots/lesson-demo-open-light-1440.jpg) |
| 3 | 0:30–0:45 | Lesson | Cliquer le mot « evaporation » | Bulle : traduction arabe « التبخر », « What it means here », « Explain this sentence » (glossaire hors ligne) | [lesson-word-bubble-light-390](screenshots/lesson-word-bubble-light-390.jpg) |
| 4 | 0:45–0:55 | Lesson | « Listen » | « Playing » + barres d'onde ; enregistrement préparé, aucun appel serveur | [lesson-audio-playing-light-390](screenshots/lesson-audio-playing-light-390.jpg) |
| 5 | 0:55–1:10 | Lesson (QCM) | « Check my understanding », bonne réponse | Bandeau « Right », bouton menthe « Next question » | [lesson-quiz-right-light-390](screenshots/lesson-quiz-right-light-390.jpg) |
| 6 | 1:10–1:30 | Lesson (QCM) | Mauvaise réponse | « Not this one » + pourquoi + la bonne réponse marquée « Right answer » | [lesson-quiz-wrong-explained-light-390](screenshots/lesson-quiz-wrong-explained-light-390.jpg) |
| 7 | 1:30–1:50 | Lesson (adaptation) | Finir le QCM | Badge « Hard words » + phrase honnête (« It looks like the hard part might be the vocabulary ») + texte avec définitions | [lesson-adaptation-light-390](screenshots/lesson-adaptation-light-390.jpg) |
| 8 | 1:50–2:05 | Lesson | « Try again », bonne réponse | « Barrier cleared » | [lesson-barrier-cleared-light-390](screenshots/lesson-barrier-cleared-light-390.jpg) |
| 9 | 2:05–2:20 | Lesson (arabe) | Learn → « كيف تصنع النباتات غذاءها » | Texte en arabe, droite à gauche, police Cairo | [lesson-arabic-rtl-light-390](screenshots/lesson-arabic-rtl-light-390.jpg) |
| 10 | 2:20–2:35 | Review | Onglet Review | Les questions ratées et les mots, gardés sur l'appareil | [review-result-light-1440](screenshots/review-result-light-1440.jpg) |
| 11 | 2:35–2:45 | Insights | Onglet Insights | « Understood after another explanation · What helped: Hard words », sans score | [insights-result-light-1440](screenshots/insights-result-light-1440.jpg) |
| 12 | 2:45–3:00 | Settings | Thème « High contrast », taille du texte | Le même écran en contraste élevé | [settings-result-high-contrast-1440](screenshots/settings-result-high-contrast-1440.jpg) |

Remarques :
- L'étape 8 (« Barrier cleared ») a été capturée sur la leçon arabe dans notre script ; sur *The water cycle* on y arrive de la même façon : « Try again », puis une bonne réponse à la nouvelle question.
- L'étape 11 n'a de contenu qu'après une leçon **terminée** (la leçon arabe fait 2 bites : la plus courte à finir devant un jury).
- Option hors ligne (≈ 20 s) : le site doit avoir été ouvert une fois avec internet. Mode avion, puis Review s'ouvre avec le bandeau « You're offline… » ([review-offline-dark-390](screenshots/review-offline-dark-390.jpg)).

## Option : le cours de l'élève (demande l'IA)

| Étape | Appel IA | Durée mesurée | Ce que voit l'élève pendant l'attente |
|---|---|---|---|
| Coller un texte → « Start this lesson » | `analyze-lesson` | 7 s (vrai cours, 15 déc.) ; 10 s (16 déc.) ; 6 s par partie d'un texte long ; **jusqu'à environ 90 s puis échec** quand Gemini gratuit est saturé (15 déc.) ; 0,8 s si le même texte est déjà en cache | Bouton « Preparing your lesson… » et « This can take up to a minute. You can also try a demo lesson from Learn. » ([start-loading](screenshots/start-loading-light-390.jpg)) ; en cas d'échec : « We couldn't reach the AI. Your text is safe. » ([start-error](screenshots/start-error-light-390.jpg)) |
| Importer une photo ou un PDF | `extract-text` | photo 3,8 s, PDF de 2 pages 6,6 s, fichier de 9,9 Mo 11 s ; lot de 3 fichiers 8,7 à 14,4 s par fichier | « Reading your file… This can take up to a minute. » ([start-import-loading](screenshots/start-import-loading-light-390.jpg)) |
| Mauvaise réponse sur un texte collé | `adapt-section` | 3,6 s à **76 s** (LANGUAGE, modèle saturé, 15 déc.) | Écran d'attente de l'adaptation (non capturé) |
| Mot hors glossaire | `explain` | 2,8 à 5,7 s ; 0,3 s en cache | Bulle en attente (non capturée) |
| Question à l'assistant | `tutor` / `ask` | 3 à 11 s ; une fois 61 s (Gemini saturé) | « Thinking… » (non capturé) |
| Écouter un texte collé | `narrate` | 5 à 6 s (EN/FR/AR) ; 15,6 s pour 1 287 caractères ; **refusé en 0,3 à 2,1 s** (429/503) dans la nuit du 17 déc. : quota gratuit de voix épuisé | « Preparing audio… », puis en cas d'échec l'erreur et le bouton « Listen with the device voice » |

Sources des durées : mesures notées dans `PROGRESS.md` (journal des 15 et 16 décembre) et essais du 17 décembre. Ce sont des mesures ponctuelles, pas des moyennes.

Conseil pour la démo devant un jury : rester sur les leçons de démo (aucune attente), et ne montrer l'import qu'avec un texte déjà analysé une fois (servi par le cache).
