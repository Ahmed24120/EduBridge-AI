# PROGRESS.md — État du projet (UN SEUL fichier partagé par les 3 développeurs)

> Ce fichier vit sur `main`. Toute IA le lit au début, **réserve** une étape avant de la commencer, et le met à jour dès qu'elle la termine (AGENTS.md §3 et §4).
> On ne travaille pas par jours ni par rôles : on avance étape par étape, dans l'ordre, le plus vite possible.

## Légende des états

| État | Sens |
|---|---|
| ⬜ | À faire |
| 🔄 prénom · date heure | En cours (réservée). Personne d'autre ne la prend. |
| ✅ hash | Terminée et vérifiée (hash du commit) |
| ⚠️ | Était faite mais la vérification rapide échoue : à réparer AVANT toute nouvelle étape |
| 👤 | Attend une action humaine (compte, clé, déploiement) : voir la colonne « Humain » |

Règle de reprise : une étape 🔄 sans commit depuis plus de 3 heures peut être reprise, après accord de l'humain, en notant « reprise de <prénom> ».

## Étapes (dans l'ordre)

Les étapes 1 à 12 donnent un produit complet qui marche **en Demo mode, sans backend**. C'est la priorité absolue.
Ordre décidé le 2026-12-15 : 17 (règles) → 18 (bugs de langue) → 19-20 (mots cliquables) → 21-23 (PDF/photo, textes longs) → 24 (audit). Si le temps manque, on coupe dans cet ordre : 23 (textes longs), puis la photo, puis le PDF ; jamais 18, jamais le Demo mode.

