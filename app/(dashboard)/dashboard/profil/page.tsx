"use client";

import { useEffect, useState } from "react";
import { AccountDataCard } from "@/components/account/account-data-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
}

export default function ProfilPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [name, setName] = useState("");
  const [nameStatus, setNameStatus] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordStatus, setPasswordStatus] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((res) => res.json())
      .then((data) => {
        if (data.user) {
          setUser(data.user);
          setName(data.user.name);
        }
      })
      .catch(() => {});
  }, []);

  async function handleNameSubmit(event: React.FormEvent) {
    event.preventDefault();
    setNameStatus(null);
    setNameError(null);
    const res = await fetch("/api/auth/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = Array.isArray(data.message) ? data.message[0] : data.message;
      setNameError(message ?? "Impossible de mettre à jour le profil.");
      return;
    }
    setUser(data.user);
    setNameStatus("Profil mis à jour.");
  }

  async function handlePasswordSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPasswordStatus(null);
    setPasswordError(null);
    if (newPassword.length < 8) {
      setPasswordError("Le nouveau mot de passe doit contenir au moins 8 caractères.");
      return;
    }
    const res = await fetch("/api/auth/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = Array.isArray(data.message) ? data.message[0] : data.message;
      setPasswordError(message ?? "Impossible de changer le mot de passe.");
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setPasswordStatus("Mot de passe modifié.");
  }

  const statusClass = "text-sm text-status-good";
  const sectionClass = "grid gap-x-10 gap-y-5 border-t border-line py-8 lg:grid-cols-[15rem_minmax(0,26rem)]";

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col p-2 md:p-4">
      <header className="pb-8">
        <p className="label font-mono text-wine">Compte</p>
        <h1 className="display mt-3 font-display text-4xl text-ink sm:text-5xl">
          Mon <span className="italic">profil</span>
        </h1>
        <p className="label mt-4 font-mono text-muted-foreground">
          {user ? `${user.email} · rôle ${user.role}` : "Chargement…"}
        </p>
      </header>

      <section className={sectionClass} aria-labelledby="profil-informations">
        <div>
          <p className="label font-mono text-muted-foreground">01</p>
          <h2 id="profil-informations" className="mt-2 text-[15px] font-semibold text-ink">Informations</h2>
          <p className="mt-1 text-sm text-muted-foreground">Nom affiché dans l&apos;application.</p>
        </div>
        <form onSubmit={handleNameSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="name">Nom</Label>
            <Input
              id="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          {nameError && (
            <p role="alert" className="text-sm text-destructive">{nameError}</p>
          )}
          {nameStatus && (
            <p role="status" className={statusClass}>{nameStatus}</p>
          )}
          <Button type="submit" variant="wine" className="self-start">
            Enregistrer
          </Button>
        </form>
      </section>

      <section className={sectionClass} aria-labelledby="profil-mot-de-passe">
        <div>
          <p className="label font-mono text-muted-foreground">02</p>
          <h2 id="profil-mot-de-passe" className="mt-2 text-[15px] font-semibold text-ink">Mot de passe</h2>
          <p className="mt-1 text-sm text-muted-foreground">8 caractères minimum.</p>
        </div>
        <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="current-password">Mot de passe actuel</Label>
            <Input
              id="current-password"
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="new-password">Nouveau mot de passe</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          {passwordError && (
            <p role="alert" className="text-sm text-destructive">{passwordError}</p>
          )}
          {passwordStatus && (
            <p role="status" className={statusClass}>{passwordStatus}</p>
          )}
          <Button type="submit" variant="wine" className="self-start">
            Changer le mot de passe
          </Button>
        </form>
      </section>

      <AccountDataCard />
    </div>
  );
}
