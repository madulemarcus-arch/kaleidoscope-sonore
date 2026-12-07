# Tests de ESENGO

```bash
cd tests && npm install && npx playwright install chromium && node esengo/run.js
```

- `node esengo/run.js calc lock` : seulement les fichiers dont le nom contient un de ces mots. `VERBOSE=1` affiche toutes les vérifications ; `CHROMIUM_PATH=/chemin/chromium` pour un Chromium déjà installé.
- `00-static` : fichiers du service worker et du manifeste, clés de stockage propres, aucune ressource externe, règles par défaut de l'Annexe 2, workflows.
- `calc` : arithmétique du contrat (part, minimum, délai en heures ouvrables, dimanche, suspensions, pénalités et plafond, paiement, garantie, remboursements, refus), horloge figée au 7 décembre 2026.
- `flow` : prospects et commission, cycle d'un dossier, cartes, recherche et filtres, SAV, relevé et CSV, réglages et journal, annulation, rechargement, export / import.
- `lock` : code secret (activation, verrouillage, mauvais code, changement, retrait, temps d'attente).
- `pdf` : export PDF du relevé (structure et table `xref`, accents, montants, signatures, pagination sur 71 dossiers, relecture par `pdftotext` si disponible).
- `sync` : registre partagé avec le faux serveur de démonstration (deux personnes dans un même navigateur) : inscription, création et demande d'accès par code, validation par l'administrateur, changements en direct dans les deux sens, notification, ajout hors connexion envoyé plus tard, un dossier = une ligne, déconnexion et reconnexion.
