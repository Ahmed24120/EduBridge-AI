# Recherche UX : une app d'étude plus organisée, plus claire, moins ennuyeuse

Date : 2026-12-15 · Étape 25 · Ce fichier note ce que nous avons **vraiment pu lire**, ce que nous en retenons, et ce qui est un choix de l'équipe. Nous prenons des **idées et des principes**, jamais le logo, les textes, les illustrations, les couleurs ni la mise en page d'un autre produit.

## 1. Ce que la recherche a donné (et n'a pas donné)

| Source demandée | Résultat | Conséquence |
|---|---|---|
| studybites.ai | **Impossible à ouvrir.** Deux essais, même erreur : « No data for 30s. The site or this network isn't answering. » Aucun contenu lu. | Nous n'écrivons **rien** sur ce site. Il n'est pas une source de ce document. |
| mobbin.com (éducation, progression) | Pages publiques lisibles, mais seulement des **noms d'apps et des étiquettes** de patterns (par ex. « Progress Indicator », « Card », « Bottom Sheet », « Starting & Completing » sur la fiche d'une app de vocabulaire). Aucun texte qui explique comment un écran de quiz ou de leçon doit fonctionner ; la suite est derrière une connexion. | Mobbin confirme seulement que ces patterns (cartes, indicateur de progression, bas de page) sont courants dans les apps d'étude. Les principes ci-dessous viennent d'**autres sources écrites**. |
| Apps d'étude connues | Articles officiels de Duolingo (2022 et 2026), analyses de tiers sur Duolingo, guides de navigation (Android, Material), recherche sur la mémoire (effet de test, espacement), principe de segmentation (Mayer), WCAG 2.2. | Base des 10 principes. |

Limites honnêtes : beaucoup de résumés viennent de résultats de recherche, pas de la lecture complète des articles de recherche. Nous ne citons donc **aucun chiffre d'efficacité** (« +X % de rétention »). Rien dans ce document n'est une statistique de notre produit.

## 2. Les 10 principes retenus

Chaque principe : source, pourquoi ça aide l'élève, comment on l'adapte à **notre boucle** (Read → Check → Adapt → Re-check → Map, PROJECT.md §3). L'étiquette **[source]** dit que l'idée est écrite dans la source citée ; **[choix]** dit que c'est une décision de l'équipe.

### P1. Une idée à la fois : des « bites »
- **Source :** principe de segmentation de Mayer : découper une leçon en parties que l'élève peut traiter avant de continuer, pour ne pas surcharger la mémoire de travail ([Ohio State, Multimedia Learning](https://u.osu.edu/multimedialearning/multimedia-learning-principles/6-the-segmenting-principle) ; [Intellum, résumé](https://experience.intellum.com/student/page/564010)). Les chiffres « 5-7 minutes » et « 3-5 éléments » vus dans les résultats sont une règle empirique discutée, pas un fait établi : nous ne les utilisons pas.
- **Pourquoi ça aide :** un élève qui lit en deuxième langue ou qui se fatigue vite perd moins le fil quand l'écran ne montre qu'une petite idée.
- **Chez nous :** une section = une « bite » (une carte, une idée). C'est déjà notre SPLIT ; on le rend visible : « Bite 2 of 6 ».

### P2. Un progrès visible et honnête
- **Source :** NN/g conseille de toujours donner un retour immédiat et un indicateur « pourcentage fait » quand l'attente ou la tâche est longue ([NN/g, progress indicators](https://nngroup.com/articles/progress-indicators)). Une analyse tierce de Duolingo décrit la fine barre qui se remplit pendant la leçon ([UX Case Study: Duolingo](https://medium.com/usabilitygeek/ux-case-study-duolingo-ade986ec7450)) ; une autre dit qu'une barre de progression fixe les attentes sur l'effort restant ([Appcues](https://goodux.appcues.com/blog/duolingo-user-onboarding)).
- **Pourquoi ça aide :** savoir où on en est et combien il reste évite d'abandonner par incertitude.
- **Chez nous :** barre par bites + « about 1 min » **calculé** à partir du nombre de mots (jamais inventé) ; pas de pourcentage de « maîtrise » (ce serait une affirmation non vérifiée, PROJECT.md §7.4).

