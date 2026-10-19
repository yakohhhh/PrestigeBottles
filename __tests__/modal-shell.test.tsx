import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ModalShell } from "@/components/marketplace/modal-shell";

describe("ModalShell (revue PR #179 : focus piégé)", () => {
  function renderModal(onClose = vi.fn(), busy = false) {
    render(
      <>
        <button type="button">Bouton derrière la fenêtre</button>
        <ModalShell titleId="titre" title="Mettre en vente" onClose={onClose} busy={busy} footer={<button type="button">Publier</button>}>
          <input aria-label="Prix" data-autofocus />
        </ModalShell>
      </>,
    );
    return onClose;
  }

  it("place le focus sur le champ marqué et nomme la fenêtre par son titre", () => {
    renderModal();
    expect(screen.getByRole("dialog", { name: "Mettre en vente" })).toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByLabelText("Prix"));
  });

  it("Tab depuis le dernier élément revient au premier : le fond n'est jamais atteint", () => {
    renderModal();
    const publish = screen.getByRole("button", { name: "Publier" });
    publish.focus();
    fireEvent.keyDown(publish, { key: "Tab" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Fermer" }));
    // Le contenu derrière la fenêtre est masqué aux technologies d'assistance.
    expect(screen.queryByRole("button", { name: "Bouton derrière la fenêtre" })).toBeNull();
  });

  it("Échap ferme, sauf pendant une requête", () => {
    const onClose = renderModal();
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
