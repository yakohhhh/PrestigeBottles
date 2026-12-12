import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RegisterForm } from "@/app/(auth)/register/register-form";
import { AUTH_CHANGE_EVENT } from "@/lib/auth/auth-events";
import { ForgotPasswordForm } from "@/app/(auth)/forgot-password/forgot-password-form";
import { ResetPasswordForm } from "@/app/reset-password/reset-password-form";
const fetchMock = vi.fn();
const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
beforeEach(() => { vi.clearAllMocks(); fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} }); });
afterEach(() => vi.unstubAllGlobals());
function submit({ declare = true } = {}) {
  for (const [label, value] of [["Nom", "Gabin"], ["Adresse email", "gabin@exemple.fr"], ["Mot de passe", "motdepasse1"], ["Confirmer le mot de passe", "motdepasse1"]]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole("checkbox", { name: /conditions d'utilisation/ }));
  if (declare) fireEvent.click(screen.getByRole("checkbox", { name: "Je déclare avoir 18 ans ou plus." }));
  fireEvent.click(screen.getByRole("button", { name: "Créer mon compte" }));
}
describe("registration legal information (#37)", () => {
  it("links the terms and the privacy policy, and gives the basic data protection notice before submitting", () => {
    render(<RegisterForm callbackUrl="/dashboard" />);
    expect(screen.getByRole("link", { name: "conditions d'utilisation" })).toHaveAttribute("href", "/terminos-de-uso");
    expect(screen.getByRole("link", { name: "politique de confidentialité" })).toHaveAttribute("href", "/privacidad");
    const notice = screen.getByRole("region", { name: "Protection des données" });
    expect(notice).toHaveTextContent(/Responsable :.*Finalité :.*Droits :/);
    expect(screen.getByRole("link", { name: "En savoir plus" })).toHaveAttribute("href", "/privacidad");
  });
});
describe("registration API integration", () => {
  it("creates the account once and uses the session returned by the API", async () => {
    fetchMock.mockResolvedValue(Response.json({ user: { name: 'Gabin' } }, { status: 201 }));
    // La session ouverte doit être signalée, pour rattacher le panier visiteur (#29).
    const authChanged = vi.fn();
    window.addEventListener(AUTH_CHANGE_EVENT, authChanged);
    render(<RegisterForm callbackUrl="/dashboard/cave" />); submit();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard/cave"));
    window.removeEventListener(AUTH_CHANGE_EVENT, authChanged);
    expect(authChanged).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/register", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Gabin", email: "gabin@exemple.fr", password: "motdepasse1", adultDeclaration: true, marketingConsent: false, callbackUrl: '/dashboard/cave' }),
    });
    expect(refresh).toHaveBeenCalled();
  });
  it("refuses to register without the majority declaration (#206)", async () => {
    render(<RegisterForm callbackUrl="/dashboard" />); submit({ declare: false });
    expect(await screen.findByText(/déclarer avoir 18 ans/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("attaches a duplicate-account error to the email field", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 409 }));
    render(<RegisterForm callbackUrl="/dashboard" />); submit();
    expect(await screen.findByText(/impossible de créer un compte avec cette adresse/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Adresse email")).toHaveAttribute("aria-invalid", "true");
    expect(push).not.toHaveBeenCalled();
  });
  it("shows the server's reason when the password is rejected", async () => {
    fetchMock.mockResolvedValue(Response.json({ statusCode: 400, code: "weak_password", message: "Mot de passe trop faible : choisissez un mot de passe plus long et moins courant." }, { status: 400 }));
    render(<RegisterForm callbackUrl="/dashboard" />); submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(/mot de passe trop faible/i);
    expect(push).not.toHaveBeenCalled();
  });
  it('waits for email confirmation instead of claiming the user is signed in', async () => {
    fetchMock.mockResolvedValue(Response.json({ requiresEmailConfirmation: true }, { status: 201 }));
    render(<RegisterForm callbackUrl="/dashboard" />); submit();
    expect(await screen.findByText(/consultez votre boîte mail/i)).toHaveAttribute('role', 'status');
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Mot de passe')).toHaveValue('');
  });
  it("handles network errors and allows another attempt", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    render(<RegisterForm callbackUrl="/dashboard" />); submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(/impossible de contacter/i);
    await waitFor(() => expect(screen.getByRole("button", { name: "Créer mon compte" })).toBeEnabled());
  });
  it("requests a reset link and shows a neutral confirmation", async () => {
    fetchMock.mockResolvedValue(Response.json({ ok: true }, { status: 202 }));
    render(<ForgotPasswordForm available />);
    fireEvent.change(screen.getByLabelText("Adresse email"), { target: { value: " Gabin@Exemple.fr " } });
    fireEvent.click(screen.getByRole("button", { name: /envoyer un lien/i }));
    expect(await screen.findByText(/si un compte existe pour cette adresse/i)).toHaveAttribute("role", "status");
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/forgot-password", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "gabin@exemple.fr" }),
    });
  });
  it("sets the new password from the recovery session", async () => {
    fetchMock.mockResolvedValue(Response.json({ ok: true }));
    render(<ResetPasswordForm available />);
    fireEvent.change(screen.getByLabelText("Nouveau mot de passe"), { target: { value: "motdepasse-neuf" } });
    fireEvent.change(screen.getByLabelText("Confirmer le mot de passe"), { target: { value: "motdepasse-neuf" } });
    fireEvent.click(screen.getByRole("button", { name: /enregistrer le mot de passe/i }));
    expect(await screen.findByText(/votre mot de passe a été modifié/i)).toHaveAttribute("role", "status");
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/reset-password", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ newPassword: "motdepasse-neuf" }),
    });
  });
  it("explains when the session does not come from a reset link", async () => {
    fetchMock.mockResolvedValue(Response.json({ message: "Ouvrez le lien de réinitialisation reçu par e-mail pour choisir un nouveau mot de passe." }, { status: 403 }));
    render(<ResetPasswordForm available />);
    fireEvent.change(screen.getByLabelText("Nouveau mot de passe"), { target: { value: "motdepasse-neuf" } });
    fireEvent.change(screen.getByLabelText("Confirmer le mot de passe"), { target: { value: "motdepasse-neuf" } });
    fireEvent.click(screen.getByRole("button", { name: /enregistrer le mot de passe/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/n'est plus valable/i);
    expect(screen.getByRole("button", { name: /recevoir un nouveau lien/i })).toBeInTheDocument();
  });
  it("explains why a reset link failed and offers to send a new one", () => {
    render(<ForgotPasswordForm available linkInvalid />);
    expect(screen.getByRole("alert")).toHaveTextContent(/n'est plus valable/i);
    expect(screen.getByRole("button", { name: /envoyer un lien/i })).toBeEnabled();
  });
  it("does not offer a new link, which would only sign out, when reset by e-mail is unavailable", () => {
    render(<ResetPasswordForm />);
    expect(screen.getByText(/réinitialisation par e-mail n'est pas encore disponible/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /nouveau lien/i })).not.toBeInTheDocument();
  });
  it("never claims to send a reset email while the service is unavailable", () => {
    render(<ForgotPasswordForm />);
    expect(screen.getByText(/réinitialisation par e-mail n'est pas encore disponible/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /envoyer un lien/i })).toBeDisabled();
    expect(screen.queryByText(/vient d'être envoyé/i)).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
