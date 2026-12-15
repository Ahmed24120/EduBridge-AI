# Soumission : script vidéo (≤ 3 min) et checklist Devpost

> Pour l'équipe. Le texte à dire est en anglais (comme l'interface). Ne montrer que ce qui marche vraiment, sans chiffre inventé.

## Script vidéo (≈ 2 min 50)

Préparer avant d'enregistrer : le site déployé ouvert sur `/`, thème clair, aide = Arabic, une photo nette d'une page de cours (sans visage ni nom), un texte collé déjà essayé une fois (il sera servi par le cache, donc rapide). Couper les notifications.

| Temps | À l'écran | À dire |
|---|---|---|
| 0:00–0:20 | Page d'accueil, titre « Find where the lesson stops making sense. » | "When a student doesn't understand a lesson, most tools change everything the same way. EduBridge AI finds *where* understanding breaks, guesses *why*, and changes only that part." |
| 0:20–0:45 | `/start` → « The water cycle » (démo) → section 1, cliquer un mot → bulle en arabe | "Every word can be explained in the student's own language. Looking up a word is also a signal: it tells us what might be hard." |
| 0:45–1:15 | « Check my understanding » → choisir une mauvaise réponse → écran d'adaptation avec badge | "Each wrong answer is linked to a type of barrier: hard words, language, a missing step, or too much at once. This is a hypothesis, not a diagnosis…" |
| 1:15–1:35 | « Try again » → bonne réponse → « Barrier cleared » | "…and the next question checks it. If it's still hard, we try another strategy." |
| 1:35–2:05 | `/start` → « Import a PDF or photo » → photo → texte dans la zone + note « Check the text… » → « Start this lesson » | "Students can bring their own lesson: paste it, or take a photo. The text stays editable, because photos can be misread. Nothing from the file is stored." |
| 2:05–2:25 | Cours en arabe (RTL) ou colonne traduction côte à côte | "Arabic, French and English, with correct right-to-left layout and the right language for screen readers." |
| 2:25–2:40 | Carte des obstacles + Réglages (taille, thème contraste élevé) | "At the end, a barrier map shows which sections were hard and whether the barrier was cleared. It stays on the device." |
| 2:40–2:55 | Retour accueil | "EduBridge AI: find the exact point where a lesson stops making sense, and remove the barrier." |

Si l'IA est lente pendant l'enregistrement : couper l'attente au montage, ou montrer seulement le Demo mode (il ne dépend d'aucun réseau).

## Checklist Devpost

- [ ] Lien public du site (Netlify, étape 13) qui s'ouvre sur un téléphone et un ordinateur.
- [ ] `ALLOWED_ORIGINS` (secret Supabase) = l'adresse Netlify, puis un texte collé testé sur le lien public.
- [ ] Vidéo ≤ 3 min, publique ou non répertoriée, son audible, sous-titres si possible.
- [ ] Lien du repo GitHub public, README à jour (problème, pour qui, How it works, AI usage, outils, lancer en local).
- [ ] Section « AI usage » relue par toute l'équipe.
- [ ] Traductions FR/AR des cours de démo et glossaire relus par un membre arabophone / francophone.
- [ ] Test avec un vrai lecteur d'écran (VoiceOver : Cmd + F5 sur Mac) : accueil → cours de démo → question → adaptation → carte.
- [ ] Ancienne clé Gemini supprimée dans AI Studio.
- [ ] Submission ID `RYZE-MZBVGB`, piste Accessible Education, catégorie Undergraduate.
- [ ] Soumettre avant le **vendredi 18 décembre 07:45 (heure de Nouakchott)** ; objectif : jeudi 17 au soir.
