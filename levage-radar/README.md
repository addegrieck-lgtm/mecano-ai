# MECHANICAL INSPECTOR

Application web progressive (PWA) d'aide à l'inspection mécanique : entreprises et établissements, missions (VGP, MES, RES, inspection), fiches par équipement, checklists, observations, essais, documentation constructeur, planning, tournée, exports.

Outil de travail personnel : les documents produits sont des **documents de travail**, pas des rapports officiels. Aucune affiliation avec un organisme de contrôle.

## Accès

L'application est protégée par un digicode unique, vérifié **côté serveur**. Le code n'est écrit nulle part dans ce dépôt (public) : il est lu dans la variable d'environnement `APP_PIN`.

## Déploiement (Vercel)

Projet Vercel existant, *Root Directory* = `levage-radar`. Variables d'environnement à définir (Production) :

| Variable | Obligatoire | Rôle |
|---|---|---|
| `APP_PIN` | oui | Le digicode (4 à 8 chiffres). Sans lui, l'accès est refusé. |
| `SESSION_SECRET` | recommandé | Chaîne aléatoire longue servant à signer le cookie de session. |
| `DATABASE_URL` | facultatif | Base Postgres (ex. Neon) pour la synchronisation chiffrée entre appareils. Sans elle, les données restent sur l'appareil. |

Après modification des variables, redéployer.

## Développement

```bash
npm install
APP_PIN=<code de test> npm run dev     # base en mémoire (PGlite) en local
npx tsc -b                             # typage
npx vitest run                         # tests unitaires
npx vite build && npx playwright test --trace off   # parcours de bout en bout (code fictif)
```

## Confidentialité

- Données stockées localement (IndexedDB), utilisables hors connexion.
- Synchronisation : contenu chiffré sur l'appareil (AES-GCM, clé dérivée du digicode) ; le serveur ne voit pas les données en clair.
- Aucun envoi automatique à une IA externe : les fonctions d'IA sont désactivées par défaut et demandent un consentement explicite (fournisseur local Ollama ou API Anthropic avec votre clé).
- Carte et géocodage (OpenStreetMap / Nominatim / OSRM) uniquement à la demande.
