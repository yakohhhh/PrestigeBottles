import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import NotFound from "@/app/not-found";
import ErrorPage from "@/app/error";

describe("Pages d'erreur globales (#68)", () => {
  it("la page 404 propose des retours vers l'accueil et le dashboard", () => {
    render(<NotFound />);
    expect(screen.getByText("404")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Page introuvable" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Retour à l'accueil" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Mon tableau de bord" })).toHaveAttribute(
      "href",
      "/dashboard",
    );
  });

  it("l'error boundary affiche la référence et permet de réessayer", () => {
    const reset = vi.fn();
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = Object.assign(new Error("boom"), { digest: "abc123" });

    render(<ErrorPage error={error} reset={reset} />);

    expect(screen.getByRole("heading", { name: /erreur inattendue/i })).toBeInTheDocument();
    expect(screen.getByText(/abc123/)).toBeInTheDocument();
    // Aucun détail technique (message/stack) n'est exposé à l'utilisateur.
    expect(screen.queryByText(/boom/)).toBeNull();

    // Aucune notification n'est envoyée : la page ne doit pas le prétendre (#266).
    expect(screen.queryByText(/notifi/i)).toBeNull();
    expect(screen.getByText(/si le problème persiste/i)).toBeInTheDocument();
    // Textes traduits : la langue de l'interface est déclarée sur la page (#266).
    expect(screen.getByRole("main")).toHaveAttribute("lang", "fr");

    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(reset).toHaveBeenCalledOnce();
    consoleSpy.mockRestore();
  });
});
