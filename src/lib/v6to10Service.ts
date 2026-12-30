import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AnalyticsEventRecord,
  AppNotification,
  BookingRequest,
  PropertyReview,
  SupportTicket,
} from '../types/stayscope';

// Clean, scoped Firestore persistence for StayScope V6–V10.
// Starter catalog preview items use local browser storage (explicitly flagged isPreviewOnly).

const stripUndefined = <T extends Record<string, unknown>>(obj: T): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
};

// ---------------- V6 BOOKINGS ----------------
export async function saveBookingFirestore(booking: BookingRequest): Promise<void> {
  const { id, isPreviewOnly: _omit, ...rest } = booking;
  try {
    await setDoc(doc(db, 'bookings', id), {
      ...stripUndefined(rest as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `bookings/${id}`);
  }
}

export async function updateBookingFirestore(
  bookingId: string,
  patch: Partial<BookingRequest>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'bookings', bookingId), {
      ...stripUndefined(patch as unknown as Record<string, unknown>),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${bookingId}`);
  }
}

export async function fetchStudentBookings(studentId: string): Promise<BookingRequest[]> {
  try {
    const q = query(collection(db, 'bookings'), where('studentId', '==', studentId), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BookingRequest, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'bookings');
  }
}

export async function fetchOwnerBookings(ownerId: string): Promise<BookingRequest[]> {
  try {
    const q = query(collection(db, 'bookings'), where('propertyOwnerId', '==', ownerId), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BookingRequest, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'bookings');
  }
}

export async function fetchAllBookingsAdmin(): Promise<BookingRequest[]> {
  try {
    const q = query(collection(db, 'bookings'), limit(120));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BookingRequest, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'bookings');
  }
}

// ---------------- V7 SUPPORT TICKETS ----------------
export async function saveSupportTicketFirestore(ticket: SupportTicket): Promise<void> {
  const { id, isPreviewOnly: _omit, ...rest } = ticket;
  try {
    await setDoc(doc(db, 'supportTickets', id), {
      ...stripUndefined(rest as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `supportTickets/${id}`);
  }
}

export async function updateSupportTicketFirestore(
  ticketId: string,
  patch: Partial<SupportTicket>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'supportTickets', ticketId), {
      ...stripUndefined(patch as unknown as Record<string, unknown>),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `supportTickets/${ticketId}`);
  }
}

export async function fetchStudentTickets(studentId: string): Promise<SupportTicket[]> {
  try {
    const q = query(collection(db, 'supportTickets'), where('studentId', '==', studentId), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'supportTickets');
  }
}

export async function fetchOwnerTickets(ownerId: string): Promise<SupportTicket[]> {
  try {
    const q = query(collection(db, 'supportTickets'), where('propertyOwnerId', '==', ownerId), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'supportTickets');
  }
}

export async function fetchAllTicketsAdmin(): Promise<SupportTicket[]> {
  try {
    const q = query(collection(db, 'supportTickets'), limit(120));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'supportTickets');
  }
}

// ---------------- V8 REVIEWS ----------------
export async function saveReviewFirestore(review: PropertyReview): Promise<void> {
  const { id, isPreviewOnly: _omit, ...rest } = review;
  try {
    // Deterministic doc id == bookingId enforces max 1 review per booking at database level
    await setDoc(doc(db, 'reviews', review.bookingId), {
      ...stripUndefined(rest as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reviews/${id}`);
  }
}

export async function updateReviewFirestore(
  reviewId: string,
  patch: Partial<PropertyReview>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reviews', reviewId), {
      ...stripUndefined(patch as unknown as Record<string, unknown>),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reviews/${reviewId}`);
  }
}

export async function fetchPublishedReviewsPublic(): Promise<PropertyReview[]> {
  try {
    const q = query(collection(db, 'reviews'), where('status', '==', 'published'), limit(120));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PropertyReview, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reviews');
  }
}

export async function fetchStudentReviews(studentId: string): Promise<PropertyReview[]> {
  try {
    const q = query(collection(db, 'reviews'), where('studentId', '==', studentId), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PropertyReview, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reviews');
  }
}

export async function fetchOwnerReviews(ownerId: string): Promise<PropertyReview[]> {
  try {
    const q = query(collection(db, 'reviews'), where('propertyOwnerId', '==', ownerId), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PropertyReview, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reviews');
  }
}

export async function fetchAllReviewsAdmin(): Promise<PropertyReview[]> {
  try {
    const q = query(collection(db, 'reviews'), limit(120));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PropertyReview, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reviews');
  }
}

// ---------------- V9 NOTIFICATIONS ----------------
export async function saveNotificationFirestore(notif: AppNotification): Promise<void> {
  const { id, isPreviewOnly: _omit, ...rest } = notif;
  try {
    await setDoc(doc(db, 'notifications', id), {
      ...stripUndefined(rest as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking notification failure should not break primary booking/support flows
  }
}

export async function fetchUserNotifications(recipientId: string): Promise<AppNotification[]> {
  try {
    const q = query(collection(db, 'notifications'), where('recipientId', '==', recipientId), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationReadFirestore(id: string, readAtIso: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true, readAtIso });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${id}`);
  }
}

// ---------------- V10 ANALYTICS ----------------
export async function logAnalyticsEventFirestore(event: AnalyticsEventRecord): Promise<void> {
  const { id, isLocalOnly: _omit, ...rest } = event;
  try {
    await setDoc(doc(db, 'analyticsEvents', id), {
      ...stripUndefined(rest as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Analytics must never interrupt primary user flows
  }
}

export async function fetchAllAnalyticsAdmin(): Promise<AnalyticsEventRecord[]> {
  try {
    const q = query(collection(db, 'analyticsEvents'), limit(300));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnalyticsEventRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'analyticsEvents');
  }
}

export async function fetchOwnerAnalytics(ownerId: string): Promise<AnalyticsEventRecord[]> {
  try {
    const q = query(collection(db, 'analyticsEvents'), where('ownerId', '==', ownerId), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnalyticsEventRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'analyticsEvents');
  }
}

export async function fetchStudentCountAdmin(): Promise<number | null> {
  try {
    const q = query(collection(db, 'users'), where('role', '==', 'student'), limit(500));
    const snap = await getDocs(q);
    return snap.size;
  } catch {
    return null;
  }
}
