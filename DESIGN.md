# DESIGN.md — Système visuel d'EduBridge AI

> Source : la maquette `code.html` de l'équipe, **refondue le 2026-12-15 (v2, décision de la propriétaire, étapes 25-30 de PROGRESS.md)** : même identité (crème, forêt, ambre, Playfair), mais plus simple, plus organisée et plus proche d'une app d'étude mobile. Principes tirés de `docs/research-ux.md` (P1 à P10). Captures de l'ancienne version : `docs/design-review/before/`.
> Ce fichier garde l'ambiance de la maquette, **corrige ses erreurs** (accessibilité, cohérence avec le produit, robustesse), et l'adapte à la boucle détecter → adapter de `PROJECT.md`.
> Toute IA qui touche au frontend DOIT suivre ce fichier. Ne pas inventer de nouvelles couleurs, polices, ombres ou animations.

---

## 1. Principes

1. **Le texte à lire est sacré.** Tout texte de cours ou de question est posé sur une surface opaque (`card`), jamais sur un fond décoratif.
2. **Une seule famille de composants** (P6). Carte, bouton, puce, bulle, barre de progression, barre de navigation : chacun existe **une seule fois**, avec des variantes, et sert dans tous les écrans. Pas de composant « unique » à un écran. Les en-têtes de page, les espacements et les rayons viennent des tokens.
3. **Un seul but par écran, un seul bouton principal**, placé en bas à portée du pouce (P9). Le reste est secondaire.
4. **Moins d'effets.** Plus de verre, plus d'orbes, plus de relief partout. Le **relief n'existe que sur le bouton principal** (ambre). Les cartes ont un bord fin et une ombre douce unique. Plus d'espace, des contrastes plus forts.
5. **Calme** : peu d'animations, courtes, toutes désactivées avec `prefers-reduced-motion`. Pas de message qui culpabilise.
6. **La couleur n'est jamais le seul signal** : chaque état (obstacle, réussite, erreur, onglet actif) a une icône ou une forme + un texte.
7. **Trois thèmes de premier rang** : Light, Dark, High contrast. Chaque composant est vérifié dans les trois, à 360 px, en LTR et en RTL.
8. **Honnêteté** : les temps affichés sont calculés (jamais inventés) et écrits « about » ; aucune statistique, aucun pourcentage de « maîtrise ».

## 2. Tokens (à mettre en variables CSS dans `src/styles/_tokens.scss`)

Stack figée (PROJECT.md §6) : **SCSS + variables CSS**. Ne pas utiliser le CDN Tailwind de la maquette (`cdn.tailwindcss.com` est un outil de prototypage, pas de production). Les classes Tailwind de la maquette sont traduites en variables CSS et en classes SCSS.

### Couleurs de marque
| Token | Valeur | Usage autorisé |
|---|---|---|
| `--deep-forest` | `#1B2420` | Texte principal (light), fond (dark), bouton sélectionné |
| `--warm-cream` | `#F6F1E4` | Fond (light), texte (dark) |
| `--amber` | `#F2B544` | Bouton principal (fond), accent. **Jamais en texte sur fond clair** (contraste ≈ 1,7:1) |
| `--amber-edge` | `#BD8714` | Bord inférieur du bouton en relief |
| `--mint` | `#6FD3AD` | Fond de succès, accent sur fond sombre. **Jamais en texte sur fond clair** |
| `--mint-deep` | `#006C50` | Texte/icône de succès sur fond clair |
| `--coral` | `#E8735A` | Décoration uniquement (contraste insuffisant pour du texte) |
| `--coral-deep` | `#822715` | Texte/icône « obstacle » sur fond clair |

### Rôles par thème
| Rôle | Light | Dark | High contrast |
|---|---|---|---|
| `--surface` | `#F6F1E4` | `#1B2420` | `#FFFFFF` |
| `--surface-reading` | `#FFFCF6` | `#232D28` | `#FFFFFF` |
| `--surface-container` | `#EBE6D8` | `#29322E` | `#FFFFFF` |
| `--on-surface` | `#1B2420` | `#F6F1E4` | `#000000` |
| `--on-surface-muted` | `#434845` | `#BFC9C3` | `#000000` |
| `--outline` | `#737875` | `#89938D` | `#000000` |
| `--outline-variant` | `#CBC6BA` | `#3F4944` | `#000000` |
| `--focus-ring` | `#1B2420` | `#F2B544` | `#000000` + halo `#FFFFFF` |
| `--success` / `--success-container` | `#006C50` / `#BCFFE1` | `#6FD3AD` / `#00513B` | `#000000` / `#FFFFFF` + bord 2px |
| `--error` / `--error-container` | `#BA1A1A` / `#FFDAD6` | `#FFB4AB` / `#93000A` | `#000000` / `#FFFFFF` + bord 2px |

### Couleurs des 4 obstacles (toujours avec icône + libellé)
| Type | Fond (light) | Texte/icône (light) | Icône Material Symbols | Libellé UI |
|---|---|---|---|---|
| VOCABULARY | `#FFDEAB` | `#5C3D00` | `menu_book` | "Hard words" |
| LANGUAGE | `#BCFFE1` | `#002116` | `language` | "Language" |
| MISSING_PREREQUISITE | `#FFDAD0` | `#822715` | `extension` | "Missing step" |
| DENSITY | `#E0DBCC` | `#1B2420` | `segment` | "Too dense" |

En dark : mêmes icônes, fond `--surface-container`, bord 2px de la couleur de marque correspondante, texte `--on-surface`.

