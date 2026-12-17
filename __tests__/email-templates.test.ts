import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Rendu minimal des seuls blocs `{{ if $es }}…{{ else }}…{{ end }}` des modèles :
// pas de Go ici. Le rendu réel par Supabase est vérifié par `npm run test:supabase`.
function render(template: string, es: boolean) {
  return template
    .replace(/\{\{-?\s*\/\*[\s\S]*?\*\/\s*-?\}\}\s*/g, "")
    .replace(/\{\{-?\s*\$es :=[^}]*-?\}\}\s*/g, "")
    .replace(/\{\{ if \$es \}\}([\s\S]*?)\{\{ else \}\}([\s\S]*?)\{\{ end \}\}/g, (_, spanish, french) => (es ? spanish : french))
    .replaceAll("{{ .ConfirmationURL }}", "https://example.test/auth/v1/verify")
    .replaceAll("{{ .SiteURL }}", "https://example.test");
}

const config = readFileSync("supabase/config.toml", "utf8");
const TEMPLATES = {
  confirmation: { es: "Confirma tu cuenta", fr: "Confirmez votre compte" },
  recovery: { es: "Restablece tu contraseña", fr: "Réinitialisez votre mot de passe" },
} as const;
const FRENCH = /\b(votre|vous|compte|mot de passe|e-mail)\b/i;
const SPANISH = /\b(tu|cuenta|contraseña|correo)\b/i;

describe("modèles d'e-mails Supabase fr/es (#203)", () => {
  for (const [name, title] of Object.entries(TEMPLATES)) {
    const template = readFileSync(`supabase/templates/${name}.html`, "utf8");

    it(`${name} : déclaré dans config.toml`, () => {
      expect(config).toContain(`[auth.email.template.${name}]\nsubject = `);
      expect(config).toContain(`content_path = "./supabase/templates/${name}.html"`);
    });

    it(`${name} : choisit la langue sur user_metadata.locale`, () => {
      expect(template).toContain('{{- $es := and .Data .Data.locale (eq .Data.locale "es") -}}');
      expect(template.startsWith("{{-")).toBe(true);
    });

    it(`${name} : rendu espagnol sans mot témoin français, et inversement`, () => {
      const es = render(template, true);
      const fr = render(template, false);
      for (const html of [es, fr]) {
        expect(html).not.toContain("{{");
        expect(html).toContain('href="https://example.test/auth/v1/verify"');
      }
      expect(es).toContain('lang="es"');
      expect(es).toContain(title.es);
      expect(es).not.toMatch(FRENCH);
      expect(fr).toContain('lang="fr"');
      expect(fr).toContain(title.fr);
      expect(fr).not.toMatch(SPANISH);
    });
  }

  it("confirmation : accuse réception de l'acceptation des conditions, avec leur lien (LSSI art. 28, #37)", () => {
    const template = readFileSync("supabase/templates/confirmation.html", "utf8");
    for (const es of [true, false]) {
      expect(render(template, es)).toContain('href="https://example.test/terminos-de-uso"');
    }
  });
});
