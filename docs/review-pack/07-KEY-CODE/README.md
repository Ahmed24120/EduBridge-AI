# 10 fichiers clés (copies du 17 décembre 2026, branche `hadrami`)

| Copie | Original | Pourquoi il compte |
|---|---|---|
| `models.ts` | `src/app/shared/models.ts` | Schémas Zod de toute la leçon (bites, questions, mauvaises réponses liées à un obstacle, 4 adaptations, carte des obstacles). Le même fichier est copié côté serveur pour valider le JSON de l'IA |
| `lesson-flow.ts` | `src/app/flow/lesson-flow.ts` | Machine d'états pure de la boucle READ → CHECK → ADAPT → RECHECK → NEXT/MAP |
| `classify-barrier.ts` | `src/app/flow/classify-barrier.ts` | Classifieur d'obstacle par règles (vote pondéré : raison donnée, mauvaise réponse, mots consultés) |
| `question-card.ts` | `src/app/pages/lesson/question-card.ts` | Composant du QCM : indices, « Why not this answer », retour après chaque réponse |
| `_tokens.scss` | `src/styles/_tokens.scss` | Couleurs, 3 thèmes, verre et ses replis, boutons en relief |
| `speech-contract.ts` | `src/app/shared/speech-contract.ts` | Contrat de voix partagé front/serveur ; constante `GEMINI_READING` (voix et style) |
| `narrate-handler.ts` | `supabase/functions/narrate/handler.ts` | Fonction `narrate` : validation, quota, choix du fournisseur |
| `narrate-gemini-voice.ts` | `supabase/functions/narrate/gemini-voice.ts` | Appel Gemini TTS (style, pauses, repères de phrase) |
| `demo-audio.json` | `src/app/core/demo-audio.json` | Manifeste des 21 enregistrements de démo (voix, empreinte SHA-256 du texte et du fichier, repères) |
| `env.example.txt` | `.env.example` | Liste des variables de configuration, **toutes vides** (aucun `config.json` n'existe dans le dépôt). Les vraies valeurs sont dans les secrets GitHub et Supabase |

La clé Gemini n'existe que dans les secrets Supabase (`GEMINI_API_KEY`) : elle n'est dans aucun fichier du dépôt ni du bundle.
