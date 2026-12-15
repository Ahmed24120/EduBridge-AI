# DESIGN.md — Système visuel d'EduBridge AI

> Source : la maquette `code.html` de l'équipe (style « warm cream + deep forest, verre liquide, boutons en relief »).
> Ce fichier garde l'ambiance de la maquette, **corrige ses erreurs** (accessibilité, cohérence avec le produit, robustesse), et l'adapte à la boucle détecter → adapter de `PROJECT.md`.
> Toute IA qui touche au frontend DOIT suivre ce fichier. Ne pas inventer de nouvelles couleurs, polices, ombres ou animations.

---

## 1. Principes

1. **Le texte à lire est sacré.** Tout texte de cours ou de question est posé sur une surface opaque (`reading-surface`), jamais sur du verre transparent.
2. **Le verre et le relief sont décoratifs** : navigation, cartes d'introduction, boutons. Jamais derrière un paragraphe à lire.
3. **Calme** : peu d'animations, courtes, toutes désactivées avec `prefers-reduced-motion`.
4. **La couleur n'est jamais le seul signal** : chaque état (obstacle, réussite, erreur) a une icône + un texte.
5. **Trois thèmes de premier rang** : Light, Dark, High contrast. Chaque composant doit être vérifié dans les trois.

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

## 3. Composants repris de la maquette (avec corrections)