| # | Étape | Vérification rapide (peu de tokens) | Humain | État |
|---|---|---|---|---|
| 0 | Fichiers du kit à la racine de `main` (PROJECT, AGENTS, CLAUDE, DESIGN, PROGRESS, MEGA-PROMPT, docs/mockup) | `ls PROJECT.md AGENTS.md CLAUDE.md DESIGN.md PROGRESS.md` | | ✅ a859293 |
| 1 | Projet Angular (standalone, routing, SCSS, TypeScript strict), `.gitignore` avec `.env`, scripts `build` / `test` / `lint` | `npm run build` passe | Node.js installé | ✅ df8c9d8 |
| 2 | Système visuel : `src/styles/_tokens.scss` (DESIGN.md §2), polices auto-hébergées (@fontsource), 3 thèmes mémorisés, layout de base (nav verre, skip link, footer) | fichier tokens existe + build | | ✅ 2a6840d |
| 3 | Modèles partagés `src/app/shared/models.ts` (Lesson, Section, Question, Option→BarrierType, BarrierType, Adaptation, BarrierMapEntry) + validation des données (schéma) | test unitaire du schéma passe | | ✅ 5bf05b8 |
| 4 | 2 cours de démo écrits par nous dans `src/assets/demo/` : sections, questions (chaque mauvaise réponse liée à un obstacle), adaptations pour les 4 types, traductions AR/FR pour LANGUAGE | les fichiers passent la validation de l'étape 3 (test) | | ✅ c544d37 |
| 5 | `LessonFlowService` : machine d'états READ → CHECK → ADAPT → RECHECK → NEXT/MAP, alimentée par le Demo mode | tests unitaires de la machine d'états | | ✅ 5286bd4 |
| 6 | Écran Accueil + écran Entrée du cours (texte collé ou cours de démo) | build + routes `/` et `/start` existent | | ✅ 7ad8160 |
| 7 | Écran Lecture d'une section : progression, mots difficiles cliquables, « I didn't get this » + raisons | build + test du composant | | ✅ ed3ffcb |
| 8 | Écran Question (fieldset, radios) + retour succès/échec | build + test du composant | | ✅ c43298c |
| 9 | Classifieur par règles `classifyBarrier(signals)` → 1 des 4 types | tests unitaires (au moins 1 cas par type) | | ✅ 0d4e12c |
| 10 | Écrans d'Adaptation pour les 4 types + lecture audio (speechSynthesis, repli si pas de voix) | build + test : chaque type affiche son badge | | ✅ 22326bc |
| 11 | Re-question + « Barrier cleared » + autre stratégie en cas de nouvel échec | test de la machine d'états (cas échec → échec) | | ✅ 319d17c |
| 12 | Carte des obstacles en fin de cours (localStorage) + panneau Réglages de lecture (taille, interligne, thème) | build + test du service de stockage | | ✅ 6ef9f2e |
| 13 | Déploiement du front (Netlify ou Vercel) avec Demo mode | le lien public s'ouvre | Créer le compte et connecter le repo | 👤 config prête (`netlify.toml`, aa218e1) |
| 14 | Supabase Edge Function `analyze-lesson` : texte collé → sections + questions (JSON validé), rate limit + plafond journalier | test local de la fonction avec un faux LLM | Créer le projet Supabase, mettre la clé LLM dans les secrets | ✅ d3f01a2 (déployée, testée en vrai) |
| 15 | Edge Function `adapt-section` (adaptation d'un texte collé) + classification aidée par le LLM ; repli automatique sur le Demo mode en cas d'erreur | test local avec faux LLM + test du repli | Déployer la fonction | ✅ 3d5166b (déployée, testée en vrai) |
| 16 | Brancher le front sur les fonctions pour les textes collés (analyse + adaptations), erreurs claires + « Use a demo lesson » | parcours complet avec un vrai texte (pas seulement le faux LLM) | | ✅ 49c6730 (testée en vrai, EN + AR) |
| 17 | Règles et périmètre écrits par l'IA sur demande de la propriétaire : PROJECT.md (§3, §4 points 10-13, §5, §7, §8, §9), DESIGN.md (§5 écrans 2 et 3), AGENTS.md (§6) | `grep -c "langue d'aide" PROJECT.md` > 0 | | ✅ 6992101 |
| 18 | Bugs de langue : `lang`/`dir` = langue réelle du texte (écriture + `sourceLanguage` du LLM) ; Markdown nettoyé (un titre `#` = titre de section) ; texte et questions dans la langue du texte ; choix « My language » (langue d'aide, AR par défaut) ; LANGUAGE traduit vers la langue d'aide, traduction refusée si copie ou mauvaise écriture (1 nouvel essai puis message clair) | tests « anglais + aide AR » et « arabe + aide FR » + vrai essai dans l'app | Rien (l'IA déploie les fonctions) | ✅ bf925c1 (déployée, testée en vrai) |
| 19 | Edge Function `explain` : mot ou phrase + paragraphe de contexte + langue du texte + langue d'aide → traduction + sens dans ce contexte (JSON Zod, réponse courte), cache Postgres, mêmes limites | `npm run test:functions` (faux LLM) + appel réel | | ✅ ba3c429 (déployée, testée en vrai) |
| 20 | Mots cliquables (DESIGN.md §5 écran 3) : un arrêt Tab par paragraphe + flèches (RTL), bulle CDK Overlay non modale (traduction, sens, « Explain this sentence », mots cliquables + « Back »), sélection → « Explain this », glossaire des cours de démo ; mot consulté = signal DETECT (traduction → LANGUAGE, sens → VOCABULARY) | build + tests (clavier, bulle, classifieur) + vrai essai | | ✅ e939513 (testée en vrai, EN + AR) |
| 21 | Edge Function `extract-text` : PDF/JPG/PNG → texte (10 Mo max, rien n'est stocké) | test local avec faux LLM + appel réel | | ✅ dd0eb58 (déployée, testée en vrai) |
| 22 | Écran d'import (DESIGN.md §5 écran 2) : 60 000 caractères, bouton fichier, caméra sur mobile, glisser-déposer, texte extrait modifiable, « Text language » / « My language », clavier | build + test du composant + 360px, 3 thèmes, arabe RTL | | ✅ ba0d7ad (testée en vrai) |
| 23 | Textes longs : découpage en blocs au-delà de 8 000 caractères, limite 60 000 | test avec faux LLM sur un texte de 60 000 caractères | | ✅ bb7bf3b (déployée, testée en vrai) |
| 24 | Audit accessibilité (axe, clavier, 3 thèmes, arabe RTL, 360px, reduced-motion) + README (problème, pour qui, How it works, AI usage, outils, lancer en local) + gel : bugs seulement, script vidéo ≤ 3 min, checklist Devpost | rapport axe sans erreur grave + README avec ces sections | Tester avec un lecteur d'écran, enregistrer la vidéo, soumettre sur Devpost | ✅ 8a1e429 (axe : 0 violation, README) · 👤 lecteur d'écran, vidéo, Devpost |
| 25 | Refonte A : recherche UX (studybites.ai si accessible, Mobbin éducation, apps d'étude connues) → `docs/research-ux.md` : 8 à 12 principes, chacun avec « pourquoi ça aide l'élève » et « comment on l'adapte à notre boucle », sources citées, rien copié | `ls docs/research-ux.md` + 8 à 12 principes avec sources | | ✅ d3403bb |
| 26 | Refonte B : DESIGN.md mis à jour AVANT le code (tokens plus simples : moins de verre et de relief, relief seulement sur le bouton principal ; composants uniques : carte, bouton, puce, bulle, barre de progression « bites » ; écrans) + structure de navigation (barre basse mobile / haute bureau, 4 entrées : Learn, Words, Map, Settings ; barre d'action collée en bas) | build + tests + routes de la nav | | ✅ d37d7db |
| 27 | Refonte C : écrans existants refaits un par un avec le nouveau système (accueil + Learn/« Continue », entrée, lecture en « bites » avec temps estimé honnête, question, adaptation, carte) ; tests verts ; captures avant/après 360 px et bureau, 3 thèmes, dans `docs/design-review/` | build + tests + captures | | 🔄 vatimetou · 2026-12-15 19:40 |
| 28 | Refonte D : « Mes mots » (carnet localStorage : mot, traduction, sens ; révision en cartes « Yes / Not yet », répétition 1-3-7 jours, sans compte) | build + tests du carnet et de la révision | | ⬜ |
| 29 | Refonte E : reprise « Continue where you left off » + micro-réussites douces (coupées en reduced-motion, annoncées) + résumé de fin (« What you learned in 3 lines » + mots à revoir + « Review my words »). Coupés si le temps manque, dans l'ordre : série douce, audio partout, résumé de fin, répétition espacée | build + tests | | ⬜ |
| 30 | Refonte F : audit accessibilité (axe, clavier, 3 thèmes, arabe RTL, 360 px, reduced-motion) + captures finales + README et vidéo à jour | rapport axe sans violation + captures | Re-tester avec un lecteur d'écran, refaire la vidéo | ⬜ |

Ajout du 2026-12-15 (demande de la propriétaire, Vatimetou) : refonte « plus organisée, plus jolie, moins ennuyeuse » = étapes 25 à 30, **à l'intérieur de la boucle** (PROJECT.md §3). Les étapes 1 à 24 sont finies : la refonte n'entre en conflit avec aucune. Ordre de coupe si le temps manque : série douce, audio partout, résumé de fin, répétition espacée ; jamais la boucle, ni le Demo mode, ni l'accessibilité. Gel : jeudi 17 décembre à midi.

## Journal (une ligne par étape terminée, la plus récente en haut)

| Date heure | Prénom | Étape | Résumé | Commit |
|---|---|---|---|---|
| 2026-12-15 19:40 | vatimetou | 26 | DESIGN.md v2 écrit AVANT le code (une famille de composants, relief seulement sur le bouton principal, plus de verre ni d'orbes, bites, barre d'action) ; navigation à 4 entrées (barre basse mobile / haute bureau, `aria-current`), mode concentration dans la boucle, pages Settings (avec « My language » + À propos) et Words (vide) ; PROJECT.md §4 lignes 14-16 ; 36 captures « avant » dans `docs/design-review/before/` ; bundle 377 → 303 kB | d37d7db |
| 2026-12-15 19:32 | vatimetou | 25 | Recherche UX : `docs/research-ux.md`, 10 principes (bites, progrès honnête, rythme de l'élève, chemin « Continue », 4 destinations, une famille de composants, rappel actif, révision 1-3-7, bouton principal au pouce, petites victoires sans honte) avec source, « pourquoi ça aide » et adaptation à la boucle. studybites.ai injoignable (rien inventé) ; Mobbin = noms et étiquettes seulement | d3403bb |
| 2026-12-15 18:36 | ahmed | 24 | Audit axe-core 4.14 (WCAG 2.0/2.1/2.2 A+AA) sur tous les états de la boucle de démo (accueil, entrée, réglages, lecture, bulle, 4 adaptations, question, carte) en clair 1280 px, sombre 360 px, contraste élevé 360 px : 0 violation ; 0 animation avec reduced-motion ; README (problème, pour qui, How it works, accessibilité, AI usage, outils, lancer en local) ; `docs/submission.md` (script vidéo ≤ 3 min + checklist Devpost) | 8a1e429 |
| 2026-12-15 18:31 | ahmed | 23 | Textes longs (60 000 caractères) étudiés en parties de 8 000 caractères max (coupées aux titres de chapitre) ; seule la partie demandée est analysée (1 appel IA) ; « Part 2 of 5 » + « Continue with part N of M » sur la carte ; vrai essai : 24 334 caractères → 4 parties (6 s par partie), « Part 1 of 4 » dans l'app | bb7bf3b |
| 2026-12-15 18:26 | ahmed | 22 | Écran d'import : « Import a PDF or photo », « Take a photo » (écran tactile), glisser-déposer ; type et 10 Mo vérifiés avant l'envoi ; texte extrait dans la même zone modifiable (60 000 caractères, lang/dir réels, focus) + « Check the text before you continue… » ; erreurs sous les boutons et annoncées ; vrais essais : PDF anglais + aide AR, photo arabe + aide FR (360 px, sombre), mauvais fichier (contraste élevé) | ba0d7ad |
| 2026-12-15 18:21 | ahmed | 21 | Edge Function `extract-text` : PDF/JPG/PNG (10 Mo, type vérifié par les premiers octets) → texte recopié mot pour mot, titres `#`, 60 000 caractères max, langue ; rien n'est stocké (pas de cache) ; vrais appels : PDF 2 pages 6,6 s, photo arabe 3,8 s, fichier de 9,9 Mo ok, texte extrait → `analyze-lesson` ok | dd0eb58 |
| 2026-12-15 21:40 | ahmed | 20 | Chaque mot est cliquable (texte, adaptations, question, bulle) : un arrêt Tab par paragraphe + flèches (RTL), bulle CDK Overlay (traduction, « What it means here », « Explain this sentence », « Back »), sélection → « Explain this », glossaire de démo hors ligne ; mot consulté = signal DETECT (traduction/phrase → LANGUAGE, sens → VOCABULARY) | e939513 |
| 2026-12-15 19:35 | ahmed | 19 | Edge Function `explain` (mot ou passage + paragraphe → traduction + sens dans la langue d'aide, Zod + contrôle de langue, cache, mêmes limites) ; vrais appels EN→AR 5,7 s, AR→FR 2,8 s, cache 0,3 s | ba3c429 |
| 2026-12-15 19:10 | ahmed | 18 | Langue réelle du texte (écriture + `sourceLanguage`), Markdown nettoyé (titres `#` → titres), « Text language » + « My language » (AR par défaut), traductions vérifiées (copie / mauvaise écriture → nouvel essai) ; vrai essai : anglais Markdown + aide AR, arabe + aide FR | bf925c1 |
| 2026-12-15 17:45 | ahmed | 17 | PROJECT.md, DESIGN.md et AGENTS.md mis à jour par l'IA sur demande écrite de la propriétaire (PDF/photo, textes longs, langue d'aide, mots cliquables, nouvelle règle §8) ; nouvelle liste d'étapes 17-24 | 6992101 |
| 2026-12-15 17:20 | ahmed | 16 | Texte collé branché sur les fonctions : analyse (10 s), adaptation générée quand l'élève bloque (écran d'attente), erreurs en message simple + « Try again » / « Use a demo lesson » ; parcours réel vérifié (anglais et arabe RTL, 3 thèmes, 360 px, panne simulée) | 49c6730 |
| 2026-12-15 16:55 | ahmed | 15 | Edge Function `adapt-section` (4 types, schéma partagé, cache + limites communs dans `_shared/guarded.ts`), déployée et testée en vrai : les 4 types répondent (3,6 à 76 s) | 3d5166b |
| 2026-12-15 07:13 | ahmed | 14 | Edge Function `analyze-lesson` : paragraphes numérotés côté serveur (texte jamais réécrit), le LLM choisit les débuts de section et écrit les questions, validation Zod partagée + 1 nouvel essai, limite par visiteur / plafond journalier / cache en Postgres ; 25 tests avec faux LLM | d3f01a2 |
| 2026-12-15 01:07 | ahmed | 12 | Carte des obstacles (localStorage, revalidée par Zod, page /map) + panneau Réglages de lecture (CDK Dialog : taille, interligne, thème) ; routes lazy préchargées. **Boucle complète en Demo mode** | 6ef9f2e |
| 2026-12-15 01:02 | ahmed | 11 | Carte « Barrier cleared » (annoncée, icône douce) + carte honnête « Still hard, and that's okay » avec les stratégies essayées ; nouvel échec → autre stratégie | 319d17c |
| 2026-12-15 01:00 | ahmed | 10 | Écrans d'adaptation des 4 obstacles (badge + phrase honnête) + lecture audio speechSynthesis avec repli « No <langue> voice on this device » | 22326bc |
| 2026-12-15 00:54 | ahmed | 9 | Classifieur par règles (vote pondéré : raison 3, mauvaise réponse 2, mots marqués 1-2) branché par défaut dans la boucle ; 10 tests | 0d4e12c |
| 2026-12-15 00:52 | ahmed | 8 | Écran Question (fieldset, radios en cartes 56px, erreur inline) + bandeau succès ; même composant pour CHECK et RE-CHECK | c43298c |
| 2026-12-15 00:49 | ahmed | 7 | Écran de lecture : progression accessible, mots difficiles (boutons bascule, cible 44px), « I didn't get this » + 4 raisons ; icônes SVG inline | ed3ffcb |
| 2026-12-15 00:46 | ahmed | 6 | Écrans Accueil (hero forêt, pont SVG, 4 étapes) + Entrée (texte, langue, erreurs séparées, cours de démo) ; focus sur le h1 après navigation ; bundle 777→411 kB | 7ad8160 |
| 2026-12-15 00:39 | ahmed | 5 | Machine d'états pure `transition(state, event)` + `LessonFlowService` (signals) ; échec au re-check → nouvelle stratégie non essayée, sinon « still hard » ; 19 tests | 5286bd4 |
| 2026-12-15 00:37 | ahmed | 4 | 2 cours de démo (cycle de l'eau 4 sections, fractions 3 sections) : 4 adaptations par section, FR + AR, 1 check + 2 re-checks ; importés dans le bundle et validés | c544d37 |
| 2026-12-15 00:34 | ahmed | 3 | Modèles partagés (Zod) : Lesson/Section/Question/Option→BarrierType, 4 adaptations, BarrierMap ; `parseLesson` / `parseBarrierMap` sans exception ; 19 tests du schéma | 5bf05b8 |
| 2026-12-15 00:32 | ahmed | 2 | Tokens DESIGN.md §2 (3 thèmes), polices @fontsource, ThemeService mémorisé, nav verre + skip link + footer ; vérifié en captures headless (3 thèmes, 360px) | 2a6840d |
| 2026-12-15 00:27 | ahmed | 1 | Projet Angular 22 (standalone, zoneless, SCSS, routing, TS strict + strictTemplates), Vitest, ESLint (angular-eslint + règles a11y des templates), `.env` ignoré | df8c9d8 |
| 2026-12-15 00:25 | ahmed | 0 | Kit vérifié à la racine de `main` | a859293 |

## Décisions

- Frontend : Angular. Style : DESIGN.md. Données élève : localStorage.
- Ordre : produit complet en Demo mode d'abord (étapes 1 à 12), backend ensuite.
- Angular 22.3 (dernière version stable), zoneless (défaut du CLI), tests Vitest (défaut du CLI) : `npm test -- --watch=false`.
- Lint : `angular-eslint` (outil officiel conseillé par Angular), avec `templateAccessibility` activé pour attraper les erreurs a11y dès l'écriture.
- Thèmes : un seul attribut `data-theme` sur `<html>` qui change les variables CSS (pas de classe `.dark`) ; `ThemeService` est l'unique état (nav + réglages).
- Fond de page : `--surface` uni + 3 orbes (pas le dégradé sombre→crème de la maquette) ; le hero de l'étape 6 aura son propre fond `--deep-forest` (DESIGN.md §4).
- Skip link : focus programmatique sur `<main>` (un `href="#main"` simple casse avec `<base href="/">` et le router).
- Reflet du verre : `background-position` dans un pseudo-élément, donc pas besoin d'`overflow: hidden` (qui coupait l'anneau de focus).
- Validation : **Zod** (un schéma = type TS + validation) dans `src/app/shared/models.ts` ; réutilisable dans les Edge Functions pour valider le JSON du LLM.
- Modèle : section = `paragraphs[]` + `keyTerms[]` (seuls ces mots sont cliquables, pour ne pas créer des centaines d'arrêts clavier) + `check` + `recheck[]` (dans l'ordre, une nouvelle question par nouvelle stratégie) + `adaptations` rangées par type d'obstacle.
- Cours de démo : JSON dans `src/assets/demo/` **importés** dans le bundle (`resolveJsonModule`), pas chargés par HTTP : le Demo mode ne dépend d'aucun réseau. Registre : `src/app/demo/demo-lessons.ts` (un cours invalide est écarté, jamais affiché).
- Machine de la boucle : fonction pure `transition` dans `src/app/flow/lesson-flow.ts` (testable cas par cas), service fin `LessonFlowService`. La logique « autre stratégie après un nouvel échec » y est déjà (étape 11 = l'écran « Barrier cleared » + tests UI).
- Classifieur injecté par le token `BARRIER_CLASSIFIER` : l'étape 9 n'a qu'à fournir `classifyBarrier`, sans toucher la machine. La machine garantit qu'une stratégie n'est jamais répétée et qu'elle existe dans la section.
- Un « still hard » peut avoir 0 obstacle essayé (texte collé sans adaptation) : le schéma BarrierMap l'accepte.
- Zod importé avec `import * as z from 'zod'` (pas `import { z }`) : sinon toutes les traductions de Zod entrent dans le bundle (+264 kB).
- `LessonAnalyzer` (`src/app/core/lesson-analyzer.ts`) = point de branchement du texte collé. Il échoue tant que l'étape 16 n'est pas faite → carte « We couldn't prepare this lesson right now » + « Use a demo lesson » (DESIGN.md §4).
- Styles de composant dépendant du thème : utiliser `:host-context([data-theme='dark'])`, jamais `[data-theme='dark'] .x` (l'encapsulation Angular l'empêche de marcher).
- Après chaque navigation, le focus va sur le `h1` de la page (ou la cible du `#fragment`) pour que les lecteurs d'écran annoncent le changement.
- Mots difficiles : seuls les `keyTerms` sont cliquables, et seulement leur 1ʳᵉ apparition dans la section (`segmentParagraphs`), pour limiter les arrêts clavier. Cible 44px par un pseudo-élément (la hauteur de ligne ne change pas).
- Icônes : SVG inline générés depuis `@material-symbols/svg-400` (Apache-2.0) dans `src/app/shared/icon/icons.ts` ; le paquet n'est pas une dépendance. `<app-icon>` est toujours `aria-hidden` (texte visible à côté).
- Une raison « I didn't get this » lance directement l'adaptation (signal c), sans passer par la question.
- Mauvaise réponse : annoncée par LiveAnnouncer puis passage direct à ADAPT ; le message visuel « Not quite » est en tête de l'écran d'adaptation (étape 10).
- Classifieur : vote pondéré dans `src/app/flow/classify-barrier.ts` (tableau des points en commentaire, facile à expliquer au jury). Égalité → source la plus forte. Résultat = hypothèse vérifiée par la question suivante.
- Une vue par type d'obstacle (`src/app/pages/lesson/adaptations/`) : fichiers courts, budget CSS par composant respecté.
- Audio : `SpeechService` lit une liste de textes et publie la position lue (surlignage). LANGUAGE peut aussi lire la traduction (même service, utile pour vérifier les voix AR/FR).
- Carte des obstacles : une seule (la dernière) dans `localStorage` (`edubridge.barrier-map`), enregistrée à chaque fin de section par `LessonFlowService`, relue par `parseBarrierMap`.
- Réglages : CDK Dialog (focus trap, Échap, aria-modal, retour du focus) ; variables `--reading-size` / `--reading-leading` sur `<html>`.
- Routes Start / Lesson / Map en lazy + `PreloadAllModules` : bundle initial 354 kB (sous le budget de 500 kB, sans toucher au budget) et chunks déjà téléchargés avant le clic.
- Backend : `supabase/functions/` en TypeScript (Deno). Le schéma Zod du front est **copié** dans `_shared/models.ts` (un test vérifie la copie ; `npm run functions:sync`), car le déploiement Supabase n'embarque que le dossier des fonctions.
- LLM : une seule interface `LlmClient` (`_shared/llm.ts`). Fournisseur par défaut **Gemini gratuit** (`_shared/gemini.ts`, REST simple, API Interactions ; format vérifié avec un vrai appel le 2026-12-15 ; plusieurs modèles essayés dans l'ordre car le gratuit répond souvent 503). `claude.ts` (Claude, payant) reste en option : choisi automatiquement si `GEMINI_API_KEY` est absent et `ANTHROPIC_API_KEY` présent. Raison : l'équipe n'a pas de budget.
- SPLIT d'un texte collé : le serveur découpe en paragraphes numérotés et le LLM ne donne que le numéro de début de chaque section : le texte de l'élève n'est jamais réécrit, la sortie est courte (plus rapide, moins chère).
- Mauvaise sortie du LLM : 1 nouvel essai avec l'erreur de validation, puis erreur claire (le front propose les cours de démo). Pas de nouvel essai si le LLM est indisponible.
- Limites sans comptes : hash SHA-256 (sel secret + jour + IP), jamais l'IP ; 10 appels/heure/visiteur, 200 appels IA/jour pour toute l'app (réglables par secrets). Si la base ne répond pas, on n'appelle pas l'IA. Cache par texte identique (pas de quota consommé).
- `@anthropic-ai/sdk` en devDependency seulement pour vérifier les types et tester la fonction en local ; il n'entre jamais dans le bundle du front. Tests des fonctions : `npm run test:functions` (Vitest + tsc, sans Deno).
- ADAPT d'un texte collé : l'adaptation est générée **quand l'élève bloque** (1 appel par type essayé), pas les 4 à l'avance : 4 fois moins de quota et analyse plus rapide ; en échange, un écran d'attente au moment de l'adaptation.
- Classification des textes collés : on garde le classifieur par règles (pas d'appel LLM en plus) : il est déterministe, explicable au jury et sans attente ; l'hypothèse est vérifiée par la question suivante. La partie « classification aidée par le LLM » de l'étape 15 est donc volontairement coupée.
- LANGUAGE d'un texte collé : traduction dans les deux autres langues de l'app (EN/FR/AR), un paragraphe traduit par paragraphe original.
- Appels aux fonctions : un seul service `AiApi` (`src/app/core/ai-api.ts`) ; toute erreur devient un `AiError` avec un message pour l'élève (jamais d'erreur brute). Délai max 150 s côté front. URL des fonctions dans le token `AI_FUNCTIONS_URL` (l'URL publique n'est pas un secret).
- Texte trop court (< 120 caractères) : refusé dans le navigateur, message sous la zone de texte, sans appel à l'IA.
- Adaptation d'un texte collé : événement `ADAPTATION_LOADED` dans la machine ; `LessonFlowService` la demande en phase ADAPT, et un numéro de requête ignore les réponses arrivées trop tard. En cas d'échec : carte d'erreur, « Try again » relance la même demande.
- Langue d'un texte : `src/app/shared/language.ts` (copié dans les fonctions par `npm run functions:sync`, un test vérifie la copie). L'écriture décide (lettres arabes ⇒ ar) ; entre anglais et français, la langue donnée par l'IA (`sourceLanguage`) ou l'élève, sinon les mots fréquents. Le bouton de l'élève n'est qu'un indice.
- Règle des langues : le texte, les questions et les adaptations qui ré-expliquent (VOCABULARY, MISSING_PREREQUISITE, DENSITY) restent dans la langue du texte, pour que la re-question vérifie bien la compréhension du cours. La langue d'aide sert à LANGUAGE, aux bulles de mots et à « Explain this sentence ». Ajout appliqué à l'étape 20 : les mots de la question sont cliquables aussi, pour qu'un élève qui lit mal la langue du texte ne reste jamais bloqué (pas ceux des réponses : un mot cliquable dans l'étiquette d'un bouton radio cocherait la réponse et ajouterait des arrêts clavier).
- LANGUAGE d'un texte collé : une traduction dans chacune des 2 autres langues (le sélecteur propose donc toutes les langues d'aide ≠ langue du texte, sans nouvel appel) ; la langue d'aide est affichée d'abord. Une traduction identique à l'original, ou pas dans l'écriture attendue, est refusée (1 nouvel essai, puis message clair).
- Markdown du texte collé : enlevé côté serveur avant le découpage (titres, gras, italique, liens, listes, tableaux) ; un titre `#` de niveau 1 au début = titre du cours, les autres titres = titres de section.
- Mots cliquables : `<app-word-text>` (`src/app/shared/words/`). Les mots sont des `<span>` sans rôle (le lecteur d'écran lit toujours le paragraphe comme du texte), un seul `tabindex="0"` par texte (roving tabindex), flèches dans le sens de lecture, Entrée/Espace. Une consigne est affichée sous le titre et dite une fois par LiveAnnouncer. Le bouton « mot difficile » (bascule) est remplacé : consulter un mot EST le signal (b).
- Bulle : un seul `OverlayRef` (service `WordBubbleService`) ; son modèle est dans `<app-word-bubble-host>` (sur la page de cours, donc chargé à la demande) pour éviter un import circulaire. Pages empilées pour « Back ». Tab en sortant de la bulle ou Échap → focus rendu au mot. Le sens est derrière « What it means here » quand il y a une traduction, pour distinguer les signaux traduction (LANGUAGE) et sens (VOCABULARY).
- Mot d'un mot-clé (ex. « water vapour ») : la bulle explique le mot-clé entier. Glossaire de démo (25 mots, AR/FR/EN) dans `src/assets/demo/glossary.json`, validé par Zod au chargement, utilisé avant tout appel réseau.
- Import de fichier : envoyé en JSON base64 (`{ mimeType, data }`) à `extract-text`, qui le passe au LLM dans le même message (Gemini : `input: [texte, { type: image|document, data, mime_type }]`, limite Google 20 Mo par requête). Aucun cache pour cette fonction (`cacheKey: null`) : ni le fichier ni le texte ne sont gardés (PROJECT.md §7.2). Le texte extrait garde les titres en `#`/`##`, que `analyze-lesson` transforme déjà en titres de section.
- Écran d'import : erreurs de fichier (type, taille, aucun texte, service indisponible) sous les boutons d'import, annoncées, sans déplacer le focus ; le bouton reste focusable pendant la lecture (`aria-disabled`, pas `disabled`). Bouton caméra (`capture="environment"`) affiché seulement si `pointer: coarse` (écran tactile). Un glisser de texte garde le comportement normal de la zone ; seul un glisser de fichier est intercepté.
- Textes longs : découpés **côté serveur** en parties de 8 000 caractères max (`splitIntoParts` : un titre ouvre une nouvelle partie quand la partie en cours est à moitié pleine, un paragraphe géant est coupé entre deux phrases) ; seule la partie demandée est analysée (`part` dans la requête). Raison : 1 appel IA par partie, seulement quand l'élève y arrive, aussi fiable qu'un texte court (analyser 8 blocs en parallèle aurait coûté 8 appels et risqué les 429 du Gemini gratuit). Le texte reste en mémoire (`LessonParts`), jamais stocké.
- Refonte (étape 25) : studybites.ai n'a pas pu être ouvert (timeout) et Mobbin ne donne que des noms et des étiquettes : les principes viennent de sources écrites citées dans `docs/research-ux.md`. Les valeurs de révision 1-3-7 jours et la barre haute sur grand écran sont des choix de l'équipe, pas des résultats d'étude.
- Refonte v2 (étape 26) : une seule barre de navigation (`app-bar`) : fixe en bas sous 768 px (pouce), collante en haut au-dessus ; 4 entrées ; `/start` garde Learn actif. La boucle (`/lesson`) masque la barre (un seul but) ; sortie par « Close lesson » (la reprise arrive à l'étape 29). Réglages = page `/settings` (le dialogue CDK est supprimé : -74 kB de bundle). Le pied de page « Built by students… » est passé dans Settings > About. Les classes verre/orbes restent dans `_components.scss` tant que les écrans ne sont pas refaits (étape 27), puis seront supprimées.
- Git : chacun sur sa branche (son prénom) ; chaque étape terminée est fusionnée dans `main` et poussée tout de suite. Jamais de force.

## Problèmes connus

- Plafond de 200 appels IA par jour pour toute l'app : les bulles de mots (étape 20) en consomment un par mot nouveau (le cache rend les mots déjà vus gratuits). Si le plafond est atteint avant la démo, le relever avec le secret `LLM_DAILY_CAP` (dans la limite gratuite de Gemini, non confirmée).
- Gemini gratuit saturé : le 2026-12-15, une analyse (cours en arabe) a échoué après ~90 s, puis le même texte a réussi en 11 s. L'élève voit une carte d'erreur claire et peut renvoyer ou prendre un cours de démo.
- Gemini gratuit est parfois lent : une adaptation LANGUAGE a pris 76 s (modèle saturé, passage au suivant). Le contenu généré peut contenir des erreurs (un exemple faux a été vu puis le prompt corrigé) : c'est une aide, à présenter comme telle.
- Étape 14 : déployée et testée sur le projet Supabase `gtmxwdoscijeurysabpe` (2026-12-15) : vrai cours en 7 s (HTTP 200), 2e appel identique en 0,8 s (cache), erreurs 400/405/CORS ok. Pas encore testé en vrai : la limite par visiteur (10/h) et le plafond journalier (200). La clé Gemini est dans les secrets Supabase ; l'ancienne clé, apparue dans la conversation, doit être supprimée dans AI Studio (👤).
- Offre gratuite Gemini : Google peut utiliser et faire relire le texte envoyé (conditions « Unpaid Services »). Note affichée sous la zone de texte depuis l'étape 16 (« Free AI service: Google may read what you send… »). Les limites gratuites par minute/jour des modèles texte n'ont pas pu être confirmées dans la documentation.
- Étape 13 (👤) : `netlify.toml` est prêt ; il reste à créer le compte Netlify et à importer le repo (voir le rapport de la session du 15/12).
- Supabase : un envoi de plus de ~11 Mo (fichier de 11,5 Mo) ne reçoit **aucune réponse** (503 après 163 s), au lieu du 413 de la fonction ; 9,9 Mo passe (11 s). L'écran d'import (étape 22) doit donc refuser un fichier de plus de 10 Mo **avant** l'envoi.
- Glossaire de démo (`src/assets/demo/glossary.json`, 25 mots en AR/FR/EN) écrit par l'IA : à faire relire avec les traductions des cours (👤).
- Étape 24 (👤) : tester avec un vrai lecteur d'écran (VoiceOver), enregistrer la vidéo (script dans `docs/submission.md`), soumettre sur Devpost (checklist dans le même fichier). L'audit axe est automatique : il ne remplace pas ce test.
- Gel des fonctionnalités jeudi 17 décembre à midi : toutes les étapes du MVP sont faites ; après le gel, corrections de bugs seulement.
- Traductions FR/AR des cours de démo écrites par l'IA : à faire relire par un membre arabophone/francophone avant la vidéo (👤).

## Idées (non approuvées, ne pas coder)

- (Recherche UX, étape 25) Mots clés (`keyTerms`) en tête de chaque bite, avant le texte.
- (Recherche UX, étape 25) Bouton « retour à la bite en cours » pendant une longue leçon.
- (Recherche UX, étape 25) Récap d'une ligne par obstacle franchi, dans le résumé de fin.
