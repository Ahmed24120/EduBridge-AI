# Revue de design : avant / après (étape 27)

Captures prises sur les mêmes écrans (cours de démo « The water cycle »), en 3 thèmes (light, dark, high-contrast) et 2 largeurs (360 px, 1280 px). Pas de débordement horizontal dans les 48 captures « après ».

- `before/` : l'ancienne version (verre, relief partout, en-tête et pied de page sur chaque écran, accueil de présentation). Écrans : home, start, read, question, adapt, map.
- `after/` : la v2 finale. Mêmes écrans + `words` et `settings`, puis `notebook-*` (Words et révision), `resume-*` (carte « Continue », micro-réussite, résumé de fin), `rtl-*` (cours arabe avec la vraie IA, sur mobile en sombre), `keyboard-focus-*` (anneau de focus).

## Ce qui a changé

| Avant | Après |
|---|---|
| Barre du haut en verre, répétée sur chaque écran, avec un bouton « Settings » qui ouvrait une fenêtre | Barre de navigation à 4 entrées (Learn, Words, Map, Settings) : en bas sur téléphone, en haut sur grand écran. Réglages = une page |
| Pied de page sur tous les écrans | Supprimé (à propos dans Settings) |
| Accueil de présentation (grand bloc sombre, 4 cartes en verre) | Learn : une carte « Bring your own lesson » avec **un seul** bouton principal, les cours de démo en lignes de liste, « How it works » repliable |
| Boutons en relief partout, ombres fortes, dégradé de fond et orbes | Relief **seulement** sur le bouton principal ; cartes avec un bord fin et une ombre douce unique ; fond uni |
| « Section 1 of 4 » + barre fine | « Bite 1 of 4 · about 1 min » + barre en segments (le temps est calculé à partir du nombre de mots) |
| Bouton principal petit, à gauche, dans la carte (hors de portée du pouce) | Barre d'action collée en bas de l'écran, bouton principal pleine largeur |
| Écran de leçon avec la navigation du site | Mode concentration : pas de barre de navigation, « Close lesson » en haut |
| 3 styles de puces/choix selon l'écran | Une seule puce (fond forêt + coche quand elle est choisie) |

## Vérifications faites (étape 30)

- Tests : 232 passent. Lint et build : OK. Bundle initial : 296 kB (avant la refonte : 377 kB).
- axe-core 4.14 (WCAG 2.0/2.1/2.2 A et AA) : **0 violation** sur Learn (avec et sans « Continue »), Nouvelle leçon, Words (vide et plein), les 3 états de la révision, Settings, lecture, bulle de mot, raisons, les 4 adaptations, question, « Barrier cleared », résumé de fin et carte ; en light 1280 px, light 360 px, dark 360 px et high-contrast 360 px.
- `prefers-reduced-motion` : 0 animation en cours, y compris sur « Barrier cleared » (l'arche est simplement dessinée).
- Clavier seul : Learn (lien d'évitement, 4 entrées, bouton principal, lignes de démo) et leçon (un arrêt par paragraphe, Listen, « I didn't get this », bouton principal) ; anneau de focus visible partout, aucun piège.
- 360 px : aucun débordement horizontal dans les 60 captures « après ».
- Arabe en RTL (vraie IA, aide française) : titre, texte, questions, carte « Continue » et carte des obstacles ont leur propre `lang` et `dir` ; la police Cairo s'applique au texte.

## Pas vérifié

- Test avec un vrai lecteur d'écran (VoiceOver) : à faire par un membre de l'équipe.
- Lecture audio avec de vraies voix : le Chrome de nos essais n'a pas de sortie audio ; seul le message d'erreur a été vu en vrai, la lecture est vérifiée par des tests avec une synthèse simulée. À écouter sur un téléphone (anglais, français, arabe).
- Nous n'avons pas de mesure d'efficacité de la refonte sur des élèves : ce document compare des captures et des vérifications techniques, pas des résultats d'apprentissage.
