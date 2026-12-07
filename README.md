# Kaléidoscope sonore

Une page web interactive : dessinez à la souris ou au doigt, le tracé est reproduit en symétrie radiale et chaque mouvement joue une note (gamme pentatonique).

## Lancer

Aucune installation : ouvrez `index.html` dans un navigateur récent.

## Commandes

| Touche | Action |
| ------ | ------ |
| `C` | Effacer le dessin |
| `S` | Enregistrer en PNG |
| `M` | Activer / couper le son |
| `2`–`9` | Choisir le nombre d'axes de symétrie |

Le panneau du bas permet aussi de régler la symétrie (2 à 16), la taille du pinceau, la couleur (arc-en-ciel ou fixe) et l'effet miroir.

## Fonctionnement du son

- Plus le tracé est proche du centre, plus la note est aiguë (3 octaves à partir de sol 3).
- La position horizontale règle le panoramique stéréo.
- Un pinceau épais (> 10) utilise un timbre triangle au lieu d'une sinusoïde.

## NZIMBU (`nzimbu/index.html`)

Application personnelle indépendante (page `index.html`, animations dans `fx.js`, fichiers d'installation hors ligne). Les montants sont saisis en dollars (USD) et convertis automatiquement en francs congolais (taux en ligne, modifiable à la main). Fonctions : suivi des entrées et sorties avec bilan et graphique mois par mois, dettes (« je dois » / « on me doit ») avec remboursements partiels, et répartition 50-30-20 automatique de chaque entrée (besoins / envies / épargne et dettes) avec l'historique des ajouts et retraits de chaque compartiment et le report d'un mois à l'autre avec catégories de dépenses personnalisables, rappels d'échéance des dettes taux de change propre à chaque opération rappel de sauvegarde et code secret à 4 chiffres, avec un ciel doré animé, des billets détourés qui défilent dans l'en-tête doré (`photos/`), des compteurs et des confettis (réglage Animation : normale, calme ou aucune) (verrouillage de l'écran, sans chiffrement des données). Interface allégée : barre de rappels repliable, bouton « + » (feuille de saisie), réglages (⚙) et sélecteur de mois ; opérations groupées par jour avec recherche et filtre, budget par jour restant, modèles d'opérations fréquentes, onglet Dépenses (dépenses notées jour par jour, où va l'argent par catégorie, graphique du mois), onglet Argent pour savoir où se trouve l'argent (portefeuilles espèces, mobile money, banque…, solde de départ, transferts entre portefeuilles, opérations de chaque portefeuille), relance WhatsApp des dettes, partage du bilan du mois et écran de bienvenue. Les données restent dans le navigateur (`localStorage`), avec export/import JSON. Installable sur téléphone et utilisable hors ligne (à servir en https ou sur localhost).

## ESENGO (`esengo/index.html`)

Registre des ventes, installations et paiements entre ESENGO TECH et CISPOLSTORE, dans le style de NZIMBU (animations de `fx.js`, code secret, installable et utilisable hors ligne) aux couleurs du logo ESENGO Tech (marine, bleu, turquoise, vert, orange, rose, violet). Reprend les règles du contrat-cadre du registre partagé : part de CISPOLSTORE sur les frais d'installation (60 %, minimum garanti), délai d'installation en heures ouvrables avec suspensions et jours fériés, pénalités de retard d'installation et de paiement, remboursements, commission d'apport sur les prospects (30 jours), garantie de main-d'œuvre, SAV, relevé mensuel validé par chaque partie, journal d'activité. Onglets Tableau, Dossiers, Argent, Prospects, SAV, Relevés, Journal ; relevé mensuel exportable en PDF (A4, résumé, validations, tableau, signatures, généré sans dépendance) ou en CSV ; réglages (⚙) pour les règles, la sauvegarde (JSON / CSV), le code secret et l'animation. Les données restent dans le navigateur (`localStorage`) : exporter chaque semaine et envoyer la copie à l'autre partie.

**Registre partagé en direct** (comme Elongo) : une fois connecté (numéro de téléphone + mot de passe, mêmes comptes que Elongo), toute modification d'un dossier, prospect, SAV, relevé ou règle est vue tout de suite par les autres utilisateurs (« 🔄 Bob a modifié … »). Le créateur du registre en est l'administrateur : il partage un code d'invitation et accepte ou refuse les demandes dans ⚙ Réglages. Hors connexion, les saisies sont gardées et envoyées au retour du réseau. Les données sont dans le projet Supabase « lisanga », dans des tables `esengo_*` (`esengo/supabase/schema.sql`). Sans configuration (`esengo/config.js` vide), l'application reste un registre local.

## CISPOLstore Business (`business/`)

Application de gestion générale (clients, stock, ventes, caisse, abonnements, mobile money et banque, etc.), installable sur Android et utilisable hors ligne. Une fois publiée sur GitHub Pages : `/business/` à la suite de l'adresse du site. Tests : `cd tests && node business/run.js`.
