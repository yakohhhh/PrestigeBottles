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
      <header className="bg-white border-b border-surface-border px-6 py-5">
        <div className="max-w-7xl mx-auto flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold text-charcoal">Marketplace</h1>
            <p className="text-sm text-slate mt-1">
              Vendez les vins et champagnes de votre cave ou découvrez les bouteilles proposées par les membres
            </p>
          </div>
          <RealtimeIndicator status={listings.status} updatedAt={listings.updatedAt} />
        </div>
      </header>

      <main className="flex-1 overflow-y-auto bg-surface-bg">
        <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
          <div
            role="tablist"
            aria-label="Sections de la marketplace"
            className="flex items-center gap-1 bg-white rounded-xl border border-surface-border p-1 w-fit"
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
                    "flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium transition-all",
                    selected ? "bg-wine text-white shadow-sm" : "text-slate hover:text-charcoal hover:bg-surface-bg",
                  )}
                >
                  {tab.label}
                  {tab.count !== undefined && (
                    <span
                      className={cn(
                        "text-[11px] font-mono px-1.5 py-0.5 rounded-full",
                        selected ? "bg-white/20 text-white" : "bg-surface-bg text-slate",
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
