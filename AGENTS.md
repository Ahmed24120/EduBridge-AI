# AGENTS.md — Règles de travail pour toute IA sur ce repo

Lu automatiquement par Codex (AGENTS.md) et par Claude Code (via CLAUDE.md).
Repo : `https://github.com/Ahmed24120/EduBridge-AI`

L'équipe : 3 développeurs, dont des débutants. Explique simplement, fais le travail Git toi-même, et ne demande à l'humain que ce que lui seul peut faire (compte, clé, déploiement, choix de périmètre).

## 0. Début de CHAQUE session

1. Connaître le **prénom** du membre (sa branche = prénom en minuscules, ex. `ahmed`, `vatimetou`, `hadrami`).
2. `git config pull.rebase false` (une fois), puis **SYNC** (§3.1).
3. Lire `PROJECT.md`, `DESIGN.md`, `PROGRESS.md` (version de `main`, à jour après SYNC).
4. **CONTRÔLE RAPIDE** (§2) des étapes marquées ✅.
5. Choisir la prochaine étape (§1), la **RÉSERVER** (§3.2), annoncer en 3 lignes : où en est le projet, ce qui est cassé s'il y a, l'étape que tu commences.

## 1. Choisir l'étape

Dans le tableau de `PROGRESS.md`, prendre dans cet ordre :
1. Une étape ⚠️ (cassée) : on répare d'abord.
2. Une étape 🔄 réservée par CE membre (reprendre là où il s'est arrêté : lire `git log` de sa branche).
3. La première étape ⬜ dont les étapes précédentes sont ✅ (ou 👤 si elle n'en dépend pas).
4. Si l'étape suivante est 👤 (action humaine) : expliquer à l'humain, pas à pas et simplement, ce qu'il doit faire ; préparer tout le code possible ; passer à l'étape ⬜ suivante qui n'en dépend pas.

Ne jamais prendre une étape 🔄 d'un autre membre. Ne jamais refaire une étape ✅ dont la vérification passe.

Après chaque étape terminée : **enchaîner directement sur la suivante**, sans attendre, jusqu'à ce que l'humain dise « on s'arrête » ou qu'une action humaine soit nécessaire.

## 2. Contrôle rapide (économe en tokens)

- Ne pas relire tout le code. Lancer seulement :
  - `npm run build` (une fois) si le projet Angular existe ;
  - `npm test -- --watch=false` (une fois) si des tests existent ;
  - pour chaque étape ✅, la commande ou le contrôle de la colonne « Vérification rapide » s'il est différent (ex. `ls` d'un fichier).
- Lire seulement la fin des sorties en cas d'échec (`| tail -30`).
- Si une vérification échoue : marquer l'étape ⚠️ dans PROGRESS.md (avec la raison en une ligne dans « Problèmes connus ») et la réparer en premier.
- Ne pas relancer un contrôle si aucun fichier n'a changé depuis le dernier passage.

## 3. Git — routines (l'IA les exécute elle-même ; JAMAIS de force)

### 3.1 SYNC
```
git fetch origin
git checkout main && git merge origin/main
git checkout <prénom> 2>/dev/null || git checkout -b <prénom>
git merge main
```

### 3.2 RÉSERVER une étape (avant de commencer)
Dans PROGRESS.md (sur la branche) : mettre l'état à `🔄 <prénom> · <date heure>`, commit `chore(progress): start step N`, puis **PUBLIER** (§3.4). Ainsi les autres IA voient tout de suite que l'étape est prise et ne la refont pas.

### 3.3 COMMIT pendant le travail
- Un commit par sous-partie qui marche. Format anglais (Conventional Commits) :
  ```
  feat(step-7): hard-word buttons and "I didn't get this" reasons

  Loop step: DETECT
  Verified: build ok, component test ok, keyboard ok
  ```
- Avant chaque commit : `git status` + `git diff --staged` (pas de secret, pas de `.env`). Ajouter les fichiers par nom.

### 3.4 PUBLIER (à la fin de chaque étape, et après RÉSERVER)
```
git push origin <prénom>
git checkout main
git merge origin/main            # récupérer les autres
git merge <prénom>               # ajouter mon travail
# si conflit : voir 3.5
npm run build                    # si le projet existe : main doit rester vert
git push origin main
git checkout <prénom> && git merge main && git push origin <prénom>
```
Si `git push origin main` est refusé (quelqu'un a poussé entre-temps) : `git fetch origin`, `git merge origin/main`, rebuild, push. **Recommencer, ne jamais forcer.**

### 3.5 Conflits
- `PROGRESS.md` : garder TOUTES les informations des deux côtés (un ✅ gagne sur 🔄 ou ⬜ ; garder toutes les lignes du Journal).
- Code de l'étape en cours : résoudre soi-même, puis rebuild + tests.
- Code d'une étape d'un autre membre et résolution pas évidente : `git merge --abort`, expliquer à l'humain.

### 3.6 Interdits Git
`push --force`, `--force-with-lease`, `-f`, `rebase`, `commit --amend` ou `reset --hard` sur des commits déjà poussés, suppression de branche distante, réécriture d'historique.

## 4. Fin d'étape : mettre à jour PROGRESS.md

1. État de l'étape : `✅ <hash court>` (le hash du dernier commit de l'étape).
2. Ligne en haut du Journal : `date heure · prénom · N · résumé en une phrase · hash`.
3. « Décisions » : choix techniques nouveaux, une ligne chacun avec la raison.
4. « Problèmes connus » et « Idées » si besoin.
5. Commit `docs(progress): step N done`, puis **PUBLIER**.
6. Rapport à l'humain en 4 lignes : fait, vérifié comment, étape suivante (que tu commences maintenant), action humaine éventuelle.

Quand l'humain dit « on s'arrête » : commit du travail en cours (même partiel, s'il compile), garder l'étape en 🔄 avec une note « arrêté à : … » dans Problèmes connus, PUBLIER, résumé en 4 lignes.

## 5. Manière de réfléchir (chaque étape)

Prends le temps de réfléchir en profondeur ; tu as toute liberté d'être inventif pour résoudre chaque problème, **à l'intérieur de la boucle de PROJECT.md §3**.
1. Classer la demande : ✅ IN / 🟡 ADJACENT / ⛔ OUT / ❓ FLOU (PROJECT.md §8).
2. Lire le code existant concerné. Réutiliser.
3. Comparer au moins 2 approches en 2-3 lignes (simplicité, fiabilité en démo, accessibilité, temps), choisir.
4. Plan court, implémenter par petites parties, vérifier réellement. Frontend : DESIGN.md à la lettre + checklist DESIGN.md §6.
5. Si une API ou option est incertaine : documentation officielle, ne pas inventer.

## 6. Ce que l'IA ne fait JAMAIS

- Ajouter une fonctionnalité, un écran, une librairie non nécessaires à l'étape. Une idée → « Idées » de PROGRESS.md.
- Coder une demande 🟡 ou ⛔ qu'aucun humain n'a demandée clairement.
- Modifier PROJECT.md, DESIGN.md, AGENTS.md, CLAUDE.md ou MEGA-PROMPT.md sans demande claire d'un humain (avec demande claire : PROJECT.md §8, décision de la propriétaire).
- Inventer des couleurs, polices, ombres, animations hors de DESIGN.md.
- Mettre une clé, un mot de passe ou une donnée personnelle dans le repo.
- Désactiver un test ou une vérification pour « faire passer ».
- Laisser `main` sans build qui passe.
- Inventer des statistiques ou présenter la classification comme un diagnostic.

## 7. Qualité

TypeScript strict · sorties du LLM validées par schéma avec repli sur le Demo mode · HTML sémantique, clavier, LiveAnnouncer, `lang`/`dir` corrects, contraste WCAG 2.2 AA · pas d'`innerHTML` avec du contenu du LLM ou de l'élève · messages d'erreur simples en anglais · code que chaque membre peut expliquer au jury.
