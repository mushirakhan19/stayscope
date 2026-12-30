import { useState } from 'react';
import { Check, Clock, ShieldCheck, X } from 'lucide-react';
import { PropertyImage } from './PropertyImage';
import { formatDateTime } from './EnquiryTimeline';
import {
  PHOTO_CATEGORY_LABELS,
  VERIFICATION_STATUS_DESCRIPTIONS,
  VERIFICATION_STATUS_LABELS,
  type PhotoCategory,
  type PropertyListing,
  type PropertyPhotoItem,
  type VerificationHistoryItem,
  type VerificationStatus,
} from '../types/stayscope';

const VERIF_BADGE_CLASSES: Record<VerificationStatus, string> = {
  not_submitted: 'bg-slate-100 text-[#64748B] border-slate-200',
  under_review: 'bg-[#2563EB]/10 text-[#2563EB] border-[#2563EB]/25',
  verified: 'bg-[#10B981]/12 text-[#047857] border-[#10B981]/30',
  changes_required: 'bg-[#F59E0B]/12 text-[#B45309] border-[#F59E0B]/30',
  rejected: 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/25',
};

export function VerificationStatusBadge({
  status = 'not_submitted',
  showIcon = true,
}: {
  status?: VerificationStatus;
  showIcon?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-semibold rounded-md border whitespace-nowrap ${VERIF_BADGE_CLASSES[status]}`}
      title={VERIFICATION_STATUS_DESCRIPTIONS[status]}
    >
      {showIcon && status === 'verified' && <ShieldCheck className="w-3.5 h-3.5 shrink-0" />}
      <span>{VERIFICATION_STATUS_LABELS[status]}</span>
    </span>
  );
}

export function VerificationHonestyNotice({ mode }: { mode: 'student' | 'provider' | 'admin' }) {
  const text =
    mode === 'student'
      ? 'Verification reflects admin review of provider-submitted listing details, photos, and documents. It does not confirm a physical on-site inspection. Missing fields are explicitly shown as "Not provided".'
      : mode === 'provider'
        ? 'Providers cannot mark listings as Verified. Only an authorised StayScope admin can approve verification after review. Local device file uploads are stored as browser previews only (cloud object storage is not configured).'
        : 'Admin review evaluates completeness of provider-submitted information, photos, and documents. Approval does not claim a physical on-site inspection occurred.';

  return (
    <p className="text-[11px] text-[#64748B] bg-[#F8FAFC] border border-slate-200 rounded-lg px-3 py-2 leading-relaxed">
      {text}
    </p>
  );
}

export function PropertyGallerySection({
  property,
}: {
  property: PropertyListing;
}) {
  const categories: PhotoCategory[] = ['exterior', 'bedroom', 'bathroom', 'kitchen_common'];
  const [activeCategory, setActiveCategory] = useState<'all' | PhotoCategory>('all');
  const [lightboxPhoto, setLightboxPhoto] = useState<PropertyPhotoItem | null>(null);

  const rawGallery = property.gallery || [];
  // Keep cover photo honestly tagged under exterior ONLY if no exterior photos exist AND it's a single listing image
  const hasAnyGallery = rawGallery.length > 0;
  const photos: PropertyPhotoItem[] = hasAnyGallery
    ? rawGallery
    : property.imageUrl
      ? [
          {
            id: `${property.id}-primary`,
            category: 'exterior',
            caption: 'Primary listing image supplied on catalog record',
            url: property.imageUrl,
            source: 'catalog',
          },
        ]
      : [];

  const visiblePhotos =
    activeCategory === 'all' ? photos : photos.filter((p) => p.category === activeCategory);

  const countByCategory = (cat: PhotoCategory) => photos.filter((p) => p.category === cat).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#1E293B]">Property Gallery</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Photos organized by area. Categories without uploaded images are marked as &ldquo;Not provided&rdquo;.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
              activeCategory === 'all'
                ? 'bg-white text-[#2563EB] shadow-xs'
                : 'text-[#64748B] hover:text-[#1E293B]'
            }`}
          >
            All ({photos.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                activeCategory === cat
                  ? 'bg-white text-[#2563EB] shadow-xs'
                  : 'text-[#64748B] hover:text-[#1E293B]'
              }`}
            >
              {PHOTO_CATEGORY_LABELS[cat]} ({countByCategory(cat)})
            </button>
          ))}
        </div>
      </div>

      {visiblePhotos.length === 0 ? (
        <div className="bg-[#F8FAFC] border border-dashed border-slate-300 rounded-xl p-8 text-center">
          <p className="text-sm font-medium text-[#1E293B]">
            {activeCategory === 'all'
              ? 'No gallery photos provided'
              : `${PHOTO_CATEGORY_LABELS[activeCategory]} photos: Not provided`}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            StayScope does not fill missing photo categories with placeholder or stock images.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {visiblePhotos.map((photo) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => setLightboxPhoto(photo)}
              className="group bg-white border border-slate-200 rounded-xl overflow-hidden text-left hover:border-slate-300 transition-colors"
            >
              <div className="aspect-[16/10] w-full bg-slate-100 overflow-hidden">
                <PropertyImage
                  src={photo.url}
                  alt={photo.caption || `${property.title} — ${PHOTO_CATEGORY_LABELS[photo.category]}`}
                  cityLabel={PHOTO_CATEGORY_LABELS[photo.category]}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#1E293B] truncate">
                  {photo.caption || PHOTO_CATEGORY_LABELS[photo.category]}
                </span>
                <span className="text-[#64748B] whitespace-nowrap shrink-0">
                  {PHOTO_CATEGORY_LABELS[photo.category]}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Explicit missing-category checklist when viewing All */}
      {activeCategory === 'all' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
          {categories.map((cat) => {
            const count = countByCategory(cat);
            return (
              <div
                key={cat}
                className={`rounded-lg border px-3 py-2 text-xs ${
                  count > 0
                    ? 'bg-white border-slate-200 text-[#1E293B]'
                    : 'bg-[#F8FAFC] border-slate-200/80 text-[#64748B]'
                }`}
              >
                <p className="font-medium truncate">{PHOTO_CATEGORY_LABELS[cat]}</p>
                <p className={`mt-0.5 text-[11px] ${count > 0 ? 'text-[#047857] font-semibold' : 'text-[#64748B]'}`}>
                  {count > 0 ? `${count} photo${count === 1 ? '' : 's'}` : 'Not provided'}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-[#2563EB]/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="bg-white rounded-xl max-w-3xl w-full overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
              <div>
                <p className="text-sm font-semibold text-[#1E293B]">
                  {PHOTO_CATEGORY_LABELS[lightboxPhoto.category]}
                </p>
                <p className="text-xs text-[#64748B]">
                  {lightboxPhoto.caption || property.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Close photo preview"
                className="p-1.5 text-[#64748B] hover:text-[#1E293B] rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-900 max-h-[75vh] flex items-center justify-center">
              <img
                src={lightboxPhoto.url}
                alt={lightboxPhoto.caption || PHOTO_CATEGORY_LABELS[lightboxPhoto.category]}
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function VerificationHistoryTimeline({
  history,
}: {
  history: VerificationHistoryItem[];
}) {
  if (!history || history.length === 0) {
    return (
      <p className="text-xs text-[#64748B]">
        No verification review events have been recorded yet.
      </p>
    );
  }

  return (
    <ol className="relative space-y-4 border-l border-slate-200 ml-2 pl-5">
      {history.map((item, idx) => {
        const isLatest = idx === history.length - 1;
        return (
          <li key={`${item.status}-${item.timestamp}-${idx}`} className="relative">
            <span
              className={`absolute -left-[27px] top-0.5 w-3.5 h-3.5 rounded-full border-2 border-white flex items-center justify-center ${
                isLatest ? 'bg-[#2563EB]' : 'bg-[#2563EB]/70'
              }`}
            >
              {isLatest ? (
                <Clock className="w-2 h-2 text-white" />
              ) : (
                <Check className="w-2 h-2 text-white" />
              )}
            </span>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#1E293B]">
                  {VERIFICATION_STATUS_LABELS[item.status] || item.status}
                </span>
                <span className="text-[11px] font-medium text-[#64748B]">
                  · {item.actorRole === 'admin' ? 'Admin' : 'Provider'}
                </span>
              </div>
              <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                {formatDateTime(item.timestamp)}
              </span>
            </div>
            {item.note && (
              <p className="text-xs text-[#1E293B] bg-[#F8FAFC] border border-slate-200/80 rounded-lg px-3 py-2 mt-1.5 leading-relaxed">
                {item.note}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
