import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LoginForm } from "@/app/(auth)/login/login-form";

const fetchMock = vi.fn();
const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
beforeEach(() => { vi.clearAllMocks(); fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => vi.unstubAllGlobals());
function submit() {
  fireEvent.change(screen.getByLabelText("Adresse email"), { target: { value: "gabin@exemple.fr" } });
  fireEvent.change(screen.getByLabelText("Mot de passe"), { target: { value: "motdepasse1" } });
  fireEvent.click(screen.getByRole("button", { name: "Se connecter" }));
}

describe("LoginForm", () => {
  it("associates labels and autocomplete with both fields", () => {
    render(<LoginForm callbackUrl="/dashboard" />);
    expect(screen.getByLabelText("Adresse email")).toHaveAttribute("autocomplete", "email");
    expect(screen.getByLabelText("Mot de passe")).toHaveAttribute("autocomplete", "current-password");
  });
  it("blocks empty submissions with accessible field errors", async () => {
    render(<LoginForm callbackUrl="/dashboard" />);
    fireEvent.click(screen.getByRole("button", { name: "Se connecter" }));
    expect(await screen.findByText(/l'adresse email est requise/i)).toBeInTheDocument();
    expect(screen.getByText(/le mot de passe est requis/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Adresse email")).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("rejects malformed emails before making a request", async () => {
    render(<LoginForm callbackUrl="/dashboard" />);
    fireEvent.change(screen.getByLabelText("Adresse email"), { target: { value: "invalid" } });
    fireEvent.click(screen.getByRole("button", { name: "Se connecter" }));
    expect(await screen.findByText(/format d'adresse email invalide/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("uses the active API then redirects to the requested cellar page", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
    render(<LoginForm callbackUrl="/dashboard/cave" />); submit();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard/cave"));
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "gabin@exemple.fr", password: "motdepasse1" }),
    });
    expect(refresh).toHaveBeenCalled();
  });
  it("refuses an external callback even if the form receives it directly", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
    render(<LoginForm callbackUrl="https://evil.example" />); submit();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"));
  });
  it("announces bad credentials without identifying the account and clears the password", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }));
    render(<LoginForm callbackUrl="/dashboard" />); submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(/email ou mot de passe incorrect/i);
    expect(screen.getByLabelText("Mot de passe")).toHaveValue("");
    expect(push).not.toHaveBeenCalled();
  });
  it.each([[429, /trop de tentatives/i], [503, /temporairement indisponible/i]])("reports status %s without claiming bad credentials", async (status, message) => {
    fetchMock.mockResolvedValue(new Response(null, { status: status as number }));
    render(<LoginForm callbackUrl="/dashboard" />); submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(message as RegExp);
    expect(push).not.toHaveBeenCalled();
  });
  it("recovers the submit button after a network failure", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<LoginForm callbackUrl="/dashboard" />); submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(/impossible de contacter/i);
    await waitFor(() => expect(screen.getByRole("button", { name: "Se connecter" })).toBeEnabled());
  });
  it("shows pending state while waiting for the API", async () => {
    let resolve!: (response: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((done) => { resolve = done; }));
    render(<LoginForm callbackUrl="/dashboard" />); submit();
    expect(await screen.findByRole("button", { name: /connexion en cours/i })).toBeDisabled();
    resolve(new Response(null, { status: 200 }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"));
  });
  it("makes the unavailable Google option explicit", () => {
    render(<LoginForm callbackUrl="/dashboard" />);
    const google = screen.getByRole("button", { name: /continuer avec google/i });
    expect(google).toBeDisabled();
    expect(google).toHaveAccessibleDescription(/pas encore disponible/i);
    fireEvent.click(google);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("exposes a labelled show/hide password toggle", () => {
    render(<LoginForm callbackUrl="/dashboard" />);
    expect(screen.getByLabelText("Mot de passe")).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: /afficher le mot de passe/i }));
    expect(screen.getByLabelText("Mot de passe")).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: /masquer le mot de passe/i })).toBeInTheDocument();
  });
});
