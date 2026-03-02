import { PlanTier, SubscriptionPlan, PLANS } from '../models/Subscription';
import { savePlan, getCurrentPlan as getStoredPlan } from './StorageService';

let currentPlan: PlanTier = 'free';
let initialized = false;

async function init() {
  if (!initialized) {
    currentPlan = await getStoredPlan();
    initialized = true;
  }
}

export function getCurrentPlanTier(): PlanTier {
  return currentPlan;
}

export function getPlanDetails(tier?: PlanTier): SubscriptionPlan {
  const t = tier || currentPlan;
  return PLANS.find(p => p.id === t) || PLANS[0];
}

export function canScan(currentMonthScans: number): boolean {
  const plan = getPlanDetails();
  return plan.limits.scansPerMonth === -1 || currentMonthScans < plan.limits.scansPerMonth;
}

export function canGenerateReport(currentMonthReports: number): boolean {
  const plan = getPlanDetails();
  return plan.limits.reportsPerMonth === -1 || currentMonthReports < plan.limits.reportsPerMonth;
}

export function canAddBottle(currentBottleCount: number): boolean {
  const plan = getPlanDetails();
  return plan.limits.maxBottles === -1 || currentBottleCount < plan.limits.maxBottles;
}

export function hasFeature(feature: 'marketplace' | 'advancedScore' | 'notaryMode'): boolean {
  const plan = getPlanDetails();
  return plan.limits[feature];
}

export async function upgradePlan(newPlan: PlanTier): Promise<void> {
  currentPlan = newPlan;
  await savePlan(newPlan);
}

export async function initSubscription(): Promise<void> {
  await init();
}