| Composant | Garder | Corriger |
|---|---|---|
| `glass-nav`, `glass-surface` | Flou + bord clair + ombre | Pas de texte de lecture dessus. Repli opaque si `prefers-reduced-transparency` ou sans `backdrop-filter` (déjà dans la maquette, à garder). Retirer `overflow: hidden` sur les surfaces qui contiennent des éléments focusables (il coupe l'anneau de focus) ; mettre le reflet dans un pseudo-élément avec `inset: 0; border-radius: inherit` à la place. |
| `reading-surface` | Opaque ≥ 96 % | — |
| `skeuo-amber` (bouton principal) | Dégradé + bord inférieur + enfoncement au clic | Un seul bouton principal par écran. Texte `--deep-forest`. Anneau de focus `--focus-ring` (l'anneau ambre sur crème de la maquette est invisible : 1,7:1). |
| `skeuo-mint`, `skeuo-surface` | Idem | Idem pour le focus. |
| Slider en relief | Piste creusée + pouce ambre | Ajouter le style `::-moz-range-thumb` (Firefox manquant), `aria-valuetext` (« 20 pixels », « 1.8 line spacing »). |
| Orbes ambiants | 3 maximum | Statiques par défaut sur mobile (`@media (max-width: 640px)` → pas d'animation), coupés en reduced-motion et en high contrast. |
| Barres d'onde (lecture audio) | Oui, sur le paragraphe lu | Animation plus lente (900ms), coupée en reduced-motion ; le texte « Reading aloud » reste visible. |
| Montée des mots du titre | Oui, page d'accueil uniquement | Mettre `aria-label` sur le `h1` avec la phrase complète et `aria-hidden` sur les spans animés. |
| Pont SVG du hero | Oui | Adapter le dessin : page dense → point d'obstacle (corail) → carte claire. Garder `role="img"` + `aria-label`. |

## 4. Erreurs de la maquette à ne PAS reproduire

**Cohérence avec le produit (PROJECT.md)**
- La maquette vend un **convertisseur** (« Simplify », « Reading level », « Take it offline », « Download for offline (14 KB) », « Offline-first »). Tout cela est hors périmètre. Remplacer par la boucle : *Read → Check → Adapt → Re-check → Barrier map*.
- Supprimer : bouton/niveau « Simple / Very simple » (c'est la détection qui choisit), téléchargement offline, mention « Offline-first ».
- Ne pas afficher « WCAG 2.2 AA » dans le footer avant d'avoir passé l'audit (sinon c'est une affirmation non vérifiée).
- Le sélecteur « Preview workspace state » (Empty/Loading/Result/Error) est un outil de maquette : **ne jamais le livrer**.

**Accessibilité**
- Ajouter un lien « Skip to lesson » en premier élément focusable.
- Contenu arabe : mettre `lang="ar"` **et** `dir="rtl"` sur le conteneur (la maquette ne met que `dir`, donc le lecteur d'écran lit l'arabe avec une voix anglaise). Idem `lang="fr"`. Les boutons « Français » et « العربية » ont leur propre `lang`.
- Icônes directionnelles (flèches) : retournées en RTL (`[dir=rtl] .icon-directional { transform: scaleX(-1) }`).
- Remplacer `display=block` des Material Symbols par des SVG inline ou un sous-ensemble auto-hébergé : avec `block`, les icônes restent invisibles (et laissent leur nom en texte) si la police ne charge pas.
- Région `aria-live` **permanente** (via Angular CDK `LiveAnnouncer`), pas un `aria-live` sur un article caché puis affiché (non annoncé de façon fiable).
- Erreurs : séparer « champ vide » (message inline sous la zone de texte, lié par `aria-describedby`, focus sur le champ) et « réseau / IA indisponible » (carte d'erreur + bouton « Use a demo lesson »).
- Le compteur de caractères n'est pas annoncé à chaque frappe ; annoncer seulement à 90 % et à 100 %.
- Les deux groupes de thème (nav + réglages) partagent le même état ; sur mobile (< 768px), le sélecteur de thème de la nav est caché et reste dans les réglages (sinon débordement à 360px).
- Thème : mémorisé dans `localStorage`, valeur initiale = `prefers-color-scheme` (et `prefers-contrast: more` → high contrast).
- `body` : `min-height: 100dvh` (le `min-h-[1024px]` vient de l'outil de maquette).
- Le dégradé de fond sombre → crème fait passer le texte crème du hero sur un fond clair en mobile : le hero a son propre fond `--deep-forest` (ou le texte passe en `--on-surface` sous 768px). Vérifier ≥ 4,5:1 partout.

**Robustesse / sécurité**
- Pas de `innerHTML` avec des chaînes (la maquette injecte les points clés et le glossaire avec `innerHTML`) : la sortie du LLM doit passer par le binding Angular, qui échappe le HTML.
- Pas de `onclick=""` ni de réécriture complète de `className` : états via bindings Angular (`[attr.aria-pressed]`, `[class.is-active]`).
- Synthèse vocale : vérifier `speechSynthesis.getVoices()` pour la langue ; si aucune voix arabe/française, afficher « No Arabic voice on this device » au lieu d'échouer en silence. Lire la section entière (pas seulement le 1er paragraphe), surligner le paragraphe en cours, bouton Stop toujours accessible, arrêt automatique en changeant de section.

## 5. Écrans du MVP (structure et style)

1. **Accueil** (court) : nav verre, hero `display` « Find where the lesson stops making sense. » + sous-titre ; bouton ambre « Start a lesson » ; bouton secondaire « Try a demo lesson ». Bloc « How it works » en 4 cartes verre numérotées 01–04 : *Read · Check · Adapt · Track*.
2. **Entrée du cours** (`reading-surface`) :
   - Zone de texte jusqu'à **60 000 caractères**.
   - Bouton secondaire « Import a PDF or photo » : choix de fichier, caméra sur mobile, glisser-déposer sur la zone. Le texte extrait s'affiche **dans la même zone** et reste modifiable, avec la phrase « Check the text before you continue: blurry photos or handwriting can be misread. »
   - Deux choix séparés (groupes de radios) : « Text language » (détectée automatiquement d'après l'écriture, modifiable) et « My language » (langue d'aide : traductions, explications, bulles de mots ; **AR par défaut**). Chaque option porte son propre `lang`/`dir`.
   - Note sous la zone : « Free AI service: Google may read what you send. Do not send faces, names or personal information. »
   - Liste des cours de démo.
3. **Lecture d'une section** (`reading-surface`) :
   - Barre de progression « Section 2 of 6 » (texte + barre, `role="progressbar"` avec valeurs).
   - Texte de la section avec mots cliquables (`<button>` stylé comme du texte souligné en pointillés, cible 44px, état « marqué » = fond ambre clair + icône) pour les `keyTerms`.
   - `lang`/`dir` de chaque texte = langue **réelle** du texte, jamais celle d'un bouton.
   - **Bulle de mot** : chaque mot du texte, des adaptations et des explications peut être choisi. Clavier : **un seul arrêt Tab par paragraphe**, puis flèches gauche/droite de mot en mot (sens inversé en RTL, roving tabindex), Entrée ou clic pour ouvrir. Pas un `<button>` par mot dans l'ordre de Tab. Le mot actif a l'anneau `--focus-ring`. Les mots ordinaires sont dans une phrase : exception « inline » de WCAG 2.5.8 (pas de cible 44px).
   - La bulle (CDK Overlay, **non modale**, surface `--surface-reading`, bord `--outline`, rayon 14) montre : le mot, sa traduction dans la langue d'aide (avec `lang`/`dir`), son sens simple dans ce contexte (derrière le bouton « What it means here » quand il y a une traduction : demander le sens est un signal distinct, VOCABULARY), et le bouton « Explain this sentence ». Les mots de la bulle sont cliquables aussi : une seule bulle ouverte à la fois, avec « Back ». Échap ou « Close » la ferme et le focus revient au mot. Le contenu est annoncé par LiveAnnouncer.
   - Sélection de plusieurs mots (souris ou doigt) → bouton « Explain this » près de la sélection.
   - Sans réseau, pour un mot hors glossaire des cours de démo : « Explanations need the AI service right now. »
   - Bouton secondaire « I didn't get this » → choix de raison en puces : *Hard words · Language · I'm missing something · Too much at once*.
   - Bouton principal « Check my understanding ».
4. **Question** (`reading-surface`) : `fieldset` + `legend` ; options en `radio` grandes (cartes 56px min) ; bouton « Submit ». Bonne réponse → bandeau succès mint-deep + icône `check_circle` + « Next section ».
5. **Adaptation** : en-tête avec **badge d'obstacle** (couleur + icône + libellé, §2) et une phrase honnête : « It looks like the hard part might be the vocabulary. Let's try it another way. » Puis le contenu adapté :
   - VOCABULARY : texte reformulé, mots difficiles surlignés avec définition en ligne (`<dfn>` + texte, pas d'infobulle au survol seul).
   - LANGUAGE : deux colonnes (texte original | traduction) ; empilées sur mobile ; chaque colonne avec son `lang`/`dir`.
   - MISSING_PREREQUISITE : encart « First, a quick step back » + exemple concret, puis la section.
   - DENSITY : étapes numérotées (une à la fois, bouton « Next step »), lecture audio par étape.
   Puis « Try again » → nouvelle question.
6. **Barrier cleared** : carte succès, montée douce de l'icône (coupée en reduced-motion), annonce LiveAnnouncer.
7. **Carte des obstacles** : liste (pas un graphique) des sections ; pour chacune : titre, badge d'obstacle ou « No barrier », statut « Cleared / Still hard ». Lisible au lecteur d'écran comme une liste.
8. **Réglages de lecture** (panneau accessible depuis la nav, dialog avec FocusTrap) : taille du texte, interligne, thème. Appliqués immédiatement à toutes les `reading-surface`.

## 6. Vérification avant chaque commit frontend

- [ ] Les 3 thèmes testés ; contraste ≥ 4,5:1 (texte) et ≥ 3:1 (icônes, bords, focus).
- [ ] Parcours complet au clavier, focus visible, aucun piège.
- [ ] `prefers-reduced-motion` : aucune animation.
- [ ] Section en arabe : `lang`, `dir`, police Cairo, icônes retournées.
- [ ] 360px de large : rien ne déborde.
- [ ] Aucune couleur, police ou ombre hors de ce fichier.
