import { Bookmark, Check, Plus } from 'lucide-react';
import { PropertyImage } from './PropertyImage';
import { VerificationStatusBadge } from './VerificationUI';
import {
  computeCostBreakdown,
  deriveAvailabilityStatus,
  formatInr,
  formatLocal,
  formatRelativeConfirmed,
  isListingStale,
} from '../lib/currency';
import { AVAILABILITY_LABELS, ROOM_TYPE_LABELS, type PropertyListing } from '../types/stayscope';

interface PropertyCardProps {
  property: PropertyListing;
  saved: boolean;
  compared: boolean;
  compareLimitReached?: boolean;
  onViewDetails: (property: PropertyListing) => void;
  onToggleSave: (propertyId: string) => void;
  onToggleCompare: (propertyId: string) => void;
}

export function PropertyCard({
  property,
  saved,
  compared,
  compareLimitReached = false,
  onViewDetails,
  onToggleSave,
  onToggleCompare,
}: PropertyCardProps) {
  const cost = computeCostBreakdown(property);
  const availStatus = deriveAvailabilityStatus(property);
  const stale = isListingStale(property.lastConfirmedDate);

  const statusTone =
    availStatus === 'available'
      ? 'text-[#10B981]'
      : availStatus === 'limited'
        ? 'text-[#B45309]'
        : 'text-[#64748B]';

  return (
    <article className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col hover:border-slate-300 transition-colors">
      <button
        type="button"
        onClick={() => onViewDetails(property)}
        className="relative aspect-[4/3] w-full overflow-hidden text-left bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
      >
        <PropertyImage
          src={property.imageUrl}
          alt={`${property.title} in ${property.city}`}
          cityLabel={`${property.city}, ${property.country}`}
          className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.02]"
        />
      </button>

      <div className="p-5 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="truncate text-[#64748B]">
            {property.city}, {property.country}
            <span className="mx-1.5" aria-hidden="true">·</span>
            {ROOM_TYPE_LABELS[property.roomType]}
          </span>
          <span className={`font-semibold whitespace-nowrap shrink-0 ${statusTone}`}>
            {AVAILABILITY_LABELS[availStatus]}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onViewDetails(property)}
          className="text-left mt-1.5 group focus-visible:outline-2 focus-visible:outline-[#2563EB]"
        >
          <h3 className="font-display text-lg font-semibold text-[#1E293B] group-hover:text-[#2563EB] transition-colors">
            {property.title}
          </h3>
        </button>

        <p className="text-xs text-[#64748B] mt-1">
          {property.walkMinutes} min walk to {property.nearestUniversity}
        </p>

        <div className="mt-2.5">
          <VerificationStatusBadge status={property.verificationStatus || 'not_submitted'} />
        </div>

        <div className="mt-4 pt-4 border-t border-slate-100 flex items-baseline justify-between gap-3">
          <div>
            <span className="font-mono text-lg font-semibold text-[#1E293B] tabular-nums">
              {formatLocal(property.weeklyRent, property.currency)}
            </span>
            <span className="text-xs text-[#64748B] ml-1">/ wk</span>
            <span className="text-xs text-slate-400 mx-1.5">·</span>
            <span className="font-mono text-xs text-[#64748B] tabular-nums">
              {formatLocal(cost.monthlyBase, property.currency)}/mo
            </span>
          </div>
          <span className="font-mono text-xs text-[#64748B] tabular-nums shrink-0">
            ~{formatInr(cost.effectiveWeeklyInr)}
          </span>
        </div>

        <p className="text-xs text-[#64748B] mt-2 leading-relaxed">
          {property.billsIncluded ? 'Bills included' : 'Bills excluded'}
          <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
          {cost.hasMissingCosts ? (
            <span className="font-medium text-[#B45309]">{cost.missingCosts.length} cost{cost.missingCosts.length === 1 ? '' : 's'} missing</span>
          ) : (
            <span className="text-[#10B981]">Costs disclosed</span>
          )}
        </p>

        <p className={`text-[11px] mt-1.5 font-mono tabular-nums ${stale ? 'text-[#B45309] font-medium' : 'text-[#64748B]'}`}>
          {formatRelativeConfirmed(property.lastConfirmedDate)}
          {stale ? ' · Needs update' : ''}
        </p>

        <div className="mt-auto pt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onViewDetails(property)}
            className="flex-1 px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
          >
            Cost &amp; Availability
          </button>
          <button
            type="button"
            onClick={() => onToggleCompare(property.id)}
            aria-pressed={compared}
            title={
              compared
                ? 'Remove from comparison'
                : compareLimitReached
                  ? 'Maximum 3 properties can be compared at a time'
                  : 'Add to comparison (max 3)'
            }
            className={`px-3 py-2 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 ${
              compared
                ? 'border-[#2563EB] bg-[#2563EB]/8 text-[#2563EB]'
                : compareLimitReached
                  ? 'border-slate-200 text-slate-400 hover:border-slate-300'
                  : 'border-slate-200 text-[#64748B] hover:border-slate-300 hover:text-[#1E293B]'
            }`}
          >
            {compared ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{compared ? 'Compared' : 'Compare'}</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleSave(property.id)}
            aria-pressed={saved}
            aria-label={saved ? `Remove ${property.title} from saved properties` : `Save ${property.title}`}
            title={saved ? 'Remove from saved properties' : 'Save property'}
            className={`p-2 border rounded-lg transition-colors shrink-0 ${
              saved
                ? 'border-[#2563EB] bg-[#2563EB]/8 text-[#2563EB]'
                : 'border-slate-200 text-[#64748B] hover:border-slate-300 hover:text-[#1E293B]'
            }`}
          >
            <Bookmark className="w-4 h-4" fill={saved ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>
    </article>
  );
}
