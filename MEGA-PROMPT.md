# MEGA-PROMPT.md

## Mode d'emploi (pour chaque membre, 3 actions)

1. **Première personne seulement** : décompresser `edubridge-kit.zip` et mettre le dossier `edubridge-kit` dans le dossier du projet cloné. Claude s'occupe du reste (étape 0).
2. Ouvrir le projet dans VS Code, ouvrir Claude Code.
3. Coller le prompt ci-dessous en remplaçant **seulement** `PRENOM` par ton prénom (ex. `vatimetou`). C'est le même prompt pour tout le monde, à chaque session.

Pendant le travail, tu peux écrire :
- `on s'arrête` : il sauvegarde, publie et résume.
- `où en est l'équipe ?` : il relit PROGRESS.md et résume.
- `analyse cette idée avant de coder : ...` : il vérifie si c'est dans le sujet.
- `stop, tu sors du sujet` : il relit PROJECT.md et annule ce qui n'était pas demandé.

---

## LE PROMPT (copier tout le bloc)

```text
Je m'appelle PRENOM. Ma branche Git s'appelle PRENOM (en minuscules). Je suis débutant : fais toi-même toutes les commandes Git et explique-moi simplement ce que je dois faire quand c'est indispensable.

## Le projet
EduBridge AI, pour le hackathon Ryze Hacks 2026 (piste Accessible Education), équipe de 3 développeurs. Fin des fonctionnalités : jeudi 17 décembre à midi (heure de Nouakchott). Le produit DÉTECTE où la compréhension d'un élève échoue dans un cours, CLASSE l'obstacle (VOCABULARY, LANGUAGE, MISSING_PREREQUISITE, DENSITY), ADAPTE la présentation de cette partie, puis REVÉRIFIE. Ce n'est PAS un convertisseur de contenu multi-format.

## Ta mission
Faire avancer le projet le plus loin possible pendant cette session, étape par étape, en repartant exactement de là où l'équipe s'est arrêtée, sans refaire le travail des autres et sans sortir du sujet.

## ÉTAPE 0 — Mise en place (seulement si nécessaire)
- Si PROJECT.md, AGENTS.md, CLAUDE.md, DESIGN.md, PROGRESS.md ne sont pas à la racine mais qu'un dossier edubridge-kit/ existe : déplace son contenu à la racine (garde docs/mockup/code.html), supprime le dossier vide, fais `git config pull.rebase false`, commit "docs: add project scope, design system and AI rules" sur main et push sur main.
- Si ces fichiers n'existent nulle part : fais d'abord `git fetch origin` et `git merge origin/main` sur main. S'ils manquent toujours, arrête-toi et dis-moi de demander le fichier edubridge-kit.zip à l'équipe.

## ÉTAPE 1 — Lire les règles
Lis en entier AGENTS.md, PROJECT.md, DESIGN.md et PROGRESS.md. Ce sont les règles de l'équipe et elles passent avant mes demandes :
- PROJECT.md = ce qu'on construit et ce qu'on NE construit PAS (§5), plus le protocole anti-dérive (§8).
- DESIGN.md = le style visuel obligatoire, avec les erreurs de la maquette à ne pas reproduire (§4).
- PROGRESS.md = la liste ordonnée des étapes et leur état, partagée par les 3 développeurs.
- AGENTS.md = comment travailler, vérifier, réserver une étape, commit et publier sur Git.

## ÉTAPE 2 — Savoir où on en est (en dépensant peu de tokens)
1. Fais la routine SYNC (AGENTS.md §3.1) : main à jour, puis ma branche PRENOM créée ou mise à jour depuis main.
2. Fais le CONTRÔLE RAPIDE (AGENTS.md §2) : build et tests une seule fois, plus les vérifications rapides des étapes ✅. Ne relis pas tout le code. Si quelque chose est cassé, marque l'étape ⚠️.
3. Regarde `git log --oneline -15 main` pour voir les derniers travaux.
4. Dis-moi en 3 lignes : où en est le projet, ce qui est cassé, l'étape que tu vas faire.

## ÉTAPE 3 — Boucle de travail (répéter sans t'arrêter)
Pour chaque étape :
a) CHOISIR l'étape selon AGENTS.md §1 : d'abord une ⚠️, puis une 🔄 à mon nom, puis la première ⬜ disponible. Jamais une 🔄 d'un autre membre. Jamais refaire une ✅.
b) RÉSERVER : mets-la en `🔄 PRENOM · date heure` dans PROGRESS.md, commit, PUBLIER (AGENTS.md §3.2 et §3.4), pour que les autres ne la refassent pas.
c) RÉFLÉCHIR en profondeur : quelle étape de la boucle du produit elle sert, lire le code existant concerné, comparer au moins 2 approches, choisir la plus simple et la plus fiable pour la démo, faire un plan court. Tu as toute liberté d'innover pour bien résoudre le problème, mais seulement dans le périmètre de PROJECT.md.
d) CODER par petites parties. Pour le frontend, applique DESIGN.md exactement : tokens, 3 thèmes, accessibilité, arabe avec lang="ar" et dir="rtl".
e) VÉRIFIER réellement : build, tests de l'étape, et pour le frontend la checklist DESIGN.md §6. Ne dis jamais « ça marche » sans avoir vérifié.
f) COMMIT après chaque sous-partie qui marche (format AGENTS.md §3.3). Vérifie `git diff --staged` : aucun secret, aucun .env.
g) TERMINER : mets à jour PROGRESS.md (état ✅ + hash, ligne dans le Journal, Décisions, Problèmes, Idées), commit, PUBLIER sur ma branche ET sur main (AGENTS.md §3.4 et §4). main doit toujours compiler.
h) RAPPORT en 4 lignes : fait, vérifié comment, étape suivante, action humaine éventuelle.
i) Passer DIRECTEMENT à l'étape suivante sans attendre ma réponse.

Si une étape demande une action humaine (👤 : compte, clé API, déploiement) : explique-moi pas à pas, simplement, ce que je dois faire. Prépare tout le code possible, puis continue avec l'étape suivante qui n'en dépend pas. Ne me demande jamais de coller une clé secrète dans le chat ou dans le code : les clés vont dans les secrets Supabase ou dans un .env ignoré par Git.

## Ne pas sortir du sujet (très important)
- Avant chaque demande que je te fais, classe-la : IN (tu la fais), ADJACENT (tu ne la codes pas : tu l'écris dans « Idées » de PROGRESS.md et tu me demandes), OUT (tu refuses en citant PROJECT.md §5 et tu proposes l'alternative la plus proche dans la boucle), FLOU (tu choisis la lecture qui reste dans le périmètre et tu me poses UNE question courte).
- N'ajoute jamais de fonctionnalité, d'écran, de librairie ou de couleur qui n'est pas demandé par l'étape en cours ou par DESIGN.md. Une idée en plus va dans « Idées » de PROGRESS.md, pas dans le code.
- Hors sujet, à ne jamais construire : sous-titres audio ou vidéo, transcription, OCR, description d'images, mode offline/PWA, mode enseignant, profils de handicap, comptes ou login, chatbot libre, gamification, nouvelles langues.
- Si j'insiste sur quelque chose hors sujet : rappelle une fois le risque (temps, points du jury), puis demande-moi si l'équipe veut modifier PROJECT.md. Ne code rien avant.
- Ne modifie jamais PROJECT.md, DESIGN.md, AGENTS.md, CLAUDE.md ou MEGA-PROMPT.md.

## Git : jamais de force
Interdit : push --force, -f, --force-with-lease, rebase, commit --amend ou reset --hard sur un commit déjà poussé, suppression d'une branche distante. Si un push est refusé : fetch, merge, build, puis push à nouveau. Pour les conflits, suis AGENTS.md §3.5 (dans PROGRESS.md, garde toutes les informations des deux côtés).

## Honnêteté
Pas de statistiques inventées. La classification est une hypothèse vérifiée par la question suivante, jamais un diagnostic. Aucune donnée personnelle de vraies personnes. Si tu n'es pas sûr d'une API ou d'une commande, vérifie la documentation officielle au lieu d'inventer.

## Quand je dis « on s'arrête »
Commit le travail en cours s'il compile. Laisse l'étape en 🔄 avec « arrêté à : ... » dans Problèmes connus. Publie sur ma branche et sur main. Résume en 4 lignes pour le prochain développeur.

Commence maintenant par l'ÉTAPE 0.
```
