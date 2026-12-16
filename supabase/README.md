# Backend Supabase (Edge Functions)

Le front marche sans ce dossier (Demo mode). Les leçons de démo disposent aussi de fonctions en ligne facultatives. Voir le [guide du moteur pédagogique](../docs/CONTEXTUAL-AI-ARCHITECTURE.md) pour la configuration de la voix et le déploiement.

| Fichier | Rôle |
|---|---|
| `functions/analyze-lesson/` | Texte collé → sections + questions (JSON validé par le même schéma Zod que le front) ; depuis la v2.1, chaque question a si possible un indice (`hint`) et chaque mauvaise réponse une explication (`why`), champs **optionnels** : écrits dans un autre alphabet que le texte, ils sont simplement retirés |
| `functions/adapt-section/` | Une section + un type d'obstacle → l'adaptation (mots expliqués, traduction FR/AR/EN, notion manquante, petites étapes), générée quand l'élève bloque |
| `functions/explain/` | Un mot ou un passage + son paragraphe → traduction dans la langue d'aide + sens dans ce contexte (bulle de mot, « Explain this sentence ») ; même mot dans le même paragraphe = cache |
| `functions/tutor/` | Contexte structuré, citations vérifiées et génération de variantes. Historique conservé sur le navigateur. |
| `functions/narrate/` | Passerelle sous quota vers le service Python Edge-TTS et Piper. En production, configurer TTS_SERVICE_URL et TTS_SERVICE_TOKEN côté serveur selon le [guide audio](../docs/TTS-DEPLOYMENT.md). |
| `functions/ask/` | v2.2, assistant de la leçon : la question de l'élève + le texte **complet** de la bite (+ plan de la leçon, question de révision, 3 derniers échanges) → réponse courte avec exemples, la phrase du texte qui la justifie (vérifiée), « hors sujet » si besoin. Réponse dans la langue de la question. **Aucun cache, rien n'est enregistré.** Prompt expliqué dans `docs/plan-v2.2.md` §3 |
| `functions/extract-text/` | Un PDF, JPG ou PNG (10 Mo max, envoyé en base64) → le texte du cours recopié mot pour mot (titres marqués `#`, 60 000 caractères max) + sa langue. Le type est vérifié par les premiers octets. **Rien n'est stocké** : ni le fichier, ni le texte (pas de cache) |
| `functions/_shared/models.ts` | **Copie** de `src/app/shared/models.ts` (un test vérifie qu'elles sont identiques ; après un changement : `npm run functions:sync`) |
| `functions/_shared/llm.ts` | L'interface unique vers le LLM ; `gemini.ts` (gratuit, par défaut) et `claude.ts` (payant) sont les seuls fichiers qui connaissent un fournisseur. `GEMINI_API_KEY` présent → Gemini, sinon `ANTHROPIC_API_KEY` → Claude |
| `migrations/…_llm_usage_and_cache.sql` | Tables (RLS sans policy) + fonction SQL de limite par heure / plafond par jour + cache |

Vérifier en local (sans Deno, sans clé, avec un faux LLM) : `npm run test:functions`.

## Déployer (une fois, par un membre de l'équipe)

1. Créer un projet sur https://supabase.com (gratuit). Noter la *Project ref* (Settings → General).
2. Utiliser la CLI via `npx supabase …` (rien à installer), puis `npx supabase login` et `npx supabase link --project-ref <ref>`.
3. Créer les tables : `npx supabase db push --remote` (cette version de la CLI vise la base locale sans `--remote`).
4. Mettre les secrets **dans Supabase, jamais dans le repo ni dans le chat** :
   ```
   supabase secrets set GEMINI_API_KEY=...           # clé gratuite créée sur aistudio.google.com
   supabase secrets set IP_HASH_SALT=$(openssl rand -hex 32)
   supabase secrets set ALLOWED_ORIGINS=https://<votre-site>.netlify.app
   ```
   Optionnel : `LLM_PER_HOUR` (défaut 40 appels IA par visiteur et par heure, toutes fonctions), `GEMINI_MODELS` (modèles essayés dans l'ordre, séparés par des virgules ; défaut `gemini-3.1-flash-lite,gemini-3.6-flash,gemini-3.5-flash-lite`), `LLM_DAILY_CAP` (défaut 200 appels IA par jour pour toute l'app).
5. Déployer : `npx supabase functions deploy analyze-lesson adapt-section explain extract-text ask tutor narrate --no-verify-jwt`
   (pas de comptes dans l'app : la protection vient de la limite par visiteur, du plafond journalier et de `ALLOWED_ORIGINS`).
6. Tester :
   ```
   curl -X POST https://<ref>.supabase.co/functions/v1/analyze-lesson \
     -H 'content-type: application/json' \
     -d '{"language":"en","text":"<un cours de quelques paragraphes>"}'
   ```

> **Confidentialité de l'offre gratuite Gemini** : Google peut utiliser le texte envoyé pour améliorer ses produits et des relecteurs humains peuvent le lire (conditions « Unpaid Services »). Le front doit donc demander de ne coller que du texte de cours, sans donnée personnelle (étape 16). Avec un compte payant, ce n'est plus le cas.
