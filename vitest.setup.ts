// Entrée "/vitest" et non l'entrée générique : c'est elle qui augmente
// l'interface Assertion de Vitest avec les matchers DOM (toBeInTheDocument,
// toHaveAttribute…). Avec l'import générique, les tests s'exécutent mais
// `tsc --noEmit` ne connaît pas les matchers — invisible tant qu'aucun test ne
// rendait de composant.
import "@testing-library/jest-dom/vitest"
