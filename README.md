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
├─ public/            logos, favicon et visuels produits SVG
├─ tests/api.test.mjs Suite d'intégration API
├─ dist/              Build de production du frontend
└─ data/              Base SQLite (générée)
```

## Publication sur Internet (démonstration)

Une instance publique séparée peut être exposée sans toucher aux données locales de `data/stockpilot.db` :

- La tâche planifiée `StockPilot-Public` fait tourner l'application sur le port **3002** avec sa propre base `data/public/stockpilot-public.db` (base de démonstration neuve : TechZone Bénin), `COOKIE_SECURE=true` et `EXPOSE_RESET_TOKEN=false`.
- La tâche planifiée `StockPilot-Tunnel` lance un tunnel Cloudflare Quick Tunnel (`tools/cloudflared.exe`, protocole HTTP/2) vers le port 3002. Le tunnel redémarre automatiquement s'il se coupe.

```cmd
publier-stockpilot.cmd      rem démarre l'instance publique + le tunnel et affiche l'adresse
adresse-publique.cmd        rem réaffiche l'adresse publique en cours
```

L'adresse est de la forme `https://xxxxx.trycloudflare.com`. Elle est **temporaire** : elle change si le tunnel redémarre ou après une reconnexion. Comptes de démonstration : `admin@stockpilot.demo / Admin123!` (administrateur) ou `gestion@stockpilot.demo / Gestion123!` (gestionnaire).

Remarques :

- Le tunnel dépend de cette machine allumée et connectée. Pour une adresse permanente, héberger l'application sur un serveur/VPS ou un service Node.js avec HTTPS et un volume persistant pour `data/`.
- Les fichiers statiques et les réponses JSON sont compressés en gzip (`scripts/compress-dist.mjs` + middleware serveur) pour limiter la consommation sur les connexions lentes.
- Pour arrêter la publication (PowerShell) : `Stop-ScheduledTask -TaskName 'StockPilot-Tunnel','StockPilot-Public'`. Pour supprimer les tâches : `Unregister-ScheduledTask -TaskName 'StockPilot-Tunnel','StockPilot-Public' -Confirm:$false`.

## Limites connues (mode démonstration)

- **E-mails** : aucun e-mail réel n'est envoyé. La réinitialisation de mot de passe renvoie le jeton directement à l'interface (mention « mode démonstration ») ; définir `EXPOSE_RESET_TOKEN=false` pour le désactiver.
- **Déploiement** : l'application tourne en local sur un seul processus Node avec SQLite. Pour une mise en production publique, prévoir HTTPS (`COOKIE_SECURE=true`), sauvegardes de `data/stockpilot.db`, et un stockage d'images externe si nécessaire.
- Les données de démonstration (TechZone Bénin, fournisseurs, clients et numéros) sont **entièrement fictives**.

## Variables d'environnement

| Variable | Effet |
| --- | --- |
| `PORT` | Port HTTP (défaut `3001`) |
| `STOCKPILOT_DB` | Chemin du fichier SQLite (défaut `data/stockpilot.db`) |
| `NODE_ENV` | `test` assouplit la limitation de débit pour les tests |
| `COOKIE_SECURE` | `true` pour n'émettre le cookie que sur HTTPS |
| `EXPOSE_RESET_TOKEN` | `false` pour ne jamais renvoyer le jeton de réinitialisation |
