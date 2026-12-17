# Problèmes connus, risques, non testé (17 décembre 2026)

## Cassé ou incomplet

| Problème | Effet | Où | Que faire |
|---|---|---|---|
| Le site public n'a pas le travail de la branche `hadrami` | https://edubridge-ai.pages.dev sert `main` (`98b9233`) : pas de leçon arabe, pas de verre, pas de repli visible vers la voix de l'appareil, README sans « Limits » | Git | Fusionner `hadrami` dans `main` **après** l'accord écrit de hadrami (et de la propriétaire pour le design) ; la CI publie ensuite toute seule |
| Voix Gemini : comparaison des voix et rendu des leçons de démo **non faits** | Les 12 essais de voix de la nuit du 17 déc. ont été refusés (429 « Audio limit reached » ou 503) ; les démos gardent les enregistrements Piper | Étape 63 | Après 08:00 (Nouakchott, remise à zéro du quota gratuit) : `node scripts/render-demo-audio.mjs` (27 appels), écouter, committer |
| Leçon arabe sans enregistrement préparé | « Listen » demande la voix Gemini (quota), sinon la voix de l'appareil | Étape 65 | Même script que ci-dessus |
| Nouveau style de voix non déployé | `narrate` en ligne utilise encore l'ancien style | Supabase | `npx supabase functions deploy narrate --project-ref gtmxwdoscijeurysabpe` (action humaine) |

## Risques pendant la démo

- **Gemini gratuit lent ou saturé** : analyse jusqu'à ≈ 90 s puis échec (vu le 15 déc.), adaptation jusqu'à 76 s, assistant une fois 61 s. L'élève voit un message calme et peut prendre une démo. Les leçons de démo ne dépendent pas de l'IA.
- **Quotas** : un seul compteur pour les 7 fonctions : 40 appels par visiteur et par heure, 200 par jour pour toute l'app. Un appel est compté avant d'appeler l'IA (un échec compte aussi). Les limites gratuites de Google ne sont pas publiées dans sa documentation (elles sont dans le tableau AI Studio du projet) et se remettent à zéro à minuit heure du Pacifique (08:00 à Nouakchott). Proposition (non appliquée, action humaine) : `npx supabase secrets set LLM_DAILY_CAP=1000 --project-ref gtmxwdoscijeurysabpe`.
- **L'IA peut se tromper** : questions, traductions, explications et texte lu sur une photo peuvent contenir des erreurs (un exemple faux a déjà été vu, le prompt a été corrigé).
- **Hors ligne** : marche seulement si le site a été ouvert une fois avec internet **et** que Settings affiche « Offline ready ». Si le réseau coupe avant, les pages ne s'ouvrent pas. Safari peut effacer les données après une semaine sans visite.
- **Sur téléphone**, un bouton peut être partiellement sous la barre d'action collée en bas à certaines positions de défilement (déjà vu en v3 ; corrigé pour la position de départ de la leçon à l'étape 67).

## Non testé, à vérifier par un humain

1. Lecteur d'écran réel (VoiceOver, NVDA ou TalkBack) sur tout le parcours, y compris l'interrupteur (case à cocher dessinée en interrupteur) et le bandeau hors ligne.
2. Safari sur un vrai iPhone : flou (`-webkit-backdrop-filter`), audio (déverrouillage par un son muet en `blob:`), mode avion, « Ajouter à l'écran d'accueil ».
3. Écoute humaine des voix (Gemini, Piper, voix de l'appareil) en anglais, français et arabe.
4. Relecture par un arabophone et un francophone : traductions des leçons de démo, glossaire (31 mots), **leçon arabe** (écrite avec l'IA).
5. Un vrai téléphone modeste (la fluidité n'a été mesurée qu'en émulation).
6. Accord de la propriétaire sur le design v4/v4.1 (verre, relief sur tous les boutons, petites animations), qui contredit sa refonte v2.
7. Une vraie mise à jour du Service Worker pendant qu'un onglet est ouvert (simulée seulement).
8. Ancienne clé Gemini (apparue dans une conversation le 15 déc.) à supprimer dans AI Studio.
9. Vidéo et soumission Devpost.

## Particularités de l'environnement de test

- `npm run test:browser` sous Windows : `CHROME_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe"` (sinon le script cherche `/usr/bin/google-chrome`).
- `tests/neural-audio.cjs` demande le service Python Piper local : non lancé.
- `npm run test:offline` n'a pas été relancé le 17 déc. (vert le 16 déc.).

## Contrôle des secrets de ce dossier

Deux contrôles, lancés le 17 décembre sur tout `docs/review-pack/` :

1. Valeurs de clés (motifs d'une vraie clé Google, OpenAI, JWT ou clé privée) :
   `grep -rIEn "AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9_-]{20,}|eyJ[A-Za-z0-9_-]{20,}\.|-----BEGIN" docs/review-pack`
   → **aucun résultat**.
2. Mots larges demandés (`AIza`, `sk-`, `eyJ`, `SECRET`, `service_role`) :
   `grep -rIEn "AIza|sk-|eyJ|SECRET|service_role" docs/review-pack`
   → seulement des faux positifs : « sk- » dans les noms `ask-dock` et `ask-hidden`, et la ligne de commande ci-dessus. Aucune clé, aucun jeton.

`07-KEY-CODE/env.example.txt` ne contient que des noms de variables, toutes vides. Les captures montrent seulement du contenu de démo, sans nom, visage ni donnée personnelle ; l'app n'affiche jamais de clé.
