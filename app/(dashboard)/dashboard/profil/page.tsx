"use client";

import { useEffect, useState } from "react";
import { IconUserCircle } from "@tabler/icons-react";
import { AccountDataCard } from "@/components/account/account-data-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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

  return (
    <div className="flex flex-col gap-6 p-2 md:p-4">
      <div className="flex items-center gap-3">
        <IconUserCircle className="h-7 w-7 text-wine" />
        <div>
          <h1 className="text-2xl font-semibold text-charcoal">Mon profil</h1>
          <p className="text-sm text-neutral-500">
            {user ? `${user.email} · rôle ${user.role}` : "Chargement…"}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Informations</CardTitle>
            <CardDescription>Votre nom tel qu&apos;affiché dans l&apos;application.</CardDescription>
          </CardHeader>
          <CardContent>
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
                <p role="status" className="text-sm text-emerald-700">{nameStatus}</p>
              )}
              <Button type="submit" variant="wine" className="self-start">
                Enregistrer
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Mot de passe</CardTitle>
            <CardDescription>8 caractères minimum.</CardDescription>
          </CardHeader>
          <CardContent>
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
                <p role="status" className="text-sm text-emerald-700">{passwordStatus}</p>
              )}
              <Button type="submit" variant="wine" className="self-start">
                Changer le mot de passe
              </Button>
            </form>
          </CardContent>
        </Card>

        <AccountDataCard />
      </div>
    </div>
  );
}
