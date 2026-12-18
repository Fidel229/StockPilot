# StockPilot — Gardez le contrôle sur votre stock.

Application web complète de gestion de stock pour commerçants et PME : produits, catégories, fournisseurs, entrées/sorties, ajustements d'inventaire, historique inaltérable, alertes, rapports (PDF / Excel / CSV) et gestion d'équipe, avec isolation multi-entreprises.

L'application est actuellement **en ligne localement** (build de production servi par Express) :

> **http://localhost:3001**

Données de démonstration **remises à zéro** : entreprise fictive **TechZone Bénin** (Cotonou), 13 produits, 194 unités, 2 773 000 FCFA de stock, aucune opération de test.

## Comptes de démonstration

| Rôle | E-mail | Mot de passe | Accès |
| --- | --- | --- | --- |
| Administrateur | `admin@stockpilot.demo` | `Admin123!` | Accès complet (produits, catégories, fournisseurs, ajustements, équipe, paramètres, rapports) |
| Gestionnaire | `gestion@stockpilot.demo` | `Gestion123!` | Consultation + entrées/sorties + rapports ; actions d'administration refusées (403) |

Sur la page de connexion, le bouton **« Administrateur »** (section « Essayer la démo ») ouvre une session avec le compte admin.

## Lancer / arrêter / réinitialiser

```powershell
cd "C:\Users\ADMIN\Documents\Projet par défaut\stockpilot"

npm.cmd run build      # construit le frontend dans dist/
npm.cmd start          # démarre l'API + le frontend sur http://localhost:3001 (PORT pour changer)
npm.cmd run seed       # réinitialise la base de démonstration (opérations comprises)
npm.cmd run dev        # mode développement : API (3001) + Vite (5173)
npm.cmd run test:api   # suite d'intégration API (base temporaire isolée, port 3199)
```

### Démarrage fiable sous Windows (recommandé)

Double-cliquez sur **`demarrer-stockpilot.cmd`** : le script vérifie que le serveur tourne, le démarre si besoin (via le Planificateur de tâches Windows) puis ouvre le navigateur sur http://localhost:3001. Pour l'arrêter : **`arreter-stockpilot.cmd`**.

Le serveur est enregistré comme tâche planifiée Windows **« StockPilot »** :

- démarrage automatique à l'ouverture de session ;
- le processus survit à la fermeture du terminal ou de l'éditeur ;
- redémarrage automatique (3 tentatives) en cas d'arrêt inattendu ;
- vérification manuelle : `Get-ScheduledTask -TaskName StockPilot` ;
- suppression de l'auto-démarrage : `Unregister-ScheduledTask -TaskName StockPilot -Confirm:$false`.

Si une page ne se recharge pas, vérifiez que le port 3001 écoute :

```powershell
Get-NetTCPConnection -LocalPort 3001 -State Listen
Get-Content data\server.log.err -Tail 20
```

En PowerShell, utilisez `npm.cmd` (et non `npm`).

## Fonctionnalités

