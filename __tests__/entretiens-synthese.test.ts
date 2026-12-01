import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { lireFiches, parseFiche, renderMarkdown, synthese } from "../scripts/entretiens-synthese.mjs";

const DOSSIER = resolve(__dirname, "../docs/dossier-referent/entretiens");
const SCRIPT = resolve(__dirname, "../scripts/entretiens-synthese.mjs");

// Fiches de TEST, construites ici : aucun entretien réel n'est représenté.
function fiche(id: string, profil: string, faits: string[], extra = "", statut = "realise") {
  return parseFiche(`${id}.md`, `---\nid: ${id}\nprofil: ${profil}\nstatut: ${statut}\n${extra}---\n\n## Verbatims\n\n- « … »\n\n## Faits\n\n${faits.map((f) => `- ${f}`).join("\n")}\n\n## Interprétations\n\n- I1 rien\n`);
}

describe("synthèse des entretiens", () => {
  it("n'accepte aucune conclusion sans entretien réalisé", () => {
    const s = synthese([fiche("E01", "caviste", ["F1 [H1:soutient] fait"], "", "confirme")]);
    expect(s.realises).toBe(0);
    expect(s.hypotheses.H1.verdict).toBe("non-determine");
    expect(renderMarkdown(s)).toContain("Aucun entretien réalisé");
  });

  it("3 faits d'un seul profil ne suffisent pas", () => {
    const s = synthese([
      fiche("E01", "collectionneur", ["F1 [H2:soutient] a", "F2 [H2:soutient] b"]),
      fiche("E02", "collectionneur", ["F1 [H2:soutient] c"]),
    ]);
    expect(s.hypotheses.H2.faits.soutient).toHaveLength(3);
    expect(s.hypotheses.H2.verdict).toBe("non-determine");
  });

  it("3 faits concordants de 2 profils valident ; les faits contraires restent listés", () => {
    const s = synthese([
      fiche("E01", "collectionneur", ["F1 [H3:soutient] a", "F2 [H3:soutient] b"]),
      fiche("E02", "caviste", ["F1 [H3:soutient] c", "F2 [H3:contredit] d"]),
    ]);
    expect(s.hypotheses.H3.verdict).toBe("soutenue");
    expect(s.hypotheses.H3.faits.contredit).toHaveLength(1);
    expect(renderMarkdown(s)).toContain("(contre) E02 F2, caviste : d");
  });

  it("calcule les seuils spontanés et signale les profils manquants", () => {
    const s = synthese([
      fiche("E01", "collectionneur", [], "seuil_spontane_eur: 40\npreference_vente: fourchette\n"),
      fiche("E02", "caviste", [], "seuil_spontane_eur: 120 # cité après hésitation\n"),
    ]);
    expect(s.h1).toMatchObject({ seuils: [40, 120], mediane: 80, entre30et80: 1, auMoins100: 1 });
    expect(s.preferences).toEqual({ fourchette: 1 });
    expect(s.profilsManquants).toEqual(["vendeur-occasionnel", "acheteur-regulier", "professionnel-vente"]);
  });

  it("ignore les lignes de faits non remplies du modèle", () => {
    expect(fiche("E01", "caviste", ["F1 [H1:soutient] …"]).faits).toHaveLength(0);
  });
});

describe("synthèse des entretiens : date stable (#261)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("affiche la date du dernier entretien réalisé, jamais celle du passage", () => {
    const fiches = [
      fiche("E01", "caviste", ["F1 [H1:soutient] a"], "date: 2026-11-05\n"),
      fiche("E02", "collectionneur", ["F1 [H1:soutient] b"], "date: 2026-10-28\n"),
      // Entretien prévu plus tard, pas encore réalisé : sa date ne compte pas.
      fiche("E03", "caviste", [], "date: 2026-12-15\n", "confirme"),
    ];
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
    const premier = renderMarkdown(synthese(fiches));
    vi.setSystemTime(new Date("2027-03-17T23:59:00Z"));
    const second = renderMarkdown(synthese(fiches));
    expect(second).toBe(premier);
    expect(synthese(fiches).dernierEntretien).toBe("2026-11-05");
    expect(premier).toContain("état au dernier entretien réalisé, le 2026-11-05");
    expect(premier).not.toMatch(/2026-12-01|2027-03-17|2026-12-15/);
  });

  it("ignore une date de fiche qui n'existe pas et le signale", () => {
    const s = synthese([
      fiche("E01", "caviste", [], "date: 2026-10-20\n"),
      fiche("E02", "caviste", [], "date: 2026-02-30\n"),
    ]);
    expect(s.dernierEntretien).toBe("2026-10-20");
    expect(renderMarkdown(s)).toContain("1 entretien(s) réalisé(s) sans date AAAA-MM-JJ valide");
  });

  it("le synthese.md versionné est à jour et relancer le script le redonne octet pour octet", () => {
    const versionne = readFileSync(join(DOSSIER, "synthese.md"), "utf8");
    expect(renderMarkdown(synthese(lireFiches(DOSSIER)))).toBe(versionne);
    // Copie des fiches : le dossier versionné n'est jamais réécrit par le test.
    const copie = mkdtempSync(join(tmpdir(), "entretiens-"));
    cpSync(DOSSIER, copie, { recursive: true });
    execFileSync(process.execPath, [SCRIPT, `--dossier=${copie}`]);
    const premier = readFileSync(join(copie, "synthese.md"));
    execFileSync(process.execPath, [SCRIPT, `--dossier=${copie}`]);
    expect(readFileSync(join(copie, "synthese.md")).equals(premier)).toBe(true);
    expect(premier.toString("utf8")).toBe(versionne);
  });
});
