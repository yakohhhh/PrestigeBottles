import { Bottle } from '../models/Bottle';
import { Listing } from '../models/MarketData';

let listings: Listing[] = [];

export function calculateCommission(price: number): number {
  return Math.round(price * 0.05);
}

export function getSuggestedPrice(bottle: Bottle): number {
  return Math.round(bottle.estimatedMid * 0.95);
}

export function listBottle(bottle: Bottle, askingPrice: number): Listing {
  const listing: Listing = {
    id: `lst-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
    bottleId: bottle.id,
    bottleName: bottle.domain,
    appellation: bottle.appellation,
    askingPrice,
    suggestedPrice: getSuggestedPrice(bottle),
    commission: calculateCommission(askingPrice),
    status: 'en_vente',
    listedAt: new Date().toISOString(),
    trustScore: bottle.trustScore,
  };
  listings.push(listing);
  return listing;
}

export function updateListingStatus(listingId: string, status: Listing['status']): Listing | null {
  const listing = listings.find(l => l.id === listingId);
  if (listing) {
    listing.status = status;
  }
  return listing || null;
}

export function getMyListings(): Listing[] {
  return [...listings];
}

export function removeListing(listingId: string): void {
  listings = listings.filter(l => l.id !== listingId);
}
