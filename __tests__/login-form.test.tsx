import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"

import { LoginForm } from "@/app/(auth)/login/login-form"

const signIn = vi.fn()
const push = vi.fn()
const refresh = vi.fn()

vi.mock("next-auth/react", () => ({
  signIn: (...args: unknown[]) => signIn(...args),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
}))

// Libellés exacts : une recherche approximative sur /mot de passe/i matcherait
// aussi l'aria-label « Afficher le mot de passe » du bouton de bascule.
const EMAIL = "Adresse email"
const PASSWORD = "Mot de passe"

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

describe("LoginForm", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("associates every field with its label and the right autocomplete", () => {
    render(<LoginForm callbackUrl="/dashboard" />)

    // getByLabelText échoue si le label n'est pas réellement rattaché au champ :
    // ce test échouerait si on perdait le htmlFor/id au profit d'un placeholder.
    expect(screen.getByLabelText(EMAIL)).toHaveAttribute("autocomplete", "email")
    expect(screen.getByLabelText(PASSWORD)).toHaveAttribute(
      "autocomplete",
      "current-password",
    )
  })

  it("blocks submission and reports field errors when empty", async () => {
    render(<LoginForm callbackUrl="/dashboard" />)

    fireEvent.click(screen.getByRole("button", { name: /se connecter/i }))

    expect(await screen.findByText(/l'adresse email est requise/i)).toBeInTheDocument()
    expect(screen.getByText(/le mot de passe est requis/i)).toBeInTheDocument()
    expect(signIn).not.toHaveBeenCalled()
  })

  it("reports a malformed email", async () => {
    render(<LoginForm callbackUrl="/dashboard" />)

    fill(EMAIL, "pas-un-email")
    fill(PASSWORD, "motdepasse1")
    fireEvent.click(screen.getByRole("button", { name: /se connecter/i }))

    expect(await screen.findByText(/format d'adresse email invalide/i)).toBeInTheDocument()
    expect(signIn).not.toHaveBeenCalled()
  })

  it("marks the invalid field with aria-invalid for screen readers", async () => {
    render(<LoginForm callbackUrl="/dashboard" />)

    fill(EMAIL, "pas-un-email")
    fireEvent.click(screen.getByRole("button", { name: /se connecter/i }))

    await waitFor(() => {
      expect(screen.getByLabelText(EMAIL)).toHaveAttribute("aria-invalid", "true")
    })
  })

  it("signs in without redirecting, so errors stay in the form", async () => {
    signIn.mockResolvedValue({ error: null, ok: true })
    render(<LoginForm callbackUrl="/dashboard/cave" />)

    fill(EMAIL, "gabin@exemple.fr")
    fill(PASSWORD, "motdepasse1")
    fireEvent.click(screen.getByRole("button", { name: /se connecter/i }))

    await waitFor(() => {
      expect(signIn).toHaveBeenCalledWith("credentials", {
        email: "gabin@exemple.fr",
        password: "motdepasse1",
        redirect: false,
      })
    })
  })

  it("redirects to the callbackUrl, not to a hardcoded /dashboard", async () => {
    signIn.mockResolvedValue({ error: null, ok: true })
    render(<LoginForm callbackUrl="/dashboard/cave" />)

    fill(EMAIL, "gabin@exemple.fr")
    fill(PASSWORD, "motdepasse1")
    fireEvent.click(screen.getByRole("button", { name: /se connecter/i }))

    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard/cave"))
    // refresh() est indispensable : sans lui les Server Components garderaient
    // l'état « déconnecté ».
    expect(refresh).toHaveBeenCalled()
  })

  it("shows a generic error on bad credentials and announces it", async () => {
    signIn.mockResolvedValue({ error: "CredentialsSignin", ok: false })
    render(<LoginForm callbackUrl="/dashboard" />)

    fill(EMAIL, "gabin@exemple.fr")
    fill(PASSWORD, "mauvais-mot-de-passe")
    fireEvent.click(screen.getByRole("button", { name: /se connecter/i }))

    const alert = await screen.findByRole("alert")

    // Le message ne doit jamais dire lequel des deux champs est faux : ça
    // permettrait d'énumérer les comptes existants.
    expect(alert).toHaveTextContent(/email ou mot de passe incorrect/i)
    expect(push).not.toHaveBeenCalled()
  })

  it("clears the password field after a failed attempt", async () => {
    signIn.mockResolvedValue({ error: "CredentialsSignin", ok: false })
    render(<LoginForm callbackUrl="/dashboard" />)

    fill(EMAIL, "gabin@exemple.fr")
    fill(PASSWORD, "mauvais-mot-de-passe")
    fireEvent.click(screen.getByRole("button", { name: /se connecter/i }))

    await waitFor(() => {
      expect(screen.getByLabelText(PASSWORD)).toHaveValue("")
    })
  })

  it("passes the callbackUrl through to the Google provider", () => {
    render(<LoginForm callbackUrl="/dashboard/cave" />)

    fireEvent.click(screen.getByRole("button", { name: /continuer avec google/i }))

    expect(signIn).toHaveBeenCalledWith("google", { callbackUrl: "/dashboard/cave" })
  })

  it("surfaces the OAuthAccountNotLinked error coming back in the URL", () => {
    render(<LoginForm callbackUrl="/dashboard" oauthError="OAuthAccountNotLinked" />)

    expect(screen.getByRole("alert")).toHaveTextContent(/un compte existe déjà/i)
  })

  it("exposes a labelled show/hide toggle for the password", () => {
    render(<LoginForm callbackUrl="/dashboard" />)

    const toggle = screen.getByRole("button", { name: /afficher le mot de passe/i })
    expect(screen.getByLabelText(PASSWORD)).toHaveAttribute("type", "password")

    fireEvent.click(toggle)

    expect(screen.getByLabelText(PASSWORD)).toHaveAttribute("type", "text")
    expect(screen.getByRole("button", { name: /masquer le mot de passe/i })).toBeInTheDocument()
  })
})
