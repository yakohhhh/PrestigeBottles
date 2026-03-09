# PrestigeBottles

Plateforme d'investissement en bouteilles de vin et spiritueux de prestige. Dashboard de gestion de cave, suivi de valorisation, marketplace et application mobile.

## Stack technique

- **Web** : Next.js 16, React 19, TypeScript 5, TailwindCSS 4
- **UI** : Shadcn/ui, Radix UI, Framer Motion, Recharts
- **Mobile** : React Native / Expo
- **Linting** : ESLint 9

## Prérequis

- [Node.js](https://nodejs.org/) >= 18
- [pnpm](https://pnpm.io/) (recommandé) ou npm

## Installation

```bash
# Cloner le repo
git clone git@github.com:yakohhhh/PrestigeBottles.git
cd PrestigeBottles

# Installer les dépendances
pnpm install
# ou
npm install
```

## Lancer le projet

### Application Web (Next.js)

```bash
pnpm dev
# ou
npm run dev
```

Ouvrir [http://localhost:3000](http://localhost:3000) dans le navigateur.

### Application Mobile (React Native / Expo)

```bash
cd mobile
pnpm install
pnpm start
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
│   ├── landing/          # Composants de la landing page
│   └── blocks/           # Blocs de mise en page
├── hooks/                # Hooks React custom
├── lib/                  # Utilitaires
├── mobile/               # Application mobile React Native
├── public/               # Assets statiques
└── .github/              # Config GitHub (templates, CODEOWNERS)
```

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
| Niedra | [@niedraa](https://github.com/niedraa) |
| Matteo | [@matteospringmann](https://github.com/matteospringmann) |
| Gvbin | [@Gvbin](https://github.com/Gvbin) |
| Kel | [@Kel6044](https://github.com/Kel6044) |
