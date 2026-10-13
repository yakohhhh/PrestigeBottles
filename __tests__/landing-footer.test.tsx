import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { Footer } from "@/components/landing/LandingComponents";

vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

describe("Footer de la landing (#36)", () => {
  it("affiche la mention légale alcool et des liens légaux fonctionnels", () => {
    render(<Footer />);
    expect(screen.getByText(/L'abus d'alcool est dangereux pour la santé/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Mentions légales" })).toHaveAttribute("href", "/mentions-legales");
    expect(screen.getByRole("link", { name: "Confidentialité" })).toHaveAttribute("href", "/confidentialite");
    expect(screen.getByRole("link", { name: "CGV" })).toHaveAttribute("href", "/cgv");
    expect(screen.getByRole("link", { name: "Instagram" })).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("confirme l'inscription newsletter et vide le champ", () => {
    render(<Footer />);
    const input = screen.getByRole("textbox", { name: "Adresse email" }) as HTMLInputElement;
    expect(input).toBeRequired();
    expect(input).toHaveAttribute("type", "email");

    fireEvent.change(input, { target: { value: "collectionneur@exemple.fr" } });
    fireEvent.click(screen.getByRole("button", { name: "S'inscrire" }));

    expect(toast.success).toHaveBeenCalledOnce();
    expect(input.value).toBe("");
  });
});
