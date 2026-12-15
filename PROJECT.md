# PROJECT.md — Source de vérité d'EduBridge AI

> Ce fichier définit CE QUE nous construisons et CE QUE nous ne construisons pas.
> Toute IA (Claude Code, Codex, ou autre) qui travaille sur ce repo DOIT le lire en entier avant chaque session et s'y conformer.
> Seul un membre humain de l'équipe peut modifier ce fichier, et seulement après accord de l'équipe.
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
1. INPUT      L'élève colle le texte d'un cours, ou choisit un cours de démo.
2. SPLIT      Le cours est découpé en sections courtes.
3. CHECK      Pour chaque section : une question de compréhension.
              Chaque mauvaise réponse est liée à un type d'obstacle.
4. DETECT     On collecte 3 signaux seulement :
              a) la réponse (et quelle mauvaise réponse a été choisie)
              b) les mots sur lesquels l'élève clique ("mot difficile")
              c) le bouton "Je n'ai pas compris" + une raison rapide
5. CLASSIFY   On classe l'obstacle dans UN des 4 types :
              VOCABULARY | LANGUAGE | MISSING_PREREQUISITE | DENSITY
6. ADAPT      On représente la section selon le type :
              VOCABULARY           → mots difficiles expliqués dans le texte + reformulation
              LANGUAGE             → texte + traduction AR/FR côte à côte (RTL correct)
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
| 2 | Découpage en sections + 1 question par section (JSON validé) | SPLIT, CHECK |
| 3 | Clic sur mot difficile + bouton "Je n'ai pas compris" avec raisons | DETECT |
| 4 | Classification de l'obstacle (règles simples + LLM) | CLASSIFY |
| 5 | Les 4 stratégies d'adaptation | ADAPT |
| 6 | Re-question + message "Barrier cleared" | RE-CHECK |
| 7 | Carte des obstacles en fin de cours (localStorage uniquement) | MAP |
| 8 | Réglages d'affichage simples : taille, espacement, contraste | UX / WCAG |
| 9 | Accessibilité de l'app elle-même : clavier, lecteur d'écran, WCAG 2.2 AA | UX |

Optionnel SEULEMENT si les points 1 à 9 marchent parfaitement sur le lien déployé : import PDF via pdf.js (le texte est extrait dans le navigateur, puis entre dans la même boucle).

## 5. HORS PÉRIMÈTRE (OUT OF SCOPE) — ne pas construire

Ces idées ont été étudiées et **rejetées volontairement**. L'IA ne doit ni les coder, ni les proposer comme "petite amélioration rapide" :

- Sous-titres audio/vidéo, transcription Whisper, live captions
- OCR (Tesseract), description d'images, alt text automatique
- PWA offline / Service Worker
- Mode enseignant, score d'accessibilité d'un cours
- Profils de besoins (dyslexie, malvoyant, sourd…) choisis par l'élève : la DÉTECTION remplace le profil
- Comptes utilisateurs, login, Supabase Auth, collecte de données personnelles
- Quiz/gamification séparés de la boucle (points, badges, classements)
- Chatbot général / tuteur conversationnel libre
- Support du hassaniya (non testé)
- Toute nouvelle langue, nouvelle source d'entrée ou nouveau type de média

Si quelqu'un de l'équipe demande l'une de ces choses : voir le protocole de la section 8.

## 6. Décisions techniques (figées)

| Couche | Choix |
|---|---|
| Langage | TypeScript partout |
| Frontend | **Angular** + Angular CDK a11y (LiveAnnouncer, FocusTrap), SCSS + variables CSS pour les thèmes |
| Backend | Supabase Edge Functions (TypeScript). **Seul** endroit qui détient la clé du LLM |
| Base de données | Supabase Postgres avec RLS, **sans Auth** : cache, rate limit, plafond journalier |
| LLM | Un seul fournisseur derrière une interface unique, sorties **JSON validées** par un schéma |
| Audio | `speechSynthesis` du navigateur (gratuit) |
| Stockage élève | `localStorage` uniquement |
| Déploiement | Netlify ou Vercel (front) + Supabase (fonctions) |
| Interface | En anglais. Contenus traduits : AR / FR |
| Style | `DESIGN.md` (tokens, composants, corrections de la maquette). Pas de CDN Tailwind |
| Git | Repo `Ahmed24120/EduBridge-AI`. Une branche par membre (son prénom). Chaque étape terminée est fusionnée dans `main` (merge) et poussée. Jamais de force, jamais de rebase |

Changer une de ces décisions = décision d'équipe, pas décision de l'IA.

## 7. Règles non négociables

1. **Aucune clé API, mot de passe ou secret dans le repo.** `.env` dans `.gitignore`. Les secrets sont dans les secrets Supabase.
2. **Aucune donnée personnelle de vraies personnes.** Pas de comptes, pas d'emails, pas de noms.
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

## 9. Organisation de l'équipe

- Pas de rôles fixes ni de planning par jour : les 3 développeurs avancent **étape par étape** dans l'ordre de `PROGRESS.md`, le plus vite possible.
- Chacun travaille sur la branche à son prénom ; chaque étape terminée est fusionnée et poussée sur `main` tout de suite (AGENTS.md §3), donc le suivant repart toujours du dernier travail.
- Avant de commencer une étape, l'IA la **réserve** dans `PROGRESS.md` : personne ne refait le travail d'un autre.
- Gel des fonctionnalités : jeudi 17 décembre à midi (heure de Nouakchott). Après : corrections de bugs, README, vidéo, soumission.
- Règle de coupe si le temps manque : d'abord l'import PDF, puis l'audio de la stratégie DENSITY, mais jamais la boucle complète en Demo mode (étapes 1 à 12).