### Typographie
| Token | Taille / interligne | Police |
|---|---|---|
| `display` | 64/70 desktop · 36/42 mobile | Playfair Display 700, **repli `Georgia, serif`** (la maquette mettait `sans-serif` par erreur) |
| `headline-lg` | 40/48 · 28/34 mobile | Playfair Display 700 |
| `headline-md` | 28/34 | Playfair Display 700 |
| `title-lg` / `title-md` | 22/30 · 18/26 | Atkinson Hyperlegible 700 |
| `body-lg` / `body-md` | 20/32 · 18/28 | Atkinson Hyperlegible 400 |
| `label-lg` / `label-sm` | 16/22 · 14/20 | Atkinson Hyperlegible 700 |
| `arabic-title` / `arabic-body` | 24/36 · 19/34 | Cairo 700 / 400 |

- Playfair Display seulement pour les titres. Tout texte de lecture, question ou bouton = Atkinson Hyperlegible (ou Cairo pour l'arabe).
- Polices auto-hébergées via `@fontsource/*` (npm), `font-display: swap`. Pas de lien Google Fonts (vie privée + démo hors réseau du jury).
- Taille et interligne du texte de lecture viennent des **réglages élève** : `--reading-size` (18 à 26px) et `--reading-leading` (1.5 à 2.1). Tout texte de cours utilise ces variables.

### Formes, espacements, mouvements
- Rayons : 8 / 14 (défaut) / 18 / 24 / 32 / pilule.
- Espacements : 4 / 8 / 16 / 24 / 32 ; sections 56 ; marge page 20.
- **Cible tactile minimale 44×44px** pour tout élément cliquable, y compris les « mots difficiles ».
- Durées : appui 150ms, reflet 450ms, entrée de surface 500ms, montée de mot 550ms. Courbe standard `cubic-bezier(0.2, 0, 0, 1)`.

### Ajouts de la refonte (v2)

Ces tokens s'ajoutent aux précédents. Ils sont les seuls nouveaux.

| Token | Valeur | Usage |
|---|---|---|
| `--shadow-card` | light : `0 1px 2px rgb(27 36 32 / 8%), 0 6px 16px rgb(27 36 32 / 8%)` · dark : `0 1px 0 rgb(0 0 0 / 40%)` · high contrast : `none` | **Seule** ombre des cartes. Le bouton principal garde son relief (§3). |
| `--card-border` | `1px solid var(--outline-variant)` (high contrast : `2px solid var(--outline)`) | Bord des cartes |
| `--nav-h` | `64px` | Hauteur de la barre de navigation basse (mobile) |
| `--bar-h` | `80px` | Hauteur de la barre d'action collée en bas |
| `--page-max` | `720px` (boucle, formulaires) · `960px` (Learn, Words, Map sur bureau) | Largeur de lecture |
| `--space-6` | `40px` | Écart entre grands blocs d'un écran (remplace `--space-section` 56px sur mobile) |

Règles :
- **Une seule couleur d'accent : l'ambre**, uniquement pour le bouton principal et les remplissages de progression. L'onglet actif et la sélection utilisent la forêt (`--on-surface` en fond, `--surface` en texte), pas l'ambre (contraste).
- **Bords des contrôles** (cases, radios, puces, champs) : `--outline` (≥ 3:1). Les bords de carte peuvent rester `--outline-variant` (décoratifs, le contenu reste lisible sans eux).
- **`--on-surface-muted`** ne descend pas sous 7:1 sur sa surface en Light et Dark (`#434845` sur `#FFFCF6` ≈ 9:1 : conservé).
- **Titres** : Playfair seulement pour le titre de page (`h1`) ; les titres de carte et de section sont en Atkinson 700 (`title-lg`). Moins de variations de taille.
- **Illustrations** : SVG simples faits par nous, 2 couleurs de marque + trait `--on-surface`, `aria-hidden`, décoratives. 3 au maximum : (1) pont « page dense → obstacle → carte claire » (Learn, déjà dessiné), (2) pile de cartes (Words vide), (3) arche qui franchit une bosse (Barrier cleared). Aucune mascotte, aucun personnage.
- **Mouvement** : appui 150 ms, entrée de carte 300 ms (translation de 8 px + fondu), remplissage de progression 300 ms ; rien d'autre. Tout est coupé avec `prefers-reduced-motion`.

## 3. Composants (famille unique)

| Composant | Description | Règles |
|---|---|---|
| **`app-bar`** (barre de navigation) | **Mobile (< 768 px)** : barre **basse** fixe, `--nav-h`, 4 entrées icône + libellé : **Learn · Review · Insights · Settings** (v2.1 : « Map » devient « Insights » ; v2.2 : « Words » devient « Review », qui contient « Questions to fix » et « Words »). **Bureau** : la même liste dans une barre **haute** (marque à gauche, entrées à droite). | Fond `--surface-container` opaque + bord haut (bas sur bureau) `--outline-variant`. `<nav aria-label="Primary">` + liens `aria-current="page"`. Entrée active = pastille pleine forêt + libellé en gras (forme + texte, pas la couleur seule). Cible ≥ 48 px de haut, libellé toujours visible. Ordre inversé automatiquement en RTL. **Masquée dans la boucle** (§5, écran 3). Pas de verre. |
| **`page-header`** | Un `h1` (Playfair, `headline-md` mobile / `headline-lg` bureau), une ligne d'aide optionnelle `--on-surface-muted`. Même position et mêmes espacements partout. | Un seul `h1` par page ; le focus y va après navigation. |
| **`card`** | Surface `--surface-reading`, rayon 24, `--card-border`, `--shadow-card`, padding 20 (mobile) / 32 (bureau). Variantes : `card--forest` (fond `--deep-forest`, texte crème, pour « Continue »), `card--success` (`--success-container` + icône), `card--barrier-*` (couleur de l'obstacle + icône + libellé). | Contient tout texte à lire. Pas de carte dans une carte (utiliser un séparateur). |
| **`button`** | **Primaire** : ambre en relief (dégradé + bord inférieur + enfoncement), texte `--deep-forest`, 48 px de haut, **un seul par écran**. **Secondaire** : fond transparent, bord 2 px `--outline`, sans ombre. **Texte** : lien souligné, pour les actions rares. | Anneau de focus `--focus-ring` (+ halo en high contrast). État désactivé par `aria-disabled`, jamais `disabled` pour un bouton qui doit rester focalisable. |
| **`action-bar`** | Barre collée en bas de l'écran (`position: sticky; bottom: 0`, `--bar-h`) qui contient **le** bouton primaire (plein largeur sur mobile) et au plus un bouton secondaire. | Fond `--surface` opaque + bord haut ; respecte `env(safe-area-inset-bottom)`. Dans les pages avec la barre de navigation basse, elle se place **au-dessus** d'elle. |
| **`chip`** | Pilule 48 px, bord 2 px `--outline`. Sert aux raisons « I didn't get this », aux choix de langue, aux filtres. Sélectionnée = fond forêt + coche + texte crème. | Groupe en `fieldset`/`radiogroup`, `aria-pressed` ou radios natifs. |
| **`bites-progress`** | Barre de progression en **segments** (un par bite, jusqu'à 12 ; au-delà une barre continue) + texte « Bite 2 of 6 · about 1 min ». Segment fait = plein forêt, courant = ambre, à faire = vide. | `role="progressbar"` avec `aria-valuenow/max/text`. Le texte porte l'information : la couleur seule ne suffit pas. Le temps = `max(1, round(mots / 150))` minutes, écrit « about » (§8 des principes). |
| **`bubble`** | Bulle de mot (CDK Overlay, non modale) : `--surface-reading`, bord `--outline`, rayon 14. | Voir écran 3. |
| **`badge`** | Obstacle : fond + icône + libellé (§2), rayon pilule. | Toujours icône + texte. |
| **`list-row`** | Ligne de liste (Map, Words, cours de démo) : titre, ligne secondaire, élément à droite (badge, chevron). Cible 56 px. | `<ul>`/`<li>` ; `lang`/`dir` de son texte. |
| **`empty-state`** | Illustration légère + une phrase + un bouton. | Jamais un écran vide sans action. |
| **`inline-error`** (v2.1) | Ligne d'erreur ou d'avertissement : icône `error` + texte, couleur `--error`. | Une seule classe globale (remplace `field__error`, `question__error`, `lesson-map__error`, `read-aloud__problem`). Liée au champ par `aria-describedby` quand il y en a un. |
| **`hint`** (v2.1) | Bouton secondaire « Show a hint » sous les réponses, puis encart `--surface-container` avec icône `help` + texte. | Indices **progressifs** : 1) l'indice écrit de la question s'il existe ; 2) « Remove one wrong answer » : une mauvaise réponse est barrée, désactivée et suivie du mot « (removed) » (pas la couleur seule). Chaque indice est annoncé par LiveAnnouncer. Un indice n'est ni une faute ni un signal d'obstacle. |
| **`why-not`** (v2.1) | Encart en tête de l'adaptation après une mauvaise réponse : « Why not this answer », la réponse choisie (sa langue), puis l'explication. | Seulement quand la donnée existe (champ optionnel `why`) ; sinon rien. Jamais un jugement de l'élève. |

Supprimés : `glass-nav`, `glass-surface`, `skeuo-mint`, `skeuo-surface` (remplacé par le bouton secondaire), les orbes ambiants, le relief des cartes, le pont SVG en grand sur fond forêt (gardé en petit sur Learn). Le slider en relief des réglages devient un slider simple (piste 8 px, pouce ambre 28 px, `::-moz-range-thumb`, `aria-valuetext`). Les barres d'onde de la lecture audio et la montée des mots du titre sont gardées uniquement si elles respectent `prefers-reduced-motion`.

## 4. Erreurs de la maquette à ne PAS reproduire

**Cohérence avec le produit (PROJECT.md)**
- La maquette vend un **convertisseur** (« Simplify », « Reading level », « Take it offline », « Download for offline (14 KB) », « Offline-first »). Tout cela est hors périmètre. Remplacer par la boucle : *Read → Check → Adapt → Re-check → Barrier map*.
- Supprimer : bouton/niveau « Simple / Very simple » (c'est la détection qui choisit), téléchargement offline, mention « Offline-first ».
- Ne pas afficher « WCAG 2.2 AA » dans le footer avant d'avoir passé l'audit (sinon c'est une affirmation non vérifiée).
- Le sélecteur « Preview workspace state » (Empty/Loading/Result/Error) est un outil de maquette : **ne jamais le livrer**.

**Accessibilité**
- Ajouter un lien « Skip to content » en premier élément focusable (v2 ; c'était « Skip to lesson »).
- Contenu arabe : mettre `lang="ar"` **et** `dir="rtl"` sur le conteneur (la maquette ne met que `dir`, donc le lecteur d'écran lit l'arabe avec une voix anglaise). Idem `lang="fr"`. Les boutons « Français » et « العربية » ont leur propre `lang`.
- Icônes directionnelles (flèches) : retournées en RTL (`[dir=rtl] .icon-directional { transform: scaleX(-1) }`).
- Remplacer `display=block` des Material Symbols par des SVG inline ou un sous-ensemble auto-hébergé : avec `block`, les icônes restent invisibles (et laissent leur nom en texte) si la police ne charge pas.
- Région `aria-live` **permanente** (via Angular CDK `LiveAnnouncer`), pas un `aria-live` sur un article caché puis affiché (non annoncé de façon fiable).
- Erreurs : séparer « champ vide » (message inline sous la zone de texte, lié par `aria-describedby`, focus sur le champ) et « réseau / IA indisponible » (carte d'erreur + bouton « Use a demo lesson »).
- Le compteur de caractères n'est pas annoncé à chaque frappe ; annoncer seulement à 90 % et à 100 %.
- (v2) Le thème se règle **uniquement dans la page Settings** (un seul groupe, donc un seul état) : plus de sélecteur de thème dans la barre, donc plus de risque de débordement à 360 px.
- Thème : mémorisé dans `localStorage`, valeur initiale = `prefers-color-scheme` (et `prefers-contrast: more` → high contrast).
- `body` : `min-height: 100dvh` (le `min-h-[1024px]` vient de l'outil de maquette).
- (v2) Plus de dégradé de fond ni d'orbes : fond `--surface` uni. Le seul bloc sombre en thème clair est la carte `card--forest` (« Continue ») : texte crème sur `--deep-forest` (≥ 4,5:1, à vérifier dans les 3 thèmes).

**Robustesse / sécurité**
- Pas de `innerHTML` avec des chaînes (la maquette injecte les points clés et le glossaire avec `innerHTML`) : la sortie du LLM doit passer par le binding Angular, qui échappe le HTML.
- Pas de `onclick=""` ni de réécriture complète de `className` : états via bindings Angular (`[attr.aria-pressed]`, `[class.is-active]`).
- Synthèse vocale : vérifier `speechSynthesis.getVoices()` pour la langue ; si aucune voix arabe/française, afficher « No Arabic voice on this device » au lieu d'échouer en silence. Lire la section entière (pas seulement le 1er paragraphe), surligner le paragraphe en cours, bouton Stop toujours accessible, arrêt automatique en changeant de section.

## 5. Structure de l'app et écrans

### Navigation (architecture)

```
Learn   /          UNE prochaine action · Start a lesson · demo lessons · How it works
        /start     Nouvelle leçon (collage, import, langues)     [sous-écran de Learn]
        /lesson    La boucle (bites)                             [mode concentration, sans barre de navigation]
Words   /words     Mes mots : carnet
        /words/review  Révision en cartes                          [mode concentration, sans barre de navigation]
Insights /insights Ce qui a été difficile, compris après une autre explication, questions à revoir  (/map → /insights)
Settings /settings Taille du texte, interligne, thème, langue d'aide, à propos
```

- **4 entrées maximum** dans la barre. `/start` garde « Learn » actif ; `/lesson` n'a pas de barre de navigation (une seule chose à faire : la boucle) mais une **barre de boucle** en haut (bouton « Close lesson » ← vers Learn, `bites-progress`). Le progrès est enregistré à chaque bite pour « Continue » (étape 29).
- Les écrans sont des pages, pas des fenêtres : les réglages deviennent la page `/settings` (plus de dialogue). Les seules fenêtres restantes sont la bulle de mot (non modale) et les confirmations.
- Le pied de page « Built by students… » disparaît des écrans : il passe en bas de Settings (« About »).
- Lien d'évitement « Skip to content » (premier élément focalisable) → `<main>`.

### Écrans

1. **Learn** (`/`) : `page-header` « Learn ». **v2.1 : une seule prochaine action, choisie dans cet ordre** : (a) leçon en cours → carte « Continue where you left off » ; (b) sinon, des mots à revoir → carte « N words are ready to review » avec le bouton primaire « Review my words » ; (c) sinon, « Start a lesson » est le primaire. Les autres actions restent visibles mais secondaires. Carte de reprise : titre, « Bite 3 of 6 », « Last finished: <titre de la bite> » (sa langue), « About N min left » (somme des temps calculés des bites restantes, jamais inventé). S'il y a une leçon en cours (enregistrée sur l'appareil, au début de la bite où l'élève s'est arrêté) : carte `card--forest` « Continue where you left off » (titre du cours dans sa langue, « Bite 3 of 6 », bouton **primaire** « Continue »), et alors « Start a lesson » devient un bouton secondaire. Aucun texte sur le temps écoulé ou les jours manqués. Sinon : une phrase « Find where the lesson stops making sense. » + illustration (pont) + bouton primaire « Start a lesson ». Puis « Try a demo lesson » (`list-row` des cours) et « How it works » en une carte repliable : *Read · Check · Adapt · Track*. Un seul bouton primaire.
2. **Nouvelle leçon** (`/start`, `card`) :
   - Zone de texte jusqu'à **60 000 caractères**.
   - Bouton secondaire « Import a PDF or photo » : choix de fichier, caméra sur mobile, glisser-déposer sur la zone. Le texte extrait s'affiche **dans la même zone** et reste modifiable, avec la phrase « Check the text before you continue: blurry photos or handwriting can be misread. »
   - Deux choix séparés (groupes de `chip`) : « Text language » (détectée automatiquement d'après l'écriture, modifiable) et « My language » (langue d'aide : traductions, explications, bulles de mots ; **AR par défaut**). Chaque option porte son propre `lang`/`dir`.
   - Note sous la zone : « Free AI service: Google may read what you send. Do not send faces, names or personal information. »
   - `action-bar` : « Start this lesson ».
3. **Bite (lecture)** (`/lesson`, mode concentration) :
   - Barre de boucle : « Close lesson » + `bites-progress` « Bite 2 of 6 · about 1 min ».
   - Une `card` : titre de la bite ; v2.1 : « Words to watch » (les `keyTerms` de la bite, dans la langue du texte, simple liste, au plus 6) ; texte (mots cliquables), puis un bouton secondaire « Listen » (lecture audio de **toute** la bite, partout, pas seulement DENSITY). Pendant la lecture : bouton « Stop reading » toujours là, texte « Reading aloud », paragraphe lu marqué par une barre + un fond (pas la couleur seule). Sans voix pour la langue : « No English voice on this device. » ; si la lecture échoue : « Reading aloud did not work on this device. You can still read the text. » La vitesse (Slower / Normal / Faster) se règle dans Settings.
   - `lang`/`dir` de chaque texte = langue **réelle** du texte, jamais celle d'un bouton.
   - **Bulle de mot** : chaque mot du texte, des adaptations et des explications peut être choisi. Clavier : **un seul arrêt Tab par paragraphe**, puis flèches gauche/droite de mot en mot (sens inversé en RTL, roving tabindex), Entrée ou clic pour ouvrir. Pas un `<button>` par mot dans l'ordre de Tab. Le mot actif a l'anneau `--focus-ring`. Les mots ordinaires sont dans une phrase : exception « inline » de WCAG 2.5.8 (pas de cible 44px).
   - La bulle (CDK Overlay, **non modale**, surface `--surface-reading`, bord `--outline`, rayon 14) montre : le mot, sa traduction dans la langue d'aide (avec `lang`/`dir`), son sens simple dans ce contexte (derrière le bouton « What it means here » quand il y a une traduction : demander le sens est un signal distinct, VOCABULARY), et le bouton « Explain this sentence ». Les mots de la bulle sont cliquables aussi : une seule bulle ouverte à la fois, avec « Back ». Échap ou « Close » la ferme et le focus revient au mot. Le contenu est annoncé par LiveAnnouncer. Chaque mot (pas une phrase) dont l'explication est reçue est enregistré dans « Words ».
   - Sélection de plusieurs mots (souris ou doigt) → bouton « Explain this » près de la sélection.
   - Sans réseau, pour un mot hors glossaire des cours de démo : « Explanations need the AI service right now. »
   - `action-bar` : **seulement** le primaire « Check my understanding » (deux boutons empilés mangeraient 128 px sur un écran de 640 px). « I didn't get this » est un bouton **secondaire dans la carte**, sous le texte ; il ouvre des `chip` de raison : *Hard words · Language · I'm missing something · Too much at once*.
4. **Question** (`card`) : `fieldset` + `legend` ; options en `radio` grandes (cartes 56 px min) ; v2.1 : bouton secondaire « Show a hint » (indices progressifs, composant `hint`) ; `action-bar` « Submit ». Bonne réponse → `card--success` + icône `check_circle` + « Next bite » (primaire).
5. **Adaptation** : v2.1 : après une mauvaise réponse dont l'explication existe, encart `why-not` en premier. Puis `card` avec **badge d'obstacle** (§2) et une phrase honnête : « It looks like the hard part might be the vocabulary. Let's try it another way. » Puis le contenu adapté :
   - VOCABULARY : texte reformulé, mots difficiles surlignés avec définition en ligne (`<dfn>` + texte, pas d'infobulle au survol seul).
   - LANGUAGE : deux colonnes (texte original | traduction) ; empilées sur mobile ; chaque colonne avec son `lang`/`dir`.
   - MISSING_PREREQUISITE : encart « First, a quick step back » + exemple concret, puis la section.
   - DENSITY : étapes numérotées (une à la fois, bouton « Next step »), lecture audio par étape.
   - `action-bar` : « Try again » → nouvelle question.
6. **Barrier cleared** (micro-réussite) : `card--success`, petite arche SVG (se trace en 600 ms ; fixe avec `prefers-reduced-motion`), titre « Barrier cleared », message sobre « You got past it. The “Hard words” view helped with this part. », annoncé par LiveAnnouncer. Aucun point, badge ni son.
7. **Insights** (`/insights` ; `/map` y mène) : `page-header` « Insights » + « What was hard, and what you got past. It stays on this device. » Trois sections, chacune une liste de `list-row` (titre de la bite dans sa langue, cours, badge d'obstacle) : « Hard for you » (bites encore difficiles), « Understood after another explanation » (bites franchies, avec la façon qui a aidé), « Questions to revisit » (la question de chaque bite encore difficile, dans sa langue). En dessous, la carte des obstacles de la dernière leçon. Historique : les 10 dernières leçons, sur l'appareil. **Aucun score, aucun pourcentage, aucun diagnostic.** État vide : `empty-state`. **Fin de leçon** (même composant de carte) : au-dessus de la liste, « This lesson in 3 lines » : (1) les bites comprises (titres, chacun dans sa langue), (2) les bites encore difficiles (ou « No barrier this time »), (3) le nombre de mots gardés dans Words, avec un bouton secondaire « Review my words ». On écrit ce qui s'est passé, jamais « ce que vous avez appris ». Un séparateur, pas une carte dans la carte.
8. **Words** (`/words`) : phrase « N words. M are ready to review. » (ou « Nothing is due, you can still practise. »), puis une `list-row` par mot : le mot (sa langue, son `dir`), sa traduction et son sens dans la langue d'aide (leur propre `lang`/`dir`), un statut (« Ready to review » ou « Next review in 3 days »), le titre du cours (son propre `lang`/`dir`) et un bouton « Remove » (icône ✕, nom accessible « Remove <mot> »). `action-bar` : primaire « Review my words ». État vide : `empty-state` avec une petite illustration (pile de cartes), une phrase et « Back to Learn ». Tout reste en `localStorage` (300 mots au maximum, les plus récents).
8b. **Review** (`/words/review`, mode concentration comme la boucle) : « Close review » + « Card 2 of 5 ». Une `card` : « Do you remember? » (« Practice: do you remember? » s'il n'y a rien à revoir), le mot en `h1`, puis la consigne « Try to remember what it means, then show the answer. » `action-bar` : primaire « Show answer ». Après la réponse : la traduction et le sens (focus sur la réponse, annoncés par LiveAnnouncer), et deux boutons : secondaire « Not yet » et primaire « Yes, I remember ». « Not yet » fait revenir le mot **une fois** à la fin de la révision. Fin : `card--success` « Review done », « You remembered 3 of 5 words. 2 will come back tomorrow. » et « Back to Words ». Calendrier : « Yes » → revoir après 1 jour, puis 3, puis 7 ; « Not yet » → demain. Jamais de score, de série perdue ni de message de honte.
9. **Settings** (`/settings`) : taille du texte, interligne, thème, langue d'aide, lecture audio (vitesse), « About ». Appliqués immédiatement à toutes les `card` de lecture.

### Historique v2.2 avant l’extension du moteur pédagogique

- **Quiz** (écran 4) : les réponses sont affichées dans un **ordre mélangé stable** (le même pour une question donnée, la bonne réponse n'est pas toujours la première). « Question 2 of 5 » au-dessus de la question (texte + barre fine, `role="progressbar"`). Après « Submit » : la réponse est verrouillée, bandeau `card--success` « Right » ou encart `why-not` (« Not this one » + explication + la bonne réponse marquée « Right answer »), puis primaire « Next question ». À la fin : « You got 4 of 5 right » (pas de note, pas de pourcentage), puis bite suivante ou adaptation.
- **Ask about this part** (écran 3, et carte de révision) : sous le texte, `fieldset` avec `label` « Ask about this part », `textarea` 2 lignes (500 caractères), note « Do not write personal information. », bouton **secondaire** « Ask ». Réponse : carte `--surface-container` avec la question de l'élève (sa langue), puis l'étiquette « From your lesson » (icône `menu-book`) ou « Not in your lesson: a general explanation » (icône `help`), la réponse, « For example » (liste), la phrase du texte dans un `blockquote` (langue du texte), et « You could also ask: … » (bouton texte). Annoncé par LiveAnnouncer. Lien « Open the lesson helper » → panneau (CDK Dialog, modal, à droite sur bureau, plein écran sur mobile) avec toute la conversation de la leçon, groupée par bite.
- **Review** (`/review`, onglet) : « Questions to fix » (N, « Practise » primaire) et « Words » (N, « Review my words »). Carte de pratique : question, réponses **mélangées**, retour immédiat, « Fixed! » sobre (coupé en reduced-motion) ou explication ; « Ask about this question » ; fin « You fixed 3 of 5 ».
- **Lecture audio** — Utiliser le lecteur commun et les réglages décrits plus bas. La voix de l’appareil reste une action séparée.
- **Settings** : « Your data » : « Everything is saved in this browser only. » + bouton secondaire « Delete my data on this device » (confirmation).

### Moteur pédagogique · 16 décembre

La carte de question conserve les choix radio et les indices. Un récapitulatif dépliable permet de relire chaque réponse validée. Review ouvre My Revision Lab, avec les questions à reprendre, celles corrigées et les mots. Une carte détaille le raisonnement et les tentatives. La conversation liée au cours est accessible depuis la leçon ou le labo. Les citations, exemples et précisions hors cours portent des libellés distincts.

Le lecteur de section affiche la langue, la vitesse, le temps réellement mesuré et les commandes de reprise. Aucun minutage fictif. Les actions se replient sur plusieurs lignes à 360 px. Utiliser les cartes, boutons et couleurs de thème existants, le focus visible, des cibles de 44 px, la direction du texte par bloc et le mode mouvement réduit.

## Shell adaptatif et lecteur compact (v3 · 16 décembre)

Décision de la propriétaire (`docs/PLAN-V3.md` §4.1 et §4.3). Mêmes couleurs, polices, ombres et rayons qu'en v2 ; aucun nouveau token de couleur.

**Points de rupture** : téléphone < 640 px · tablette 640 à 1023 px · ordinateur 1024 à 1439 px · grand écran ≥ 1440 px. Largeur maximale du shell : `--shell-max: 1600px`, centré. Le texte de lecture reste ≤ 72ch. Propriétés logiques CSS partout (`margin-inline`, `inset-inline-end`…), `dvh`, `min-width: 0` sur les enfants de grille, aucun débordement horizontal.

**Barre** : ≥ 640 px, barre du haut sur toute la largeur (marque + Learn, Review, Insights, Settings). < 640 px, barre du haut réduite (marque) + barre d'onglets fixe en bas, 56 px, libellés visibles, `env(safe-area-inset-bottom)`. La barre reste visible dans la leçon (fin du « mode concentration ») : l'élève peut toujours en sortir.

**Leçon** ≥ 1024 px : grille de 3 zones : *Plan* (240 à 280 px : bites avec état fait ✓ / en cours / à faire, « Part x of y ») · *Lecture* (titre, « View » Original / Simple explanation / Key ideas, lecteur compact, texte, QCM) · *Ask* (340 à 420 px, collé en haut, `aside` étiqueté). « Hide assistant » replie Ask (mémorisé) ; le centre s'élargit jusqu'à 960 px. Tablette : lecture + Ask en tiroir depuis le côté de fin de ligne, bouton « Ask » visible ; le plan devient « Bite 2 of 5 ▾ ». Téléphone : une colonne, bouton « Ask » au-dessus de la barre d'onglets, Ask en feuille plein écran (CDK Dialog, piège de focus, « Close », Échap). En RTL, le plan passe à droite et Ask à gauche (ordre logique, rien à inverser à la main).

**Learn / Start** ≥ 1024 px : deux colonnes (gauche : envoi ; droite : reprise, mes cours, démos). **Insights / Settings** ≥ 1024 px : grille de cartes en 2 colonnes ; Settings groupé (Reading, Voice, Language, Your data).

**Lecteur compact** (remplace la grande carte audio) : une ligne `[Listen/Pause/Resume 48 px] [barre de progression en lecture seule] [0:10 / 0:22] [vitesse] [Start over] [⋯]`. Un seul bouton Play/Pause dont le libellé change. Barre de progression = `role="progressbar"` (pas de curseur). Menu « ⋯ » (popover non modal, Échap le ferme, focus rendu au bouton) : voix (4 voix douces), « Use device voice », une seule note « Audio is made by Google's Gemini. Do not use it for personal information. ». États écrits : « Preparing audio… » (`aria-busy`), « Ready · press Play » (jamais un message rouge quand le navigateur refuse la lecture automatique), « Playing », « Paused ». Une vraie erreur seulement : `inline-error` + « Try again ». Sur les réponses du chat et les cartes de Review : un petit bouton secondaire « Listen » (icône haut-parleur + texte), pas de carte. Pas de saut ±10 s, pas de volume (celui de l'appareil suffit), pas de nom de voix affiché.

**Bandeau de connexion** (mode hors ligne, `docs/PLAN-OFFLINE.md`) : sous la barre, une ligne discrète `role="status"` (fond `--surface-container`, bord `--outline-variant`, icône + texte, pas de verre ni de relief, lisible dans les 3 thèmes) : « You're offline. You can review what's saved on this device. » avec le lien « Go to Review » ; au retour, « You're back online. » disparaît seul après 4 s. Les boutons qui demandent internet restent visibles, en `aria-disabled` avec une phrase d'explication juste à côté (jamais cachés, jamais la couleur seule). Annonces par LiveAnnouncer, une fois par changement.

## 6. Vérification avant chaque commit frontend

- [ ] Les 3 thèmes testés ; contraste ≥ 4,5:1 (texte) et ≥ 3:1 (icônes, bords de contrôles, focus).
- [ ] Parcours complet au clavier, focus visible, aucun piège ; la barre de navigation est un `<nav>` avec `aria-current`.
- [ ] `prefers-reduced-motion` : aucune animation.
- [ ] Section en arabe : `lang`, `dir`, police Cairo, icônes directionnelles retournées, barre de navigation dans le bon sens.
- [ ] 360 px de large : rien ne déborde ; la barre d'action et la barre de navigation ne cachent aucun contenu (contenu avec `padding-bottom` suffisant).
- [ ] Un seul bouton primaire par écran ; un seul `h1`.
- [ ] Aucune couleur, police ou ombre hors de ce fichier.
- [ ] Captures avant/après (360 px et bureau, 3 thèmes) dans `docs/design-review/`.

## Lecteur commun et réglages de voix

Le lecteur regroupe le titre, la durée et les commandes à proximité du texte. Une section présente Original, Simple explanation et Key ideas quand ces contenus sont disponibles. Le mode actif est souligné et annoncé par aria-pressed. L’appel au tuteur pour simplifier reste explicite. Les explications préparées ou générées sont identifiées séparément. Dans le labo et le chat, un bouton ouvre le lecteur de la correction ou de la réponse choisie, avec une seule piste active pour toute l’application.

Le temps vient de l’élément audio. Pause conserve sa position, Resume la retrouve, Restart repart au début. L’encadré de la phrase en cours utilise le fond de lecture, une barre ambre du côté du début de ligne, lang et dir=auto. Sans repère fiable, le texte reste consultable et l’interface précise la limite. Aucun effet de mouvement n’est requis.

La vitesse de lecture et le volume sont directement accessibles. Le volet Voice settings contient le fournisseur, l’état, le choix de langue et de voix, le débit de synthèse, le gain, la hauteur si disponible et le surlignage. Settings propose un aperçu sur une phrase publique et l’effacement du cache. Les commandes réutilisent les boutons, espacements, fonds et anneaux de focus du produit. Le choix en ligne indique la destination du passage. Un changement de fournisseur est annoncé avant lecture.

## Verre réduit (v4 · 17 décembre)

Demande de hadrami après l'audit du 17 décembre (voie « verre réduit », PROJECT.md §8). Ce bloc **remplace** pour ces seuls éléments les règles v2 « plus de verre, plus d'orbes » (§1 principe 4, §3 « Supprimés », §4 « plus de dégradé de fond ») ; tout le reste de ce fichier reste valable. Styles repris de `docs/mockup/code.html` (`.glass-nav`, `.glass-surface`, `.ambient-canvas`, replis), sans Tailwind.

- **Où il y a du verre** : la barre de navigation (haut et onglets du bas), le panneau du héros de Learn et les 3 cartes « How it works ». **Nulle part ailleurs.** Texte de leçon, questions, champs, bulles, cartes de lecture : surfaces opaques comme avant.
- **Verre** : fond crème `rgb(246 241 228 / 78%)` (dark : `rgb(27 36 32 / 72%)`), `backdrop-filter: blur(20px) saturate(165%)`, bord `1px` blanc à 72 % (dark : crème à 18 %), reflet `inset 0 1px 0` blanc. Ombre de la maquette `0 18px 42px rgb(27 36 32 / 16%)` seulement sur le panneau du héros.
- **Replis obligatoires** : sans `backdrop-filter` (`@supports not`), avec `prefers-reduced-transparency: reduce`, et en High contrast → fond opaque (`--surface-container`), pas de flou ; High contrast : bord 2 px noir, pas de dégradé, pas de formes.
- **Fond** : `--surface` + 3 formes floues **fixes** (ambre 30 %, menthe 25 %, corail 20 %, `aria-hidden`, derrière tout, `pointer-events: none`), aucune animation. Dark : dégradé de la maquette `#151D1A → #1B2420 → #232D28`. High contrast : blanc uni.
- **Héros de Learn** : petite ligne « Learn », `h1` « Every lesson, made readable. » (Playfair, le mot « readable. » souligné d'un trait ambre : forme + texte, jamais du texte ambre sur fond clair), une phrase qui décrit la vraie boucle, et l'illustration du pont (≥ 640 px seulement). **Pas de bouton** dans le héros : le seul bouton principal reste la prochaine action (§5 écran 1).
- **3 cartes** (remplacent le `<details>` « How it works ») : **01 Paste or import** · **02 Check & re-explain** · **03 Review, even offline**. Numéro, icône dans une pastille de couleur de marque à 25 %, titre `title-lg`, une phrase. Pas « Simplify » ni « Take it offline » (§4).
- **Mouvement** : aucune nouvelle animation.

## Verre étendu à toutes les pages (v4.1 · 17 décembre)

Demande de hadrami (PROJECT.md §8) ; **accord de la propriétaire nécessaire avant la fusion dans `main`**. Ce bloc complète « Verre réduit (v4) » et remplace, pour ces seuls points, les règles v2 « relief seulement sur le bouton principal » (§1 principe 4, §2 « Ajouts v2 », §3 `button`) et « Mouvement : rien d'autre » (§2). Valeurs reprises de `docs/mockup/code.html`, traduites en variables SCSS (pas de Tailwind, pas de CDN, nos icônes SVG et nos polices `@fontsource`).

- **Où il y a du flou** : la barre de navigation, le haut de page (`page-header`) et la barre du haut de la leçon. **Au plus 3 surfaces floues visibles en même temps** ; jamais sous du texte de leçon ni sur une liste qui défile. Les cartes d'étapes de Learn gardent la teinte du verre **sans flou** (`glass--still`). Sur téléphone, la barre du haut n'a toujours pas de flou (la barre d'onglets fixée en bas en dépend) et l'en-tête de la leçon reste à plat (la bite garde le premier écran, rien ne glisse sous la barre d'action).
- **Surface de lecture** (texte de leçon, QCM, cartes de révision, champs, bulles du chat, explications) : `rgb(255 252 246 / 96%)`, bord `#CBC6BA`, ombre `0 22px 48px rgb(27 36 32 / 14%)` ; sombre `rgb(35 45 40 / 96%)`, bord `#3F4944`. Toujours ≥ 92 % opaque.
- **Boutons en relief (3)**, tous avec une icône ou un texte qui porte le sens (jamais la couleur seule) :
  - **ambre** (principal) : dégradé `#F8C967 → #F2B544 → #E3A22C`, bord bas `0 3px 0 #BD8714`, texte `#1B2420` ;
  - **menthe** (confirmation : bonne réponse, « Next bite », « Yes, I remember », « Review done ») : `#88DFBE → #6FD3AD → #52BA93`, bord bas `#006C50`, texte `#1B2420` ;
  - **neutre** (secondaire) : `#FFFCF6 → #EBE6D8`, bord bas `#CBC6BA`, plus un bord fin `--outline` (≥ 3:1) ; sombre `#33403A → #232D28`, bord bas `#151D1A`, texte crème.
  - Survol : monte de 1 px ; pression : descend de 2 px avec une ombre intérieure (150 ms).
- **Réglages** : curseurs en molette (piste en creux, pouce rond ambre 28 px, bord `#1B2420`) ; cases à cocher en interrupteur en relief (la case reste une case pour le lecteur d'écran ; l'état se voit à la place du bouton rond, début = non, fin = oui, et au cadre de l'étiquette, pas seulement à la couleur).
- **Mouvement** (tout coupé par `prefers-reduced-motion`) : pression 150 ms ; reflet de survol 450 ms sur les surfaces en verre ; apparition des mots du titre de Learn 550 ms ; tracé du pont 600 ms ; barres d'onde 520 ms pendant l'écoute, **avec le texte « Playing »** ; 3 formes d'ambiance au plus, en dégradés (pas de `filter: blur`), qui dérivent lentement (22 et 26 s).
- **High contrast** : aucune transparence, aucun flou, aucun dégradé, aucune ombre, aucun mouvement de fond ; bordures noires de 2 px ; boutons à fond uni.
- **Arabe** : Cairo, au moins 19 px, interligne au moins 34 px, RTL inchangé.
