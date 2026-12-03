"use client";

import { FileText, Plus, Search } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/dashboard/template-state";
import { cn } from "@/lib/utils";

// Guide vivant du système décrit dans DIRECTION.md. Les valeurs chiffrées des
// exemples sont fictives et signalées comme telles.

type Swatch = { token: string; hex: string; role: string; className: string; dark?: boolean };

const SURFACES: Swatch[] = [
  { token: "night", hex: "#100c0b", role: "Cave : hero, récit, barre latérale", className: "bg-night", dark: true },
  { token: "oxblood", hex: "#2b0e13", role: "Panneaux sombres chauds, clôture", className: "bg-oxblood", dark: true },
  { token: "paper", hex: "#f4efe6", role: "Page claire", className: "bg-paper" },
  { token: "paper-hi", hex: "#fbf8f2", role: "Cartes, feuilles", className: "bg-paper-hi" },
  { token: "paper-deep", hex: "#eae2d3", role: "Puits, bandes alternées", className: "bg-paper-deep" },
];

const INKS: Swatch[] = [
  { token: "ink", hex: "#17120f", role: "Texte", className: "bg-ink", dark: true },
  { token: "slate", hex: "#6b6257", role: "Texte secondaire", className: "bg-slate", dark: true },
  { token: "line", hex: "#e0d8c8", role: "Filets", className: "bg-line" },
  { token: "wine", hex: "#7a1e2c", role: "Accent unique : actions, actif, focus", className: "bg-wine", dark: true },
  { token: "gold", hex: "#c2a056", role: "Filets et texte sur fond sombre", className: "bg-gold" },
  { token: "gold-ink", hex: "#7a5f1e", role: "Or lisible sur papier", className: "bg-gold-ink", dark: true },
];

const STATUSES = [
  { token: "status-sell", hex: "#a8323f", label: "Vendre", pill: "bg-status-sell/10 text-status-sell", dot: "bg-status-sell" },
  { token: "status-stable", hex: "#8c8478", label: "Stable", pill: "bg-status-stable/10 text-status-stable", dot: "bg-status-stable" },
  { token: "status-amber", hex: "#b9803a", label: "Attention", pill: "bg-status-amber/10 text-status-amber", dot: "bg-status-amber" },
  { token: "status-good", hex: "#2f6b4a", label: "Favorable", pill: "bg-status-good/10 text-status-good", dot: "bg-status-good" },
];

const CHART = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"];

const BUTTON_VARIANTS = [
  { variant: "default", label: "Principal", note: "ink, survol wine" },
  { variant: "wine", label: "Action de marque", note: "wine" },
  { variant: "outline", label: "Secondaire", note: "filet" },
  { variant: "secondary", label: "Discret", note: "paper-deep" },
  { variant: "ghost", label: "Fantôme", note: "sans fond" },
  { variant: "link", label: "Lien", note: "wine souligné" },
  { variant: "destructive", label: "Supprimer", note: "status-sell" },
] as const;

const ROWS = [
  { name: "Château exemple A", vintage: "2015", qty: 6, value: "1 200 €", status: STATUSES[3] },
  { name: "Domaine exemple B", vintage: "2018", qty: 3, value: "540 €", status: STATUSES[1] },
  { name: "Maison exemple C", vintage: "2012", qty: 12, value: "2 880 €", status: STATUSES[0] },
];

function Section({
  index,
  title,
  note,
  children,
}: {
  index: string;
  title: React.ReactNode;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-x-12 gap-y-6 border-t border-line py-12 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <div>
        <p className="label font-mono text-wine">{index}</p>
        <h2 className="display mt-3 font-display text-3xl text-ink">{title}</h2>
        {note && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{note}</p>}
      </div>
      <div className="min-w-0 space-y-8">{children}</div>
    </section>
  );
}

