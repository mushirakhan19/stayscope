import React, { useMemo, useState } from 'react';
import { FileText, Plus, Trash2, Upload } from 'lucide-react';
import { formatDateTime } from './EnquiryTimeline';
import { EmptyState, SignInPromptCard } from './PortalLayout';
import {
  VerificationHistoryTimeline,
  VerificationHonestyNotice,
  VerificationStatusBadge,
} from './VerificationUI';
import {
  PHOTO_CATEGORY_LABELS,
  SUPPORTING_DOC_LABELS,
  type PhotoCategory,
  type PropertyListing,
  type PropertyPhotoItem,
  type PropertyVerification,
  type SupportingDocumentItem,
} from '../types/stayscope';

export interface VerificationSubmitPayload {
  property: PropertyListing;
  transparencyUpdates: {
    summary: string;
    distanceSource: string;
    internetInfo: string;
    laundryInfo: string;
    kitchenInfo: string;
    roomFacilities: string[];
    buildingFacilities: string[];
    contractConditions: string;
    cancellationPolicy: string;
    gallery: PropertyPhotoItem[];
  };
  submissionNotes: string;
  supportingDocuments: SupportingDocumentItem[];
}

interface SupplyVerificationSectionProps {
  user: { uid: string; displayName: string | null; email: string | null } | null;
  isAdmin: boolean;
  signingIn: boolean;
  onSignIn: () => void;
  ownedProperties: PropertyListing[];
  verifications: PropertyVerification[];
  onSubmitVerification: (payload: VerificationSubmitPayload) => Promise<void>;
}

function fileToCompressedDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxW = 960;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function SupplyVerificationSection({
  user,
  isAdmin,
  signingIn,
  onSignIn,
  ownedProperties,
  verifications,
  onSubmitVerification,
}: SupplyVerificationSectionProps) {
  const [selectedPropId, setSelectedPropId] = useState<string>(ownedProperties[0]?.id || '');

  const selectedProperty = useMemo(
    () => ownedProperties.find((p) => p.id === selectedPropId) || ownedProperties[0] || null,
    [ownedProperties, selectedPropId]
  );

  const currentVerification = useMemo(
    () => (selectedProperty ? verifications.find((v) => v.propertyId === selectedProperty.id) || null : null),
    [verifications, selectedProperty]
  );

  const [formStateByProp, setFormStateByProp] = useState<
    Record<
      string,
      {
        summary: string;
        distanceSource: string;
        internetInfo: string;
        laundryInfo: string;
        kitchenInfo: string;
        roomFacilitiesText: string;
        buildingFacilitiesText: string;
        contractConditions: string;
        cancellationPolicy: string;
        gallery: PropertyPhotoItem[];
        supportingDocuments: SupportingDocumentItem[];
        submissionNotes: string;
      }
    >
  >({});

  const [photoCat, setPhotoCat] = useState<PhotoCategory>('bedroom');
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoCaption, setPhotoCaption] = useState('');
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [docType, setDocType] = useState<SupportingDocumentItem['docType']>('ownership');
  const [docLabel, setDocLabel] = useState('');
  const [docRef, setDocRef] = useState('');
  const [docError, setDocError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (!user) {
    return (
      <SignInPromptCard
        title="Sign in to submit Property Verification"
        description="Providers can submit photos, facilities, policies, and supporting documents strictly for properties owned by their account."
        onSignIn={onSignIn}
        signingIn={signingIn}
      />
    );
  }

  if (ownedProperties.length === 0 || !selectedProperty) {
    return (
      <div className="space-y-4">
        <VerificationHonestyNotice mode="provider" />
        <EmptyState
          title="No owned listings eligible yet"
          description="You can only submit verification for properties owned by your account. Create a property listing in Supply → Properties first, then return here to submit photos and supporting documents for admin review."
        />
      </div>
    );
  }

  const getDraft = () => {
    const saved = formStateByProp[selectedProperty.id];
    if (saved) return saved;
    return {
      summary: selectedProperty.summary || '',
      distanceSource: selectedProperty.distanceSource || '',
      internetInfo: selectedProperty.internetInfo || '',
      laundryInfo: selectedProperty.laundryInfo || '',
      kitchenInfo: selectedProperty.kitchenInfo || '',
      roomFacilitiesText: (selectedProperty.roomFacilities || []).join(', '),
      buildingFacilitiesText: (selectedProperty.buildingFacilities || []).join(', '),
      contractConditions: selectedProperty.contractConditions || '',
      cancellationPolicy: selectedProperty.cancellationPolicy || '',
      gallery: selectedProperty.gallery || [],
      supportingDocuments: currentVerification?.supportingDocuments || [],
      submissionNotes: currentVerification?.submissionNotes || '',
    };
  };

  const draft = getDraft();
  const patchDraft = (patch: Partial<typeof draft>) => {
    setFormStateByProp((prev) => ({
      ...prev,
      [selectedProperty.id]: { ...getDraft(), ...patch },
    }));
  };

  const effectiveStatus = currentVerification?.status || selectedProperty.verificationStatus || 'not_submitted';
  const canEditOwner = selectedProperty.isDemoSeed
    ? true
    : selectedProperty.ownerId === user.uid || isAdmin;

  const handleAddPhotoUrl = () => {
    setPhotoError(null);
    const trimmed = photoUrl.trim();
    if (!trimmed) return;
    if (!trimmed.startsWith('https://') && !trimmed.startsWith('/src/assets/')) {
      setPhotoError('Please enter a valid https:// image URL.');
      return;
    }
    if (draft.gallery.length >= 12) {
      setPhotoError('Maximum 12 gallery photos per property.');
      return;
    }
    const nextPhoto: PropertyPhotoItem = {
      id: `photo-${Date.now()}`,
      category: photoCat,
      caption: photoCaption.trim() || PHOTO_CATEGORY_LABELS[photoCat],
      url: trimmed,
      source: 'provider_url',
      uploadedAt: new Date().toISOString(),
    };
    patchDraft({ gallery: [...draft.gallery, nextPhoto] });
    setPhotoUrl('');
    setPhotoCaption('');
  };

  const handleLocalImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPhotoError('Select an image file (JPG, PNG, or WebP).');
      return;
    }
    if (draft.gallery.length >= 12) {
      setPhotoError('Maximum 12 gallery photos per property.');
      return;
    }
    try {
      const dataUrl = await fileToCompressedDataUrl(file);
      const nextPhoto: PropertyPhotoItem = {
        id: `local-${Date.now()}`,
        category: photoCat,
        caption: photoCaption.trim() || `${PHOTO_CATEGORY_LABELS[photoCat]} (local preview)`,
        url: dataUrl,
        source: 'local_preview',
        uploadedAt: new Date().toISOString(),
      };
      patchDraft({ gallery: [...draft.gallery, nextPhoto] });
      setPhotoCaption('');
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddDocument = () => {
    setDocError(null);
    if (!docLabel.trim() || !docRef.trim()) {
      setDocError('Provide both a document title and a reference link/filename.');
      return;
    }
    if (draft.supportingDocuments.length >= 8) {
      setDocError('Maximum 8 supporting documents per submission.');
      return;
    }
    const isUrl = docRef.trim().startsWith('https://');
    const nextDoc: SupportingDocumentItem = {
      id: `doc-${Date.now()}`,
      label: docLabel.trim(),
      docType,
      urlOrRef: docRef.trim(),
      isLocalPreviewOnly: !isUrl,
      uploadedAt: new Date().toISOString(),
    };
    patchDraft({ supportingDocuments: [...draft.supportingDocuments, nextDoc] });
    setDocLabel('');
    setDocRef('');
  };

  const handleLocalDocPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    setDocError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (draft.supportingDocuments.length >= 8) {
      setDocError('Maximum 8 supporting documents per submission.');
      return;
    }
    const nextDoc: SupportingDocumentItem = {
      id: `doc-local-${Date.now()}`,
      label: docLabel.trim() || file.name,
      docType,
      urlOrRef: `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB · local metadata only)`,
      isLocalPreviewOnly: true,
      uploadedAt: new Date().toISOString(),
    };
    patchDraft({ supportingDocuments: [...draft.supportingDocuments, nextDoc] });
    setDocLabel('');
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditOwner) return;
    setSubmitting(true);
    setNotice(null);
    setSubmitError(null);
    try {
      await onSubmitVerification({
        property: selectedProperty,
        transparencyUpdates: {
          summary: draft.summary,
          distanceSource: draft.distanceSource,
          internetInfo: draft.internetInfo,
          laundryInfo: draft.laundryInfo,
          kitchenInfo: draft.kitchenInfo,
          roomFacilities: draft.roomFacilitiesText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12),
          buildingFacilities: draft.buildingFacilitiesText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12),
          contractConditions: draft.contractConditions,
          cancellationPolicy: draft.cancellationPolicy,
          gallery: draft.gallery,
        },
        submissionNotes: draft.submissionNotes,
        supportingDocuments: draft.supportingDocuments,
      });
      setNotice(
        selectedProperty.isDemoSeed
          ? 'Submitted in preview mode (status set to Under Review locally). Add a live Firestore property to persist admin review across devices.'
          : 'Submitted for admin review. Status is now Under Review — only an authorised admin can mark it Verified.'
      );
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit verification.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <VerificationHonestyNotice mode="provider" />

      {/* Property selector & status overview */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <label className="block text-xs font-medium text-[#64748B] mb-1">
            Select property to prepare or resubmit for verification
          </label>
          <select
            value={selectedProperty.id}
            onChange={(e) => {
              setSelectedPropId(e.target.value);
              setNotice(null);
              setSubmitError(null);
            }}
            className="w-full max-w-md text-sm font-medium text-[#1E293B] bg-[#F8FAFC] border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
          >
            {ownedProperties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.city}){p.isDemoSeed ? ' — Preview' : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="text-right">
            <p className="text-[11px] text-[#64748B]">Verification status</p>
            <div className="mt-1">
              <VerificationStatusBadge status={effectiveStatus} />
            </div>
          </div>
          {selectedProperty.lastInfoUpdatedDate && (
            <div className="text-right text-xs border-l border-slate-200 pl-3">
              <p className="text-[11px] text-[#64748B]">Last updated</p>
              <p className="font-mono text-[#1E293B] tabular-nums mt-0.5">
                {formatDateTime(selectedProperty.lastInfoUpdatedDate)}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Admin feedback banner (shown when changes_required, rejected, or verified) */}
      {currentVerification?.adminFeedback && (
        <div
          className={`rounded-xl border p-4 text-sm ${
            effectiveStatus === 'changes_required'
              ? 'bg-[#F59E0B]/8 border-[#F59E0B]/30 text-[#78350F]'
              : effectiveStatus === 'rejected'
                ? 'bg-[#DC2626]/8 border-[#DC2626]/25 text-[#991B1B]'
                : 'bg-[#10B981]/8 border-[#10B981]/30 text-[#115E59]'
          }`}
        >
          <p className="text-xs font-semibold mb-1">Admin review feedback</p>
          <p className="leading-relaxed">{currentVerification.adminFeedback}</p>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSubmit} className="xl:col-span-8 space-y-6">
          {/* 1. Categorized Property & Room Photos */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h3 className="font-display text-base font-semibold text-[#1E293B]">
                1. Property &amp; room photos
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Add photos under the exact area shown. Use an HTTPS image URL to persist in Firestore, or upload a device image for local browser preview.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-[#64748B] mb-1">Photo category</label>
                <select
                  value={photoCat}
                  onChange={(e) => setPhotoCat(e.target.value as PhotoCategory)}
                  className="w-full text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-2"
                >
                  {(Object.keys(PHOTO_CATEGORY_LABELS) as PhotoCategory[]).map((cat) => (
                    <option key={cat} value={cat}>{PHOTO_CATEGORY_LABELS[cat]}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-medium text-[#64748B] mb-1">Image URL (https://)</label>
                <input
                  type="text"
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  placeholder="https://example.com/room.jpg"
                  className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-[#64748B] mb-1">Caption</label>
                <input
                  type="text"
                  value={photoCaption}
                  onChange={(e) => setPhotoCaption(e.target.value)}
                  placeholder="e.g. Ensuite shower"
                  className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2 flex gap-1.5">
                <button
                  type="button"
                  onClick={handleAddPhotoUrl}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded-lg text-[#2563EB] font-medium hover:bg-[#F8FAFC] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload from device (preview only)</span>
                <input type="file" accept="image/*" onChange={handleLocalImageUpload} className="hidden" />
              </label>
              <span className="text-[#64748B]">{draft.gallery.length} / 12 photos added</span>
            </div>

            {photoError && <p className="text-xs text-[#DC2626]">{photoError}</p>}

            {draft.gallery.length === 0 ? (
              <p className="text-xs text-[#64748B] bg-[#F8FAFC] border border-dashed border-slate-300 rounded-lg p-4">
                No extra gallery photos attached yet. Empty categories appear as &ldquo;Not provided&rdquo; to students.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {draft.gallery.map((photo) => (
                  <div key={photo.id} className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                    <div className="aspect-[16/10] bg-slate-100">
                      <img src={photo.url} alt={photo.caption} className="w-full h-full object-cover" />
                    </div>
                    <div className="p-2.5 flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#1E293B] truncate">{PHOTO_CATEGORY_LABELS[photo.category]}</p>
                        <p className="text-[11px] text-[#64748B] truncate">
                          {photo.caption}
                          {photo.source === 'local_preview' ? ' · Local preview' : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => patchDraft({ gallery: draft.gallery.filter((g) => g.id !== photo.id) })}
                        aria-label={`Remove ${photo.caption}`}
                        className="text-[#64748B] hover:text-[#DC2626] shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 2. Property Information, Facilities & Policies */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#1E293B]">
              2. Property details, facilities &amp; conditions
            </h3>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Property description</label>
              <textarea
                rows={3}
                maxLength={600}
                value={draft.summary}
                onChange={(e) => patchDraft({ summary: e.target.value })}
                className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Distance source (e.g. Google Maps walking route)</label>
                <input
                  type="text"
                  maxLength={200}
                  value={draft.distanceSource}
                  onChange={(e) => patchDraft({ distanceSource: e.target.value })}
                  placeholder="Leave blank if unconfirmed"
                  className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Internet / Wi-Fi details</label>
                <input
                  type="text"
                  maxLength={240}
                  value={draft.internetInfo}
                  onChange={(e) => patchDraft({ internetInfo: e.target.value })}
                  placeholder="e.g. 500 Mbps fibre included, Ethernet port in room"
                  className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Laundry availability &amp; cost</label>
                <input
                  type="text"
                  maxLength={240}
                  value={draft.laundryInfo}
                  onChange={(e) => patchDraft({ laundryInfo: e.target.value })}
                  placeholder="e.g. Shared app-operated machines, £3.40/wash"
                  className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Kitchen setup</label>
                <input
                  type="text"
                  maxLength={240}
                  value={draft.kitchenInfo}
                  onChange={(e) => patchDraft({ kitchenInfo: e.target.value })}
                  placeholder="e.g. Private kitchenette / Shared with 5 residents"
                  className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Room facilities (comma-separated)</label>
                <input
                  type="text"
                  value={draft.roomFacilitiesText}
                  onChange={(e) => patchDraft({ roomFacilitiesText: e.target.value })}
                  placeholder="e.g. Study desk, Wardrobe, Private shower, Mini fridge"
                  className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">Building facilities (comma-separated)</label>
                <input
                  type="text"
                  value={draft.buildingFacilitiesText}
                  onChange={(e) => patchDraft({ buildingFacilitiesText: e.target.value })}
                  placeholder="e.g. 24/7 reception, Study lounge, Bike storage, CCTV"
                  className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Key contract conditions</label>
              <textarea
                rows={2}
                maxLength={400}
                value={draft.contractConditions}
                onChange={(e) => patchDraft({ contractConditions: e.target.value })}
                placeholder="e.g. Minimum 44-week tenancy; student ID required at check-in; no subletting."
                className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Cancellation &amp; refund policy</label>
              <textarea
                rows={2}
                maxLength={300}
                value={draft.cancellationPolicy}
                onChange={(e) => patchDraft({ cancellationPolicy: e.target.value })}
                className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </section>

          {/* 3. Private Supporting Documents (Admin-only review — NOT visible to students) */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h3 className="font-display text-base font-semibold text-[#1E293B]">
                3. Supporting documents (private — Admin review only)
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Stored separately from public property listings. Students cannot view or access these records.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-[#64748B] mb-1">Document type</label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as SupportingDocumentItem['docType'])}
                  className="w-full text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-2"
                >
                  {(Object.keys(SUPPORTING_DOC_LABELS) as SupportingDocumentItem['docType'][]).map((k) => (
                    <option key={k} value={k}>{SUPPORTING_DOC_LABELS[k]}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-medium text-[#64748B] mb-1">Document title</label>
                <input
                  type="text"
                  value={docLabel}
                  onChange={(e) => setDocLabel(e.target.value)}
                  placeholder="e.g. HMO Safety Certificate 2026"
                  className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-[#64748B] mb-1">Document URL or reference</label>
                <input
                  type="text"
                  value={docRef}
                  onChange={(e) => setDocRef(e.target.value)}
                  placeholder="https://... or reference ID"
                  className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={handleAddDocument}
                  className="w-full px-2.5 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] whitespace-nowrap"
                >
                  Attach
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded-lg text-[#2563EB] font-medium hover:bg-[#F8FAFC] cursor-pointer">
                <FileText className="w-3.5 h-3.5" />
                <span>Attach file metadata (preview only)</span>
                <input type="file" onChange={handleLocalDocPick} className="hidden" />
              </label>
              <span className="text-[#64748B]">{draft.supportingDocuments.length} / 8 attached</span>
            </div>

            {docError && <p className="text-xs text-[#DC2626]">{docError}</p>}

            {draft.supportingDocuments.length > 0 && (
              <ul className="space-y-2">
                {draft.supportingDocuments.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex items-center justify-between gap-3 bg-[#F8FAFC] border border-slate-200 rounded-lg px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#1E293B] truncate">{doc.label}</p>
                      <p className="text-[11px] text-[#64748B] truncate">
                        {SUPPORTING_DOC_LABELS[doc.docType]} · {doc.urlOrRef}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        patchDraft({
                          supportingDocuments: draft.supportingDocuments.filter((d) => d.id !== doc.id),
                        })
                      }
                      aria-label={`Remove ${doc.label}`}
                      className="text-[#64748B] hover:text-[#DC2626] shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Notes for admin reviewer (optional)</label>
              <textarea
                rows={2}
                maxLength={600}
                value={draft.submissionNotes}
                onChange={(e) => patchDraft({ submissionNotes: e.target.value })}
                placeholder="Mention updated room photos, utility terms, or responses to prior feedback."
                className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            {notice && (
              <p className="text-xs text-[#047857] bg-[#10B981]/8 border border-[#10B981]/20 rounded-lg px-3 py-2">
                {notice}
              </p>
            )}
            {submitError && (
              <p className="text-xs text-[#DC2626] bg-[#DC2626]/8 border border-[#DC2626]/20 rounded-lg px-3 py-2">
                {submitError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <p className="text-xs text-[#64748B]">
                Submitting sets status to <span className="font-semibold text-[#2563EB]">Under Review</span> (not Verified).
              </p>
              <button
                type="submit"
                disabled={submitting || !canEditOwner || effectiveStatus === 'verified'}
                className="px-5 py-2.5 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-50 whitespace-nowrap"
              >
                {submitting
                  ? 'Submitting...'
                  : effectiveStatus === 'verified'
                    ? 'Already Verified'
                    : effectiveStatus === 'changes_required' || effectiveStatus === 'rejected'
                      ? 'Resubmit for Admin Review'
                      : 'Submit for Admin Review'}
              </button>
            </div>
          </section>
        </form>

        {/* Right Column: Verification History */}
        <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#1E293B]">Verification history</h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Every submission and admin review decision for {selectedProperty.title}.
            </p>
          </div>
          <VerificationHistoryTimeline history={currentVerification?.history || []} />
        </aside>
      </div>
    </div>
  );
}