### P3. L'élève garde le rythme
- **Source :** dans la segmentation, les élèves qui contrôlent leur rythme (boutons « Next », pause) retiennent mieux selon Mayer (page OSU ci-dessus).
- **Pourquoi ça aide :** pas de pression, pas de minuterie.
- **Chez nous :** un bouton principal « Next bite » ; la lecture audio garde un bouton Stop et une **vitesse réglable** (coupée en dernier si le temps manque).

### P4. Un chemin clair plutôt qu'un menu
- **Source :** Duolingo (2022) a refait l'accueil en « chemin à suivre pas à pas » parce que des élèves « ne savent pas s'ils utilisent l'app de la bonne façon » ([blog Duolingo](https://blog.duolingo.com/new-duolingo-home-screen-design)). Le même article range histoires et conseils dans le chemin au lieu d'onglets séparés.
- **Pourquoi ça aide :** moins de choix à faire = moins de blocage au démarrage.
- **Chez nous :** l'écran **Learn** montre d'abord « Continue where you left off » (titre du cours, bite en cours), puis « Start a new lesson » et les démos. Ton neutre, jamais culpabilisant.

### P5. Peu de destinations, en bas sur mobile
- **Source :** la barre de navigation Android sert pour « trois à cinq destinations d'importance égale », avec des libellés et des icônes ([Android Developers](https://developer.android.com/develop/ui/compose/components/navigation-bar)). Les guides Material la placent toujours en bas de l'écran ([Material](https://material.io/components/bottom-navigation)).
- **Pourquoi ça aide :** le pouce atteint le bas de l'écran ; quatre choix se retiennent d'un coup d'œil.
- **Chez nous :** **4 entrées** : Learn, Words, Map, Settings. Barre basse sous 768 px, barre haute sur grand écran **[choix]** (le guide Android parle des fenêtres compactes et moyennes, pas de notre barre haute).

### P6. Une seule famille de composants
- **Source :** Duolingo (février 2026) : les onglets « fonctionnaient bien seuls, mais ne formaient pas une famille » ; en-têtes de tailles variées, hiérarchie typographique faible, espacements irréguliers. Ils ont mis en place un cadre d'en-tête commun, une typographie plus petite et plus d'espace à la place des conteneurs ([Duolingo, core tabs](https://blog.duolingo.com/core-tabs-redesign)). L'article note aussi que « la cohérence est parfois en tension avec le but d'un écran » : on ne l'applique pas aveuglément.
- **Pourquoi ça aide :** quand tout se ressemble, l'élève sait déjà utiliser l'écran suivant.
- **Chez nous :** un seul système (DESIGN.md) : un en-tête de page, une carte, un bouton principal, une puce, une bulle, une barre de progression. Le relief reste **seulement** sur le bouton principal **[choix de la propriétaire]**.

### P7. Se rappeler vaut mieux que relire
- **Source :** l'effet de test : tester améliore la rétention à long terme par rapport à la simple relecture ([Karpicke & Roediger 2007](https://www.gwern.net/doc/psychology/spaced-repetition/2007-karpicke.pdf) ; [réplication 2015](https://www.psychologicalscience.org/journals/psychological-science/0956797615617778/) ; [revue 2023](https://link.springer.com/10.1186/s41235-023-00508-8)). Le bénéfice grandit avec le délai.
- **Pourquoi ça aide :** se forcer à retrouver un mot construit mieux la mémoire que le revoir.
- **Chez nous :** notre RE-CHECK est déjà un rappel actif. **Words** ajoute des cartes « Do you remember? Yes / Not yet » : l'élève voit le mot, essaie de se rappeler, puis retourne la carte.

### P8. Une révision espacée très simple (1, 3, 7 jours)
- **Source :** l'espacement et le test aident ensemble (mêmes références). Dans les expériences de 2007, **espacer de façon croissante** n'a eu que peu d'effet à long terme par rapport à des intervalles égaux, avec un petit avantage précoce (environ 10 % à 30 minutes). Donc un calendrier **simple** suffit ; il n'y a pas de raison de coder un algorithme complexe.
- **Pourquoi ça aide :** revoir un mot « au bon moment » sans que l'élève ait à planifier.
- **Chez nous :** « Not yet » → revoir demain ; « Yes » → 1, 3, puis 7 jours. Tout reste dans `localStorage`. Les valeurs 1-3-7 sont **notre choix pratique**, pas un résultat d'étude ; elles sont modifiables.

### P9. Un seul bouton principal, à portée du pouce, grandes cibles
- **Source :** Material : navigation en bas ; zones tactiles d'environ 48 (valeur lue dans les résultats de recherche, pas dans le texte complet). WCAG 2.2, critère 2.5.8 : cibles d'au moins 24×24 px ou assez d'espace, les liens dans un paragraphe sont exemptés ([W3C, Target Size Minimum](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum)).
- **Pourquoi ça aide :** un élève qui tient son téléphone d'une main atteint l'action principale sans effort.
- **Chez nous :** barre d'action collée en bas avec **un seul** bouton principal par écran ; cibles de 44 px (déjà dans DESIGN.md, plus strict que le minimum WCAG) ; les mots du texte restent l'exception « en ligne ».

### P10. Des petites victoires calmes, sans honte
- **Source :** les analyses de Duolingo décrivent le retour immédiat après chaque réponse (bandeau, barre qui se remplit) et l'« effet de progrès doté » : on s'engage plus quand on se sent proche du but ([Appcues](https://goodux.appcues.com/blog/duolingo-user-onboarding) ; [UX Planet](https://uxplanet.org/how-duolingo-engaged-500-million-users-9-psychological-tricks-546b08fcaf7c)). **Notre recherche n'a rien trouvé de documenté** sur l'éthique des séries et des rappels culpabilisants : ce qui suit est une décision de l'équipe, pas une conclusion de la recherche.
- **Pourquoi ça aide :** voir qu'un obstacle est franchi motive ; un message de honte décourage les élèves qui en ont le plus besoin.
- **Chez nous :** micro-réussite douce et sobre (« You got past it »), annoncée par LiveAnnouncer, **coupée** avec `prefers-reduced-motion`. **Aucun** point, badge ni classement (PROJECT.md §5). Série douce (jours d'étude) en option, **sans message quand elle se rompt**.

## 3. Ce que nous ne prenons pas

- Points, badges, classements, séries avec perte : refusés (PROJECT.md §5).
- Chatbot libre, comptes, notifications push : hors périmètre.
- Aucune illustration, mascotte, couleur ou animation reprise d'une autre app. Les illustrations seront des SVG simples faits par nous.
- Les chiffres des études et des analyses de tiers ne sont pas repris comme des résultats de notre produit.

## 4. Idées issues de la recherche, à confirmer avant de coder

Chacune est dans la boucle ; elles vont dans « Idées » de PROGRESS.md et ne sont **pas codées** sans accord.

1. **Mots clés en tête de bite** : afficher les `keyTerms` de la section avant le texte (idée du « guidebook » par unité de Duolingo). Utilise des données déjà là ; sert DETECT (VOCABULARY).
2. **Bouton « retour à la bite en cours »** pendant une longue leçon (équivalent de la flèche flottante de Duolingo). Sert la reprise.
3. **Récap en 1 ligne après chaque obstacle franchi** : « Hard words → cleared », ajouté au résumé de fin. Sert MAP.

## 5. Sources

- Duolingo, [Core tabs redesign](https://blog.duolingo.com/core-tabs-redesign) (4 février 2026) et [New home screen](https://blog.duolingo.com/new-duolingo-home-screen-design) (2022).
- Android Developers, [Navigation bar](https://developer.android.com/develop/ui/compose/components/navigation-bar) ; Material, [Bottom navigation](https://material.io/components/bottom-navigation).
- Nielsen Norman Group, [Progress indicators](https://nngroup.com/articles/progress-indicators).
- Mayer, principe de segmentation : [Ohio State](https://u.osu.edu/multimedialearning/multimedia-learning-principles/6-the-segmenting-principle) ; [Intellum](https://experience.intellum.com/student/page/564010).
- Karpicke & Roediger : [2007](https://www.gwern.net/doc/psychology/spaced-repetition/2007-karpicke.pdf) ; [2015](https://www.psychologicalscience.org/journals/psychological-science/0956797615617778/) ; [revue 2023](https://link.springer.com/10.1186/s41235-023-00508-8).
- W3C, [WCAG 2.2 Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum).
- Analyses de tiers sur Duolingo (lues en résumé) : [UsabilityGeek](https://medium.com/usabilitygeek/ux-case-study-duolingo-ade986ec7450), [Appcues](https://goodux.appcues.com/blog/duolingo-user-onboarding), [UX Planet](https://uxplanet.org/how-duolingo-engaged-500-million-users-9-psychological-tricks-546b08fcaf7c).
- Mobbin, [catégorie Éducation](https://mobbin.com/explore/mobile/app-categories/education) (noms et étiquettes seulement).
- studybites.ai : non consulté (site injoignable le 2026-12-15).

---

# v2.1 — Compléments (2026-12-15 soir)

Une nouvelle demande de refonte (même propriétaire) apporte des constats de recherche déjà faits. Ils sont repris ici **comme fournis** : nous ne les avons pas vérifiés nous-mêmes, et nous ne décrivons aucun écran que nous n'avons pas vu.

## 6. Constats fournis (non inspectés par nous)

| Source | Ce qui est fourni | Limite |
|---|---|---|
| [studybites.ai/en](https://studybites.ai/en) | Description publique (contenu indexé) : questions à choix multiples, cartes mémoire interactives, résumés, explications de notions difficiles, indices, traduction, moyens mnémotechniques, prise de notes, personnalisation selon la familiarité avec le sujet et les objectifs. | L'inspection directe du site a échoué (pour la propriétaire comme pour nous, §1). Aucun écran n'a été vu. |
| [Mobbin, catégorie Éducation](https://mobbin.com/explore/mobile/app-categories/education) | Apps citées : Babbel, Mimo, Duolingo, Uxcel, Coursera, Vocabulary, Duolingo ABC, Mindvalley. Catégories de patterns : démarrer et terminer, envoi/téléchargement, indicateurs de progression, feuilles du bas, cartes, illustrations, bannières, objectifs et tâches, navigation. | Noms et étiquettes seulement (comme notre lecture du §1). |
| [Mobbin, détail d'une leçon](https://mobbin.com/explore/mobile/screens/class-lesson-detail) | Exemples cités : Khan Academy, Quizlet, Coursera, Imprint. Patterns : hiérarchie claire de la leçon, progression visible, prochaine action claire, contenu en cartes, navigation prévisible. | Captures derrière une connexion : non vues. |
| [Mobbin, progression](https://mobbin.com/explore/mobile/screens/progress) | Patterns : indicateurs de progression, listes empilées, éléments de tableau de bord, objectifs et tâches, visites guidées, actions liées à la progression. | Idem. |

Leçons retenues (fournies) : organiser l'étude autour d'**activités reconnaissables** ; garder explications, questions, indices et vocabulaire **distincts mais reliés** ; laisser l'élève choisir **comment** réviser ; ne **pas tout montrer en même temps** ; garder notre mécanisme propre : **l'adaptation à l'obstacle**.

## 7. Les 10 principes de la demande v2.1, face à l'existant

| # | Principe demandé | Déjà là (v2) | Écart → étape |
|---|---|---|---|
| 1 | Une action principale par écran | Oui (P9, testé écran par écran) | Learn doit **choisir** la bonne action selon la situation → 34 |
| 2 | Petites « bites » | Oui (P1) | Mots clés en tête de bite → 36 |
| 3 | Progression persistante | Oui (barre de bites, carte des obstacles, reprise) | Historique de plusieurs leçons dans Insights → 33 |
| 4 | Reprise immédiate | Oui (« Continue where you left off ») | Dernière bite finie + temps restant calculé → 34 |
| 5 | Rappel actif après l'étude | Oui (re-question, révision des mots, P7) | — |
| 6 | Expliquer les mauvaises réponses | **Non** : une mauvaise réponse mène directement à l'adaptation | « Why not this answer » (champ optionnel) → 35 |
| 7 | Indices progressifs avant la réponse | **Non** | 1) indice écrit s'il existe, 2) une mauvaise réponse retirée → 35 |
| 8 | Carnet de vocabulaire | Oui (Words, P8) | — |
| 9 | Révision 1, 3, 7 jours | Oui | — |
| 10 | Petits retours de réussite | Oui (arche « You got past it », P10) | — |

Comment ils servent la boucle : 1-4 rendent **Read** et la reprise évidents ; 6-7 enrichissent **Check** sans le remplacer (un indice aide à répondre, l'explication de l'erreur précède l'adaptation) ; 5, 8, 9 prolongent **Re-check** au-delà de la leçon ; 3 et 10 nourrissent **Map/Insights**.

## 8. Audit du dépôt (avant de coder)

**Fonctions à préserver (aucune n'est retirée) :** boucle READ → CHECK → ADAPT → RECHECK → MAP (machine pure `transition`) ; classifieur par règles ; 4 adaptations ; Demo mode sans réseau (2 cours + glossaire) ; texte collé, import PDF/photo (`extract-text`), textes longs en parties ; langue réelle du texte + langue d'aide ; mots cliquables + bulle + « Explain this sentence » ; Words + révision ; reprise ; carte des obstacles ; lecture audio + vitesse ; 3 thèmes ; schémas Zod partagés avec les fonctions ; limites d'usage et cache côté Supabase ; abstraction `LlmClient` (Gemini par défaut, Claude en option). **Il n'y a pas de DeepSeek dans ce dépôt** : la demande le cite, nous gardons l'abstraction existante.

**Doublons trouvés dans l'interface :**
- Noms des langues écrits dans 6 fichiers (`home`, `start`, `settings`, `speech.service`, `word-bubble-host`, `language-view`) → un seul module `shared/language-ui.ts`.
- « Langue d'un titre » (`detectLanguage(t) ?? 'en'`) recopié dans 4 composants → une fonction partagée.
- Ligne d'erreur en ligne stylée 4 fois (`field__error`, `question__error`, `lesson-map__error`, `read-aloud__problem`) → une classe globale `.inline-error`.

**Écarts de navigation :** l'entrée « Map » ne montre que la **dernière** leçon ; la demande veut « Insights » (notions difficiles, comprises après adaptation, questions à revoir). Migration sûre : nouvelle route `/insights`, `/map` redirigé, la carte de la dernière leçon reste lisible (même clé `localStorage`), et l'historique s'y ajoute.

**Conflits documentés (pas de changement silencieux) :**
- « Short explanation » par bite : nos données n'ont pas d'explication courte par section, et en générer une demanderait un appel IA de plus par bite. Nous ne l'inventons pas : la bite montre ses **mots clés** (déjà fournis par l'analyse) ; une vraie explication courte reste dans « Idées ».
- « Continue » comme action principale de la bite : notre action principale est « Check my understanding », qui **est** la suite de la boucle (on ne passe pas à la bite suivante sans vérifier). Gardé.
- Série douce : toujours non faite (premier élément de l'ordre de coupe, §3 « Ce que nous ne prenons pas »).
