# Le design réel (branche `hadrami`, commit `adf8245`)

Sources : `DESIGN.md` du dépôt (règles), `src/styles/_tokens.scss`, `_components.scss`, `_base.scss` (code), maquette de l'équipe `docs/mockup/code.html` (Tailwind + CDN, outil de prototypage : **non** utilisée en production). Voir aussi `07-KEY-CODE/_tokens.scss`.

## Couleurs

| Rôle | Valeur | Remarque |
|---|---|---|
| Forêt (texte clair, fond sombre) | `#1B2420` | |
| Crème (fond clair, texte sombre) | `#F6F1E4` | |
| Ambre (bouton principal, progression) | `#F2B544` (dégradé `#F8C967 → #F2B544 → #E3A22C`, bord bas `#BD8714`) | Jamais en texte sur fond clair (≈ 1,7:1) |
| Menthe (confirmation, succès) | `#6FD3AD` (dégradé `#88DFBE → #52BA93`, bord bas `#006C50`) ; texte de succès `#006C50` | |
| Corail (décor) | `#E8735A` ; texte « obstacle » `#822715` | |
| Surface de lecture | clair `rgb(255 252 246 / 96%)` · sombre `rgb(35 45 40 / 96%)` · contraste élevé `#FFFFFF` | Toujours ≥ 92 % opaque |
| 4 obstacles | fonds `#FFDEAB`, `#BCFFE1`, `#FFDAD0`, `#E0DBCC` + icône + libellé | Jamais la couleur seule |

Thèmes : Light, Dark, High contrast (noir sur blanc, bordures 2 px, ni ombre, ni dégradé, ni transparence). Choix gardé sur l'appareil ; au premier passage, préférences du système (`prefers-color-scheme`, `prefers-contrast: more`).

## Polices (auto-hébergées, `@fontsource`, aucun lien Google Fonts)

- **Playfair Display 700** : titres de page seulement (repli `Georgia, serif`).
- **Atkinson Hyperlegible 400/700** : tout le texte à lire, les questions et les boutons.
- **Cairo 400/700** : arabe ; texte de leçon arabe ≥ **19 px / interligne 34 px** même au plus petit réglage (mesuré : 19 px / 34 px avec le réglage 18 px).
- Texte de lecture réglable : 18 à 26 px, interligne 1,5 à 2,1.

## Surfaces en verre (v4 et v4.1)

- Verre : fond crème `rgb(246 241 228 / 78%)` (sombre `rgb(27 36 32 / 68%)`), `backdrop-filter: blur(20px) saturate(165%)`, bord blanc à 72 %, reflet intérieur.
- **Où** : barre de navigation, haut de chaque page, en-tête de la leçon (ordinateur et tablette), héros de Learn. Les 3 cartes « 01 · 02 · 03 » de Learn ont la teinte **sans** flou.
- **Mesuré** : au plus **2** surfaces floues visibles à la fois (règle : 3 au maximum), 0 en contraste élevé.
- **Replis** : navigateur sans `backdrop-filter` ou `prefers-reduced-transparency: reduce` → fond opaque `--surface-container`, sans flou ; contraste élevé → blanc, bord noir 2 px.
- Contraste au pire sous le verre (calculé sans tenir compte du flou, qui l'améliore) : clair ≥ 5,32:1, sombre ≥ 5,23:1.

## Boutons

| Type | Usage | Style |
|---|---|---|
| Ambre en relief | La seule action principale de l'écran (« Start a lesson », « Submit », « Try again ») | Dégradé, bord bas 3 px, monte de 1 px au survol, s'enfonce de 2 px à l'appui (150 ms) |
| Menthe en relief | Confirmation : « Next question » après une bonne réponse, « Next bite », « Yes, I remember », « Back to Words » en fin de révision | Même relief ; le sens est toujours écrit (texte ou icône) |
| Neutre en relief | Actions secondaires | Dégradé crème (sombre : `#33403A → #232D28`), bord bas, **plus** un bord fin `--outline` (≥ 3:1) |
| Texte souligné | Actions rares (« Close lesson ») | |

Cibles ≥ 44 px (48 px pour les boutons), anneau de focus `--focus-ring` (avec halo blanc en contraste élevé). Les curseurs de Settings sont des molettes (piste en creux, pouce ambre 28 px bordé de forêt) ; les cases à cocher sont dessinées en interrupteur (restent des cases à cocher pour le lecteur d'écran).

## Animations (toutes coupées par `prefers-reduced-motion` : 0 animation mesurée)

Appui 150 ms · reflet au survol des cartes 450 ms · mots du titre de Learn 550 ms · tracé du pont 600 ms · barres d'onde 520 ms pendant l'écoute (avec le texte « Playing ») · 2 couches de fond qui dérivent en 22 et 26 s (seulement `transform`, pas de `filter: blur`). Fluidité : défilement de Learn à 60 images/s avec un processeur 4 fois plus lent en émulation (0 image au-delà de 50 ms) ; pas mesuré sur un vrai téléphone.

## Conforme à `DESIGN.md`

- Couleurs, polices, thèmes, rayons, espacements : ceux des tokens.
- Texte de leçon toujours sur une surface opaque ; jamais de flou sous du texte de leçon.
- Un seul bouton principal par écran (vérifié par les tests unitaires des pages).
- `lang` et `dir` sur chaque texte dans sa langue réelle ; icônes directionnelles retournées en RTL.
- Icônes en SVG intégrés (pas de police Material Symbols, pas de CDN).
- Pas de Tailwind, pas de CDN, pas de lien Google Fonts.
- Replis du verre et du mouvement : présents et mesurés.
- Pas de statistique ni de score affichés, temps toujours écrits « about » et calculés.

## Écarts (connus et assumés, ou à décider)

| Écart | Où | État |
|---|---|---|
| Retour du verre et du relief sur tous les boutons, petites animations | Étapes 62 et 67 | Écrit dans `DESIGN.md` (« Verre réduit v4 », « Verre étendu v4.1 ») **avant** le code, mais **contredit la refonte v2 de la propriétaire** (« plus de verre », « relief seulement sur le bouton principal », « rien d'autre » en mouvement). **Accord de la propriétaire nécessaire** avant la fusion |
| Bouton neutre avec un bord fin `--outline` | Tous les écrans | Ajout par rapport à la maquette, pour le contraste des contrôles (≥ 3:1) |
| En-tête de la leçon sans verre sur téléphone (< 640 px) | Lesson | Choisi pour qu'aucune réponse ne glisse sous la barre d'action (axe `target-size`) |
| Fond clair crème uni + formes douces, pas le dégradé forêt → crème de la maquette | Toutes les pages | Choix de la v2, gardé |
| « Mode concentration » de la v2 (pas de barre dans la leçon) | Lesson | Remplacé par la v3 (la barre reste visible) ; la révision des mots et des questions garde le mode concentration |
| « Words » dans la barre (v2) | Barre | Devenu « Review » (v2.2), qui contient les questions et les mots |
