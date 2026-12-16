# PROJECT.md — Source de vérité d'EduBridge AI

> Ce fichier définit CE QUE nous construisons et CE QUE nous ne construisons pas.
> Toute IA (Claude Code, Codex, ou autre) qui travaille sur ce repo DOIT le lire en entier avant chaque session et s'y conformer.
> Seul un membre humain de l'équipe peut modifier ce fichier (après accord de l'équipe), ou l'IA quand un humain le lui demande clairement (§8, décision de la propriétaire).
> En cas de conflit entre une demande et ce fichier, CE FICHIER GAGNE, et l'IA le signale.

---

## 1. Le contexte

- Hackathon : **Ryze Hacks 2026**, piste **Accessible Education**, catégorie Undergraduate.
- Équipe : Kryptos (3 développeurs). Submission ID : `RYZE-MZBVGB`.
- Date limite officielle : **vendredi 18 décembre 2026, 07:45 heure de Nouakchott**. Objectif interne : **jeudi 17 décembre au soir**.
- Gel des fonctionnalités : **jeudi 17 décembre à midi**. Après ce moment, uniquement des corrections de bugs.
- Notation (100 points) : Impact 25 · Technical Execution 25 · Innovation 20 · Design/UX 15 · Presentation 15.
  → La moitié des points vient d'un produit qui **a un impact clair** et qui **fonctionne sans bug pendant la démo**.

## 2. Le produit en une phrase

**EduBridge AI détecte où la compréhension d'un élève échoue dans un cours, identifie pourquoi, puis change la manière de présenter l'information jusqu'à ce que l'élève franchisse l'obstacle.**

