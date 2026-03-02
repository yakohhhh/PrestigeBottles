import { Bottle } from '../models/Bottle';
import { Report } from '../models/Report';
import { PlanTier } from '../models/Subscription';

const KEYS = {
  BOTTLES: 'pb_bottles',
  REPORTS: 'pb_reports',
  ONBOARDING: 'pb_onboarding_done',
  PLAN: 'pb_plan',
};

export async function saveBottles(bottles: Bottle[]): Promise<void> {
  try {
    localStorage.setItem(KEYS.BOTTLES, JSON.stringify(bottles));
  } catch (e) {
    console.error('Failed to save bottles:', e);
  }
}

export async function loadBottles(): Promise<Bottle[]> {
  try {
    const data = localStorage.getItem(KEYS.BOTTLES);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export async function saveReports(reports: Report[]): Promise<void> {
  try {
    localStorage.setItem(KEYS.REPORTS, JSON.stringify(reports));
  } catch (e) {
    console.error('Failed to save reports:', e);
  }
}

export async function loadReports(): Promise<Report[]> {
  try {
    const data = localStorage.getItem(KEYS.REPORTS);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export async function saveOnboardingComplete(): Promise<void> {
  localStorage.setItem(KEYS.ONBOARDING, 'true');
}

export async function isOnboardingComplete(): Promise<boolean> {
  return localStorage.getItem(KEYS.ONBOARDING) === 'true';
}

export async function savePlan(plan: PlanTier): Promise<void> {
  localStorage.setItem(KEYS.PLAN, plan);
}

export async function getCurrentPlan(): Promise<PlanTier> {
  return (localStorage.getItem(KEYS.PLAN) as PlanTier) || 'free';
}