function SwatchGrid({ items }: { items: Swatch[] }) {
  return (
    <div className="overflow-hidden rounded-md border border-line bg-card">
    <ul className="-mb-px -mr-px grid grid-cols-2 sm:grid-cols-3">
      {items.map((item) => (
        <li key={item.token} className="flex flex-col border-b border-r border-line">
          <div className={cn("flex h-20 items-end p-3", item.className)}>
            <span className={cn("label font-mono", item.dark ? "text-paper/80" : "text-ink/70")}>{item.hex}</span>
          </div>
          <div className="p-3">
            <p className="font-mono text-[13px] text-ink">{item.token}</p>
            <p className="mt-1 text-xs leading-snug text-muted-foreground">{item.role}</p>
          </div>
        </li>
      ))}
    </ul>
    </div>
  );
}

function Pill({ status }: { status: (typeof STATUSES)[number] }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium", status.pill)}>
      <span className={cn("size-1.5 rounded-full", status.dot)} aria-hidden="true" />
      {status.label}
    </span>
  );
}

export default function DesignSystemPage() {
  return (
    <>
      <header className="py-14 sm:py-20">
        <p className="label font-mono text-wine">Guide vivant · DIRECTION.md</p>
        <h1 className="display mt-5 font-display text-[clamp(3rem,8vw,6rem)] text-ink">
          Papier, encre,
          <br />
          <span className="italic">un seul accent.</span>
        </h1>
        <p className="mt-6 max-w-md text-sm leading-relaxed text-muted-foreground">
          Des filets plutôt que des ombres. Trois voix typographiques. Moins de phrases, plus de chiffres.
        </p>
      </header>

      <Section index="01" title="Palette" note="Jetons uniquement : aucun hexadécimal ni gris Tailwind dans les écrans.">
        <div>
          <p className="label mb-3 font-mono text-muted-foreground">Surfaces</p>
          <SwatchGrid items={SURFACES} />
        </div>
        <div>
          <p className="label mb-3 font-mono text-muted-foreground">Encre, filets, accent</p>
          <SwatchGrid items={INKS} />
        </div>
        <div>
          <p className="label mb-3 font-mono text-muted-foreground">Séries de graphique · ordre fixe</p>
          <ul className="flex overflow-hidden rounded-md border border-line">
            {CHART.map((name) => (
              <li key={name} className="flex h-14 flex-1 items-end p-2" style={{ background: `var(--${name})` }}>
                <span className="label font-mono text-paper-hi">{name.replace("chart-", "")}</span>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section index="02" title={<>Trois <span className="italic">voix</span></>} note="Fraunces pour dire, Geist pour faire, Geist Mono pour consigner.">
        <div className="divide-y divide-line rounded-md border border-line bg-card">
          <div className="grid gap-3 p-5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-baseline">
            <p className="label font-mono text-muted-foreground">Fraunces · .display</p>
            <p className="display font-display text-5xl text-ink">
              Votre cave, <span className="italic">en clair.</span>
            </p>
          </div>
          <div className="grid gap-3 p-5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-baseline">
            <p className="label font-mono text-muted-foreground">Fraunces · .figure</p>
            <div>
              <p className="figure font-display text-6xl text-ink">48 200 €</p>
              <p className="label mt-2 font-mono text-muted-foreground">Exemple illustratif · un chiffre clé par écran</p>
            </div>
          </div>
          <div className="grid gap-3 p-5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-baseline">
            <p className="label font-mono text-muted-foreground">Geist · interface</p>
            <div>
              <p className="text-[15px] font-semibold text-ink">Titre de carte, 15 px / 600</p>
              <p className="mt-1 text-sm text-ink">Corps de texte, 14 px. Des phrases de moins de douze mots.</p>
              <p className="mt-1 text-sm text-muted-foreground">Texte secondaire, même corps, couleur slate.</p>
            </div>
          </div>
          <div className="grid gap-3 p-5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-baseline">
            <p className="label font-mono text-muted-foreground">Geist Mono · .label</p>
            <p className="label font-mono text-ink">Étiquette · En-tête de tableau · 12 mars 2026 · PB-4F2A91C0</p>
          </div>
        </div>
      </Section>

      <Section index="03" title="Boutons" note="Hauteur 40 px, rayon 6 px. Une seule action de marque par écran.">
        <div className="overflow-hidden rounded-md border border-line bg-card">
        <ul className="-mb-px -mr-px grid sm:grid-cols-2 xl:grid-cols-3">
          {BUTTON_VARIANTS.map(({ variant, label, note }) => (
            <li key={variant} className="flex flex-col items-start gap-4 border-b border-r border-line p-5">
              <Button variant={variant}>{label}</Button>
              <p className="label font-mono text-muted-foreground">
                {variant} · {note}
              </p>
            </li>
          ))}
        </ul>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm">Petit</Button>
          <Button>Défaut</Button>
          <Button size="lg">Grand</Button>
          <Button size="icon" aria-label="Ajouter">
            <Plus className="size-4" aria-hidden="true" />
          </Button>
          <Button variant="wine" className="gap-2">
            <Plus className="size-4" aria-hidden="true" />
            Avec icône
          </Button>
          <Button disabled>Désactivé</Button>
        </div>
      </Section>

      <Section index="04" title={<>Pastilles <span className="italic">d&apos;état</span></>} note="La couleur de l'état sur une teinte à 10 % d'elle-même.">
        <ul className="grid gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
          {STATUSES.map((status) => (
            <li key={status.token} className="flex flex-col items-start gap-4 bg-card p-5">
              <Pill status={status} />
              <p className="label font-mono text-muted-foreground">
                {status.token}
                <br />
                {status.hex}
              </p>
            </li>
          ))}
        </ul>
        <div>
          <p className="label mb-3 font-mono text-muted-foreground">Composant Badge</p>
          <div className="flex flex-wrap items-center gap-2">
            <Badge>Défaut</Badge>
            <Badge variant="secondary">Secondaire</Badge>
            <Badge variant="outline">Filet</Badge>
            <Badge variant="wine">Wine</Badge>
            <Badge variant="sell">Vendre</Badge>
            <Badge variant="stable">Stable</Badge>
            <Badge variant="amber">Attention</Badge>
            <Badge variant="destructive">Erreur</Badge>
          </div>
        </div>
      </Section>

      <Section index="05" title={<>Carte <span className="italic">&amp; indicateur</span></>} note="En-tête : titre, sous-titre en étiquette, contrôle à droite.">
        <div className="grid gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-3">
          <div className="flex flex-col gap-4 bg-card p-5">
            <p className="label font-mono text-muted-foreground">Valeur estimée</p>
            <p className="figure font-display text-[2.75rem] text-ink">48 200 €</p>
            <p className="label mt-auto font-mono text-muted-foreground">Fourchette 44 500 – 52 000 €</p>
          </div>
          <div className="flex flex-col gap-4 bg-card p-5">
            <p className="label font-mono text-muted-foreground">Score de confiance</p>
            <p className="text-[1.75rem] font-medium leading-none tracking-tight tabular-nums text-ink">82 / 100</p>
            <p className="mt-auto"><Pill status={STATUSES[3]} /></p>
          </div>
          <div className="flex flex-col gap-4 bg-card p-5">
            <p className="label font-mono text-muted-foreground">Score de liquidité</p>
            <p className="text-[1.75rem] font-medium leading-none tracking-tight tabular-nums text-ink">64 / 100</p>
            <p className="mt-auto"><Pill status={STATUSES[1]} /></p>
          </div>
        </div>
        <p className="label font-mono text-muted-foreground">Exemple illustratif</p>

        <div className="rounded-md border border-line bg-card">
          <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
            <div>
              <h3 className="text-[15px] font-semibold text-ink">Titre de carte</h3>
              <p className="label mt-1 font-mono text-muted-foreground">Sous-titre · 12 derniers mois</p>
            </div>
            <Button variant="outline" size="sm">Contrôle</Button>
          </header>
          <div className="p-5">
            <svg viewBox="0 0 600 120" className="h-28 w-full" role="img" aria-label="Courbe d'exemple">
              <line x1="0" x2="600" y1="119" y2="119" stroke="var(--border)" />
              <line x1="0" x2="600" y1="60" y2="60" stroke="var(--border)" />
              <path d="M0 96 L80 88 L160 92 L240 70 L320 74 L400 48 L480 52 L600 24" fill="none" stroke="var(--chart-1)" strokeWidth="1.5" />
              <path d="M0 104 L80 100 L160 94 L240 96 L320 84 L400 86 L480 72 L600 66" fill="none" stroke="var(--chart-2)" strokeWidth="1.5" />
            </svg>
          </div>
        </div>
      </Section>

      <Section index="06" title="Tableau" note="En-têtes en mono, nombres tabulaires alignés à droite.">
        <div className="overflow-hidden rounded-md border border-line bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Bouteille</TableHead>
                <TableHead>Millésime</TableHead>
                <TableHead className="text-right">Qté</TableHead>
                <TableHead className="text-right">Valeur</TableHead>
                <TableHead>État</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ROWS.map((row) => (
                <TableRow key={row.name}>
                  <TableCell className="font-medium text-ink">{row.name}</TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">{row.vintage}</TableCell>
                  <TableCell className="text-right tabular-nums">{row.qty}</TableCell>
                  <TableCell className="text-right tabular-nums">{row.value}</TableCell>
                  <TableCell><Pill status={row.status} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <p className="label font-mono text-muted-foreground">Exemple illustratif</p>
      </Section>

      <Section index="07" title="Formulaire" note="Étiquette au-dessus, aide en dessous, erreur en status-sell.">
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="ds-name">Nom</Label>
            <Input id="ds-name" placeholder="Jean Dupont" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="ds-search">Recherche</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input id="ds-search" className="pl-9" placeholder="Appellation, domaine…" />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="ds-error">Adresse email</Label>
            <Input id="ds-error" defaultValue="invalide" aria-invalid="true" aria-describedby="ds-error-msg" />
            <p id="ds-error-msg" className="text-xs text-destructive">Format d&apos;adresse email invalide.</p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="ds-disabled">Désactivé</Label>
            <Input id="ds-disabled" disabled defaultValue="Lecture seule" />
          </div>
          <div className="flex items-center gap-2.5">
            <Checkbox id="ds-check" defaultChecked />
            <Label htmlFor="ds-check" className="font-normal">Case à cocher</Label>
          </div>
          <div className="flex items-center gap-2.5">
            <Switch id="ds-switch" defaultChecked />
            <Label htmlFor="ds-switch" className="font-normal">Interrupteur</Label>
          </div>
        </div>

        <Tabs defaultValue="a">
          <TabsList>
            <TabsTrigger value="a">Onglet actif</TabsTrigger>
            <TabsTrigger value="b">Onglet</TabsTrigger>
          </TabsList>
          <TabsContent value="a" className="pt-3 text-sm text-muted-foreground">Contenu du premier onglet.</TabsContent>
          <TabsContent value="b" className="pt-3 text-sm text-muted-foreground">Contenu du second onglet.</TabsContent>
        </Tabs>
      </Section>

      <Section index="08" title={<>État <span className="italic">vide</span></>} note="La mise en page reste en place ; un message, une action.">
        <div className="rounded-md border border-line bg-card">
          <EmptyState
            icon={FileText}
            title="Aucun rapport généré"
            description="Sans trois ventes comparables : « données insuffisantes »."
            action={{ label: "Générer un rapport", href: "/dashboard/reports" }}
          />
        </div>
      </Section>
    </>
  );
}