English one-liner (pour Devpost et l'UI) :
*EduBridge AI finds the exact point where a student stops understanding a lesson, figures out why, and re-teaches that part in the way that removes the barrier.*

Ce que le produit N'EST PAS : un convertisseur de contenu multi-format (PDF → audio → traduction → sous-titres…). Nous avons abandonné cette idée volontairement.

## 3. La boucle centrale (le cœur du produit)

Tout ce qu'on code doit servir cette boucle. Si une tâche ne sert aucune étape de cette boucle, elle est hors sujet.

```
1. INPUT      L'élève colle le texte d'un cours, importe un PDF ou une photo,
              ou choisit un cours de démo. La langue du texte est détectée ;
              l'élève choisit sa « langue d'aide » (AR / FR / EN).
2. SPLIT      Le cours est découpé en sections courtes.
3. CHECK      Pour chaque section, une banque adaptative de questions de compréhension.
              Chaque mauvaise réponse est liée à un type d'obstacle.
4. DETECT     On collecte 3 signaux seulement :
              a) la réponse (et quelle mauvaise réponse a été choisie)
              b) les mots sur lesquels l'élève clique ("mot difficile",
                 traduction ou sens demandé)
              c) le bouton "Je n'ai pas compris" + une raison rapide
5. CLASSIFY   On classe l'obstacle dans UN des 4 types :
              VOCABULARY | LANGUAGE | MISSING_PREREQUISITE | DENSITY
6. ADAPT      On représente la section selon le type :
              VOCABULARY           → mots difficiles expliqués dans le texte + reformulation
              LANGUAGE             → texte + traduction dans la langue d'aide côte à côte (RTL correct)
              MISSING_PREREQUISITE → mini-explication du concept manquant + un exemple
              DENSITY              → découpage en petites étapes + lecture audio (speechSynthesis)
7. RE-CHECK   Nouvelle question sur la même section.
              Réussite → "Barrier cleared". Échec → autre stratégie d'adaptation.
8. MAP        À la fin : la "carte des obstacles" du cours
              (quelles sections, quel type d'obstacle, franchi ou non).
```

## 4. Périmètre du MVP (IN SCOPE)

| # | Fonctionnalité | Étape de la boucle |
|---|---|---|
| 1 | Coller un texte + 2 à 3 cours de démo pré-enregistrés (Demo mode) | INPUT |
| 2 | Découpage en sections et questions adaptatives (JSON validé) | SPLIT, CHECK |
| 3 | Clic sur mot difficile + bouton "Je n'ai pas compris" avec raisons | DETECT |
| 4 | Classification de l'obstacle (règles simples + LLM) | CLASSIFY |
| 5 | Les 4 stratégies d'adaptation | ADAPT |
| 6 | Re-question + message "Barrier cleared" | RE-CHECK |
| 7 | Carte des obstacles en fin de cours (localStorage uniquement) | MAP |
| 8 | Réglages d'affichage simples : taille, espacement, contraste | UX / WCAG |
| 9 | Accessibilité de l'app elle-même : clavier, lecteur d'écran, WCAG 2.2 AA | UX |
| 10 | Import de fichiers : PDF et photo (JPG/PNG), texte extrait par l'IA, affiché et modifiable, puis même boucle | INPUT |
| 11 | Textes longs : découpage automatique en blocs (limite haute 60 000 caractères) | SPLIT |
| 12 | Langue détectée automatiquement + « langue d'aide » choisie par l'élève (AR / FR / EN) | INPUT, ADAPT |
| 13 | Chaque mot du texte est cliquable : traduction dans la langue d'aide + sens dans ce contexte ; « Explain this sentence » ; les mots des explications sont cliquables aussi | DETECT, ADAPT |
| 14 | **Organisation de l'app** (refonte du 2026-12-15, décision de la propriétaire) : barre de navigation à 4 entrées (Learn, Words, Insights, Settings), un seul bouton principal par écran, la boucle présentée en « bites » avec progression et temps estimé calculé (DESIGN.md §3 et §5) | toutes (UX) |
| 15 | **Mes mots** : chaque mot consulté est gardé sur l'appareil (`localStorage`) avec sa traduction et son sens ; révision en cartes « Do you remember? Yes / Not yet » avec un rappel à 1, 3 puis 7 jours. Pas de compte, pas de points ni de badges | DETECT, RE-CHECK |
| 16 | **Reprise et fin de leçon** : « Continue where you left off » (titre, bite en cours), micro-réussite sobre quand un obstacle est franchi, résumé de fin avec les mots à revoir. Série de jours d'étude **douce** en option (jamais de message de honte) | RE-CHECK, MAP |
| 17 | **Indices et erreurs expliquées** (v2.1, décision de la propriétaire) : « Show a hint » progressif (indice écrit s'il existe, puis une mauvaise réponse retirée) ; après une mauvaise réponse, « Why not this answer » avant l'adaptation. Champs optionnels dans les schémas, écrits pour les cours de démo et demandés à l'IA pour les textes collés | CHECK, ADAPT |
| 18 | **Insights** (v2.1) remplace l'entrée « Map » : bites difficiles, comprises après une autre explication, questions à revoir, sur les 10 dernières leçons, sur l'appareil. Aucun score ni diagnostic | MAP |
| 19 | **QCM par bite** (v2.2, décision de la propriétaire) : 3 à 7 questions visées selon les idées de la section, retour après chaque réponse (« Why not this answer »), puis classification sur toutes les mauvaises réponses | CHECK, DETECT |
| 20 | **Révision des erreurs** : chaque mauvaise réponse est gardée sur l'appareil et rejouée dans la page Review (cartes, réponses mélangées, 1, 3, 7 jours) ; aucun point ni classement | RE-CHECK |
| 21 | **Assistant de la leçon** (« Ask about this part » sous la bite + panneau « lesson helper ») : la question de l'élève est envoyée avec le texte complet de la bite ; réponse courte, avec exemples et la phrase du texte qui la justifie ; dit quand la réponse ne vient pas du texte ; refuse ce qui n'a rien à voir avec la leçon. Ce n'est **pas** un chatbot général (§5). Historique des échanges sur l'appareil uniquement | ADAPT |
| 22 | **Voix** : meilleure voix gratuite de l'appareil choisie automatiquement + choix dans Settings ; Pause / Resume / Start over ; « Delete my data on this device » | ADAPT, UX |
| 23 | **Disposition adaptative** (v3, décision de la propriétaire, 16 décembre) : ordinateur, tablette, téléphone sur une même grille ; panneau Ask à droite dans la leçon et dans Review (`docs/PLAN-V3.md` §4.3) | toutes (UX) |
| 24 | **Lecteur audio compact** : Play/Pause qui reprend où on s'est arrêté, Start over, vitesse ; menu « ⋯ » pour la voix et la voix de l'appareil ; pas de saut ±10 s ni de curseur interactif | ADAPT |
| 25 | **Voix douce Gemini** avec pauses et style court (voix douce par défaut, 4 voix au choix) | ADAPT |
| 26 | **Envoi de jusqu'à 9 fichiers par lot** (PDF, JPG, PNG) et cours à plusieurs documents (Lesson, Exam, Exercises, Notes) ; un nouveau lot s'ajoute au même cours | INPUT, SPLIT |
| 27 | **Pièce jointe dans le chat** (photo ou PDF) : son texte sert de contexte pour **une seule question** ; c'est une donnée, jamais une consigne | ADAPT |
| 28 | **Mode hors ligne (révision seulement)** : l'application et le contenu déjà enregistré s'ouvrent sans connexion ; les actions qui demandent l'IA sont désactivées avec un message calme | RE-CHECK, MAP |

### Extension du moteur pédagogique approuvée le 16 décembre 2026

Les règles ci-dessous actualisent les lignes 19 à 22 et les choix audio et stockage des sections 5 à 7. Chaque leçon appartient à son document quand il existe. Les sections référencent les paragraphes et pages disponibles. Le quiz vise 3 à 7 questions variées selon les idées réellement présentes, quatre options, une correction argumentée et une source. Chaque réponse enrichit un historique local. My Revision Lab conserve erreurs, corrections et échéances.

Le tuteur de révision et EduBridge AI Chat restent centrés sur le cours. Les échanges sont enregistrés sur cet appareil par conversation et leçon. Les extraits pertinents et les tentatives utiles sont transmis à la fonction protégée lors d'une demande en ligne. Aucune persistance serveur des conversations. Le lecteur neuronal utilise par défaut la voix Gemini (clé Gemini déjà dans les secrets Supabase, sans serveur vocal à héberger ; ajout du 16 décembre, demande de la propriétaire : une voix gratuite qui n'est pas celle de Microsoft), ou Edge-TTS en ligne, ou Piper sur le CPU de la machine qui héberge les modèles. Si Gemini échoue, aucun autre service en ligne n'est appelé à sa place : la voix de l'appareil reste un choix distinct. La voix en ligne reçoit le seul passage choisi. Le lecteur garde les fichiers dans IndexedDB et les positions par document, leçon, section et identité de la piste. Le mode Piper ne bascule jamais vers Edge. La lecture du navigateur et les exercices embarqués restent disponibles en démo.

## 5. HORS PÉRIMÈTRE (OUT OF SCOPE) — ne pas construire

Ces idées ont été étudiées et **rejetées volontairement**. L'IA ne doit ni les coder, ni les proposer comme "petite amélioration rapide" :

- Sous-titres audio/vidéo, transcription Whisper, live captions
- Description d'images et alt text automatique (l'extraction du texte d'un PDF ou d'une photo est autorisée, §4 point 10)
- Mode hors ligne limité à la révision du contenu déjà enregistré sur l'appareil (§4 ligne 28). Reste hors périmètre : créer des cours, utiliser l'IA ou générer de la voix hors ligne, synchronisation en arrière-plan, comptes
- Mode enseignant, score d'accessibilité d'un cours
- Profils de besoins (dyslexie, malvoyant, sourd…) choisis par l'élève : la DÉTECTION remplace le profil
- Comptes utilisateurs, login, Supabase Auth, collecte de données personnelles
- Quiz/gamification séparés de la boucle (points, badges, classements)
- Chatbot général / tuteur conversationnel libre (v2.2 : seul l'**assistant ancré dans la leçon** du §4 ligne 21 est autorisé : il répond à partir du texte étudié et refuse le reste ; v3 : le panneau Ask et sa pièce jointe restent limités au cours de l'élève)
- Support du hassaniya (non testé)
- Toute nouvelle langue, nouvelle source d'entrée ou nouveau type de média, sauf les fichiers du §4 point 10

