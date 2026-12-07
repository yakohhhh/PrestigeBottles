"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { MIN_PASSWORD_LENGTH } from "@/lib/validations/auth";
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
  const t = useTranslations("account");
  const tAuth = useTranslations("auth.errors");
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
      // Messages du serveur en français : l'interface garde les siens (#203).
      setNameError(res.status === 429 ? tAuth("tooManyRequests") : t("profile.nameFailed"));
      return;
    }
    setUser(data.user);
    setNameStatus(t("profile.nameSaved"));
  }

  async function handlePasswordSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPasswordStatus(null);
    setPasswordError(null);
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setPasswordError(t("profile.passwordTooShort", { min: MIN_PASSWORD_LENGTH }));
      return;
    }
    const res = await fetch("/api/auth/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setPasswordError(
        res.status === 401 ? t("profile.wrongPassword")
          : res.status === 429 ? tAuth("tooManyAttempts")
            : data.code === "weak_password" ? tAuth("weakPassword")
              : data.code === "same_password" ? tAuth("samePassword")
                : t("profile.passwordFailed"),
      );
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setPasswordStatus(t("profile.passwordSaved"));
  }

  const statusClass = "text-sm text-status-good";
  const sectionClass = "grid gap-x-10 gap-y-5 border-t border-line py-8 lg:grid-cols-[15rem_minmax(0,26rem)]";

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col p-2 md:p-4">
      <header className="pb-8">
        <p className="label font-mono text-wine">{t("eyebrow")}</p>
        <h1 className="display mt-3 font-display text-4xl text-ink sm:text-5xl">
          {t.rich("profile.title", { em: (chunks) => <span className="italic">{chunks}</span> })}
        </h1>
        <p className="label mt-4 font-mono text-muted-foreground">
          {user ? t("profile.identity", { email: user.email, role: t(`profile.role.${user.role}`) }) : t("loading")}
        </p>
      </header>

      <section className={sectionClass} aria-labelledby="profil-informations">
        <div>
          <p className="label font-mono text-muted-foreground">01</p>
          <h2 id="profil-informations" className="mt-2 text-[15px] font-semibold text-ink">{t("profile.infoTitle")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("profile.infoNote")}</p>
        </div>
        <form onSubmit={handleNameSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="name">{t("profile.nameLabel")}</Label>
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
            {t("profile.save")}
          </Button>
        </form>
      </section>

      <section className={sectionClass} aria-labelledby="profil-mot-de-passe">
        <div>
          <p className="label font-mono text-muted-foreground">02</p>
          <h2 id="profil-mot-de-passe" className="mt-2 text-[15px] font-semibold text-ink">{t("profile.passwordTitle")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("profile.passwordNote", { min: MIN_PASSWORD_LENGTH })}</p>
        </div>
        <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="current-password">{t("profile.currentPassword")}</Label>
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
            <Label htmlFor="new-password">{t("profile.newPassword")}</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={MIN_PASSWORD_LENGTH}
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
            {t("profile.changePassword")}
          </Button>
        </form>
      </section>

      <AccountDataCard />
    </div>
  );
}
