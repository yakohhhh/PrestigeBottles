import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

describe("Design system — Button", () => {
  it.each(["default", "destructive", "outline", "secondary", "ghost", "link", "wine"] as const)(
    "rend le variant %s",
    (variant) => {
      render(<Button variant={variant}>bouton-{variant}</Button>);
      expect(screen.getByRole("button", { name: `bouton-${variant}` })).toBeInTheDocument();
    },
  );

  it("applique la classe wine du variant brand", () => {
    render(<Button variant="wine">Vendre</Button>);
    expect(screen.getByRole("button", { name: "Vendre" }).className).toContain("bg-wine");
  });
});

describe("Design system — Badge", () => {
  it.each(["wine", "sell", "stable", "amber"] as const)("rend le variant %s", (variant) => {
    render(<Badge variant={variant}>badge-{variant}</Badge>);
    expect(screen.getByText(`badge-${variant}`)).toBeInTheDocument();
  });

  it("expose le data-slot badge", () => {
    render(<Badge variant="sell">À vendre</Badge>);
    expect(screen.getByText("À vendre").getAttribute("data-slot")).toBe("badge");
  });
});