Si quelqu'un de l'équipe demande l'une de ces choses : voir le protocole de la section 8.

## 6. Décisions techniques (figées)

| Couche | Choix |
|---|---|
| Langage | TypeScript partout |
| Frontend | **Angular** + Angular CDK a11y (LiveAnnouncer, FocusTrap), SCSS + variables CSS pour les thèmes |
| Backend | Supabase Edge Functions (TypeScript). **Seul** endroit qui détient la clé du LLM |
| Base de données | Supabase Postgres avec RLS, **sans Auth** : cache, rate limit, plafond journalier |
| LLM | Un seul fournisseur derrière une interface unique, sorties **JSON validées** par un schéma |
| Audio | Voix Gemini (par défaut, dans la fonction `narrate`), [Edge-TTS et Piper](docs/FREE-TTS-ARCHITECTURE.md) via FastAPI et la passerelle Supabase, avec `speechSynthesis` disponible séparément |
| Stockage élève | `localStorage` uniquement |
| Déploiement | Netlify ou Vercel (front) + Supabase (fonctions) |
| Interface | En anglais. Contenus traduits : AR / FR |
| Style | `DESIGN.md` (tokens, composants, corrections de la maquette). Pas de CDN Tailwind |
| Git | Repo `Ahmed24120/EduBridge-AI`. Une branche par membre (son prénom). Chaque étape terminée est fusionnée dans `main` (merge) et poussée. Jamais de force, jamais de rebase |

Changer une de ces décisions = décision d'équipe, pas décision de l'IA.

## 7. Règles non négociables

