# Backend Supabase (Edge Functions)

Le front marche sans ce dossier (Demo mode). Ces fonctions servent seulement aux **textes collés**.

| Fichier | Rôle |
|---|---|
| `functions/analyze-lesson/` | Texte collé → sections + questions (JSON validé par le même schéma Zod que le front) |
| `functions/_shared/models.ts` | **Copie** de `src/app/shared/models.ts` (un test vérifie qu'elles sont identiques ; après un changement : `npm run functions:sync`) |
| `functions/_shared/llm.ts` | L'interface unique vers le LLM ; `claude.ts` est le seul fichier qui connaît le fournisseur |
| `migrations/…_llm_usage_and_cache.sql` | Tables (RLS sans policy) + fonction SQL de limite par heure / plafond par jour + cache |

Vérifier en local (sans Deno, sans clé, avec un faux LLM) : `npm run test:functions`.

## Déployer (une fois, par un membre de l'équipe)

1. Créer un projet sur https://supabase.com (gratuit). Noter la *Project ref* (Settings → General).
2. Installer la CLI : `brew install supabase/tap/supabase` (ou `npx supabase …`), puis `supabase login` et `supabase link --project-ref <ref>`.
3. Créer les tables : `supabase db push`.
4. Mettre les secrets **dans Supabase, jamais dans le repo ni dans le chat** :
   ```
   supabase secrets set ANTHROPIC_API_KEY=...        # clé créée sur console.anthropic.com
   supabase secrets set IP_HASH_SALT=$(openssl rand -hex 32)
   supabase secrets set ALLOWED_ORIGINS=https://<votre-site>.netlify.app
   ```
   Optionnel : `ANALYZE_PER_HOUR` (défaut 10 par visiteur et par heure), `LLM_DAILY_CAP` (défaut 200 appels IA par jour pour toute l'app).
5. Déployer : `supabase functions deploy analyze-lesson --no-verify-jwt`
   (pas de comptes dans l'app : la protection vient de la limite par visiteur, du plafond journalier et de `ALLOWED_ORIGINS`).
6. Tester :
   ```
   curl -X POST https://<ref>.supabase.co/functions/v1/analyze-lesson \
     -H 'content-type: application/json' \
     -d '{"language":"en","text":"<un cours de quelques paragraphes>"}'
   ```
