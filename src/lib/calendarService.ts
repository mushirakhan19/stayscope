import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AvailabilityHistoryEntry,
  BookingOffer,
  BookingRequest,
  BookingStatus,
  MaintenanceBlock,
  PropertyListing,
} from '../types/stayscope';

const stripUndefined = <T extends Record<string, unknown>>(obj: T): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
};

// ---------------- Maintenance Blocks (Owner-private) ----------------
export async function saveMaintenanceBlockFirestore(block: MaintenanceBlock): Promise<void> {
  const { id, isPreviewOnly: _omit, ...rest } = block;
  try {
    await setDoc(doc(db, 'maintenanceBlocks', id), {
      ...stripUndefined(rest as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `maintenanceBlocks/${id}`);
  }
}

export async function updateMaintenanceBlockFirestore(
  blockId: string,
  patch: Partial<MaintenanceBlock>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'maintenanceBlocks', blockId), {
      ...stripUndefined(patch as unknown as Record<string, unknown>),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `maintenanceBlocks/${blockId}`);
  }
}

export async function deleteMaintenanceBlockFirestore(blockId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'maintenanceBlocks', blockId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `maintenanceBlocks/${blockId}`);
  }
}

export async function fetchOwnerMaintenanceBlocks(ownerId: string): Promise<MaintenanceBlock[]> {
  try {
    const q = query(collection(db, 'maintenanceBlocks'), where('ownerId', '==', ownerId), limit(120));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MaintenanceBlock, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'maintenanceBlocks');
  }
}

// ---------------- Availability Update History (Append-only) ----------------
export async function saveAvailabilityHistoryFirestore(entry: AvailabilityHistoryEntry): Promise<void> {
  const { id, isPreviewOnly: _omit, ...rest } = entry;
  try {
    await setDoc(doc(db, 'availabilityHistory', id), {
      ...stripUndefined(rest as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `availabilityHistory/${id}`);
  }
}

export async function fetchOwnerAvailabilityHistory(ownerId: string): Promise<AvailabilityHistoryEntry[]> {
  try {
    const q = query(collection(db, 'availabilityHistory'), where('ownerId', '==', ownerId), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AvailabilityHistoryEntry, 'id'>) }))
      .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'availabilityHistory');
  }
}

// ---------------- Atomic Booking Confirm / Release Transaction ----------------
// Uses Firestore runTransaction to guard against simultaneous updates creating overbookings
// on live Firestore properties & bookings.
export async function transitionBookingWithInventoryTransaction(params: {
  booking: BookingRequest;
  nextStatus: BookingStatus;
  actorUid: string;
  actorName: string;
  actorRole: 'student' | 'provider' | 'admin';
  reason: string;
  offer?: BookingOffer;
  confirmationReference?: string;
  inventoryChecked?: boolean;
  stayCompleted?: boolean;
  statusHistory: BookingRequest['statusHistory'];
  nowIso: string;
}): Promise<{ previousAvailable: number; newAvailable: number; totalInventory: number } | null> {
  const {
    booking,
    nextStatus,
    actorUid,
    actorName,
    reason,
    offer,
    confirmationReference,
    inventoryChecked,
    stayCompleted,
    statusHistory,
    nowIso,
  } = params;

  const canMutateInventory = params.actorRole === 'provider' || params.actorRole === 'admin';
  const isConfirming = booking.status !== 'confirmed' && nextStatus === 'confirmed';
  const isReleasing =
    booking.status === 'confirmed' &&
    (nextStatus === 'cancelled' || nextStatus === 'rejected' || nextStatus === 'expired');

  const bookingRef = doc(db, 'bookings', booking.id);
  const propertyRef = doc(db, 'properties', booking.propertyId);

  let inventoryResult: { previousAvailable: number; newAvailable: number; totalInventory: number } | null = null;

  try {
    await runTransaction(db, async (tx) => {
      const bookingSnap = await tx.get(bookingRef);
      if (!bookingSnap.exists()) {
        throw new Error('Booking record no longer exists.');
      }
      const liveBooking = bookingSnap.data() as BookingRequest;
      const propertySnap = canMutateInventory && (isConfirming || isReleasing)
        ? await tx.get(propertyRef)
        : null;

      if (isConfirming && liveBooking.status === 'confirmed') {
        throw new Error('This booking has already been confirmed by another session.');
      }

      if (canMutateInventory && (isConfirming || isReleasing) && propertySnap && propertySnap.exists()) {
        const liveProp = propertySnap.data() as PropertyListing;
        const prevAvail = Math.max(0, liveProp.availableUnits || 0);
        const total = Math.max(1, liveProp.totalUnits || 1);

        if (isConfirming) {
          if (prevAvail < 1) {
            throw new Error(
              `No available units left on ${liveProp.title} (concurrent update detected). Refresh inventory before confirming.`
            );
          }
          const nextAvail = prevAvail - 1;
          tx.update(propertyRef, {
            availableUnits: nextAvail,
            availabilityStatus: nextAvail <= 0 ? 'unconfirmed' : nextAvail <= 5 ? 'limited' : 'available',
            lastConfirmedDate: nowIso,
            updatedAt: serverTimestamp(),
          });
          inventoryResult = { previousAvailable: prevAvail, newAvailable: nextAvail, totalInventory: total };
        } else if (isReleasing) {
          const nextAvail = Math.min(total, prevAvail + 1);
          tx.update(propertyRef, {
            availableUnits: nextAvail,
            availabilityStatus: nextAvail <= 0 ? 'unconfirmed' : nextAvail <= 5 ? 'limited' : 'available',
            lastConfirmedDate: nowIso,
            updatedAt: serverTimestamp(),
          });
          inventoryResult = { previousAvailable: prevAvail, newAvailable: nextAvail, totalInventory: total };
        }
      }

      const patch: Record<string, unknown> = {
        status: nextStatus,
        statusHistory,
        lastUpdatedAt: nowIso,
        updatedAt: serverTimestamp(),
        ...(reason.trim() ? { lastReason: reason.trim() } : {}),
        ...(offer ? { offer } : {}),
        ...(confirmationReference ? { confirmationReference } : {}),
        ...(inventoryChecked ? { inventoryCheckedAt: nowIso } : {}),
        ...(stayCompleted ? { stayCompleted: true } : {}),
      };
      tx.update(bookingRef, stripUndefined(patch));

      if (canMutateInventory && inventoryResult) {
        const histId = `av-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        tx.set(doc(db, 'availabilityHistory', histId), {
          propertyId: booking.propertyId,
          ownerId: booking.propertyOwnerId,
          propertyTitle: booking.propertyTitle,
          roomLabel: booking.roomLabel,
          dateRangeLabel: booking.moveOutDate
            ? `${booking.moveInDate} → ${booking.moveOutDate}`
            : `From ${booking.moveInDate}`,
          previousAvailable: inventoryResult.previousAvailable,
          newAvailable: inventoryResult.newAvailable,
          totalInventory: inventoryResult.totalInventory,
          changeType: isConfirming ? 'booking_confirmed' : 'booking_released',
          reason: `${isConfirming ? 'Confirmed' : 'Released'} booking ${booking.referenceId}${reason.trim() ? ` — ${reason.trim()}` : ''}`,
          updatedByUid: actorUid,
          updatedByName: actorName,
          updatedAtIso: nowIso,
          createdAt: serverTimestamp(),
        });
      }
    });
    return inventoryResult;
  } catch (error) {
    if (error instanceof Error && (
      error.message.includes('already been confirmed') ||
      error.message.includes('No available units left') ||
      error.message.includes('no longer exists')
    )) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
  }
}
