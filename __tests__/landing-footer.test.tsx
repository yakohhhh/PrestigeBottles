import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { Footer } from "@/components/landing/LandingComponents";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: vi.fn() } }));

describe("Footer de la landing (#36)", () => {
  it("affiche la mention légale alcool et des liens légaux fonctionnels", () => {
    render(<Footer />);
    expect(screen.getByText(/El consumo abusivo de alcohol es perjudicial para la salud/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Mentions légales" })).toHaveAttribute("href", "/aviso-legal");
    expect(screen.getByRole("link", { name: "Politique de confidentialité" })).toHaveAttribute("href", "/privacidad");
    expect(screen.getByRole("link", { name: "Politique de cookies" })).toHaveAttribute("href", "/cookies");
    expect(screen.getByRole("link", { name: "Conditions d'utilisation" })).toHaveAttribute("href", "/terminos-de-uso");
    expect(screen.getByRole("link", { name: "Contact" })).toHaveAttribute("href", "/contact");
    expect(screen.queryByRole("link", { name: "CGV" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Instagram" })).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("n'annonce pas d'inscription newsletter tant qu'aucune adresse n'est enregistrée", () => {
    render(<Footer />);
    const input = screen.getByRole("textbox", { name: "Adresse email" }) as HTMLInputElement;
    expect(input).toBeRequired();
    expect(input).toHaveAttribute("type", "email");

    fireEvent.change(input, { target: { value: "collectionneur@exemple.fr" } });
    fireEvent.click(screen.getByRole("button", { name: "S'inscrire" }));

    expect(toast.info).toHaveBeenCalledOnce();
    expect(toast.success).not.toHaveBeenCalled();
    expect(input.value).toBe("");
  });
});
