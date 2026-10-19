import { describe, expect, it } from "vitest";
import { parseFiche, renderMarkdown, synthese } from "../scripts/entretiens-synthese.mjs";

// Fiches de TEST, construites ici : aucun entretien réel n'est représenté.
function fiche(id: string, profil: string, faits: string[], extra = "", statut = "realise") {
  return parseFiche(`${id}.md`, `---\nid: ${id}\nprofil: ${profil}\nstatut: ${statut}\n${extra}---\n\n## Verbatims\n\n- « … »\n\n## Faits\n\n${faits.map((f) => `- ${f}`).join("\n")}\n\n## Interprétations\n\n- I1 rien\n`);
}

describe("synthèse des entretiens", () => {
  it("n'accepte aucune conclusion sans entretien réalisé", () => {
    const s = synthese([fiche("E01", "caviste", ["F1 [H1:soutient] fait"], "", "confirme")]);
    expect(s.realises).toBe(0);
    expect(s.hypotheses.H1.verdict).toBe("non-determine");
    expect(renderMarkdown(s, "2026-10-19")).toContain("Aucun entretien réalisé");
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
    expect(renderMarkdown(s, "2026-10-19")).toContain("(contre) E02 F2, caviste : d");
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
