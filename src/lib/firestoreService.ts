import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  FIELD_LIMITS,
  type AvailabilityStatus,
  type EnquiryHistoryItem,
  type EnquiryStatus,
  type PartnerApplication,
  type PropertyListing,
  type PropertyPhotoItem,
  type PropertyVerification,
  type RoomAvailabilityStatus,
  type RoomCategory,
  type RoomInventory,
  type StudentEnquiry,
  type SupportingDocumentItem,
  type UserProfile,
  type VerificationHistoryItem,
  type VerificationStatus,
} from '../types/stayscope';

const trimStr = (val: string, max: number) => val.trim().slice(0, max);

// Normalize legacy V1/V2 enquiry documents safely without inventing fake provider replies
function normalizeEnquiryDoc(id: string, raw: Record<string, unknown>): StudentEnquiry {
  const statusMap: Record<string, EnquiryStatus> = {
    submitted: 'submitted',
    viewed: 'viewed',
    replied: 'replied',
    follow_up_needed: 'follow_up_needed',
    closed: 'closed',
    new: 'submitted',
    reviewing: 'viewed',
    offered: 'replied',
    booked: 'closed',
    declined: 'closed',
  };
  const rawStatus = typeof raw.status === 'string' ? raw.status : 'submitted';
  const status: EnquiryStatus = statusMap[rawStatus] || 'submitted';
  const submittedDate = typeof raw.submittedDate === 'string' && raw.submittedDate
    ? raw.submittedDate
    : '';
  const lastUpdatedDate = typeof raw.lastUpdatedDate === 'string' && raw.lastUpdatedDate
    ? raw.lastUpdatedDate
    : submittedDate;
  const rawHistory = Array.isArray(raw.statusHistory) ? (raw.statusHistory as EnquiryHistoryItem[]) : [];

  return {
    id,
    studentId: String(raw.studentId || ''),
    studentName: String(raw.studentName || ''),
    studentEmail: String(raw.studentEmail || ''),
    studentPhone: String(raw.studentPhone || ''),
    propertyId: String(raw.propertyId || ''),
    propertyOwnerId: String(raw.propertyOwnerId || ''),
    propertyTitle: String(raw.propertyTitle || ''),
    propertyCity: String(raw.propertyCity || ''),
    roomLabel: String(raw.roomLabel || ''),
    intakeTerm: String(raw.intakeTerm || ''),
    budgetWeekly: Number(raw.budgetWeekly || 0),
    currency: (raw.currency as StudentEnquiry['currency']) || 'GBP',
    university: String(raw.university || ''),
    visaStatus: (raw.visaStatus as StudentEnquiry['visaStatus']) || 'planning',
    message: String(raw.message || ''),
    status,
    providerNote: typeof raw.providerNote === 'string' ? raw.providerNote : undefined,
    statusHistory: rawHistory,
    submittedDate,
    lastUpdatedDate,
    viewedAt: typeof raw.viewedAt === 'string' ? raw.viewedAt : undefined,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export async function ensureUserProfile(user: {
  uid: string;
  email: string | null;
  displayName: string | null;
}): Promise<UserProfile> {
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profile: UserProfile = {
      uid: user.uid,
      email: trimStr(user.email || 'user@stayscope.app', FIELD_LIMITS.emailMax),
      displayName: trimStr(user.displayName || 'StayScope User', FIELD_LIMITS.nameMax),
      role: 'student',
      savedPropertyIds: [],
    };
    await setDoc(ref, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function updateSavedProperties(uid: string, savedPropertyIds: string[]): Promise<void> {
  const capped = Array.from(new Set(savedPropertyIds)).slice(0, FIELD_LIMITS.savedPropertiesMax);
  try {
    await updateDoc(doc(db, 'users', uid), {
      savedPropertyIds: capped,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: { displayName: string; targetCity: string; intakeTerm: string }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: trimStr(updates.displayName, FIELD_LIMITS.nameMax) || 'StayScope User',
      targetCity: trimStr(updates.targetCity, FIELD_LIMITS.cityMax),
      intakeTerm: trimStr(updates.intakeTerm, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function fetchApprovedProperties(): Promise<PropertyListing[]> {
  try {
    const q = query(collection(db, 'properties'), where('status', '==', 'approved'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PropertyListing, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'properties');
  }
}

export async function fetchOwnerProperties(ownerId: string): Promise<PropertyListing[]> {
  try {
    const q = query(collection(db, 'properties'), where('ownerId', '==', ownerId), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PropertyListing, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'properties');
  }
}

export async function fetchAllPropertiesAdmin(): Promise<PropertyListing[]> {
  try {
    const q = query(collection(db, 'properties'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PropertyListing, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'properties');
  }
}

export async function fetchPropertyRooms(propertyId: string): Promise<RoomInventory[]> {
  try {
    const q = query(collection(db, 'properties', propertyId, 'rooms'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RoomInventory, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `properties/${propertyId}/rooms`);
  }
}

export async function createPropertyListing(
  ownerId: string,
  payload: Omit<PropertyListing, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt' | 'isDemoSeed' | 'rooms'>,
  isAdminUser: boolean
): Promise<string> {
  try {
    const safeAvailable = Math.max(0, Math.min(500, Math.round(payload.availableUnits)));
    const safeTotal = Math.max(1, safeAvailable, Math.min(500, Math.round(payload.totalUnits)));
    const nowIso = new Date().toISOString();
    const docData = {
      ownerId,
      providerName: trimStr(payload.providerName, FIELD_LIMITS.titleMax),
      title: trimStr(payload.title, FIELD_LIMITS.titleMax),
      city: trimStr(payload.city, 60),
      country: trimStr(payload.country, FIELD_LIMITS.countryMax),
      neighborhood: trimStr(payload.neighborhood, FIELD_LIMITS.cityMax),
      nearestUniversity: trimStr(payload.nearestUniversity, FIELD_LIMITS.titleMax),
      walkMinutes: Math.max(1, Math.min(120, Math.round(payload.walkMinutes))),
      roomType: payload.roomType,
      currency: payload.currency,
      weeklyRent: Math.max(50, Math.min(2500, Number(payload.weeklyRent))),
      depositWeeks: Math.max(0, Math.min(16, Number(payload.depositWeeks))),
      depositDisclosed: payload.depositDisclosed !== false,
      bookingFee: Math.max(0, Math.min(2000, Number(payload.bookingFee))),
      bookingFeeDisclosed: payload.bookingFeeDisclosed !== false,
      additionalFeesNote: trimStr(payload.additionalFeesNote || '', FIELD_LIMITS.policyMax),
      missingCosts: (payload.missingCosts || []).slice(0, FIELD_LIMITS.missingCostsMax).map((c) => trimStr(c, 80)).filter(Boolean),
      billsIncluded: Boolean(payload.billsIncluded),
      estimatedMonthlyUtilities: payload.billsIncluded
        ? 0
        : Math.max(0, Math.min(1500, Number(payload.estimatedMonthlyUtilities))),
      cancellationPolicy: trimStr(payload.cancellationPolicy, FIELD_LIMITS.policyMax),
      visaRefundPolicy: Boolean(payload.visaRefundPolicy),
      guarantorRequired: Boolean(payload.guarantorRequired),
      installmentsAllowed: Boolean(payload.installmentsAllowed),
      availableUnits: safeAvailable,
      totalUnits: safeTotal,
      availabilityStatus: payload.availabilityStatus || (safeAvailable > 5 ? 'available' : safeAvailable > 0 ? 'limited' : 'unconfirmed'),
      lastConfirmedDate: nowIso,
      intakeLabel: trimStr(payload.intakeLabel, 60),
      contractWeeks: Math.max(4, Math.min(60, Math.round(payload.contractWeeks))),
      commissionPct: Math.max(0, Math.min(20, Number(payload.commissionPct))),
      imageUrl: trimStr(payload.imageUrl || '', FIELD_LIMITS.urlMax),
      summary: trimStr(payload.summary, FIELD_LIMITS.summaryMax),
      amenities: payload.amenities.slice(0, FIELD_LIMITS.amenitiesMax).map((a) => a.trim()).filter(Boolean),
      status: isAdminUser ? 'approved' : 'pending',
      verificationStatus: 'not_submitted' as VerificationStatus,
      lastInfoUpdatedDate: nowIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const ref = await addDoc(collection(db, 'properties'), docData);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'properties');
  }
}

export async function addRoomToProperty(
  propertyId: string,
  ownerId: string,
  room: {
    label: string;
    roomType: RoomCategory;
    sizeSqm: number;
    weeklyRent: number;
    availableUnits: number;
    totalUnits: number;
    contractWeeks: number;
    floorBand: string;
    intakeLabel: string;
    roomStatus: RoomAvailabilityStatus;
  }
): Promise<string> {
  const safeAvailable = Math.max(0, Math.min(200, Math.round(room.availableUnits)));
  const safeTotal = Math.max(1, safeAvailable, Math.min(200, Math.round(room.totalUnits)));
  const nowIso = new Date().toISOString();
  try {
    const ref = await addDoc(collection(db, 'properties', propertyId, 'rooms'), {
      propertyId,
      ownerId,
      label: trimStr(room.label, 100),
      roomType: room.roomType,
      sizeSqm: Math.max(8, Math.min(200, Number(room.sizeSqm))),
      weeklyRent: Math.max(50, Math.min(2500, Number(room.weeklyRent))),
      availableUnits: safeAvailable,
      totalUnits: safeTotal,
      contractWeeks: Math.max(4, Math.min(60, Math.round(room.contractWeeks))),
      floorBand: trimStr(room.floorBand, 40),
      intakeLabel: trimStr(room.intakeLabel, 60),
      roomStatus: room.roomStatus,
      lastUpdatedDate: nowIso,
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `properties/${propertyId}/rooms`);
  }
}

export async function updatePropertyCostClarity(
  propertyId: string,
  updates: {
    depositDisclosed: boolean;
    depositWeeks: number;
    bookingFeeDisclosed: boolean;
    bookingFee: number;
    additionalFeesNote: string;
    missingCosts: string[];
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'properties', propertyId), {
      depositDisclosed: updates.depositDisclosed,
      depositWeeks: Math.max(0, Math.min(16, Number(updates.depositWeeks))),
      bookingFeeDisclosed: updates.bookingFeeDisclosed,
      bookingFee: Math.max(0, Math.min(2000, Number(updates.bookingFee))),
      additionalFeesNote: trimStr(updates.additionalFeesNote, FIELD_LIMITS.policyMax),
      missingCosts: updates.missingCosts.slice(0, FIELD_LIMITS.missingCostsMax).map((s) => trimStr(s, 80)).filter(Boolean),
      lastConfirmedDate: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `properties/${propertyId}`);
  }
}

export async function updatePropertyQuickInventory(
  propertyId: string,
  updates: {
    availableUnits: number;
    totalUnits: number;
    weeklyRent: number;
    intakeLabel: string;
    availabilityStatus: AvailabilityStatus;
    lastConfirmedDate: string;
    rooms?: {
      id: string;
      availableUnits: number;
      weeklyRent: number;
      roomStatus: RoomAvailabilityStatus;
    }[];
  }
): Promise<void> {
  const safeAvailable = Math.max(0, Math.min(500, Math.round(updates.availableUnits)));
  const safeTotal = Math.max(1, safeAvailable, Math.min(500, Math.round(updates.totalUnits)));
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'properties', propertyId), {
      availableUnits: safeAvailable,
      totalUnits: safeTotal,
      weeklyRent: Math.max(50, Math.min(2500, Number(updates.weeklyRent))),
      intakeLabel: trimStr(updates.intakeLabel, 60),
      availabilityStatus: updates.availabilityStatus,
      lastConfirmedDate: updates.lastConfirmedDate.slice(0, 40),
      updatedAt: serverTimestamp(),
    });
    if (updates.rooms && updates.rooms.length > 0) {
      for (const room of updates.rooms) {
        batch.update(doc(db, 'properties', propertyId, 'rooms', room.id), {
          availableUnits: Math.max(0, Math.min(200, Math.round(room.availableUnits))),
          weeklyRent: Math.max(50, Math.min(2500, Number(room.weeklyRent))),
          roomStatus: room.roomStatus,
          lastUpdatedDate: updates.lastConfirmedDate.slice(0, 40),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `properties/${propertyId}`);
  }
}

export async function submitPartnerApplication(
  ownerId: string,
  payload: Omit<PartnerApplication, 'id' | 'ownerId' | 'status' | 'commissionRatePct' | 'createdAt' | 'updatedAt' | 'notes'>
): Promise<string> {
  try {
    const ref = await addDoc(collection(db, 'partners'), {
      ownerId,
      partnerType: 'supply',
      organizationName: trimStr(payload.organizationName, FIELD_LIMITS.orgMax),
      contactName: trimStr(payload.contactName, FIELD_LIMITS.nameMax),
      contactEmail: trimStr(payload.contactEmail, FIELD_LIMITS.emailMax),
      phone: trimStr(payload.phone, FIELD_LIMITS.phoneMax),
      city: trimStr(payload.city, FIELD_LIMITS.cityMax),
      country: trimStr(payload.country, FIELD_LIMITS.countryMax),
      website: trimStr(payload.website || '', 200),
      portfolioSize: trimStr(payload.portfolioSize, 40),
      status: 'pending',
      commissionRatePct: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'partners');
  }
}

export async function fetchMyPartners(ownerId: string): Promise<PartnerApplication[]> {
  try {
    const q = query(collection(db, 'partners'), where('ownerId', '==', ownerId), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PartnerApplication, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'partners');
  }
}

// V3 Enquiry Tracking & Response Management
export async function createEnquiry(
  studentId: string,
  payload: Omit<StudentEnquiry, 'id' | 'studentId' | 'status' | 'providerNote' | 'statusHistory' | 'submittedDate' | 'lastUpdatedDate' | 'viewedAt' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const nowIso = new Date().toISOString();
  const initialHistory: EnquiryHistoryItem[] = [
    {
      status: 'submitted',
      timestamp: nowIso,
      actorRole: 'student',
      note: 'Enquiry submitted to provider.',
    },
  ];
  try {
    const ref = await addDoc(collection(db, 'enquiries'), {
      studentId,
      studentName: trimStr(payload.studentName, FIELD_LIMITS.nameMax),
      studentEmail: trimStr(payload.studentEmail, FIELD_LIMITS.emailMax),
      studentPhone: trimStr(payload.studentPhone, FIELD_LIMITS.phoneMax),
      propertyId: payload.propertyId,
      propertyOwnerId: payload.propertyOwnerId,
      propertyTitle: trimStr(payload.propertyTitle, FIELD_LIMITS.titleMax),
      propertyCity: trimStr(payload.propertyCity, 60),
      roomLabel: trimStr(payload.roomLabel, 100),
      intakeTerm: trimStr(payload.intakeTerm, 60),
      budgetWeekly: Math.max(50, Math.min(3000, Number(payload.budgetWeekly))),
      currency: payload.currency,
      university: trimStr(payload.university, FIELD_LIMITS.titleMax),
      visaStatus: payload.visaStatus,
      message: trimStr(payload.message || '', FIELD_LIMITS.messageMax),
      status: 'submitted',
      statusHistory: initialHistory,
      submittedDate: nowIso,
      lastUpdatedDate: nowIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'enquiries');
  }
}

export async function fetchStudentEnquiries(studentId: string): Promise<StudentEnquiry[]> {
  try {
    const q = query(collection(db, 'enquiries'), where('studentId', '==', studentId), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => normalizeEnquiryDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'enquiries');
  }
}

export async function fetchSupplyEnquiries(ownerId: string): Promise<StudentEnquiry[]> {
  try {
    const q = query(collection(db, 'enquiries'), where('propertyOwnerId', '==', ownerId), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => normalizeEnquiryDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'enquiries');
  }
}

export async function fetchAllEnquiriesAdmin(): Promise<StudentEnquiry[]> {
  try {
    const q = query(collection(db, 'enquiries'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => normalizeEnquiryDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'enquiries');
  }
}

// Marks an enquiry Viewed ONLY when the owning provider actually opens it
export async function markEnquiryViewed(enquiry: StudentEnquiry): Promise<EnquiryHistoryItem[]> {
  const nowIso = new Date().toISOString();
  const nextHistory: EnquiryHistoryItem[] = [
    ...enquiry.statusHistory.slice(-(FIELD_LIMITS.statusHistoryMax - 1)),
    {
      status: 'viewed' as EnquiryStatus,
      timestamp: nowIso,
      actorRole: 'provider' as const,
      note: 'Provider opened this enquiry.',
    },
  ];
  try {
    await updateDoc(doc(db, 'enquiries', enquiry.id), {
      status: 'viewed',
      viewedAt: nowIso,
      lastUpdatedDate: nowIso,
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });
    return nextHistory;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `enquiries/${enquiry.id}`);
  }
}

export async function updateEnquiryWithHistory(
  enquiry: StudentEnquiry,
  status: EnquiryStatus,
  providerNote: string,
  actorRole: 'provider' | 'admin'
): Promise<void> {
  const nowIso = new Date().toISOString();
  const trimmedNote = trimStr(providerNote, FIELD_LIMITS.noteMax);
  const nextHistory: EnquiryHistoryItem[] = [
    ...enquiry.statusHistory.slice(-(FIELD_LIMITS.statusHistoryMax - 1)),
    {
      status,
      timestamp: nowIso,
      actorRole,
      ...(trimmedNote ? { note: trimmedNote } : {}),
    },
  ];
  const updateData: Record<string, unknown> = {
    status,
    providerNote: trimmedNote,
    statusHistory: nextHistory,
    lastUpdatedDate: nowIso,
    updatedAt: serverTimestamp(),
  };
  if (status === 'viewed' && !enquiry.viewedAt) {
    updateData.viewedAt = nowIso;
  }
  try {
    await updateDoc(doc(db, 'enquiries', enquiry.id), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `enquiries/${enquiry.id}`);
  }
}

// V4 Property Trust & Verification (strictly scoped private /verifications collection)
export async function fetchOwnerVerifications(ownerId: string): Promise<PropertyVerification[]> {
  try {
    const q = query(collection(db, 'verifications'), where('ownerId', '==', ownerId), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PropertyVerification);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'verifications');
  }
}

export async function fetchAllVerificationsAdmin(): Promise<PropertyVerification[]> {
  try {
    const q = query(collection(db, 'verifications'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PropertyVerification);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'verifications');
  }
}

export async function submitPropertyVerification(params: {
  property: PropertyListing;
  ownerId: string;
  existingVerification: PropertyVerification | null;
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
}): Promise<void> {
  const { property, ownerId, existingVerification, transparencyUpdates, submissionNotes, supportingDocuments } = params;
  const nowIso = new Date().toISOString();

  // Persist only HTTPS/root-relative URLs to Firestore (exclude huge local data URLs from Firestore docs)
  const persistedGallery = transparencyUpdates.gallery
    .filter((g) => g.source !== 'local_preview' && g.url.length <= FIELD_LIMITS.urlMax)
    .slice(0, FIELD_LIMITS.galleryMax);

  const persistedDocs = supportingDocuments
    .slice(0, FIELD_LIMITS.supportingDocsMax)
    .map((d) => ({
      ...d,
      label: trimStr(d.label, 120),
      urlOrRef: trimStr(d.urlOrRef, 300),
    }));

  const prevHistory = existingVerification?.history || [];
  const nextHistory: VerificationHistoryItem[] = [
    ...prevHistory.slice(-(FIELD_LIMITS.statusHistoryMax - 1)),
    {
      status: 'under_review',
      timestamp: nowIso,
      actorRole: 'provider',
      note: trimStr(
        submissionNotes || (existingVerification ? 'Resubmitted listing for admin verification review.' : 'Submitted listing for admin verification review.'),
        FIELD_LIMITS.noteMax
      ),
    },
  ];

  const batch = writeBatch(db);
  const propRef = doc(db, 'properties', property.id);
  const verRef = doc(db, 'verifications', property.id);

  batch.update(propRef, {
    summary: trimStr(transparencyUpdates.summary, FIELD_LIMITS.summaryMax),
    distanceSource: trimStr(transparencyUpdates.distanceSource, 200),
    internetInfo: trimStr(transparencyUpdates.internetInfo, 240),
    laundryInfo: trimStr(transparencyUpdates.laundryInfo, 240),
    kitchenInfo: trimStr(transparencyUpdates.kitchenInfo, 240),
    roomFacilities: transparencyUpdates.roomFacilities.slice(0, FIELD_LIMITS.amenitiesMax).map((s) => trimStr(s, 80)).filter(Boolean),
    buildingFacilities: transparencyUpdates.buildingFacilities.slice(0, FIELD_LIMITS.amenitiesMax).map((s) => trimStr(s, 80)).filter(Boolean),
    contractConditions: trimStr(transparencyUpdates.contractConditions, 400),
    cancellationPolicy: trimStr(transparencyUpdates.cancellationPolicy, FIELD_LIMITS.policyMax),
    gallery: persistedGallery,
    verificationStatus: 'under_review',
    lastInfoUpdatedDate: nowIso,
    updatedAt: serverTimestamp(),
  });

  if (existingVerification) {
    batch.update(verRef, {
      status: 'under_review',
      submissionNotes: trimStr(submissionNotes, 600),
      supportingDocuments: persistedDocs,
      history: nextHistory,
      submittedAt: nowIso,
      lastUpdatedAt: nowIso,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(verRef, {
      propertyId: property.id,
      ownerId,
      propertyTitle: trimStr(property.title, FIELD_LIMITS.titleMax),
      providerName: trimStr(property.providerName, FIELD_LIMITS.titleMax),
      city: trimStr(property.city, 60),
      country: trimStr(property.country, FIELD_LIMITS.countryMax),
      status: 'under_review',
      submissionNotes: trimStr(submissionNotes, 600),
      supportingDocuments: persistedDocs,
      history: nextHistory,
      submittedAt: nowIso,
      lastUpdatedAt: nowIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `verifications/${property.id}`);
  }
}

export async function reviewPropertyVerificationAdmin(params: {
  verification: PropertyVerification;
  decision: 'verified' | 'changes_required' | 'rejected';
  feedback: string;
}): Promise<void> {
  const { verification, decision, feedback } = params;
  const nowIso = new Date().toISOString();
  const trimmedFeedback = trimStr(feedback, 600);
  const nextHistory: VerificationHistoryItem[] = [
    ...verification.history.slice(-(FIELD_LIMITS.statusHistoryMax - 1)),
    {
      status: decision,
      timestamp: nowIso,
      actorRole: 'admin',
      ...(trimmedFeedback ? { note: trimmedFeedback } : {}),
    },
  ];

  const batch = writeBatch(db);
  const propRef = doc(db, 'properties', verification.propertyId);
  const verRef = doc(db, 'verifications', verification.propertyId);

  const propUpdate: Record<string, unknown> = {
    verificationStatus: decision,
    updatedAt: serverTimestamp(),
  };
  if (decision === 'verified') {
    propUpdate.verifiedAt = nowIso;
  }

  batch.update(propRef, propUpdate);
  batch.update(verRef, {
    status: decision,
    adminFeedback: trimmedFeedback,
    reviewedAt: nowIso,
    lastUpdatedAt: nowIso,
    history: nextHistory,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `verifications/${verification.propertyId}`);
  }
}