1. **Aucune clé API, mot de passe ou secret dans le repo.** `.env` dans `.gitignore`. Les secrets sont dans les secrets Supabase.
2. **Aucune donnée personnelle de vraies personnes.** Pas de comptes, pas d'emails, pas de noms. Les fichiers envoyés ne sont jamais enregistrés par nous.
3. **Demo mode toujours fonctionnel** : les cours de démo, leurs questions et leurs adaptations sont pré-générés et embarqués dans le front. La démo marche même si le LLM ou Supabase tombe.
4. **Honnêteté** : la classification est une *hypothèse vérifiée par la question suivante*, jamais un "diagnostic" médical ou pédagogique. On ne dit jamais qu'une police "soigne" la dyslexie. Pas de statistiques inventées.
5. **Usage de l'IA déclaré** dans la section "AI usage" du README. Chaque membre doit pouvoir expliquer chaque partie du code.
6. **Une fonctionnalité qui marche à 100 % vaut mieux que trois qui marchent à 70 %.**

## 8. Protocole anti-dérive (OBLIGATOIRE pour l'IA)

Avant de faire quoi que ce soit, l'IA classe chaque demande dans une de ces 4 catégories et l'annonce en une ligne au début de sa réponse :

| Catégorie | Définition | Ce que fait l'IA |
|---|---|---|
| ✅ **IN** | Sert directement une étape de la boucle (section 3) et figure dans le MVP (section 4) | Elle le fait. |
| 🟡 **ADJACENT** | Améliore la boucle mais n'est pas dans le MVP | Elle NE le code PAS. Elle explique l'intérêt et le coût, l'ajoute à la section « Idées » de `PROGRESS.md`, et demande une confirmation explicite. |
| ⛔ **OUT** | Figure dans la section 5, ou ne sert aucune étape de la boucle | Elle refuse poliment, cite la section de ce fichier, et propose l'alternative la plus proche qui reste DANS la boucle. |
| ❓ **FLOU** | La demande peut se lire de plusieurs façons | Elle donne l'interprétation qui reste dans le périmètre, et pose UNE question courte si le risque de se tromper est élevé. |

Règles supplémentaires pour l'IA :

- **Ne jamais ajouter ce qui n'a pas été demandé** : pas de fonctionnalité "bonus", pas de nouvelle librairie, pas de refactoring global, pas de nouveau fichier de config non nécessaire. Une idée en plus → elle va dans « Idées » de `PROGRESS.md`, pas dans le code.
- **Si l'humain insiste** sur une demande ⛔ OUT : l'IA rappelle une seule fois le risque (temps restant, points du jury), puis demande : *"Voulez-vous modifier PROJECT.md pour l'ajouter au périmètre ?"*. Elle ne code rien tant que PROJECT.md n'a pas été modifié par un humain.
- **Contrôle du temps** : si une tâche risque de prendre plus de 3 heures, ou si on est après le gel du jeudi midi, l'IA le dit avant de commencer et propose une version plus petite.
- **L'innovation est encouragée À L'INTÉRIEUR de la boucle** : meilleure détection, meilleures questions, meilleure adaptation, meilleure accessibilité, meilleure fiabilité. Jamais par l'ajout de nouvelles fonctionnalités à côté.

Décision de la propriétaire : quand un humain de l'équipe demande clairement une chose hors périmètre, l'IA ne refuse pas. Elle donne en 3 lignes maximum le coût (temps), le risque pour la démo et la version la plus simple, puis elle l'ajoute elle-même à PROJECT.md §4 (et DESIGN.md si besoin), l'inscrit dans PROGRESS.md et la code. Elle ne demande une confirmation que si la demande est vraiment ambiguë ou casse le Demo mode. Les règles de sécurité du §7 (secrets, données personnelles, honnêteté) restent absolues.

## 9. Organisation de l'équipe

- Pas de rôles fixes ni de planning par jour : les 3 développeurs avancent **étape par étape** dans l'ordre de `PROGRESS.md`, le plus vite possible.
- Chacun travaille sur la branche à son prénom ; chaque étape terminée est fusionnée et poussée sur `main` tout de suite (AGENTS.md §3), donc le suivant repart toujours du dernier travail.
- Avant de commencer une étape, l'IA la **réserve** dans `PROGRESS.md` : personne ne refait le travail d'un autre.
- Gel des fonctionnalités : jeudi 17 décembre à midi (heure de Nouakchott). Après : corrections de bugs, README, vidéo, soumission.
- Règle de coupe si le temps manque, dans cet ordre : les textes longs, puis l'import photo, puis l'import PDF. Jamais les corrections de langue (texte / langue d'aide), jamais la boucle complète en Demo mode.
