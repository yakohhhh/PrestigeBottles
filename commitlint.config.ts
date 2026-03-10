import type { UserConfig } from "@commitlint/types";

const config: UserConfig = {
  extends: ["@commitlint/config-conventional"],
  rules: {
    // Types autorisés pour les commits
    "type-enum": [
      2,
      "always",
      [
        "feat", // Nouvelle fonctionnalité
        "fix", // Correction de bug
        "docs", // Documentation
        "style", // Formatage (pas de changement de code)
        "refactor", // Refactorisation
        "perf", // Amélioration des performances
        "test", // Ajout ou modification de tests
        "build", // Changements du système de build
        "ci", // Changements CI/CD
        "chore", // Tâches de maintenance
        "revert", // Annulation d'un commit
      ],
    ],
    // Le sujet ne doit pas être vide
    "subject-empty": [2, "never"],
    // Le type ne doit pas être vide
    "type-empty": [2, "never"],
    // Le type doit être en minuscules
    "type-case": [2, "always", "lower-case"],
    // Le sujet ne doit pas se terminer par un point
    "subject-full-stop": [2, "never", "."],
    // Longueur max du header
    "header-max-length": [2, "always", 100],
  },
};

export default config;
