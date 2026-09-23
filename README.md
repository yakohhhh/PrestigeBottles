# PrestigeBottles

Plateforme d'investissement en bouteilles de vin et spiritueux de prestige. Dashboard de gestion de cave, suivi de valorisation, marketplace et application mobile.

## Stack technique

- **Web** : Next.js 16, React 19, TypeScript 5, TailwindCSS 4
- **UI** : Shadcn/ui, Radix UI, Framer Motion, Recharts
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

### Application Mobile (React Native / Expo)

```bash
cd mobile
npm ci
npm start
```

## Business model & offres

### Tableau des abonnements CavePatrimoine

| Offre | Prix | Cible principale | Usage typique |
|---|---|---|---|
| **Découverte** | 0 € | Héritier curieux, petit propriétaire | Tester l’outil, valoriser quelques bouteilles. |
| **Patrimoine** | 59 €/an | Héritier avec cave 30–300 bouteilles | Faire l’inventaire complet + rapport succession/assurance. |
| **Expert** | 149 €/an | Collectionneur / investisseur | Suivi continu, multi-caves, alertes avancées. |
| **B2B Étude** | 149 €/mois par étude | Notaires, avocats, assureurs | Valoriser des caves dans des dossiers successions / patrimoine. |

### Détail par abonnement

**1. Offre Découverte – 0 €**
- **Cible :** "Je veux voir si ma cave vaut quelque chose" sans sortir la CB.
- **Prix :** 0 €, sans CB.
- **Inclus :** Jusqu’à 15 bouteilles scannées, 1 cave maximum, Valorisation simple (fourchette de prix), Pas de PDF succession/assurance (résumé écran).
- **Pourquoi c'est cohérent :** Générer du lead, capturer e-mail + contexte. Pousser vers l'offre Patrimoine si l'utilisateur veut ajouter plus de bouteilles ou télécharger le PDF.

**2. Offre Patrimoine – 59 €/an**
- **Cible :** Particuliers qui héritent ou veulent assurer leur cave.
- **Prix :** 59 €/an.
- **Inclus :** Bouteilles illimitées dans 1 cave, Scan mobile + OCR, Valorisation multi-sources, Score de confiance, Rapport PDF succession/assurance, Recommandations, 1 mise à jour / an.
- **Pourquoi c'est cohérent :** Offre le document exact (rapport PDF) prêt à être envoyé au notaire ou assureur. 

**3. Offre Expert – 149 €/an**
- **Cible :** Collectionneur / investisseur sérieux.
- **Prix :** 149 €/an.
- **Inclus :** Tout Patrimoine + Multi-caves, Historique de valeur, Indicateurs financiers (ROI, volatilité, liquidité), Alertes avancées, Export Excel/CSV détaillé.
- **Pourquoi c'est cohérent :** Répond au besoin de suivi dynamique et multi-sites des gros collectionneurs.

**4. Offre B2B Étude – 149 €/mois par étude**
- **Cible :** Notaires, avocats, gestionnaires de patrimoine, assureurs.
- **Prix :** 149 €/mois par étude (pour usage illimité sur dossiers standards).
- **Inclus :** Accès web pro multi-dossiers, Rapports PDF "Pro", Support prioritaire.
- **Pourquoi c'est cohérent :** Fournit un outil standardisé et un rapport certifié opposable pour les professionnels du droit (bien moins cher et plus rapide qu'un expert externe).

### Tarifs à la carte (One-shot services)
- **Rapport PDF certifié unique :** 79 € TTC pour un particulier (jusqu’à 200 bouteilles).
- **Pack "Mise en vente" :** Commission 5 à 10% sur les ventes réalisées via la plateforme (marketplace).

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
