import "reflect-metadata" // requis par class-validator/class-transformer (tests backend)
// Entrée vitest dédiée : enregistre les matchers ET augmente les types
// d'Assertion de vitest (requis depuis vitest 5).
import "@testing-library/jest-dom/vitest"
import { vi } from "vitest"

// Composants traduits (#203) rendus en français sans provider : les tests
// existants gardent leurs textes. Un traducteur stable par espace de noms, comme
// next-intl, pour ne pas relancer les effets qui en dépendent.
vi.mock("next-intl", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next-intl")>()
  const { default: messages } = await import("./messages/fr.json")
  const translators = new Map<string, unknown>()
  return {
    ...actual,
    useLocale: () => "fr",
    useMessages: () => messages,
    useTranslations: (namespace?: string) => {
      const key = namespace ?? ""
      if (!translators.has(key)) translators.set(key, actual.createTranslator({ locale: "fr", messages, namespace: namespace as never }))
      return translators.get(key)
    },
  }
})

// Même langue hors de React (client d'API, photos du scan).
vi.mock("@/lib/client-locale", () => ({ clientLocale: () => "fr" }))

function makeMemoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear: () => store.clear(),
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    key: (index: number) => [...store.keys()][index] ?? null,
    removeItem: (key: string) => {
      store.delete(key)
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value))
    },
  }
}

if (typeof window !== "undefined") {
  // Node >= 22 expose un localStorage global expérimental (undefined sans
  // --localstorage-file) qui masque le localStorage de jsdom : on fournit un
  // storage en mémoire quand le global est absent/indéfini.
  for (const key of ["localStorage", "sessionStorage"] as const) {
    if (!globalThis[key]) {
      Object.defineProperty(globalThis, key, {
        value: makeMemoryStorage(),
        configurable: true,
        writable: true,
      })
    }
  }

  // jsdom n'implémente pas matchMedia (utilisé par la landing et Framer Motion).
  if (!window.matchMedia) {
    window.matchMedia = (query: string) =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList
  }
}