- **Authentification & sécurité** : inscription, connexion, déconnexion, mot de passe oublié/réinitialisation, changement de mot de passe, profil, préférences de notifications. Mots de passe hachés (scrypt), sessions en cookie `httpOnly`, jetons hachés en base, expiration 7 jours, limitation de débit, contrôle d'origine sur les requêtes mutantes.
- **Rôles** : `admin` (tout) et `manager` (lecture + entrées/sorties + rapports). Toute action d'administration est refusée côté serveur (403), pas seulement masquée dans l'interface.
- **Multi-entreprises** : chaque société ne voit et ne modifie que ses propres données (produits, catégories, fournisseurs, utilisateurs, notifications, rapports). Les accès croisés renvoient 404.
- **Produits** : SKU unique par entreprise, catégorie, fournisseur, emplacement, image, prix d'achat/vente, marge, seuil d'alerte, statut (`ok`, `low`, `out`, archivé). Archivage/restauration, suppression protégée (archivage si des mouvements existent).
- **Mouvements de stock** : entrée (avec fournisseur et prix d'achat), sortie (motif, contrepartie), ajustement d'inventaire (admin). Quantités entières positives, stock jamais négatif (refus 409), date non future. Coût d'achat moyen pondéré recalculé à chaque entrée ; réévaluation tracée si le prix d'achat est modifié. Les mouvements sont **immuables** (PUT/PATCH/DELETE → 405).
- **Historique** : journal complet filtrable (recherche, type, produit, utilisateur, période), chaîne `qty_before → qty_after` cohérente, pagination.
- **Alertes & notifications** : stock faible, rupture, entrées, sorties ; préférences par utilisateur ; lecture / tout marquer comme lu ; cloche + centre de notifications.
- **Tableau de bord** : indicateurs clés (produits, unités, valeur du stock, stock faible, ruptures, mouvements), graphiques Recharts (entrées/sorties, valeur du stock, répartition), alertes et activités récentes, filtres de période (aujourd'hui, semaine, mois, année).
- **Rapports** : 8 types (`overview`, `valuation`, `low_stock`, `out_of_stock`, `entries`, `exits`, `top_movements`, `evolution`), sur période, avec export PDF, Excel et CSV.
- **Paramètres** : entreprise (nom, logo, coordonnées, devise — FCFA par défaut), profil, sécurité, notifications, équipe (créer, promouvoir/rétrograder, désactiver/réactiver, réinitialiser le mot de passe).
- **Recherche globale** (produits, fournisseurs, catégories) et interface française responsive (sidebar rétractable, topbar, toasts, états chargement/vide/erreur).

## Scénario de validation

Voir `tests/api.test.mjs` : la suite démarre un vrai serveur sur une base temporaire et vérifie notamment :

1. ajout d'un produit (stock initial 10 à 1 000 FCFA) ;
2. modification (nom, prix de vente, prix d'achat → mouvement de réévaluation) ;
3. entrée de +20 à 1 200 FCFA → stock 30, coût moyen pondéré 1 166,67 FCFA, valeur 35 000 FCFA ;
4. sortie de 5 → stock 25, valeur 29 166,67 FCFA ;
5. sortie supérieure au stock refusée (409) sans aucun effet ;
6. historique conservé (4 mouvements : initial, réévaluation, entrée, sortie) et immuable ;
7. tableau de bord mis à jour (1 produit, 25 unités, 29 166,67 FCFA, 3 mouvements) ;
8. rôles, isolation entre entreprises, notifications, préférences, rapports, réinitialisation de mot de passe, concurrence (6 sorties simultanées de 3 sur 10 → exactement 3 réussies, stock final 1), persistance après redémarrage.

Dernière exécution : **tous les tests passent**.

## Stack technique

- **Frontend** : React 18, Vite 7, Tailwind CSS 3, React Router 6, Recharts, lucide-react, jsPDF + autotable, xlsx, police Inter.
- **Backend** : Node.js (ESM), Express 5, SQLite intégré (`node:sqlite`, mode WAL, transactions `BEGIN IMMEDIATE`), zod, cookie-parser, express-rate-limit.
- **Base de données** : `data/stockpilot.db` (réinitialisable via `npm.cmd run seed`). Schéma à clés étrangères, contraintes d'unicité (SKU par entreprise, e-mails uniques).

## Organisation

```text
stockpilot/
├─ server/            API Express : index.js, db.js, auth.js, seed.js, reset.js
│  ├─ routes/         auth, company, categories, suppliers, products, movements,
│  │                  dashboard, reports, notifications, search
│  └─ services/       stock.js (logique de stock), analytics.js (rapports/graphiques)
├─ src/               Frontend React
│  ├─ pages/          Dashboard, Products, ProductDetail, Categories, Movements,
│  │                  Suppliers, SupplierDetail, History, Reports, Settings, AuthPages
│  ├─ components/     Layout, ui.jsx, ProductFormModal
│  ├─ context/        AuthContext, ToastContext
│  └─ lib/            api.js, format.js, export.js
├─ public/            logos, favicon, visuels produits SVG, icônes PWA, manifeste, service worker, page hors connexion
├─ scripts/           compress-dist.mjs (gzip) et generate-icons.mjs (icônes PWA PNG)
├─ tests/api.test.mjs Suite d'intégration API
├─ dist/              Build de production du frontend
└─ data/              Base SQLite (générée)
```

## Publication sur Internet

### Site en ligne permanent (Vercel + Neon PostgreSQL)

- **Adresse publique** : **https://stockpilot-teal-nine.vercel.app**
- **Dépôt GitHub** : https://github.com/Fidel229/StockPilot (branche `main`)
- Le frontend (build Vite) est servi par Vercel ; l'API Express tourne dans une fonction serverless (`api/index.js`) avec un délai maximal de 60 s.
- La base en ligne est un PostgreSQL **Neon** (région Europe) configuré via la variable `DATABASE_URL`. Le schéma PostgreSQL est dans `server/pg-schema.js`, et `server/db-postgres.js` + `server/pg-worker.js` exécutent le code SQL existant au-dessus du pilote `pg`.
- Variables d'environnement Vercel (Production + Preview) : `DATABASE_URL` (chaîne de connexion Neon, chiffrée) et `COOKIE_SECURE=true`. Ne **pas** définir `EXPOSE_RESET_TOKEN` en production.
- Comptes de démonstration : `admin@stockpilot.demo / Admin123!` (administrateur) ou `gestion@stockpilot.demo / Gestion123!` (gestionnaire).
- Les données locales (`data/stockpilot.db`, SQLite, avec le compte « Simon ») restent intactes et ne sont jamais envoyées sur Neon.

Première initialisation de la base de démonstration Neon (facultatif : la fonction la crée et l'alimente au premier démarrage si la base est vide) :

```powershell
$env:DATABASE_URL = 'postgresql://utilisateur:motdepasse@ep-xxxx.neon.tech/neondb?sslmode=require'
npm.cmd run seed
```

Déployer une nouvelle version depuis cette machine :

```powershell
$env:VERCEL_TOKEN = 'vcp_...'
npx.cmd vercel deploy --prod --yes --token $env:VERCEL_TOKEN --scope fidel-abea
```

(On peut aussi connecter le dépôt GitHub dans le tableau de bord Vercel pour déployer automatiquement à chaque `git push` sur `main`.)

Tests :

```powershell
npm.cmd run test:api                                          # suite sur SQLite (54 tests)
$env:STOCKPILOT_TEST_BACKEND = 'pglite'; npm.cmd run test:api  # même suite sur PostgreSQL embarqué (PGlite)
```

### Application installable (PWA Windows, Android, iPhone)

StockPilot est une **PWA installable** : la même application web peut être installée comme une application sur ordinateur et sur mobile, sans fichier `.exe` ni `.apk` à télécharger.

- **Page dédiée** : `/telecharger` (publique, accessible avant connexion), avec un lien « Télécharger l'application » dans le pied de page de l'application et des pages de connexion.
- **Installation** :
  - **Windows** (Chrome ou Edge) : bouton « Installer StockPilot » sur `/telecharger`, ou menu du navigateur → « Installer StockPilot » / Applications → « Installer ce site en tant qu'application ».
  - **Android** (Chrome) : bouton « Installer StockPilot » ou menu ⋮ → « Installer l'application » / « Ajouter à l'écran d'accueil ».
  - **iPhone / iPad** (Safari) : Partager → « Sur l'écran d'accueil ».
- **Fichiers** : `public/manifest.webmanifest`, `public/sw.js` (service worker), `public/offline.html` (écran hors connexion), `public/icons/*.png` (générés par `npm.cmd run icons`, script `scripts/generate-icons.mjs`).
- **Fonctionnement en ligne uniquement** : les appels `/api/*` ne sont jamais mis en cache et le service worker n'intercepte pas les données. Sans connexion, une navigation affiche `offline.html` (« Vous êtes hors connexion ») ; aucune opération de stock n'est enregistrée hors ligne. Les données restent synchronisées entre les appareils via le serveur.
- **Mise à jour du cache** : incrémenter `VERSION` dans `public/sw.js` lorsqu'on modifie `public/offline.html` ou la liste `PRECACHE`.
- **En-têtes** : `vercel.json` et `server/index.js` servent `/sw.js`, `/manifest.webmanifest` et `/offline.html` sans cache long, pour que les mises à jour soient prises en compte rapidement.
- **Versions natives `.exe` / `.apk`** (facultatif, non incluses) : si des fichiers téléchargeables sont souhaités plus tard, on peut envelopper le même site avec Electron/Tauri (Windows) ou Capacitor (Android) et héberger les fichiers dans GitHub Releases. L'application resterait en ligne (mêmes données Vercel/Neon).

### Instance locale / tunnel temporaire (secours)

Une instance publique séparée peut aussi être exposée sans toucher aux données locales de `data/stockpilot.db` :

- La tâche planifiée `StockPilot-Public` fait tourner l'application sur le port **3002** avec sa propre base `data/public/stockpilot-public.db` (base de démonstration neuve : TechZone Bénin), `COOKIE_SECURE=true` et `EXPOSE_RESET_TOKEN=false`.
- La tâche planifiée `StockPilot-Tunnel` lance un tunnel Cloudflare Quick Tunnel (`tools/cloudflared.exe`, protocole HTTP/2) vers le port 3002. Le tunnel redémarre automatiquement s'il se coupe.

```cmd
publier-stockpilot.cmd      rem démarre l'instance publique + le tunnel et affiche l'adresse
adresse-publique.cmd        rem réaffiche l'adresse publique en cours
```

L'adresse est de la forme `https://xxxxx.trycloudflare.com`. Elle est **temporaire** : elle change si le tunnel redémarre ou après une reconnexion, et dépend de cette machine allumée.

- Pour arrêter cette instance de secours (PowerShell) : `Stop-ScheduledTask -TaskName 'StockPilot-Tunnel','StockPilot-Public'`. Pour supprimer les tâches : `Unregister-ScheduledTask -TaskName 'StockPilot-Tunnel','StockPilot-Public' -Confirm:$false`.
- Les fichiers statiques et les réponses JSON sont compressés en gzip (`scripts/compress-dist.mjs` + middleware serveur) pour limiter la consommation sur les connexions lentes.

## Limites connues (mode démonstration)

- **E-mails** : aucun e-mail réel n'est envoyé. La réinitialisation de mot de passe renvoie le jeton directement à l'interface (mention « mode démonstration ») ; définir `EXPOSE_RESET_TOKEN=false` pour le désactiver.
- **Déploiement** : en local l'application tourne sur un processus Node + SQLite (`server/db-sqlite.js`) ; en ligne elle tourne sur Vercel + Neon PostgreSQL (`server/db-postgres.js`). Sur le plan gratuit Neon, la base peut se mettre en veille : la première requête après une période d'inactivité est plus lente, et chaque aller-retour réseau avec l'Europe ajoute ~0,2 s par requête.
- **PWA / hors ligne** : l'application installée (Windows, Android, iPhone) nécessite une connexion Internet pour se connecter et pour toute lecture ou écriture du stock ; hors connexion, un écran d'attente s'affiche (pas de mode hors ligne avec synchronisation différée).
- Les données de démonstration (TechZone Bénin, fournisseurs, clients et numéros) sont **entièrement fictives**.

## Variables d'environnement

| Variable | Effet |
| --- | --- |
| `PORT` | Port HTTP local (défaut `3001`) |
| `STOCKPILOT_DB` | Chemin du fichier SQLite (défaut `data/stockpilot.db`) |
| `DATABASE_URL` | Si définie, utilise PostgreSQL (Neon/Vercel) au lieu de SQLite |
| `STOCKPILOT_PGLITE_DIR` / `STOCKPILOT_PGLITE` | Mode test : PostgreSQL embarqué PGlite (dossier de données ou `1` pour la mémoire) |
| `NODE_ENV` | `test` assouplit la limitation de débit pour les tests |
| `COOKIE_SECURE` | `true` pour n'émettre le cookie que sur HTTPS |
| `EXPOSE_RESET_TOKEN` | `false` pour ne jamais renvoyer le jeton de réinitialisation |
| `VERCEL` | Définie automatiquement par Vercel ; désactive `app.listen()` |
