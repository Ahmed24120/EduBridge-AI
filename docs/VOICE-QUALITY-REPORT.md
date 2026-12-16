# Vérification des voix et du lecteur

Essais locaux du 16 décembre 2026 sur Ubuntu, Intel Core i7-1355U, inférence CPU. Python 3.12.16, Edge-TTS 7.4.2, Piper 1.9.2. [Procédure reproductible](TTS-DEPLOYMENT.md).

## Échantillons réels

- Arabe — تساعدنا الشبكات الحاسوبية على تبادل المعلومات والموارد بين الأجهزة بطريقة منظمة وآمنة.
- Français — Un réseau informatique permet aux appareils de communiquer et de partager des ressources.
- Anglais — A computer network allows connected devices to exchange information and share resources.

Le script benchmark.py a utilisé un passage identique par langue, deux débits de synthèse et la hauteur et le gain par défaut. Les résultats Edge proviennent de measurements.json et les résultats Piper du dernier local.json après ajout de Siwis medium. Les pistes et les relevés restent dans tts/test-output, exclu de Git. Le script listening_report.py génère listen.html pour les écouter côte à côte. Les tests automatisés du produit restent indépendants de ces appels réseau.

Chaque cellule présente le débit 100 % puis 120 %. La première synthèse locale d’une voix inclut son chargement. La seconde bénéficie du cache. Le temps CPU est celui du processus, cumulé sur ses fils. La mémoire RSS inclut Python, les bibliothèques et les autres sessions en cache. Ces valeurs ne décrivent pas les machines de Microsoft. Les mesures excluent la découverte du catalogue et le décodage de vérification.

| Voix | Génération (s) | Durée du son (s) | Octets | CPU Piper (s) | RSS Piper (Mio) | Pistes avec repères sur 2 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| ar-EG-SalmaNeural | 2.709 / 2.728 | 8.784 / 7.32 | 52704 / 43920 | — | — | 1 |
| ar-EG-ShakirNeural | 11.127 / 3.216 | 7.2 / 6.0 | 43200 / 36000 | — | — | 0 |
| ar-SA-HamedNeural | 3.129 / 2.659 | 8.208 / 6.84 | 49248 / 41040 | — | — | 2 |
| ar-SA-ZariyahNeural | 3.191 / 2.971 | 8.52 / 7.104 | 51120 / 42624 | — | — | 2 |
| ar_JO-clartts-medium | 2.722 / 0.526 | 7.21 / 6.827 | 317996 / 301100 | 7.625 / 5.086 | 348 / 393 | 2 |
| en-US-AriaNeural | 1.562 / 1.647 | 6.168 / 5.136 | 37008 / 30816 | — | — | 2 |
| en-US-GuyNeural | 1.912 / 1.928 | 5.784 / 4.824 | 34704 / 28944 | — | — | 2 |
| en-US-JennyNeural | 1.641 / 1.683 | 5.928 / 4.944 | 35568 / 29664 | — | — | 2 |
| en_US-joe-medium | 0.685 / 0.355 | 5.48 / 4.957 | 241708 / 218668 | 1.006 / 0.641 | 589 / 595 | 2 |
| en_US-ljspeech-medium | 0.765 / 0.314 | 5.666 / 5.097 | 249900 / 224812 | 1.022 / 0.567 | 549 / 552 | 2 |
| fr-FR-YvesNeural | 2.315 / 2.421 | 5.04 / 4.2 | 30240 / 25200 | — | — | 2 |
| fr-FR-YvetteNeural | 1.701 / 1.63 | 5.4 / 4.512 | 32400 / 27072 | — | — | 2 |
| fr_FR-gilles-low | 0.703 / 0.229 | 5.344 / 4.848 | 235714 / 213840 | 0.948 / 0.411 | 540 / 542 | 2 |
| fr_FR-siwis-low | 0.588 / 0.128 | 5.008 / 4.64 | 220896 / 204668 | 0.728 / 0.234 | 513 / 531 | 2 |
| fr_FR-siwis-medium | 0.537 / 0.227 | 4.656 / 4.122 | 205356 / 181804 | 0.804 / 0.412 | 539 / 541 | 2 |

FFmpeg a décodé les 30 fichiers de 15 configurations vocales et détecté du signal dans chacun. Le débit supérieur a raccourci les 15 enregistrements. Le maximum mémoire du processus pendant le dernier essai Piper était de 659 Mio. La génération Edge a varié de 1,562 à 11,127 secondes, y compris les aléas réseau. Deux mesures par voix ne constituent pas un test de charge ou une garantie de stabilité.

27 pistes possédaient des repères de phrase acceptés. Les deux essais Shakir et l’essai Salma à 120 % n’avaient aucun intervalle retenu par le validateur. Les versions low de Gilles et Siwis ont émis un avertissement sur le tilde combinant de nasalisation. Le dictionnaire du modèle Siwis medium contient ce signe et la même phrase n’a plus produit l’avertissement. Ce contrôle technique justifie le choix par défaut sans prouver la prononciation.

## Mise en situation

- verify_local.py a bloqué les connexions et résolutions réseau Python pendant le chargement des modèles et la synthèse. La piste trilingue mixed-piper.wav respecte l’ordre arabe, français, anglais. Les trois intervalles mesurés étaient 0–7 268, 7 268–11 854 et 11 854–17 380 ms, pour une durée vérifiée de 17 380 ms. Ce test concerne l’hôte Piper.
- Le service local a également produit mixed-edge.mp3 à partir des trois phrases et des voix Hamed, Yvette et Jenny. FFmpeg a mesuré 19,536 s pour 117 216 octets. Les intervalles transmis étaient 100–8 188, 8 308–13 596 et 13 708–19 520 ms. Les pauses sans repère restent sans surlignage.
- Dans Chrome à 360 px, tests/neural-audio.cjs a utilisé dix répétitions de chaque phrase pour rendre possible une pause à 35 s. Après changement de page et rechargement, les trois WAV ont repris à 35 s à la précision du curseur près (écart observé de 0 à 0,1 s). Restart est revenu au début. Une seule requête de synthèse par langue. L’aperçu anglais Jenny a produit un vrai MP3. Un échec Edge simulé sur la prévisualisation française a préparé le WAV Piper et attendu une confirmation avant lecture.
- tests/learning-engine.cjs utilise des fournisseurs simulés et un MP3 de 45 s pour exercer aussi les corrections, le chat et les préférences. Les 48 états contrôlés couvrent les largeurs 360 et 1280 px, les thèmes clair, sombre et contraste élevé et le mouvement réduit. Aucun débordement, exception de page ou échec des règles axe exécutées. Une vérification humaine au lecteur d’écran reste à faire.

## Écoute humaine en attente

Aucune voix n’a reçu de note perceptive. La présence de signal et le décodage ne mesurent ni la clarté, ni le naturel, ni la justesse du vocabulaire. Dans listen.html, écouter les deux débits dans un ordre alterné, avec une personne compétente dans la langue. Vérifier les groupes « الشبكات الحاسوبية » et « المعلومات والموارد », les nasales de « informatique » et « communiquer », puis l’accentuation de « connected devices » et « exchange information ». Comparer les pauses, l’intelligibilité et la fatigue sur un passage de cours plus long. Consigner la voix, le débit, le mot concerné et l’observation avant de modifier les choix pédagogiques.
