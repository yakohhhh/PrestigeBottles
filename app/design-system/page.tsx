"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  Wine,
  Plus,
  Trash2,
  Settings,
  Search,
  Info,
  ChevronRight,
  Mail,
  Check,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";

// ---------------------------------------------------------------------------
// Design Tokens Section
// ---------------------------------------------------------------------------

const brandColors = [
  { name: "wine", hex: "#722F37", className: "bg-wine" },
  { name: "wine-hover", hex: "#5A1F2A", className: "bg-wine-hover" },
  { name: "gold", hex: "#B8963E", className: "bg-gold" },
  { name: "gold-muted", hex: "#A6873A", className: "bg-gold-muted" },
  { name: "olive", hex: "#6F7D4E", className: "bg-olive" },
];

const statusColors = [
  { name: "status-sell", hex: "#B23A48", className: "bg-status-sell" },
  { name: "status-stable", hex: "#9CA3AF", className: "bg-status-stable" },
  { name: "status-amber", hex: "#D4A373", className: "bg-status-amber" },
];

const surfaceColors = [
  { name: "surface-bg", hex: "#FAFAF7", className: "bg-surface-bg" },
  { name: "surface-card", hex: "#FFFFFF", className: "bg-surface-card" },
  { name: "surface-border", hex: "#E8E2D9", className: "bg-surface-border" },
];

const textColors = [
  { name: "charcoal", hex: "#1C1917", className: "bg-charcoal" },
  { name: "slate", hex: "#78716C", className: "bg-slate" },
];

function ColorSwatch({ name, hex, className }: { name: string; hex: string; className: string }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <div className={`w-16 h-16 rounded-lg border border-surface-border ${className}`} />
      <span className="text-xs font-medium text-charcoal">{name}</span>
      <span className="text-xs text-slate">{hex}</span>
    </div>
  );
}

