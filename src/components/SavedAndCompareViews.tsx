import { useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  Clock,
  ExternalLink,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  computeCostBreakdown,
  deriveAvailabilityStatus,
  formatDateShort,
  formatLocal,
  formatRelativeConfirmed,
  isListingStale,
} from '../lib/currency';
import { EmptyState, StatusText } from './PortalLayout';
import { PropertyImage } from './PropertyImage';
import { VerificationStatusBadge } from './VerificationUI';
import {
  AVAILABILITY_LABELS,
  MAX_COMPARE_PROPERTIES,
  ROOM_TYPE_LABELS,
  VERIFICATION_STATUS_LABELS,
  type PropertyListing,
} from '../types/stayscope';

interface SavedPropertiesViewProps {
  properties: PropertyListing[];
  compareIds: string[];
  compareLimitReached: boolean;
  isAuthenticated: boolean;
  onOpenListing: (property: PropertyListing) => void;
  onRemoveSaved: (propertyId: string) => void;
  onToggleCompare: (propertyId: string) => void;
  onOpenCompare: () => void;
  onBrowse: () => void;
}

export function SavedPropertiesView({
  properties,
  compareIds,
  compareLimitReached,
  isAuthenticated,
  onOpenListing,
  onRemoveSaved,
  onToggleCompare,
  onOpenCompare,
  onBrowse,
}: SavedPropertiesViewProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#1E293B] tracking-tight">
            Saved Properties
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Review your shortlisted stays, check when availability was last updated, and send up to {MAX_COMPARE_PROPERTIES} to comparison.
          </p>
        </div>
        {compareIds.length > 0 && (
          <button
            type="button"
            onClick={onOpenCompare}
            className="px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
          >
            Compare Selected ({compareIds.length}/{MAX_COMPARE_PROPERTIES})
          </button>
        )}
      </div>

      {/* Persistence transparency notice */}
      <div
        className={`rounded-xl border px-4 py-3 text-xs leading-relaxed ${
          isAuthenticated
            ? 'bg-white border-slate-200 text-[#64748B]'
            : 'bg-amber-50 border-amber-200 text-amber-900'
        }`}
      >
        {isAuthenticated ? (
          <span>
            <strong className="text-[#1E293B]">Account persistence:</strong> Saved properties are stored against your signed-in student profile in Firestore and are visible only to you.
          </span>
        ) : (
          <span>
            <strong className="font-semibold">Simulated local persistence:</strong> You are browsing signed out, so saved properties are stored only in this browser. Sign in with Google to save them to your student account.
          </span>
        )}
      </div>

      {compareLimitReached && (
        <div className="rounded-xl border border-[#2563EB]/25 bg-[#2563EB]/5 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#2563EB]">
          <span>
            Comparison limit reached ({MAX_COMPARE_PROPERTIES}/{MAX_COMPARE_PROPERTIES}). Remove a property from comparison to add another.
          </span>
          <button
            type="button"
            onClick={onOpenCompare}
            className="font-semibold text-[#2563EB] hover:underline whitespace-nowrap shrink-0 text-left sm:text-right"
          >
            Manage comparison
          </button>
        </div>
      )}

      {properties.length === 0 ? (
        <EmptyState
          title="No saved properties yet"
          description="Tap the Save icon on any property card or details page to keep shortlisted accommodation options here."
          actionLabel="Browse accommodation"
          onAction={onBrowse}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {properties.map((property) => {
            const cost = computeCostBreakdown(property);
            const availStatus = deriveAvailabilityStatus(property);
            const stale = isListingStale(property.lastConfirmedDate);
            const isCompared = compareIds.includes(property.id);
            const disabledAdd = !isCompared && compareLimitReached;

            return (
              <article
                key={property.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col hover:border-slate-300 transition-colors"
              >
                <div className="flex flex-col sm:flex-row">
                  <button
                    type="button"
                    onClick={() => onOpenListing(property)}
                    className="sm:w-44 aspect-[16/10] sm:aspect-auto bg-slate-100 shrink-0 overflow-hidden text-left focus-visible:outline-2 focus-visible:outline-[#2563EB]"
                  >
                    <PropertyImage
                      src={property.imageUrl}
                      alt={`${property.title} in ${property.city}`}
                      cityLabel={`${property.city}, ${property.country}`}
                      className="w-full h-full object-cover"
                    />
                  </button>

                  <div className="p-4 flex-1 min-w-0 flex flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-[#64748B] truncate">
                          {property.city}, {property.country}
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          {ROOM_TYPE_LABELS[property.roomType] || 'Not provided'}
                        </p>
                        <button
                          type="button"
                          onClick={() => onOpenListing(property)}
                          className="text-left mt-1 group"
                        >
                          <h2 className="font-display text-base font-semibold text-[#1E293B] group-hover:text-[#2563EB] transition-colors truncate">
                            {property.title}
                          </h2>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveSaved(property.id)}
                        aria-label={`Remove ${property.title} from saved properties`}
                        title="Remove from saved"
                        className="p-1.5 text-[#64748B] hover:text-[#DC2626] hover:bg-red-50 rounded-lg transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <StatusText status={availStatus} />
                      <span className="text-slate-300 text-xs" aria-hidden="true">·</span>
                      <span className="font-mono text-xs text-[#64748B] tabular-nums">
                        {property.availableUnits} / {property.totalUnits} open
                      </span>
                      <span className="text-slate-300 text-xs" aria-hidden="true">·</span>
                      <VerificationStatusBadge status={property.verificationStatus || 'not_submitted'} />
                    </div>

                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-baseline justify-between gap-2">
                      <div>
                        <span className="font-mono text-base font-semibold text-[#1E293B] tabular-nums">
                          {property.weeklyRent > 0 ? `${formatLocal(cost.monthlyBase, property.currency)}` : 'Not provided'}
                        </span>
                        {property.weeklyRent > 0 && (
                          <span className="text-xs text-[#64748B] ml-1">/ mo</span>
                        )}
                      </div>
                      {property.weeklyRent > 0 && (
                        <span className="font-mono text-xs text-[#64748B] tabular-nums">
                          {formatLocal(property.weeklyRent, property.currency)}/wk
                        </span>
                      )}
                    </div>

                    <p
                      className={`mt-2 inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums ${
                        stale ? 'text-[#B45309] font-medium' : 'text-[#64748B]'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Updated: {formatDateShort(property.lastConfirmedDate)} ({formatRelativeConfirmed(property.lastConfirmedDate)})
                        {stale ? ' · Outdated' : ''}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="px-4 py-3 border-t border-slate-100 bg-[#F8FAFC]/60 flex flex-wrap items-center justify-between gap-2 mt-auto">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenListing(property)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Listing</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleCompare(property.id)}
                      aria-pressed={isCompared}
                      title={
                        disabledAdd
                          ? `Maximum ${MAX_COMPARE_PROPERTIES} properties can be compared`
                          : isCompared
                            ? 'Remove from comparison'
                            : 'Add to comparison'
                      }
                      className={`inline-flex items-center gap-1 px-3 py-2 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap ${
                        isCompared
                          ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB]'
                          : disabledAdd
                            ? 'border-slate-200 bg-white text-slate-400 hover:border-slate-300'
                            : 'border-slate-200 bg-white text-[#1E293B] hover:bg-slate-50'
                      }`}
                    >
                      {isCompared ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      <span>{isCompared ? 'Compared' : 'Compare'}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveSaved(property.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#DC2626] transition-colors whitespace-nowrap"
                  >
                    <Bookmark className="w-3.5 h-3.5" fill="currentColor" />
                    <span>Remove</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface ComparisonRow {
  key: string;
  label: string;
  values: {
    propertyId: string;
    compareKey: string;
    display: ReactNode;
  }[];
  differs: boolean;
}

interface PropertyComparisonViewProps {
  properties: PropertyListing[];
  savedIds: string[];
  onRemoveCompare: (propertyId: string) => void;
  onClearCompare: () => void;
  onToggleSave: (propertyId: string) => void;
  onOpenListing: (property: PropertyListing) => void;
  onBrowse: () => void;
}

export function PropertyComparisonView({
  properties,
  savedIds,
  onRemoveCompare,
  onClearCompare,
  onToggleSave,
  onOpenListing,
  onBrowse,
}: PropertyComparisonViewProps) {
  const [highlightDiffs, setHighlightDiffs] = useState(true);

  const rows: ComparisonRow[] = useMemo(() => {
    if (properties.length === 0) return [];

    const makeRow = (
      key: string,
      label: string,
      extractor: (p: PropertyListing) => { compareKey: string; display: ReactNode }
    ): ComparisonRow => {
      const values = properties.map((p) => {
        const res = extractor(p);
        return { propertyId: p.id, ...res };
      });
      const distinct = new Set(values.map((v) => v.compareKey));
      return {
        key,
        label,
        values,
        differs: properties.length >= 2 && distinct.size > 1,
      };
    };

    const notProvided = (
      <span className="text-xs font-medium text-[#B45309]">Not provided</span>
    );

    return [
      makeRow('location', 'Location', (p) => {
        const parts = [p.neighborhood, p.city, p.country].filter((s) => s && s.trim());
        const text = parts.length > 0 ? parts.join(', ') : '';
        return {
          compareKey: text.toLowerCase(),
          display: text ? <span className="text-[#1E293B]">{text}</span> : notProvided,
        };
      }),

      makeRow('monthly_rent', 'Monthly rent', (p) => {
        if (!p.weeklyRent || p.weeklyRent <= 0) {
          return { compareKey: 'not_provided', display: notProvided };
        }
        const cost = computeCostBreakdown(p);
        return {
          compareKey: `${p.currency}-${cost.monthlyBase}`,
          display: (
            <div>
              <span className="font-mono font-semibold text-[#1E293B] tabular-nums">
                {formatLocal(cost.monthlyBase, p.currency)} / mo
              </span>
              <span className="block text-[11px] font-mono text-[#64748B] tabular-nums mt-0.5">
                ({formatLocal(p.weeklyRent, p.currency)} / wk base)
              </span>
            </div>
          ),
        };
      }),

      makeRow('deposit', 'Deposit', (p) => {
        const cost = computeCostBreakdown(p);
        if (!cost.depositDisclosed || !p.weeklyRent) {
          return { compareKey: 'not_provided', display: notProvided };
        }
        if (cost.depositLocal === 0) {
          return {
            compareKey: 'zero',
            display: <span className="text-[#10B981] font-medium">Zero deposit</span>,
          };
        }
        return {
          compareKey: `${p.currency}-${cost.depositLocal}-${p.depositWeeks}`,
          display: (
            <span className="font-mono text-[#1E293B] tabular-nums">
              {formatLocal(cost.depositLocal, p.currency)}{' '}
              <span className="font-sans text-xs text-[#64748B]">({p.depositWeeks} wks)</span>
            </span>
          ),
        };
      }),

      makeRow('additional_fees', 'Additional fees', (p) => {
        const cost = computeCostBreakdown(p);
        const note = p.additionalFeesNote?.trim() || '';
        if (!cost.bookingFeeDisclosed && !note) {
          return { compareKey: 'not_provided', display: notProvided };
        }
        const feeText = !cost.bookingFeeDisclosed
          ? 'Booking fee: Not provided'
          : cost.bookingFeeLocal === 0
            ? 'Booking fee: None disclosed'
            : `Booking fee: ${formatLocal(cost.bookingFeeLocal, p.currency)}`;
        return {
          compareKey: `${feeText}|${note}`.toLowerCase(),
          display: (
            <div className="space-y-1">
              <p className={!cost.bookingFeeDisclosed ? 'text-xs font-medium text-[#B45309]' : 'text-[#1E293B]'}>
                {feeText}
              </p>
              {note && <p className="text-xs text-[#64748B] leading-relaxed">{note}</p>}
            </div>
          ),
        };
      }),

      makeRow('bills', 'Bills included or excluded', (p) => {
        if (p.billsIncluded) {
          return {
            compareKey: 'included',
            display: <span className="text-[#10B981] font-medium">Included</span>,
          };
        }
        if (p.estimatedMonthlyUtilities > 0) {
          return {
            compareKey: `excluded-${p.currency}-${p.estimatedMonthlyUtilities}`,
            display: (
              <span className="text-[#1E293B]">
                Excluded{' '}
                <span className="text-xs font-mono text-[#64748B] tabular-nums">
                  (est. {formatLocal(p.estimatedMonthlyUtilities, p.currency)}/mo)
                </span>
              </span>
            ),
          };
        }
        return {
          compareKey: 'excluded-unknown',
          display: (
            <span className="text-[#B45309] font-medium text-xs">
              Excluded · Estimated amount not provided
            </span>
          ),
        };
      }),

      makeRow('room_type', 'Room type', (p) => {
        const label = ROOM_TYPE_LABELS[p.roomType];
        return {
          compareKey: p.roomType || 'not_provided',
          display: label ? <span className="text-[#1E293B]">{label}</span> : notProvided,
        };
      }),

      makeRow('availability', 'Availability status', (p) => {
        const status = deriveAvailabilityStatus(p);
        return {
          compareKey: `${status}-${p.availableUnits}`,
          display: (
            <div className="flex flex-wrap items-center gap-2">
              <StatusText status={status} />
              <span className="font-mono text-xs text-[#64748B] tabular-nums">
                ({p.availableUnits} / {p.totalUnits} open)
              </span>
              <span className="sr-only">{AVAILABILITY_LABELS[status]}</span>
            </div>
          ),
        };
      }),

      makeRow('last_availability_update', 'Last availability update', (p) => {
        const stale = isListingStale(p.lastConfirmedDate);
        if (!p.lastConfirmedDate) {
          return {
            compareKey: 'missing',
            display: (
              <div className="space-y-1">
                {notProvided}
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B45309]">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  Outdated / unconfirmed
                </span>
              </div>
            ),
          };
        }
        return {
          compareKey: `${formatDateShort(p.lastConfirmedDate)}-${stale ? 'stale' : 'fresh'}`,
          display: (
            <div className="space-y-1">
              <p className={`font-mono text-xs tabular-nums ${stale ? 'text-[#B45309] font-semibold' : 'text-[#1E293B]'}`}>
                {formatDateShort(p.lastConfirmedDate)}
              </p>
              <p className={`text-[11px] ${stale ? 'text-[#B45309]' : 'text-[#64748B]'}`}>
                {formatRelativeConfirmed(p.lastConfirmedDate)}
              </p>
              {stale && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B45309] bg-amber-100/80 border border-amber-200 px-2 py-0.5 rounded-md">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  Outdated (&gt;7 days)
                </span>
              )}
            </div>
          ),
        };
      }),

      makeRow('university_distance', 'University distance', (p) => {
        if (!p.nearestUniversity && !p.walkMinutes) {
          return { compareKey: 'not_provided', display: notProvided };
        }
        const line = p.walkMinutes
          ? `${p.walkMinutes} min walk to ${p.nearestUniversity || 'university'}`
          : p.nearestUniversity;
        return {
          compareKey: `${p.walkMinutes}-${p.nearestUniversity}`.toLowerCase(),
          display: (
            <div>
              <p className="text-[#1E293B]">{line}</p>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                Source: {p.distanceSource ? p.distanceSource : 'Not provided'}
              </p>
            </div>
          ),
        };
      }),

      makeRow('amenities', 'Property amenities', (p) => {
        const list =
          p.buildingFacilities && p.buildingFacilities.length > 0
            ? p.buildingFacilities
            : p.amenities && p.amenities.length > 0
              ? p.amenities
              : [];
        if (list.length === 0) {
          return { compareKey: 'not_provided', display: notProvided };
        }
        const normalized = [...list].sort().join(', ');
        return {
          compareKey: normalized.toLowerCase(),
          display: <p className="text-xs text-[#1E293B] leading-relaxed">{list.join(', ')}</p>,
        };
      }),

      makeRow('contract_duration', 'Contract duration', (p) => {
        if (!p.contractWeeks || p.contractWeeks <= 0) {
          return { compareKey: 'not_provided', display: notProvided };
        }
        return {
          compareKey: `${p.contractWeeks}-${p.intakeLabel}`.toLowerCase(),
          display: (
            <div>
              <p className="text-[#1E293B] font-medium">
                {p.contractWeeks} weeks
                {p.intakeLabel ? <span className="font-normal text-[#64748B]"> · {p.intakeLabel}</span> : null}
              </p>
              {p.contractConditions && (
                <p className="text-[11px] text-[#64748B] mt-0.5 leading-relaxed">{p.contractConditions}</p>
              )}
            </div>
          ),
        };
      }),

      makeRow('cancellation_policy', 'Cancellation & refund policy', (p) => {
        const policy = p.cancellationPolicy?.trim() || '';
        const visaText = p.visaRefundPolicy ? 'Visa refund included' : 'Visa refund not offered';
        if (!policy) {
          return { compareKey: 'not_provided', display: notProvided };
        }
        return {
          compareKey: `${policy}|${p.visaRefundPolicy}`.toLowerCase(),
          display: (
            <div className="space-y-1">
              <p className="text-xs text-[#1E293B] leading-relaxed">{policy}</p>
              <p className={`text-[11px] font-medium ${p.visaRefundPolicy ? 'text-[#10B981]' : 'text-[#64748B]'}`}>
                {visaText}
              </p>
            </div>
          ),
        };
      }),

      makeRow('verification_status', 'Verification status', (p) => {
        const status = p.verificationStatus || 'not_submitted';
        return {
          compareKey: status,
          display: (
            <div className="space-y-1">
              <VerificationStatusBadge status={status} />
              <span className="sr-only">{VERIFICATION_STATUS_LABELS[status]}</span>
            </div>
          ),
        };
      }),
    ];
  }, [properties]);

  const diffCount = rows.filter((r) => r.differs).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#1E293B] tracking-tight">
            Property Comparison
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Compare up to {MAX_COMPARE_PROPERTIES} residences side by side using disclosed listing data ({properties.length}/{MAX_COMPARE_PROPERTIES} selected).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {properties.length < MAX_COMPARE_PROPERTIES && (
            <button
              type="button"
              onClick={onBrowse}
              className="px-3.5 py-2 text-xs font-semibold border border-slate-200 bg-white text-[#2563EB] rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Add Property
            </button>
          )}
          {properties.length > 0 && (
            <button
              type="button"
              onClick={onClearCompare}
              className="px-3.5 py-2 text-xs font-medium border border-slate-200 bg-white text-[#64748B] hover:text-[#DC2626] hover:border-red-200 rounded-lg transition-colors whitespace-nowrap"
            >
              Clear Comparison
            </button>
          )}
        </div>
      </div>

      {/* Transparency & neutrality disclaimer */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs text-[#64748B] leading-relaxed">
        Properties are shown neutrally with no automatic ranking or winner recommendation. Missing information is displayed as{' '}
        <span className="font-medium text-[#B45309]">Not provided</span>. Total contract cost is not calculated here because rent, deposit, fee, or utility disclosures may be incomplete across selected listings.
      </div>

      {properties.length === MAX_COMPARE_PROPERTIES && (
        <div className="bg-[#2563EB]/6 border border-[#2563EB]/25 rounded-xl px-4 py-3 text-xs text-[#2563EB]">
          Maximum of {MAX_COMPARE_PROPERTIES} properties selected. Remove a listing below before adding a different one to compare.
        </div>
      )}

      {properties.length === 1 && (
        <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#64748B]">
          <span>Select 1 or 2 more properties to highlight differences side by side.</span>
          <button
            type="button"
            onClick={onBrowse}
            className="font-semibold text-[#2563EB] hover:underline whitespace-nowrap shrink-0 text-left sm:text-right"
          >
            Browse more stays
          </button>
        </div>
      )}

      {properties.length === 0 ? (
        <EmptyState
          title="No properties selected for comparison"
          description={`Select up to ${MAX_COMPARE_PROPERTIES} properties using the Compare button on any listing card or property details page.`}
          actionLabel="Browse accommodation"
          onAction={onBrowse}
        />
      ) : (
        <>
          {properties.length >= 2 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1E293B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={highlightDiffs}
                  onChange={(e) => setHighlightDiffs(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 accent-[#2563EB]"
                />
                <span>Highlight differences between properties</span>
              </label>
              <span className="text-xs text-[#64748B] font-mono tabular-nums">
                {diffCount} of {rows.length} fields differ
              </span>
            </div>
          )}

          {/* Desktop / Tablet: horizontally scrollable side-by-side table */}
          <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F8FAFC]">
                  <th className="sticky left-0 z-10 bg-[#F8FAFC] text-left text-xs font-semibold text-[#64748B] px-5 py-4 min-w-[200px] border-r border-slate-200">
                    Property name
                  </th>
                  {properties.map((p) => {
                    const isSaved = savedIds.includes(p.id);
                    return (
                      <th
                        key={p.id}
                        className="text-left align-top px-5 py-4 min-w-[240px] max-w-[320px] border-r last:border-r-0 border-slate-200/70"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenListing(p)}
                            className="text-left font-display text-base font-semibold text-[#1E293B] hover:text-[#2563EB] transition-colors"
                          >
                            {p.title}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveCompare(p.id)}
                            aria-label={`Remove ${p.title} from comparison`}
                            title="Remove from comparison"
                            className="p-1 text-[#64748B] hover:text-[#DC2626] rounded hover:bg-red-50 shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="mt-3 flex items-center gap-2 font-normal">
                          <button
                            type="button"
                            onClick={() => onOpenListing(p)}
                            className="text-xs font-semibold text-[#2563EB] hover:text-[#2563EB] hover:underline"
                          >
                            Open listing
                          </button>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => onToggleSave(p.id)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#2563EB]"
                          >
                            <Bookmark className="w-3 h-3" fill={isSaved ? 'currentColor' : 'none'} />
                            <span>{isSaved ? 'Saved' : 'Save'}</span>
                          </button>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const isHighlighted = highlightDiffs && row.differs;
                  return (
                    <tr
                      key={row.key}
                      className={`border-b last:border-b-0 border-slate-100 ${
                        isHighlighted ? 'bg-[#2563EB]/[0.035]' : 'bg-white'
                      }`}
                    >
                      <td
                        className={`sticky left-0 z-10 px-5 py-4 align-top text-xs font-semibold border-r border-slate-200 ${
                          isHighlighted
                            ? 'bg-[#EFF5FF] text-[#2563EB] border-l-2 border-l-[#2563EB]'
                            : 'bg-white text-[#64748B]'
                        }`}
                      >
                        <div>{row.label}</div>
                        {isHighlighted && (
                          <span className="inline-block mt-1 text-[10px] font-semibold uppercase tracking-wide text-[#2563EB]">
                            Differs
                          </span>
                        )}
                      </td>
                      {row.values.map((v) => (
                        <td
                          key={v.propertyId}
                          className="px-5 py-4 align-top text-sm border-r last:border-r-0 border-slate-100"
                        >
                          {v.display}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile: stacked property comparison cards showing every single field */}
          <div className="md:hidden space-y-5">
            {properties.map((p) => {
              const isSaved = savedIds.includes(p.id);
              return (
                <article
                  key={p.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                >
                  <div className="px-4 py-3.5 bg-[#F8FAFC] border-b border-slate-200 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenListing(p)}
                        className="text-left font-display text-base font-semibold text-[#1E293B] hover:text-[#2563EB]"
                      >
                        {p.title}
                      </button>
                      <div className="mt-1.5 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onOpenListing(p)}
                          className="text-xs font-semibold text-[#2563EB] hover:underline"
                        >
                          Open listing
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleSave(p.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B]"
                        >
                          <Bookmark className="w-3 h-3" fill={isSaved ? 'currentColor' : 'none'} />
                          <span>{isSaved ? 'Saved' : 'Save'}</span>
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveCompare(p.id)}
                      aria-label={`Remove ${p.title} from comparison`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 bg-white text-[#64748B] hover:text-[#DC2626] rounded-lg shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>

                  <dl className="divide-y divide-slate-100">
                    {rows.map((row) => {
                      const val = row.values.find((v) => v.propertyId === p.id);
                      const isHighlighted = highlightDiffs && row.differs;
                      return (
                        <div
                          key={row.key}
                          className={`px-4 py-3 ${
                            isHighlighted
                              ? 'bg-[#2563EB]/[0.04] border-l-2 border-l-[#2563EB]'
                              : ''
                          }`}
                        >
                          <dt className="flex items-center justify-between gap-2 text-xs font-medium text-[#64748B]">
                            <span>{row.label}</span>
                            {isHighlighted && (
                              <span className="text-[10px] font-semibold uppercase tracking-wide text-[#2563EB]">
                                Differs
                              </span>
                            )}
                          </dt>
                          <dd className="mt-1 text-sm">{val?.display}</dd>
                        </div>
                      );
                    })}
                  </dl>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
