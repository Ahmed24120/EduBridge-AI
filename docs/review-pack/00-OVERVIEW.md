# EduBridge AI · Vue d'ensemble (dossier de revue)

> Dossier écrit le 17 décembre 2026 (vers 01:30 UTC) pour un relecteur qui n'a pas le dépôt. Tout ce qui est écrit ici a été vérifié ce jour-là, sauf mention « non vérifié ».

## Le produit en une phrase

*EduBridge AI finds the exact point where a student stops understanding a lesson, figures out why, and re-teaches that part in the way that removes the barrier.* (phrase de `PROJECT.md` §2, reprise telle quelle dans le README et le script vidéo)

La boucle : l'élève lit une partie courte (« bite »), répond à 3 à 7 questions, et chaque mauvaise réponse est liée à un type d'obstacle : **mots difficiles**, **langue**, **étape manquante** ou **trop d'informations à la fois**. L'app montre la partie autrement, pose une nouvelle question, puis garde une carte des obstacles. Le type d'obstacle est une hypothèse vérifiée par la question suivante, jamais un diagnostic.

## Public visé

- Élèves qui apprennent dans une langue qui n'est pas leur première langue (anglais, français, arabe en RTL ; « langue d'aide » au choix).
- Élèves gênés par le vocabulaire, une notion manquante ou un texte trop dense.
- Toute personne qui lit mieux avec un texte plus grand, plus d'interligne, un thème sombre ou un contraste élevé.
- Pas de compte, pas de profil de handicap à déclarer : l'app regarde où l'élève bloque.

Concours : Ryze Hacks 2026, piste Accessible Education, catégorie Undergraduate, équipe Kryptos, Submission ID `RYZE-MZBVGB`. Date limite : vendredi 18 décembre 2026, 07:45 (heure de Nouakchott).

## Stack

| Couche | Choix |
|---|---|
| Front | Angular 22.3 (composants autonomes, sans zone, signals), TypeScript 6 strict, SCSS + variables CSS, Angular CDK (LiveAnnouncer, Overlay, Dialog) |
| Validation | Zod 4 (un schéma = type + validation), copié côté serveur |
| Serveur | 7 Supabase Edge Functions en TypeScript (Deno) : `analyze-lesson`, `adapt-section`, `explain`, `extract-text`, `ask`, `tutor`, `narrate` |
| IA | Google Gemini (offre gratuite) derrière une interface unique `LlmClient`, sorties JSON validées par Zod |
| Voix | Gemini TTS dans `narrate` ; enregistrements MP3 préparés pour les leçons de démo ; voix de l'appareil (`speechSynthesis`) au choix |
| Données de l'élève | `localStorage` et IndexedDB, sur l'appareil uniquement. Pas de compte |
| Base | Supabase Postgres (RLS, sans Auth) : quotas et cache seulement |
| Hors ligne | Angular Service Worker (révision seulement) |
| Hébergement | Cloudflare Pages (front), publié par GitHub Actions ; Supabase (fonctions) |
| Tests | Vitest (front et fonctions), angular-eslint, Playwright + axe-core (navigateur) |

## URL publique

https://edubridge-ai.pages.dev : sert aujourd'hui le commit **`98b9233`** de `main`.

**Attention :** les captures de ce dossier viennent d'un build local de la branche `hadrami` (contenu du commit `adf8245`), **pas** du site public. Le site public n'a pas encore le verre (étapes 62 et 67), la leçon de démo en arabe (étape 65), le bouton principal remonté sur téléphone (étape 64), le README « Limits » (étape 66) ni le repli visible vers la voix de l'appareil (étape 63).

## État du dépôt

- Dépôt public : https://github.com/Ahmed24120/EduBridge-AI (réponse HTTP 200 sans connexion).
- `main` : `98b9233` (« chore(progress): start step 62 »), 17 décembre 00:01 UTC.
- Branche `hadrami` : **16 commits en avance** sur `main`, 0 en retard. **Rien n'est fusionné dans `main`** : la fusion attend l'accord écrit de hadrami et, pour le design, celui de la propriétaire.

| Commit | Contenu (branche `hadrami`, non fusionné) |
|---|---|
| f1f4617, fc7f7d2, 927ecc1, b46fda2 | Étape 62 : verre réduit (barre, héros de Learn, 3 cartes) |
| 0aeb62d, 1b6bbf7, f5fb7b8, 3bf6876 | Étape 63 (partielle) : constante de voix Gemini, meilleure voix de l'appareil, repli visible, déverrouillage audio compatible CSP, script de rendu audio, test sans ffmpeg |
| cddb1d0 | Étape 64 : bouton principal de Learn sur le premier écran du téléphone |
| 0b783c9 | Étape 65 : leçon de démo en arabe (RTL) |
| d66e189 | Étape 66 : README (lien, « Limits »), `submission.md` |
| 4bd2d3d, 95c79cf, adf8245, f064947 | Étape 67 : verre étendu à toutes les pages (v4.1) |
| 929b077 | PROGRESS.md |

## Tests (lancés le 17 décembre sur `hadrami`)

| Commande | Résultat |
|---|---|
| `npm run lint` | « All files pass linting. » |
| `npm test -- --watch=false` | 47 fichiers, **394 tests réussis** |
| `npm run test:functions` | 10 fichiers, **115 tests réussis** (faux LLM, aucun appel réel) |
| `npm run build` puis `npm run verify:build` | Build réussi, 327 kB au chargement initial (87 kB compressés) ; vérification des fichiers et des 21 enregistrements de démo réussie |
| `npm run test:browser` (Chrome, build de production servi par wrangler) | Test rapide du site (version, en-têtes, CSP, routes) ; **51 contrôles, 0 échec** (3 thèmes × 360/1280 avec axe) ; enregistrements EN/AR/FR : lecture, pause, rechargement, reprise, redémarrage |
| axe-core 4.14 (WCAG 2.0/2.1/2.2 A et AA), script d'audit | 11 écrans × 3 thèmes × 390/1440 = **66 passages, 0 violation** (thème et largeur lus dans la page) |
| `npm run test:offline` | Non relancé aujourd'hui (dernier passage vert le 16 décembre, sur macOS) |

Les tests automatiques ne remplacent pas : un vrai lecteur d'écran, Safari sur iPhone, l'écoute des voix, la relecture des traductions (voir `05-KNOWN-ISSUES.md`).

## Plan du dossier

| Fichier | Contenu |
|---|---|
| `01-PAGES.md` | Chaque écran : route, fichier, usage, actions, données, IA ou non, états, captures |
| `02-USER-FLOW.md` | Parcours du jury en 3 minutes, temps d'attente de l'IA mesurés |
| `03-DESIGN.md` | Design réel et écarts avec `DESIGN.md` |
| `04-RULES-CHECK.md` | Règles du concours et de Devpost : état et preuve |
| `05-KNOWN-ISSUES.md` | Ce qui est cassé, risqué ou non testé |
| `06-FILE-TREE.txt` | Arborescence commentée |
| `07-KEY-CODE/` | 10 fichiers clés copiés (aucun secret) |
| `screenshots/` | 192 captures JPEG, `<ecran>-<etat>-<theme>-<largeur>.jpg` |
