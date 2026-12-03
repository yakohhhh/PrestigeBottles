import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountDataCard } from "@/components/account/account-data-card";

const { push, refresh, notifyAuthChange } = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), notifyAuthChange: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("@/lib/auth/auth-events", async (original) => ({ ...(await original<object>()), notifyAuthChange }));

const fetchMock = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function openDialogAndSubmit(password: string) {
  fireEvent.click(screen.getByRole("button", { name: "Supprimer mon compte" }));
  fireEvent.change(screen.getByLabelText("Mot de passe actuel"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "Supprimer définitivement" }));
}

describe("AccountDataCard (#262)", () => {
  it("télécharge l'export en JSON", async () => {
    const createObjectURL = vi.fn((blob: Blob) => (blob ? "blob:export" : ""));
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    fetchMock.mockResolvedValue(Response.json({ compte: { email: "a@example.test" } }));
    render(<AccountDataCard />);
    fireEvent.click(screen.getByRole("button", { name: "Exporter mes données" }));
    await waitFor(() => expect(click).toHaveBeenCalledOnce());
    expect(String(fetchMock.mock.calls[0][0])).toContain("/account/export");
    expect(createObjectURL.mock.calls[0][0].type).toBe("application/json");
  });

  it("signale un export refusé", async () => {
    fetchMock.mockResolvedValue(Response.json({}, { status: 429 }));
    render(<AccountDataCard />);
    fireEvent.click(screen.getByRole("button", { name: "Exporter mes données" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("L'export a échoué");
  });

  it("ne supprime rien sans mot de passe ni après une annulation", () => {
    render(<AccountDataCard />);
    fireEvent.click(screen.getByRole("button", { name: "Supprimer mon compte" }));
    expect(screen.getByRole("button", { name: "Supprimer définitivement" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Mot de passe actuel"), { target: { value: "secret" } });
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Supprimer mon compte" }));
    expect(screen.getByLabelText("Mot de passe actuel")).toHaveValue("");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("garde l'utilisateur sur la page si le mot de passe est faux", async () => {
    fetchMock.mockResolvedValue(Response.json({}, { status: 401 }));
    render(<AccountDataCard />);
    openDialogAndSubmit("mauvais");
    expect(await screen.findByRole("alert")).toHaveTextContent("Mot de passe incorrect");
    expect(push).not.toHaveBeenCalled();
    expect(notifyAuthChange).not.toHaveBeenCalled();
  });

  it("supprime le compte puis renvoie vers la connexion", async () => {
    fetchMock.mockResolvedValue(Response.json({ ok: true }));
    render(<AccountDataCard />);
    openDialogAndSubmit("secret");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/delete-account", expect.objectContaining({
      method: "POST", body: JSON.stringify({ password: "secret" }),
    }));
    expect(notifyAuthChange).toHaveBeenCalledOnce();
  });
});
