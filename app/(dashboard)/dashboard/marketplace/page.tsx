"use client";

import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";
import { AlcoholLegalNotice } from "@/components/alcohol-legal-notice";
import { RealtimeIndicator } from "@/components/realtime/realtime-indicator";
import { useCellar, useMyListings } from "@/lib/realtime";
import { MyListingsTab } from "@/components/marketplace/my-listings-tab";
import { ExploreTab } from "@/components/marketplace/explore-tab";
import { useExplore } from "@/components/marketplace/use-explore";
import { ON_SALE_STATUSES } from "@/components/marketplace/config";

type TabId = "mes-annonces" | "explorer";

const TAB_ORDER: TabId[] = ["mes-annonces", "explorer"];

export default function MarketplacePage() {
  const ids = useId();
  const [activeTab, setActiveTab] = useState<TabId>("mes-annonces");
  // Horloge de référence pour « il y a … » et le badge « Nouveau » : figée au
  // montage, puis avancée à chaque réponse de l'API (pas d'appel impur au rendu).
  const [mountedAt] = useState(() => Date.now());

  const cellar = useCellar();
  const myListings = useMyListings();
  const explore = useExplore();
  const { listings } = explore;

  const onSaleCount = useMemo(
    () => myListings.data?.filter((l) => ON_SALE_STATUSES.includes(l.status)).length,
    [myListings.data],
  );

  const now = Math.max(mountedAt, listings.updatedAt ?? 0, myListings.updatedAt ?? 0);

  const tabs: { id: TabId; label: string; count?: number }[] = [
    { id: "mes-annonces", label: "Mes annonces", count: onSaleCount },
    { id: "explorer", label: "Explorer", count: listings.data?.total },
  ];

  const tabId = (id: TabId) => `${ids}-tab-${id}`;
  const panelId = (id: TabId) => `${ids}-panel-${id}`;

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const index = TAB_ORDER.indexOf(activeTab);
    const next = TAB_ORDER[(index + (event.key === "ArrowRight" ? 1 : TAB_ORDER.length - 1)) % TAB_ORDER.length];
    setActiveTab(next);
    document.getElementById(tabId(next))?.focus();
  }

  return (
    <div className="flex flex-col overflow-hidden h-full">
      <header className="border-b border-line px-1 pb-6 sm:px-2">
        <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-4">
          <div>
            <p className="label font-mono text-wine">Entre membres</p>
            <h1 className="display mt-3 font-display text-4xl text-ink sm:text-5xl">Marketplace</h1>
            <p className="mt-3 text-sm text-muted-foreground">Vendez vos bouteilles, découvrez celles des membres.</p>
          </div>
          <RealtimeIndicator status={listings.status} updatedAt={listings.updatedAt} />
        </div>
      </header>

      <main className="flex-1 overflow-y-auto bg-background">
        <div className="mx-auto max-w-7xl space-y-6 px-1 py-6 sm:px-2">
          <div
            role="tablist"
            aria-label="Sections de la marketplace"
            className="flex w-fit items-center gap-6 border-b border-line"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={tabId(tab.id)}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={selected ? panelId(tab.id) : undefined}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={onTabKeyDown}
                  className={cn(
                    "-mb-px flex items-center gap-2 border-b-2 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine",
                    selected ? "border-wine text-ink" : "border-transparent text-muted-foreground hover:text-ink",
                  )}
                >
                  {tab.label}
                  {tab.count !== undefined && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 font-mono text-[11px] tabular-nums",
                        selected ? "bg-wine/10 text-wine" : "bg-paper-deep text-muted-foreground",
                      )}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div
            id={panelId(activeTab)}
            role="tabpanel"
            aria-labelledby={tabId(activeTab)}
            tabIndex={0}
            className="focus:outline-none"
          >
            {activeTab === "mes-annonces" ? (
              <MyListingsTab cellar={cellar} myListings={myListings} now={now} />
            ) : (
              <ExploreTab explore={explore} now={now} onSellRequest={() => setActiveTab("mes-annonces")} />
            )}
          </div>

          <AlcoholLegalNotice />
        </div>
      </main>
    </div>
  );
}
