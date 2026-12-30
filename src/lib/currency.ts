import { STALE_THRESHOLD_DAYS, type AvailabilityStatus, type CurrencyCode, type PropertyListing, type RoomAvailabilityStatus } from '../types/stayscope';

export const CURRENCY_SYMBOL: Record<CurrencyCode, string> = {
  GBP: '£',
  EUR: '€',
  CAD: 'CA$',
  AUD: 'A$',
};

// Indicative FX rates to INR for student budget transparency (explicitly labeled as indicative)
export const FX_TO_INR: Record<CurrencyCode, number> = {
  GBP: 108,
  EUR: 92,
  CAD: 62,
  AUD: 55,
};

export function toInr(amount: number, currency: CurrencyCode): number {
  return Math.round(amount * FX_TO_INR[currency]);
}

export function weeklyToMonthly(weekly: number): number {
  return Math.round((weekly * 52) / 12);
}

export function formatLocal(amount: number, currency: CurrencyCode): string {
  return `${CURRENCY_SYMBOL[currency]}${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatInrCompact(amount: number): string {
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(2)}L`;
  }
  return formatInr(amount);
}

export function getDaysSince(isoDate?: string): number | null {
  if (!isoDate) return null;
  const parsed = Date.parse(isoDate);
  if (Number.isNaN(parsed)) return null;
  const diffMs = Date.now() - parsed;
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

export function isListingStale(isoDate?: string, thresholdDays: number = STALE_THRESHOLD_DAYS): boolean {
  const days = getDaysSince(isoDate);
  if (days === null) return true;
  return days >= thresholdDays;
}

export function formatDateShort(isoDate?: string): string {
  if (!isoDate) return 'Not confirmed';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return 'Not confirmed';
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatRelativeConfirmed(isoDate?: string): string {
  const days = getDaysSince(isoDate);
  if (days === null) return 'Never confirmed';
  if (days === 0) return 'Confirmed today';
  if (days === 1) return 'Confirmed 1 day ago';
  return `Confirmed ${days} days ago`;
}

export function deriveAvailabilityStatus(property: PropertyListing): AvailabilityStatus {
  if (property.availabilityStatus) return property.availabilityStatus;
  if (isListingStale(property.lastConfirmedDate, 14)) return 'unconfirmed';
  if (property.availableUnits <= 0) return 'unconfirmed';
  if (property.availableUnits <= 5) return 'limited';
  return 'available';
}

export function deriveRoomStatus(availableUnits: number, explicit?: RoomAvailabilityStatus): RoomAvailabilityStatus {
  if (explicit) return explicit;
  if (availableUnits <= 0) return 'sold_out';
  if (availableUnits <= 3) return 'limited';
  return 'available';
}

export interface CostBreakdown {
  currency: CurrencyCode;
  weeklyBase: number;
  monthlyBase: number;
  weeklyUtilities: number;
  monthlyUtilities: number;
  effectiveWeeklyLocal: number;
  effectiveMonthlyLocal: number;
  effectiveWeeklyInr: number;
  effectiveMonthlyInr: number;
  contractTotalRentLocal: number;
  contractTotalRentInr: number;
  depositLocal: number;
  depositInr: number;
  depositDisclosed: boolean;
  bookingFeeLocal: number;
  bookingFeeInr: number;
  bookingFeeDisclosed: boolean;
  utilitiesContractLocal: number;
  utilitiesContractInr: number;
  upfrontLocal: number;
  upfrontInr: number;
  allInContractLocal: number;
  allInContractInr: number;
  missingCosts: string[];
  hasMissingCosts: boolean;
}

export function computeCostBreakdown(
  property: PropertyListing,
  overrideWeeklyRent?: number,
  overrideWeeks?: number
): CostBreakdown {
  const weeklyBase = overrideWeeklyRent ?? property.weeklyRent;
  const contractWeeks = overrideWeeks ?? property.contractWeeks;
  const monthlyBase = weeklyToMonthly(weeklyBase);

  const depositDisclosed = property.depositDisclosed !== false;
  const bookingFeeDisclosed = property.bookingFeeDisclosed !== false;

  const utilitiesUnconfirmed = !property.billsIncluded && property.estimatedMonthlyUtilities <= 0;
  const weeklyUtilities = property.billsIncluded
    ? 0
    : Math.round((property.estimatedMonthlyUtilities * 12) / 52);
  const monthlyUtilities = property.billsIncluded ? 0 : property.estimatedMonthlyUtilities;

  const effectiveWeeklyLocal = weeklyBase + weeklyUtilities;
  const effectiveMonthlyLocal = weeklyToMonthly(effectiveWeeklyLocal);
  const contractTotalRentLocal = weeklyBase * contractWeeks;
  const utilitiesContractLocal = weeklyUtilities * contractWeeks;
  const depositLocal = depositDisclosed ? weeklyBase * property.depositWeeks : 0;
  const bookingFeeLocal = bookingFeeDisclosed ? property.bookingFee : 0;
  const upfrontLocal = depositLocal + bookingFeeLocal + weeklyBase * 4;
  const allInContractLocal = contractTotalRentLocal + utilitiesContractLocal + bookingFeeLocal;

  const missingSet = new Set<string>(property.missingCosts || []);
  if (!depositDisclosed) missingSet.add('Security deposit amount');
  if (!bookingFeeDisclosed) missingSet.add('Booking / administrative fee');
  if (utilitiesUnconfirmed) missingSet.add('Estimated monthly utility bills');
  const missingCosts = Array.from(missingSet);

  return {
    currency: property.currency,
    weeklyBase,
    monthlyBase,
    weeklyUtilities,
    monthlyUtilities,
    effectiveWeeklyLocal,
    effectiveMonthlyLocal,
    effectiveWeeklyInr: toInr(effectiveWeeklyLocal, property.currency),
    effectiveMonthlyInr: toInr(effectiveMonthlyLocal, property.currency),
    contractTotalRentLocal,
    contractTotalRentInr: toInr(contractTotalRentLocal, property.currency),
    depositLocal,
    depositInr: toInr(depositLocal, property.currency),
    depositDisclosed,
    bookingFeeLocal,
    bookingFeeInr: toInr(bookingFeeLocal, property.currency),
    bookingFeeDisclosed,
    utilitiesContractLocal,
    utilitiesContractInr: toInr(utilitiesContractLocal, property.currency),
    upfrontLocal,
    upfrontInr: toInr(upfrontLocal, property.currency),
    allInContractLocal,
    allInContractInr: toInr(allInContractLocal, property.currency),
    missingCosts,
    hasMissingCosts: missingCosts.length > 0,
  };
}

export function downloadCsv(filename: string, rows: Record<string, string | number | boolean>[]): void {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escape = (val: string | number | boolean) => {
    const str = String(val ?? '');
    return `"${str.replace(/"/g, '""')}"`;
  };
  const csv = [
    headers.map(escape).join(','),
    ...rows.map((row) => headers.map((h) => escape(row[h])).join(',')),
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
