# PrestigeBottles

Plateforme de valorisation et de revente de vins et champagnes de prestige (50 € minimum par bouteille). Dashboard de gestion de cave, suivi de valorisation, marketplace et application mobile.

## Stack technique

- **Web** : Next.js 16, React 19, TypeScript 7, TailwindCSS 4
- **UI** : Shadcn/ui, Radix UI, Framer Motion, Recharts, three.js (scène de la landing)
- **Backend** : NestJS 12, adaptateur Express 5
- **Mobile** : React Native / Expo
- **Linting** : ESLint 9

## Prérequis

- [Node.js](https://nodejs.org/) 22 (`.nvmrc`)
- npm (fourni avec Node ; lockfiles versionnés)

## Installation

```bash
# Cloner le repo
git clone git@github.com:yakohhhh/PrestigeBottles.git
cd PrestigeBottles

# Installer les dépendances
npm ci
npm --prefix mobile ci
```

## Lancer le projet

### Application Web (Next.js)

```bash
npm run dev
```

Ouvrir [http://localhost:3000](http://localhost:3000) dans le navigateur.

`npm run dev` (et `npm run mobile`) arrête d'abord les serveurs restés sur les
ports 3000/3001 **seulement s'ils ont été lancés depuis ce dossier** (Next à la
racine, NestJS dans `backend/`). Si un autre processus occupe un de ces ports,
le script l'indique (PID et dossier) et s'arrête sans le tuer.

`npm run mobile` exige `npm --prefix mobile ci` : sans les dépendances mobiles,
il s'arrête en indiquant cette commande au lieu de se relancer.

### Application Mobile (React Native / Expo)

```bash
cd mobile
npm ci
npm start
```

## Structure du projet

```
PrestigeBottles/
├── app/                  # Next.js App Router
│   ├── (dashboard)/      # Pages du dashboard
│   └── (marketing)/      # Landing page
├── components/           # Composants React réutilisables
│   ├── ui/               # Composants UI (Shadcn/ui)
│   ├── dashboard/        # Composants spécifiques au dashboard
│   ├── landing/          # Landing : sections, hero vidéo, scène 3D (three.js)
├── lib/                  # Utilitaires
├── backend/              # API NestJS (workspace npm)
├── mobile/               # Application mobile React Native
├── docs/                 # Guides techniques et offres produit
├── public/               # Assets statiques
└── .github/              # Config GitHub (templates, CODEOWNERS)
```

## Documentation

- [Direction artistique : palette, typographie, règles de texte](DIRECTION.md)
- [Fichiers versionnés, caches et modèles OCR](docs/repository.md)
- [Tests et validation](docs/testing.md)
- [API catalogue produits](docs/catalog-api.md)
- [Erreurs d'API et raisons de la cote : codes et langue](docs/erreurs-api.md)
- [Configuration des sessions](docs/auth-configuration.md)
- [Monitoring serveur (métriques, dashboard, alertes)](docs/monitoring.md)
- [Chaîne TypeScript](docs/typescript.md)
- [Dossier pour le référent technique (preuves, entretiens, lots)](docs/dossier-referent/README.md)
- [Base de données Supabase](docs/database.md)
- [Données de marché : connecteurs, synchronisation, imports](docs/market-data.md)
- [Pipeline de données : sources, schéma canonique, journal, estimation explicable, démonstration](docs/pipeline-donnees.md)
- [Business model et offres](docs/offres.md)
- [Registre de conformité Espagne (non validé)](docs/conformite/espagne.md)
- [Registre des activités de traitement RGPD (non validé)](docs/conformite/registre-traitements.md)

## CI/CD et GitHub Projects

Les contrôles web, backend et mobile, les déploiements Vercel et la synchronisation
des tickets sont décrits dans [le guide CI/CD](docs/ci-cd.md).
Les en-têtes HTTP, la CSP et les tests navigateur sont documentés dans
[le guide de sécurité HTTP](docs/security-headers.md).

## Workflow Git

### Branches

- `main` : branche de production (protégée, merge par PR avec 1 review minimum)
- `develop` : branche de développement (protégée, merge par PR avec 1 review minimum)
- `feature/*` : branches de fonctionnalités (nommage : `<issue-number>-description`)

### Contribuer

1. Créer une branche depuis `develop`
2. Développer la fonctionnalité
3. Ouvrir une Pull Request vers `develop`
4. Obtenir au moins 1 review approuvée
5. Merger la PR

### Convention de commits

```
feat: nouvelle fonctionnalité
fix: correction de bug
chore: maintenance / config
docs: documentation
refactor: refactoring
style: formatage, pas de changement de code
test: ajout / modification de tests
```

## Labels du projet

| Catégorie | Labels |
|-----------|--------|
| **Priorité** | `priority: critical`, `priority: high`, `priority: medium`, `priority: low` |
| **Type** | `type: feature`, `type: bug`, `type: chore`, `type: docs`, `type: design` |
| **Status** | `status: todo`, `status: in-progress`, `status: review`, `status: done` |
| **Epic** | `epic: auth`, `epic: catalog`, `epic: payment`, `epic: admin`, `epic: infra` |
| **Sprint** | `sprint: 0` ... `sprint: 4` |

## Equipe

| Membre | GitHub |
|--------|--------|
| Ayman | [@yakohhhh](https://github.com/yakohhhh) |
| Paul | [@paullz57](https://github.com/paullz57) |
| Adrien | [@niedraa](https://github.com/niedraa) |
| Matteo | [@matteospringmann](https://github.com/matteospringmann) |
| Gabin | [@Gvbin](https://github.com/Gvbin) |
| Kelyan | [@Kel6044](https://github.com/Kel6044) |
