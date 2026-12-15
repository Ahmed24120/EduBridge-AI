# Revue de design : avant / après (étape 27)

Captures prises sur les mêmes écrans (cours de démo « The water cycle »), en 3 thèmes (light, dark, high-contrast) et 2 largeurs (360 px, 1280 px). Pas de débordement horizontal dans les 48 captures « après ».

- `before/` : l'ancienne version (verre, relief partout, en-tête et pied de page sur chaque écran, accueil de présentation). Écrans : home, start, read, question, adapt, map.
- `after/` : la v2. Mêmes écrans + `words` et `settings` (nouvelles pages).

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

## Vérifications faites

- Tests : 184 passent. Lint et build : OK. Bundle initial : 295 kB (avant la refonte : 377 kB).
- axe-core (WCAG 2.0/2.1/2.2 A et AA) : 0 violation sur Learn, Start, Words, Settings, lecture, bulle de mot, raisons, les 4 adaptations, question, carte ; en light 1280 px, light 360 px, dark 360 px et high-contrast 360 px ; aucune animation avec `prefers-reduced-motion`.

## Pas encore vérifié

- Arabe en RTL sur les nouveaux écrans (barre de navigation, barre de bites, cartes) : prévu à l'étape 30.
- Test avec un vrai lecteur d'écran : à faire par un membre de l'équipe.
