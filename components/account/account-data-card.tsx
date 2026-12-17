"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { exportAccountData } from "@/lib/api";
import { notifyAuthChange } from "@/lib/auth/auth-events";

function downloadJson(data: unknown, fileName: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fileName}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Export et suppression des données personnelles (RGPD / LOPDGDD, #262). */
export function AccountDataCard() {
  const t = useTranslations("account.data");
  const router = useRouter();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function handleExport() {
    setExporting(true);
    setExportError(null);
    try {
      downloadJson(await exportAccountData(), t("fileName"));
    } catch {
      setExportError(t("exportFailed"));
    } finally {
      setExporting(false);
    }
  }

  function handleOpenChange(next: boolean) {
    // La suppression est partie : fermer la fenêtre laisserait croire qu'elle est annulée.
    if (deleting) return;
    setOpen(next);
    setPassword("");
    setDeleteError(null);
  }

  async function handleDelete(event: React.FormEvent) {
    event.preventDefault();
    setDeleting(true);
    setDeleteError(null);
    try {
      const response = await fetch("/api/auth/delete-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        setDeleteError(
          response.status === 401 ? t("wrongPassword")
            : response.status === 429 ? t("tooMany")
              : t("deleteFailed"),
        );
        return;
      }
      toast.success(t("deleted"));
      notifyAuthChange();
      router.push("/login");
      router.refresh();
    } catch {
      setDeleteError(t("network"));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section
      className="grid gap-x-10 gap-y-5 border-t border-line py-8 lg:grid-cols-[15rem_minmax(0,26rem)]"
      aria-labelledby="account-data-title"
    >
      <div>
        <p className="label font-mono text-muted-foreground">03</p>
        <h2 id="account-data-title" className="mt-2 text-[15px] font-semibold text-ink">{t("title")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("note")}</p>
      </div>
      <div className="flex flex-col">
        <div className="flex flex-col gap-3 pb-6">
          <p className="label font-mono text-muted-foreground">{t("exportEyebrow")}</p>
          <p className="text-sm text-ink">{t("exportContent")}</p>
          {exportError && (
            <p role="alert" className="text-sm text-destructive">{exportError}</p>
          )}
          <Button type="button" variant="outline" className="self-start" disabled={exporting} onClick={handleExport}>
            {exporting ? t("exporting") : t("export")}
          </Button>
        </div>

        <div className="flex flex-col gap-3 border-t border-line pt-6">
          <p className="label font-mono text-status-sell">{t("dangerZone")}</p>
          <p className="text-sm text-ink">{t("deleteWarning")}</p>
          <Button type="button" variant="destructive" className="self-start" onClick={() => handleOpenChange(true)}>
            {t("delete")}
          </Button>
        </div>

        <Dialog open={open} onOpenChange={handleOpenChange}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("confirmTitle")}</DialogTitle>
              <DialogDescription>{t("confirmDescription")}</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleDelete} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="delete-password">{t("passwordLabel")}</Label>
                <Input
                  id="delete-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  maxLength={72}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  aria-describedby="delete-password-help"
                />
                <p id="delete-password-help" className="text-xs leading-relaxed text-muted-foreground">
                  {t("passwordHelp")}
                </p>
              </div>
              {deleteError && (
                <p role="alert" className="text-sm text-destructive">{deleteError}</p>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" disabled={deleting} onClick={() => handleOpenChange(false)}>
                  {t("cancel")}
                </Button>
                <Button type="submit" variant="destructive" disabled={deleting || !password}>
                  {deleting ? t("deleting") : t("confirmDelete")}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </section>
  );
}
