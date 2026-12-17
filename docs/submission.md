# Soumission : script vidéo (≤ 3 min) et checklist Devpost

> Pour l'équipe. Le texte à dire est en anglais (comme l'interface). Ne montrer que ce qui marche vraiment, sans chiffre inventé.

**Phrase du produit (la même partout : PROJECT.md, README, Devpost, vidéo) :** *EduBridge AI finds the exact point where a student stops understanding a lesson, figures out why, and re-teaches that part in the way that removes the barrier.*

## Script vidéo (≈ 2 min 50)

Préparer avant d'enregistrer : le site déployé ouvert sur Learn (`/`), thème clair, langue d'aide = Arabic (réglage « My language »), une photo nette d'une page de cours (sans visage ni nom), un texte collé déjà essayé une fois (il sera servi par le cache, donc rapide). Couper les notifications. Sur un téléphone ou en largeur 360 px : la barre de navigation est en bas.

| Temps | À l'écran | À dire |
|---|---|---|
| 0:00–0:20 | Learn : titre, carte « Bring your own lesson », barre de navigation | "When a student doesn't understand a lesson, most tools change everything the same way. EduBridge AI finds the exact point where a student stops understanding a lesson, figures out why, and re-teaches that part in the way that removes the barrier." |
| 0:20–0:45 | Cours de démo « The water cycle » → « Bite 1 of 4 · about 1 min », cliquer un mot → bulle en arabe | "A lesson is shown one small bite at a time. Every word can be explained in the student's own language, and looking a word up is also a signal." |
| 0:45–1:15 | « Check my understanding » → « Show a hint » → mauvaise réponse → « Why not this answer » + écran d'adaptation avec badge | "A hint helps without giving the answer. A wrong answer is explained, and linked to a type of barrier: hard words, language, a missing step, or too much at once. This is a hypothesis, not a diagnosis…" |
| 1:15–1:35 | « Try again » → bonne réponse → « Barrier cleared · You got past it » | "…and the next question checks it. If it's still hard, we try another strategy." |
| 1:35–2:05 | Learn → « Start a lesson » → « Import a PDF or photo » → photo → texte dans la zone + note « Check the text… » → « Start this lesson » | "Students can bring their own lesson: paste it, or take a photo. The text stays editable, because photos can be misread. Nothing from the file is stored." |
| 2:05–2:25 | Words : mots gardés, « Review my words » → « Show answer » → « Yes, I remember » | "Words they looked up are kept on the device, with a simple review that brings a word back after 1, 3 and 7 days. No account, no points." |
| 2:25–2:40 | Fin de leçon : « This lesson in 3 lines » ; Insights ; Learn : « Continue where you left off » | "At the end, a short summary. Insights shows what was hard and what the student got past, with no score. Tomorrow, Learn shows one next step." |
| 2:40–2:55 | Retour à Learn | "EduBridge AI finds the exact point where a student stops understanding a lesson, figures out why, and re-teaches that part in the way that removes the barrier." |

**Option : le mode hors ligne (≈ 20 s, à glisser avant la fin).** Avoir ouvert le site **une fois avec internet** avant (sinon le mode hors ligne n'existe pas). Montrer : Settings → « Offline ready » ; puis **mode avion** (ou Chrome → onglet Network → Offline) ; recharger : le site s'ouvre ; bandeau « You're offline. You can review what's saved on this device. » ; ouvrir Review : les questions à revoir et les mots sont là ; ouvrir Start : le bouton est grisé avec la raison « Needs internet. You can open a saved lesson or a demo lesson instead. » ; rouvrir le Wi-Fi : « You're back online. ». Texte à dire : "Without internet, a student can still review what is saved on the device. What needs the AI says so, and nothing is lost." Ne pas dire que tout marche hors ligne : nouveaux cours, questions à l'IA et nouvelle voix demandent internet.

Si l'IA est lente pendant l'enregistrement : couper l'attente au montage, ou montrer seulement le Demo mode (il ne dépend d'aucun réseau). Ne pas montrer « Listen » si l'appareil n'a pas de voix arabe : l'app l'indique honnêtement, mais ce n'est pas un bon plan de vidéo.

## Checklist Devpost

- [ ] Lien public du site (Cloudflare Pages : https://edubridge-ai.pages.dev) qui s'ouvre sur un téléphone et un ordinateur.
- [ ] `ALLOWED_ORIGINS` (secret Supabase) contient `https://edubridge-ai.pages.dev`, puis un texte collé testé sur le lien public.
- [ ] Vidéo ≤ 3 min, publique ou non répertoriée, son audible, sous-titres si possible.
- [ ] Lien du repo GitHub public, README à jour (problème, pour qui, How it works, AI usage, outils, lancer en local).
- [ ] Section « AI usage » relue par toute l'équipe.
- [ ] Traductions FR/AR des cours de démo et glossaire relus par un membre arabophone / francophone.
- [ ] Test avec un vrai lecteur d'écran (VoiceOver : Cmd + F5 sur Mac) : Learn → cours de démo → question (avec indices) → adaptation (« Why not this answer ») → fin → Insights → Words → révision.
- [ ] Écouter « Listen » sur un téléphone, en anglais, français et arabe (voix de l'appareil) ; noter ce qui manque.
- [ ] Mode hors ligne (voir `docs/PLAN-OFFLINE.md`) : ouvrir le site en ligne, puis mode avion sur un iPhone avec Safari (recharger, Review, Start), « Ajouter à l'écran d'accueil », VoiceOver sur le bandeau « You're offline », et une vraie mise à jour (déployer un commit pendant qu'un onglet est ouvert : bandeau « A new version is ready. »).
- [ ] Ancienne clé Gemini supprimée dans AI Studio.
- [ ] Submission ID `RYZE-MZBVGB`, piste Accessible Education, catégorie Undergraduate.
- [ ] Soumettre avant le **vendredi 18 décembre 07:45 (heure de Nouakchott)** ; objectif : jeudi 17 au soir.

## Outils et fonctions à citer (mise à jour du mode hors ligne)

- Angular Service Worker (`@angular/service-worker`) : cache des fichiers de l'application et des enregistrements de démo, jamais des réponses de l'IA ni des données de l'élève ; manifeste `manifest.webmanifest` ; mises à jour avec bandeau « Reload » ; sortie de secours `/?reset-offline=1`.
- Mode hors ligne limité à la révision (PROJECT.md §4 ligne 28) : bandeau de connexion, actions qui demandent l'IA désactivées avec la raison, lot de fichiers qui se met en pause et reprend tout seul.
- Tests : `npm run test:offline` et `npm run test:offline-update` (vrais Chromium et WebKit sur un build de production avec les en-têtes Cloudflare).
