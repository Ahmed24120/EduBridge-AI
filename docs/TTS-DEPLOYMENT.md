# Installation locale et hébergement de la voix

## Ubuntu, sans compte de synthèse

Exécuter depuis la racine du dépôt. La configuration vérifiée utilise Python 3.12 via uv, Node 22.22.3, un CPU Intel x86-64 et aucun GPU. Installer uv ou utiliser un environnement python3.12 -m venv avec pip. FFmpeg, Chrome et Poppler servent aux vérifications. Le service lui-même n’exécute aucune commande système de conversion.

```sh
uv venv --python 3.12 tts/.venv
uv pip install --python tts/.venv/bin/python -r tts/requirements-dev.txt
tts/.venv/bin/python tts/install_voices.py ar_JO-clartts-medium fr_FR-siwis-medium en_US-ljspeech-medium
```

Le premier affichage liste les fiches issues du [registre Piper](https://huggingface.co/rhasspy/piper-voices/blob/main/voices.json). Sans noms, le script énumère toutes les voix des trois langues. Vérifier le [tableau des licences](TTS-COMPARISON.md) et chaque fiche avant installation et distribution. Après examen, installer les trois modèles choisis, environ 190 Mo au total. Le téléchargement explicite vérifie taille et empreinte MD5 publiées dans le registre. Le répertoire par défaut est tts/models. Définir PIPER_MODEL_DIR de la même façon lors de l’installation et du lancement pour le déplacer.

```sh
tts/.venv/bin/python tts/install_voices.py --install ar_JO-clartts-medium fr_FR-siwis-medium en_US-ljspeech-medium
tts/.venv/bin/python -m uvicorn service:app --app-dir tts --host 127.0.0.1 --port 8765 --no-proxy-headers --no-access-log
```

Dans un autre terminal, installer les dépendances Angular avec npm ci sur une installation neuve, puis lancer npm start. Ouvrir [EduBridge](http://localhost:4200/settings). Dans Voice preview, choisir Piper pour lire avec la machine locale. La liste des voix est alimentée par les fichiers réellement présents. Les autres modèles utilisés pour le comparatif sont optionnels.

```sh
curl --fail 'http://127.0.0.1:8765/health?provider=piper'
curl --fail 'http://127.0.0.1:8765/voices?provider=edge'
curl --fail http://127.0.0.1:8765/capabilities
```

La commande Edge consulte un service Microsoft externe. Un échec n’empêche pas Piper de fonctionner. En local, les seuls sites autorisés sont localhost et 127.0.0.1 sur le port 4200 en HTTP. Le client réseau et le nom d’hôte du service doivent être locaux. Ne pas publier ce mode sur un réseau, derrière un tunnel ou un proxy. Ne pas activer la confiance dans les en-têtes de transfert. Le service n’a besoin d’aucune clé vocale et reste séparé de Gemini.

## Tests

```sh
tts/.venv/bin/python -m pytest -q tts
tts/.venv/bin/ruff check tts/*.py
tts/.venv/bin/python tts/verify_local.py
tts/.venv/bin/python tts/benchmark.py --local
tts/.venv/bin/python tts/benchmark.py
tts/.venv/bin/python tts/listening_report.py
npm test -- --watch=false
npm run test:functions
npm run lint
npm run build
```

La commande sans --local envoie les seules phrases publiques du rapport à Edge. Le test local active une garde sur les connexions Python et vérifie les trames d’un WAV en trois langues. Les fichiers générés restent sous tts/test-output, ignoré par Git. Ouvrir listen.html dans un navigateur pour comparer les fichiers à deux débits.

Avec l’application et le service en marche, installer les outils de navigateur dans un dossier temporaire. Le premier parcours simule les fournisseurs. Le second nécessite les trois modèles locaux et la voix Edge Jenny disponible. Il envoie uniquement la phrase anglaise publique à Edge, puis simule une panne en bloquant l’appel en ligne suivant.

```sh
qa_dir=$(mktemp -d)
npm install --prefix "$qa_dir" playwright-core axe-core pdfkit
NODE_PATH="$qa_dir/node_modules" node tests/learning-engine.cjs
NODE_PATH="$qa_dir/node_modules" node tests/neural-audio.cjs
```

## Production avec Supabase

Les fonctions Deno ne chargent ni Python ni ONNX. En production Angular appelle la fonction narrate du projet configuré. La publication nécessite une machine CPU accessible au serveur Supabase. Une machine de l’établissement ou un serveur existant peut convenir. Un conteneur sur un fournisseur tiers peut entraîner des coûts de calcul, stockage, bande passante ou maintien en veille. Aucun hébergement n’a été acheté, créé ou publié.

1. Examiner les licences et les règles d’utilisation du service en ligne. Installer tts/requirements.txt et les seules voix autorisées. Monter les modèles en lecture seule. Prévoir initialement deux cœurs et 2 Gio de RAM par processus, puis mesurer avec les vrais documents. Les échantillons courts ont atteint 659 Mio de mémoire résidente maximale côté Piper. Une phrase longue peut demander davantage. Doubler les processus multiplie caches et limites.
2. Définir TTS_SERVICE_TOKEN dans le gestionnaire de secrets de l’hôte. Utiliser au moins 32 octets aléatoires, partagés uniquement avec la fonction narrate. Ce secret interne protège le réseau entre services et ne donne accès à aucun fournisseur vocal. Le configurer **avant** tout proxy ou exposition réseau. Avec ce jeton, tout appel au service exige Authorization Bearer. Conserver le port privé, les limites de taille, un frontal HTTPS et des règles réseau qui restreignent l’accès à la passerelle. Ne jamais publier une instance de développement derrière un proxy local.
3. Ajouter dans les secrets Supabase le même TTS_SERVICE_TOKEN et TTS_SERVICE_URL, origine HTTPS du service, sans chemin. Conserver IP_HASH_SALT, ALLOWED_ORIGINS limité aux origines réelles et les plafonds existants. Les métadonnées et la génération transitent par le même compteur. Ne changer ni fournisseur ni modèle pédagogique. Aucun secret vocal ou de passerelle ne va dans Angular.
4. Synchroniser les schémas avec npm run functions:sync et tester. Déployer avec `npx supabase functions deploy narrate --no-verify-jwt` dans le projet prévu, puis publier le client compilé. L’absence de JWT élève suit le modèle public du dépôt. Contrôler CORS, les quotas, le transfert de X-Audio-Cues et les plafonds de durée et de taille de l’hébergeur. Les offres peuvent limiter les gros WAV. Aucun changement SQL.
5. Tester la fermeture de l’accès direct, la reprise et le repli avant ouverture. En cas d’incident, retirer l’accès à la synthèse ou restaurer ensemble les versions compatibles du service, de la fonction et du client. La lecture de l’appareil et les exercices embarqués restent accessibles.

**Limite hors connexion.** Piper n’a besoin d’aucun service d’inférence externe après installation. Un Piper distant exige une connexion à son hôte. Le chargement initial du site, les fonctions de cours en ligne et un navigateur totalement hors réseau sont des questions distinctes. Aucune promesse de fonctionnement complet hors ligne du site.
