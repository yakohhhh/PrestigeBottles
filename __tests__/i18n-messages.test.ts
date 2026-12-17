import { describe, expect, it } from "vitest";
// shortcut: parseur ICU pris dans les dépendances de next-intl (non déclaré), à déclarer s'il disparaît de node_modules.
import { parse, TYPE, type MessageFormatElement } from "@formatjs/icu-messageformat-parser";
import es from "@/messages/es.json";
import fr from "@/messages/fr.json";

type Tree = { [key: string]: string | string[] | Tree };

function flatten(tree: Tree, prefix = ""): Map<string, string | string[]> {
  const out = new Map<string, string | string[]>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string" || Array.isArray(value)) out.set(path, value);
    else for (const [k, v] of flatten(value, path)) out.set(k, v);
  }
  return out;
}

/** Arguments et balises d'un message ICU : ce que le code lui passe. */
function argumentsOf(message: string): string[] {
  const names = new Set<string>();
  const walk = (elements: MessageFormatElement[]) => {
    for (const element of elements) {
      if (element.type === TYPE.literal || element.type === TYPE.pound) continue;
      names.add(element.type === TYPE.tag ? `<${element.value}>` : element.value);
      if (element.type === TYPE.tag) walk(element.children);
      if (element.type === TYPE.plural || element.type === TYPE.select) {
        for (const option of Object.values(element.options)) walk(option.value);
      }
    }
  };
  walk(parse(message));
  return [...names].sort();
}

const frMessages = flatten(fr as Tree);
const esMessages = flatten(es as Tree);

describe("catalogues fr/es (#203)", () => {
  it("ont exactement les mêmes clés", () => {
    expect([...esMessages.keys()].sort()).toEqual([...frMessages.keys()].sort());
  });

  it("n'ont aucun texte vide", () => {
    for (const [key, value] of [...frMessages, ...esMessages]) {
      expect(Array.isArray(value) ? value.length : value.trim().length, key).toBeGreaterThan(0);
    }
  });

  it("attendent les mêmes arguments ICU et balises dans les deux langues", () => {
    for (const [key, frValue] of frMessages) {
      const esValue = esMessages.get(key);
      if (typeof frValue !== "string" || typeof esValue !== "string") {
        expect(Array.isArray(esValue), key).toBe(Array.isArray(frValue));
        continue;
      }
      expect(argumentsOf(esValue), key).toEqual(argumentsOf(frValue));
    }
  });
});
