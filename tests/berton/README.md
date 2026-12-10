# Tests de Berton

```bash
cd tests && npm install && npx playwright install chromium && node berton/run.js
```

- `node berton/run.js chat` : seulement les fichiers dont le nom contient un des mots. `VERBOSE=1` affiche toutes les sorties ; `CHROMIUM_PATH=/chemin/chromium` pour un Chromium déjà installé.
- `00-static` : les trois versions sont complètes (logo, icônes, manifeste), service worker, clés de stockage propres, aucune ressource externe, aucun `innerHTML`, workflows.
- `brands` : sélecteur de version, nom / couleurs / manifeste de chaque version, mémoire séparée par version.
- `chat` : premier lancement, groupes, messages (texte affiché comme texte), pièces jointes (photo, audio, vidéo, fichier), message vocal avec micro simulé, suppression, rechargement.