function DesignTokensSection() {
  return (
    <div className="space-y-8">
      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-4">Brand Palette</h3>
        <div className="flex flex-wrap gap-6">
          {brandColors.map((c) => <ColorSwatch key={c.name} {...c} />)}
        </div>
      </div>

      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-4">Status Colors</h3>
        <div className="flex flex-wrap gap-6">
          {statusColors.map((c) => <ColorSwatch key={c.name} {...c} />)}
        </div>
      </div>

      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-4">Surfaces</h3>
        <div className="flex flex-wrap gap-6">
          {surfaceColors.map((c) => <ColorSwatch key={c.name} {...c} />)}
        </div>
      </div>

      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-4">Text Colors</h3>
        <div className="flex flex-wrap gap-6">
          {textColors.map((c) => <ColorSwatch key={c.name} {...c} />)}
        </div>
      </div>

      <Separator />

      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-4">Typography</h3>
        <div className="space-y-3">
          <p className="text-4xl font-bold">Heading 1 — Inter Bold 36px</p>
          <p className="text-3xl font-semibold">Heading 2 — Inter Semibold 30px</p>
          <p className="text-2xl font-semibold">Heading 3 — Inter Semibold 24px</p>
          <p className="text-xl font-medium">Heading 4 — Inter Medium 20px</p>
          <p className="text-base">Body — Inter Regular 16px</p>
          <p className="text-sm text-slate">Small — Inter Regular 14px</p>
          <p className="text-xs text-slate">Caption — Inter Regular 12px</p>
        </div>
      </div>

      <Separator />

      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-4">Border Radius</h3>
        <div className="flex flex-wrap gap-6 items-end">
          {[
            { label: "sm", className: "rounded-sm" },
            { label: "md", className: "rounded-md" },
            { label: "lg", className: "rounded-lg" },
            { label: "xl", className: "rounded-xl" },
            { label: "full", className: "rounded-full" },
          ].map((r) => (
            <div key={r.label} className="flex flex-col items-center gap-2">
              <div className={`w-16 h-16 bg-wine/20 border border-wine/40 ${r.className}`} />
              <span className="text-xs font-medium text-charcoal">{r.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Buttons Section
// ---------------------------------------------------------------------------

function ButtonsSection() {
  return (
    <div className="space-y-8">
      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-1">Variants</h3>
        <p className="text-sm text-slate mb-4">
          <code className="text-xs bg-muted px-1 py-0.5 rounded">{"import { Button } from \"@/components/ui/button\""}</code>
        </p>
        <div className="flex flex-wrap gap-3">
          <Button variant="default">Default</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="destructive">Destructive</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="link">Link</Button>
          <Button variant="wine">Wine</Button>
        </div>
      </div>

      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-4">Sizes</h3>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm">Small</Button>
          <Button size="default">Default</Button>
          <Button size="lg">Large</Button>
          <Button size="icon"><Plus className="h-4 w-4" /></Button>
        </div>
      </div>

      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-4">With Icons</h3>
        <div className="flex flex-wrap gap-3">
          <Button variant="wine"><Wine className="h-4 w-4 mr-2" />Add Bottle</Button>
          <Button variant="destructive"><Trash2 className="h-4 w-4 mr-2" />Delete</Button>
          <Button variant="outline"><Settings className="h-4 w-4 mr-2" />Settings</Button>
        </div>
      </div>

      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-4">States</h3>
        <div className="flex flex-wrap gap-3">
          <Button disabled>Disabled</Button>
          <Button variant="wine" disabled>Disabled Wine</Button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Form Controls Section
// ---------------------------------------------------------------------------

function FormControlsSection() {
  const [switchOn, setSwitchOn] = useState(false);

  return (
    <div className="space-y-8">
      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-1">Input</h3>
        <p className="text-sm text-slate mb-4">
          <code className="text-xs bg-muted px-1 py-0.5 rounded">{"import { Input } from \"@/components/ui/input\""}</code>
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl">
          <div className="space-y-2">
            <Label htmlFor="default-input">Default</Label>
            <Input id="default-input" placeholder="Enter text..." />
          </div>
          <div className="space-y-2">
            <Label htmlFor="search-input">With Icon</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate" />
              <Input id="search-input" placeholder="Search bottles..." className="pl-9" />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="disabled-input">Disabled</Label>
            <Input id="disabled-input" placeholder="Disabled" disabled />
          </div>
        </div>
      </div>

      <Separator />

      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-1">Select</h3>
        <p className="text-sm text-slate mb-4">
          <code className="text-xs bg-muted px-1 py-0.5 rounded">{"import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from \"@/components/ui/select\""}</code>
        </p>
        <Select>
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder="Select region" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="bordeaux">Bordeaux</SelectItem>
            <SelectItem value="bourgogne">Bourgogne</SelectItem>
            <SelectItem value="champagne">Champagne</SelectItem>
            <SelectItem value="rhone">Vallée du Rhône</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Separator />

      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-1">Checkbox</h3>
        <p className="text-sm text-slate mb-4">
          <code className="text-xs bg-muted px-1 py-0.5 rounded">{"import { Checkbox } from \"@/components/ui/checkbox\""}</code>
        </p>
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Checkbox id="terms" />
            <Label htmlFor="terms">Accept terms and conditions</Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="newsletter" defaultChecked />
            <Label htmlFor="newsletter">Subscribe to newsletter</Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="disabled-cb" disabled />
            <Label htmlFor="disabled-cb" className="text-slate">Disabled</Label>
          </div>
        </div>
      </div>

      <Separator />

      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-1">Switch</h3>
        <p className="text-sm text-slate mb-4">
          <code className="text-xs bg-muted px-1 py-0.5 rounded">{"import { Switch } from \"@/components/ui/switch\""}</code>
        </p>
        <div className="flex items-center gap-3">
          <Switch id="dark-mode" checked={switchOn} onCheckedChange={setSwitchOn} />
          <Label htmlFor="dark-mode">Dark Mode ({switchOn ? "On" : "Off"})</Label>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Data Display Section
// ---------------------------------------------------------------------------

function DataDisplaySection() {
  return (
    <div className="space-y-8">
      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-1">Card</h3>
        <p className="text-sm text-slate mb-4">
          <code className="text-xs bg-muted px-1 py-0.5 rounded">{"import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from \"@/components/ui/card\""}</code>
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl">
          <Card>
            <CardHeader>
              <CardTitle>Portfolio Summary</CardTitle>
              <CardDescription>Overview of your wine portfolio value</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-wine">€124,500</p>
              <p className="text-sm text-slate">+12.3% this year</p>
            </CardContent>
            <CardFooter>
              <Button variant="outline" size="sm">View Details <ChevronRight className="h-4 w-4 ml-1" /></Button>
            </CardFooter>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Top Performer</CardTitle>
              <CardDescription>Best performing bottle this quarter</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="font-semibold">Château Margaux 2015</p>
              <p className="text-sm text-slate">+24.5% ROI</p>
            </CardContent>
            <CardFooter>
              <Badge variant="wine">Premium</Badge>
            </CardFooter>
          </Card>
        </div>
      </div>

      <Separator />

      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-1">Badge</h3>
        <p className="text-sm text-slate mb-4">
          <code className="text-xs bg-muted px-1 py-0.5 rounded">{"import { Badge } from \"@/components/ui/badge\""}</code>
        </p>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Badge variant="default">Default</Badge>
            <Badge variant="secondary">Secondary</Badge>
            <Badge variant="destructive">Destructive</Badge>
            <Badge variant="outline">Outline</Badge>
          </div>
          <p className="text-sm font-medium text-charcoal mt-4">Brand & Status variants:</p>
          <div className="flex flex-wrap gap-2">
            <Badge variant="wine">Wine</Badge>
            <Badge variant="sell">Sell</Badge>
            <Badge variant="stable">Stable</Badge>
            <Badge variant="amber">Amber</Badge>
          </div>
        </div>
      </div>

      <Separator />

      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-1">Avatar</h3>
        <p className="text-sm text-slate mb-4">
          <code className="text-xs bg-muted px-1 py-0.5 rounded">{"import { Avatar, AvatarImage, AvatarFallback } from \"@/components/ui/avatar\""}</code>
        </p>
        <div className="flex gap-4 items-center">
          <Avatar>
            <AvatarImage src="https://github.com/shadcn.png" alt="User" />
            <AvatarFallback>CN</AvatarFallback>
          </Avatar>
          <Avatar>
            <AvatarFallback className="bg-wine text-white">PB</AvatarFallback>
          </Avatar>
          <Avatar>
            <AvatarFallback className="bg-gold text-white">VR</AvatarFallback>
          </Avatar>
        </div>
      </div>

      <Separator />

      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-1">Skeleton</h3>
        <p className="text-sm text-slate mb-4">
          <code className="text-xs bg-muted px-1 py-0.5 rounded">{"import { Skeleton } from \"@/components/ui/skeleton\""}</code>
        </p>
        <div className="flex items-center gap-4">
          <Skeleton className="h-12 w-12 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-[200px]" />
            <Skeleton className="h-4 w-[150px]" />
          </div>
        </div>
      </div>

      <Separator />

      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-1">Table</h3>
        <p className="text-sm text-slate mb-4">
          <code className="text-xs bg-muted px-1 py-0.5 rounded">{"import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from \"@/components/ui/table\""}</code>
        </p>
        <div className="max-w-3xl border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Bottle</TableHead>
                <TableHead>Region</TableHead>
                <TableHead>Year</TableHead>
                <TableHead className="text-right">Value</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell className="font-medium">Château Margaux</TableCell>
                <TableCell>Bordeaux</TableCell>
                <TableCell>2015</TableCell>
                <TableCell className="text-right">€890</TableCell>
                <TableCell><Badge variant="sell">Sell</Badge></TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="font-medium">Romanée-Conti</TableCell>
                <TableCell>Bourgogne</TableCell>
                <TableCell>2018</TableCell>
                <TableCell className="text-right">€12,400</TableCell>
                <TableCell><Badge variant="amber">Hold</Badge></TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="font-medium">Dom Pérignon</TableCell>
                <TableCell>Champagne</TableCell>
                <TableCell>2012</TableCell>
                <TableCell className="text-right">€320</TableCell>
                <TableCell><Badge variant="stable">Stable</Badge></TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Feedback Section
// ---------------------------------------------------------------------------

function FeedbackSection() {
  return (
    <div className="space-y-8">
      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-1">Dialog (Modal)</h3>
        <p className="text-sm text-slate mb-4">
          <code className="text-xs bg-muted px-1 py-0.5 rounded">{"import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from \"@/components/ui/dialog\""}</code>
        </p>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline">Open Dialog</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Confirm Action</DialogTitle>
              <DialogDescription>
                Are you sure you want to remove this bottle from your portfolio?
                This action cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Cancel</Button>
              </DialogClose>
              <DialogClose asChild>
                <Button variant="destructive">Remove</Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <Separator />

      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-1">Toast (Sonner)</h3>
        <p className="text-sm text-slate mb-4">
          <code className="text-xs bg-muted px-1 py-0.5 rounded">{"import { toast } from \"sonner\""}</code>
        </p>
        <div className="flex flex-wrap gap-3">
          <Button
            variant="outline"
            onClick={() => toast.success("Bottle added to portfolio")}
          >
            <Check className="h-4 w-4 mr-2" />Success Toast
          </Button>
          <Button
            variant="outline"
            onClick={() => toast.error("Failed to update valuation")}
          >
            Error Toast
          </Button>
          <Button
            variant="outline"
            onClick={() => toast.info("New market data available")}
          >
            <Info className="h-4 w-4 mr-2" />Info Toast
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              toast("New bottle detected", {
                description: "Château Latour 2010 — Estimated: €650",
                action: { label: "View", onClick: () => {} },
              })
            }
          >
            <Mail className="h-4 w-4 mr-2" />Action Toast
          </Button>
        </div>
      </div>

      <Separator />

      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-1">Tooltip</h3>
        <p className="text-sm text-slate mb-4">
          <code className="text-xs bg-muted px-1 py-0.5 rounded">{"import { Tooltip, TooltipTrigger, TooltipContent } from \"@/components/ui/tooltip\""}</code>
        </p>
        <div className="flex flex-wrap gap-4">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="icon">
                <Info className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>Score based on market analysis</p>
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="wine">
                <Wine className="h-4 w-4 mr-2" />Hover me
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              <p>Add a new bottle to your collection</p>
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Layout Section
// ---------------------------------------------------------------------------

function LayoutSection() {
  return (
    <div className="space-y-8">
      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-1">Separator</h3>
        <p className="text-sm text-slate mb-4">
          <code className="text-xs bg-muted px-1 py-0.5 rounded">{"import { Separator } from \"@/components/ui/separator\""}</code>
        </p>
        <div className="max-w-md space-y-1">
          <p className="text-sm font-medium">Horizontal:</p>
          <Separator />
          <p className="text-sm text-slate">Content below separator</p>
        </div>
        <div className="flex items-center gap-4 h-8 mt-4">
          <p className="text-sm">Left</p>
          <Separator orientation="vertical" />
          <p className="text-sm">Center</p>
          <Separator orientation="vertical" />
          <p className="text-sm">Right</p>
        </div>
      </div>

      <Separator />

      <div>
        <h3 className="text-lg font-semibold text-charcoal mb-1">Tabs</h3>
        <p className="text-sm text-slate mb-4">
          <code className="text-xs bg-muted px-1 py-0.5 rounded">{"import { Tabs, TabsList, TabsTrigger, TabsContent } from \"@/components/ui/tabs\""}</code>
        </p>
        <Tabs defaultValue="overview" className="max-w-md">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="analytics">Analytics</TabsTrigger>
            <TabsTrigger value="reports">Reports</TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className="mt-3">
            <p className="text-sm text-slate">Overview tab content goes here.</p>
          </TabsContent>
          <TabsContent value="analytics" className="mt-3">
            <p className="text-sm text-slate">Analytics tab content goes here.</p>
          </TabsContent>
          <TabsContent value="reports" className="mt-3">
            <p className="text-sm text-slate">Reports tab content goes here.</p>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------

export default function DesignSystemPage() {
  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-3xl font-bold text-charcoal">Components</h2>
        <p className="text-slate mt-1">
          16 reusable, accessible components built on shadcn/ui and Radix UI primitives.
        </p>
      </div>

      <Tabs defaultValue="tokens" className="w-full">
        <TabsList className="flex-wrap h-auto gap-1">
          <TabsTrigger value="tokens">Design Tokens</TabsTrigger>
          <TabsTrigger value="buttons">Buttons</TabsTrigger>
          <TabsTrigger value="forms">Form Controls</TabsTrigger>
          <TabsTrigger value="data">Data Display</TabsTrigger>
          <TabsTrigger value="feedback">Feedback</TabsTrigger>
          <TabsTrigger value="layout">Layout</TabsTrigger>
        </TabsList>

        <div className="mt-8">
          <TabsContent value="tokens"><DesignTokensSection /></TabsContent>
          <TabsContent value="buttons"><ButtonsSection /></TabsContent>
          <TabsContent value="forms"><FormControlsSection /></TabsContent>
          <TabsContent value="data"><DataDisplaySection /></TabsContent>
          <TabsContent value="feedback"><FeedbackSection /></TabsContent>
          <TabsContent value="layout"><LayoutSection /></TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
