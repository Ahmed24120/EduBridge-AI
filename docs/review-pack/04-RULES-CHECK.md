# Règles du concours et soumission Devpost : état au 17 décembre 2026

**Limite de cette page :** le règlement officiel de Ryze Hacks 2026 **n'est pas dans le dépôt**. Les règles ci-dessous viennent de `PROJECT.md` §1 (piste, catégorie, date, barème) et de la checklist de l'équipe dans `docs/submission.md`. Toute règle officielle qui n'y figure pas n'a **pas** été vérifiée.

États : **Fait** (vérifié) · **Partiel** · **Non fait** · **Non vérifié**.

## Règles du concours (d'après `PROJECT.md`)

| Règle | État | Preuve |
|---|---|---|
| Piste Accessible Education, catégorie Undergraduate, Submission ID `RYZE-MZBVGB` | Non vérifié | Inscrit dans `PROJECT.md` §1 ; la page Devpost n'a pas été consultée |
| Soumettre avant le vendredi 18 décembre 2026, 07:45 (Nouakchott) | Non fait | Aucune soumission faite à ce jour (17 déc., ≈ 01:30 UTC) |
| Gel des fonctionnalités le jeudi 17 décembre à midi (règle interne) | Non vérifié (à venir) | Il reste ≈ 10 h avant le gel ; toutes les étapes de ce dossier sont antérieures |
| Produit qui fonctionne pendant la démo (Technical Execution) | Fait sur `hadrami` | 394 + 115 tests, `test:browser` 51 contrôles verts, leçons de démo sans réseau ([00-OVERVIEW](00-OVERVIEW.md)) |
| Impact clair (Impact) | Fait | Boucle détecter → adapter → revérifier, 3 langues dont l'arabe RTL ([02-USER-FLOW](02-USER-FLOW.md)) |
| Design / UX | Partiel | axe 0 violation sur 66 passages ; **pas** testé avec un vrai lecteur d'écran ; design v4/v4.1 en attente de l'accord de la propriétaire |
| Présentation (vidéo ≤ 3 min) | Non fait | Script prêt dans `docs/submission.md` ; aucune vidéo enregistrée |
| Usage de l'IA déclaré | Fait | Section « AI usage » du README |
| Pas de secret dans le dépôt | Fait | Contrôle `grep` sur ce dossier (fin de `05-KNOWN-ISSUES.md`) ; audit du 17 déc. sur tout l'historique Git : aucune clé |
| Pas de fausses statistiques, pas de logo Ryze ou Apple | Fait | Aucun score ni pourcentage dans l'app ; captures sans logo tiers |

## Checklist Devpost de l'équipe (`docs/submission.md`)

| Point | État | Preuve |
|---|---|---|
| Lien public qui s'ouvre sur téléphone et ordinateur | Partiel | https://edubridge-ai.pages.dev répond (version `98b9233`) ; testé dans Chrome 158 (ordinateur) et en émulation 390 px ; pas sur un vrai téléphone aujourd'hui. Le site public **n'a pas** le travail de `hadrami` (non fusionné) |
| `ALLOWED_ORIGINS` contient le site public, puis un texte collé testé en ligne | Fait (origine) · Non vérifié aujourd'hui (texte collé) | Prévol `OPTIONS` depuis `https://edubridge-ai.pages.dev` : HTTP 204 ; depuis une origine étrangère : 403 (17 déc.). Texte collé testé en ligne le 16 déc. (PROGRESS.md) |
| Vidéo ≤ 3 min, publique ou non répertoriée | Non fait | — |
| Dépôt GitHub public, README à jour | Fait | https://github.com/Ahmed24120/EduBridge-AI répond 200 sans connexion ; README avec problème, public, How it works, AI usage, outils, lancement local, « Limits » (le « Limits » est sur `hadrami`, pas encore sur `main`) |
| « AI usage » relu par toute l'équipe | Non vérifié | — |
| Traductions FR/AR des démos et glossaire relus par un humain | Non fait | Écrits avec l'IA ; la leçon arabe (étape 65) aussi |
| Test avec un vrai lecteur d'écran | Non fait | — |
| Écouter « Listen » sur un téléphone (EN, FR, AR) | Non fait | Lecture vérifiée par les tests (horloge, pause, reprise), pas par une oreille humaine |
| Mode hors ligne sur iPhone (Safari, mode avion, écran d'accueil, VoiceOver, mise à jour réelle) | Non fait | Vérifié dans Chrome 158 sur le site public le 17 déc. et par `test:offline` (Chromium + WebKit) le 16 déc. |
| Ancienne clé Gemini supprimée dans AI Studio | Non vérifié | Action humaine dans AI Studio |
| Submission ID, piste, catégorie | Non vérifié | — |
| Soumettre avant le 18 déc. 07:45 | Non fait | — |
