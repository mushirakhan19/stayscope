import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  History,
  Info,
  Layers,
  List,
  LogIn,
  LogOut,
  Plus,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  addDays,
  checkMaintenanceBlockConflict,
  computeDailyAvailability,
  detectBulkUpdateConflicts,
  getConfiguredInventory,
  getMonthGridDates,
  getUpcomingCheckInsAndOuts,
  getWeekDates,
  listDatesInRange,
  validateInventoryQuantity,
} from '../lib/calendarRules';
import { formatDateTime } from './EnquiryTimeline';
import { EmptyState, KpiBlock, SignInPromptCard, WhyRedPopover } from './PortalLayout';
import {
  BOOKING_STATUS_LABELS,
  CALENDAR_STATUS_LABELS,
  type AvailabilityHistoryEntry,
  type BookingRequest,
  type CalendarDayStatus,
  type CalendarViewMode,
  type MaintenanceBlock,
  type PropertyListing,
  type RoomInventory,
} from '../types/stayscope';

interface AvailabilityCalendarProps {
  user: { uid: string; displayName: string | null; email: string | null } | null;
  signingIn: boolean;
  onSignIn: () => void;
  properties: PropertyListing[];
  bookings: BookingRequest[];
  maintenanceBlocks: MaintenanceBlock[];
  availabilityHistory: AvailabilityHistoryEntry[];
  onSaveRoomAvailability: (payload: {
    property: PropertyListing;
    roomLabel: string;
    roomId?: string;
    dateRangeLabel: string;
    previousAvailable: number;
    newAvailable: number;
    totalInventory: number;
    reason: string;
    changeType: 'manual_update' | 'bulk_update';
  }) => Promise<void>;
  onSaveMaintenanceBlock: (payload: {
    existingId?: string;
    property: PropertyListing;
    roomLabel: string;
    roomId?: string;
    unitsBlocked: number;
    startDate: string;
    endDate: string;
    reason: string;
    internalNotes?: string;
  }) => Promise<void>;
  onDeleteMaintenanceBlock: (block: MaintenanceBlock) => Promise<void>;
  onOpenBooking?: (booking: BookingRequest) => void;
}

const STATUS_BADGE: Record<CalendarDayStatus, string> = {
  available: 'bg-[#10B981]/12 text-[#047857] border-[#10B981]/30',
  confirmed_booking: 'bg-[#2563EB]/12 text-[#2563EB] border-[#2563EB]/30',
  pending_request: 'bg-amber-50 text-[#B45309] border-amber-200',
  maintenance_block: 'bg-slate-800/10 text-[#1E293B] border-slate-300',
  unconfirmed_availability: 'bg-red-50 text-[#DC2626] border-red-200',
};

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function firstNameOnly(fullName: string): string {
  const part = fullName.trim().split(/\s+/)[0];
  return part || 'Guest';
}

export function AvailabilityCalendarView({
  user,
  signingIn,
  onSignIn,
  properties,
  bookings,
  maintenanceBlocks,
  availabilityHistory,
  onSaveRoomAvailability,
  onSaveMaintenanceBlock,
  onDeleteMaintenanceBlock,
  onOpenBooking,
}: AvailabilityCalendarProps) {
  const today = useMemo(() => todayKey(), []);
  const [subTab, setSubTab] = useState<'calendar' | 'maintenance' | 'bulk' | 'operations' | 'history'>('calendar');
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');

  // Filters
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>(properties[0]?.id || '');
  const [selectedRoomLabel, setSelectedRoomLabel] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | CalendarDayStatus>('all');
  const [filterStart, setFilterStart] = useState<string>(today);
  const [filterEnd, setFilterEnd] = useState<string>(addDays(today, 30));

  // Calendar navigation cursor
  const [anchorDate, setAnchorDate] = useState<string>(today);
  const [selectedDate, setSelectedDate] = useState<string | null>(today);

  // Quick update review state
  const [editAvailInput, setEditAvailInput] = useState<string>('');
  const [editReason, setEditReason] = useState<string>('');
  const [pendingManualConfirm, setPendingManualConfirm] = useState<{
    roomLabel: string;
    roomId?: string;
    previousAvailable: number;
    newAvailable: number;
    totalInventory: number;
    dateRangeLabel: string;
    reason: string;
  } | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Maintenance block form
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [maintRoom, setMaintRoom] = useState<string>('');
  const [maintUnits, setMaintUnits] = useState<number>(1);
  const [maintStart, setMaintStart] = useState<string>(today);
  const [maintEnd, setMaintEnd] = useState<string>(addDays(today, 3));
  const [maintReason, setMaintReason] = useState<string>('');
  const [maintNotes, setMaintNotes] = useState<string>('');

  // Bulk update state
  const [bulkRoomLabels, setBulkRoomLabels] = useState<string[]>([]);
  const [bulkStart, setBulkStart] = useState<string>(today);
  const [bulkEnd, setBulkEnd] = useState<string>(addDays(today, 14));
  const [bulkNewQty, setBulkNewQty] = useState<string>('1');
  const [bulkReason, setBulkReason] = useState<string>('');
  const [bulkPreviewed, setBulkPreviewed] = useState(false);

  if (!user) {
    return (
      <SignInPromptCard
        title="Sign in to open Availability Calendar"
        description="Only authorised Supply Partners can view and manage availability, bookings, and maintenance blocks for their own properties."
        onSignIn={onSignIn}
        signingIn={signingIn}
      />
    );
  }

  const activeProperty = properties.find((p) => p.id === selectedPropertyId) || properties[0] || null;
  const activeRooms: RoomInventory[] = activeProperty?.rooms || [];

  const roomOptions = useMemo(() => {
    if (!activeProperty) return [];
    if (activeRooms.length > 0) return activeRooms.map((r) => ({ id: r.id, label: r.label, totalUnits: r.totalUnits, availableUnits: r.availableUnits }));
    return [{ id: undefined, label: activeProperty.roomType, totalUnits: activeProperty.totalUnits, availableUnits: activeProperty.availableUnits }];
  }, [activeProperty, activeRooms]);

  const effectiveRoomFilter =
    selectedRoomLabel === 'all' || roomOptions.some((r) => r.label === selectedRoomLabel)
      ? selectedRoomLabel
      : 'all';

  const propBookings = useMemo(
    () => (activeProperty ? bookings.filter((b) => b.propertyId === activeProperty.id) : []),
    [bookings, activeProperty]
  );

  const propBlocks = useMemo(
    () => (activeProperty ? maintenanceBlocks.filter((m) => m.propertyId === activeProperty.id) : []),
    [maintenanceBlocks, activeProperty]
  );

  const propHistory = useMemo(
    () =>
      (activeProperty
        ? availabilityHistory.filter((h) => h.propertyId === activeProperty.id)
        : availabilityHistory
      ).sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso)),
    [availabilityHistory, activeProperty]
  );

  // Summary KPIs for selected date / today + property
  const summarySnapshot = useMemo(() => {
    if (!activeProperty) return null;
    return computeDailyAvailability({
      date: selectedDate || today,
      property: activeProperty,
      rooms: activeRooms,
      selectedRoomLabel: effectiveRoomFilter,
      bookings: propBookings,
      maintenanceBlocks: propBlocks,
    });
  }, [activeProperty, activeRooms, effectiveRoomFilter, propBookings, propBlocks, selectedDate, today]);

  const [anchorYear, anchorMonth] = anchorDate.split('-').map(Number);
  const monthGrid = useMemo(
    () => getMonthGridDates(anchorYear, anchorMonth - 1),
    [anchorYear, anchorMonth]
  );
  const weekDates = useMemo(() => getWeekDates(anchorDate), [anchorDate]);
  const listDates = useMemo(
    () => listDatesInRange(filterStart, filterEnd, 90),
    [filterStart, filterEnd]
  );

  const daySnapshot = (date: string) =>
    activeProperty
      ? computeDailyAvailability({
          date,
          property: activeProperty,
          rooms: activeRooms,
          selectedRoomLabel: effectiveRoomFilter,
          bookings: propBookings,
          maintenanceBlocks: propBlocks,
        })
      : null;

  const matchesStatusFilter = (statuses: CalendarDayStatus[]) => {
    if (statusFilter === 'all') return true;
    return statuses.includes(statusFilter);
  };

  const navigatePeriod = (dir: -1 | 1) => {
    if (viewMode === 'month') {
      const next = new Date(Date.UTC(anchorYear, anchorMonth - 1 + dir, 1));
      setAnchorDate(next.toISOString().slice(0, 10));
    } else if (viewMode === 'week') {
      setAnchorDate(addDays(anchorDate, dir * 7));
    } else {
      setFilterStart(addDays(filterStart, dir * 30));
      setFilterEnd(addDays(filterEnd, dir * 30));
    }
  };

  const upcoming = useMemo(
    () => getUpcomingCheckInsAndOuts(propBookings, today, 90),
    [propBookings, today]
  );

  // Manual quantity review step
  const handlePrepareManualUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackMsg(null);
    if (!activeProperty) return;
    const targetRoomLabel = effectiveRoomFilter !== 'all' ? effectiveRoomFilter : roomOptions[0]?.label || activeProperty.roomType;
    const roomObj = roomOptions.find((r) => r.label === targetRoomLabel);
    const inv = getConfiguredInventory(activeProperty, activeRooms, targetRoomLabel);
    const parsed = Number(editAvailInput);
    const valid = validateInventoryQuantity(parsed, inv.totalUnits);
    if (!valid.valid) {
      setFeedbackMsg({ type: 'err', text: valid.error || 'Invalid quantity.' });
      return;
    }
    const confirmedOnDay = summarySnapshot?.confirmedBookings.filter(
      (b) => b.roomLabel.trim().toLowerCase() === targetRoomLabel.trim().toLowerCase()
    ).length || 0;
    const blockedOnDay = propBlocks
      .filter(
        (m) =>
          (selectedDate || today) >= m.startDate &&
          (selectedDate || today) <= m.endDate &&
          m.roomLabel.trim().toLowerCase() === targetRoomLabel.trim().toLowerCase()
      )
      .reduce((s, m) => s + m.unitsBlocked, 0);

    if (parsed + confirmedOnDay + blockedOnDay > inv.totalUnits) {
      setFeedbackMsg({
        type: 'err',
        text: `Cannot set ${parsed} available: ${confirmedOnDay} confirmed booking(s) and ${blockedOnDay} blocked room(s) out of ${inv.totalUnits} configured.`,
      });
      return;
    }
    setPendingManualConfirm({
      roomLabel: targetRoomLabel,
      roomId: roomObj?.id,
      previousAvailable: inv.baseAvailableUnits,
      newAvailable: parsed,
      totalInventory: inv.totalUnits,
      dateRangeLabel: selectedDate || today,
      reason: editReason.trim() || 'Manual availability adjustment',
    });
  };

  const handleConfirmManualUpdate = async () => {
    if (!activeProperty || !pendingManualConfirm) return;
    setBusy(true);
    setFeedbackMsg(null);
    try {
      await onSaveRoomAvailability({
        property: activeProperty,
        ...pendingManualConfirm,
        changeType: 'manual_update',
      });
      setPendingManualConfirm(null);
      setEditAvailInput('');
      setEditReason('');
      setFeedbackMsg({ type: 'ok', text: 'Availability updated and logged in Update History.' });
    } catch (err) {
      setFeedbackMsg({ type: 'err', text: err instanceof Error ? err.message : 'Unable to save availability.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProperty) return;
    setFeedbackMsg(null);
    const chosenRoomLabel = maintRoom || roomOptions[0]?.label || activeProperty.roomType;
    const roomObj = roomOptions.find((r) => r.label === chosenRoomLabel);
    const check = checkMaintenanceBlockConflict({
      property: activeProperty,
      rooms: activeRooms,
      roomLabel: chosenRoomLabel,
      startDate: maintStart,
      endDate: maintEnd,
      unitsBlocked: Number(maintUnits),
      bookings: propBookings,
      existingBlocks: propBlocks,
      ignoreBlockId: editingBlockId || undefined,
    });
    if (!check.allowed) {
      setFeedbackMsg({ type: 'err', text: check.error || 'Maintenance block conflicts with existing commitments.' });
      return;
    }
    if (maintReason.trim().length < 2) {
      setFeedbackMsg({ type: 'err', text: 'Provide a short maintenance reason.' });
      return;
    }
    setBusy(true);
    try {
      await onSaveMaintenanceBlock({
        existingId: editingBlockId || undefined,
        property: activeProperty,
        roomLabel: chosenRoomLabel,
        roomId: roomObj?.id,
        unitsBlocked: Number(maintUnits),
        startDate: maintStart,
        endDate: maintEnd,
        reason: maintReason.trim(),
        internalNotes: maintNotes.trim() || undefined,
      });
      setEditingBlockId(null);
      setMaintReason('');
      setMaintNotes('');
      setMaintUnits(1);
      setFeedbackMsg({ type: 'ok', text: editingBlockId ? 'Maintenance block updated.' : 'Maintenance block created.' });
    } catch (err) {
      setFeedbackMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save maintenance block.' });
    } finally {
      setBusy(false);
    }
  };

  const bulkTargets = bulkRoomLabels.length > 0 ? bulkRoomLabels : roomOptions.map((r) => r.label);
  const bulkAnalysis = useMemo(() => {
    if (!activeProperty) return [];
    return detectBulkUpdateConflicts({
      property: activeProperty,
      rooms: activeRooms,
      roomLabels: bulkTargets,
      startDate: bulkStart,
      endDate: bulkEnd,
      newAvailable: Number(bulkNewQty),
      bookings: propBookings,
      maintenanceBlocks: propBlocks,
    });
  }, [activeProperty, activeRooms, bulkTargets, bulkStart, bulkEnd, bulkNewQty, propBookings, propBlocks]);

  const hasBulkConflicts = bulkAnalysis.some((row) => row.conflict !== null);

  const handleConfirmBulkUpdate = async () => {
    if (!activeProperty || hasBulkConflicts) return;
    setBusy(true);
    setFeedbackMsg(null);
    try {
      for (const row of bulkAnalysis) {
        const roomObj = roomOptions.find((r) => r.label === row.roomLabel);
        await onSaveRoomAvailability({
          property: activeProperty,
          roomLabel: row.roomLabel,
          roomId: roomObj?.id,
          dateRangeLabel: `${bulkStart} → ${bulkEnd}`,
          previousAvailable: row.previousAvailable,
          newAvailable: row.newAvailable,
          totalInventory: row.totalInventory,
          reason: bulkReason.trim() || 'Bulk availability update',
          changeType: 'bulk_update',
        });
      }
      setBulkPreviewed(false);
      setBulkReason('');
      setFeedbackMsg({ type: 'ok', text: `Bulk availability applied to ${bulkAnalysis.length} room type(s).` });
    } catch (err) {
      setFeedbackMsg({ type: 'err', text: err instanceof Error ? err.message : 'Bulk update failed.' });
    } finally {
      setBusy(false);
    }
  };

  if (properties.length === 0) {
    return (
      <EmptyState
        title="No properties available for calendar"
        description="Add a property in Supply → Properties to manage occupancy, bookings, and maintenance blocks."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Honest Integration Boundary Notice */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#1E293B]">Availability &amp; Occupancy Calendar</h1>
          <p className="text-sm text-[#64748B] mt-1">
            Derived directly from your property inventory, V6 booking records, and maintenance blocks.
          </p>
        </div>
        <div className="text-[11px] bg-slate-50 border border-slate-200 text-[#475569] rounded-lg px-3 py-2 max-w-sm">
          {activeProperty?.isDemoSeed
            ? 'Preview mode: changes save to this browser only. Add a live property for Firestore transactions.'
            : 'Live Firestore mode: booking confirmations use atomic transactions. No external PMS/iCal sync is configured.'}
        </div>
      </div>

      {/* Filters Row */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <label className="space-y-1">
          <span className="font-medium text-[#475569]">Property</span>
          <select
            value={activeProperty?.id || ''}
            onChange={(e) => {
              setSelectedPropertyId(e.target.value);
              setSelectedRoomLabel('all');
              setBulkRoomLabels([]);
              setPendingManualConfirm(null);
            }}
            className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white text-[#1E293B]"
          >
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} {p.isDemoSeed ? '(Preview)' : ''}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="font-medium text-[#475569]">Room Type</span>
          <select
            value={effectiveRoomFilter}
            onChange={(e) => {
              setSelectedRoomLabel(e.target.value);
              setPendingManualConfirm(null);
            }}
            className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white text-[#1E293B]"
          >
            <option value="all">All room types ({roomOptions.length})</option>
            {roomOptions.map((r) => (
              <option key={r.label} value={r.label}>
                {r.label} ({r.totalUnits} total)
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="font-medium text-[#475569]">Availability Status</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | CalendarDayStatus)}
            className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white text-[#1E293B]"
          >
            <option value="all">All statuses</option>
            {(Object.keys(CALENDAR_STATUS_LABELS) as CalendarDayStatus[]).map((k) => (
              <option key={k} value={k}>
                {CALENDAR_STATUS_LABELS[k]}
              </option>
            ))}
          </select>
        </label>

        <div className="space-y-1">
          <span className="font-medium text-[#475569]">Date Range (List)</span>
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="date"
              value={filterStart}
              onChange={(e) => setFilterStart(e.target.value)}
              className="border border-slate-200 rounded-lg px-2 py-2 bg-white text-[#1E293B] font-mono text-[11px]"
            />
            <input
              type="date"
              value={filterEnd}
              onChange={(e) => setFilterEnd(e.target.value)}
              className="border border-slate-200 rounded-lg px-2 py-2 bg-white text-[#1E293B] font-mono text-[11px]"
            />
          </div>
        </div>
      </div>

      {/* Selected Property Summary KPIs */}
      {summarySnapshot && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <KpiBlock label="Total Inventory" value={summarySnapshot.totalUnits} hint="Configured rooms" />
          <KpiBlock
            label="Available Rooms"
            value={summarySnapshot.availableUnits}
            hint={`On ${summarySnapshot.date}`}
          />
          <KpiBlock
            label="Confirmed Occupied"
            value={summarySnapshot.confirmedUnits}
            hint="Confirmed bookings"
          />
          <KpiBlock
            label="Maintenance Blocked"
            value={summarySnapshot.blockedUnits}
            hint="Unavailable to students"
          />
          <KpiBlock
            label="Pending Requests"
            value={summarySnapshot.pendingUnits}
            hint="Does not reduce supply"
          />
        </div>
      )}

      {/* Feedback Banner */}
      {feedbackMsg && (
        <div
          className={`rounded-xl px-4 py-3 text-xs border flex items-center justify-between gap-3 ${
            feedbackMsg.type === 'ok'
              ? 'bg-[#10B981]/10 border-[#10B981]/30 text-[#047857]'
              : 'bg-red-50 border-red-200 text-[#DC2626]'
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            {feedbackMsg.type === 'err' && <AlertCircle className="w-4 h-4 shrink-0" />}
            {feedbackMsg.text}
          </span>
          <button type="button" onClick={() => setFeedbackMsg(null)} aria-label="Dismiss message">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Primary Section Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
        {([
          { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
          { id: 'maintenance', label: `Maintenance (${propBlocks.length})`, icon: Wrench },
          { id: 'bulk', label: 'Bulk Update', icon: Layers },
          { id: 'operations', label: `Check-ins / Outs (${upcoming.checkIns.length + upcoming.checkOuts.length})`, icon: LogIn },
          { id: 'history', label: `Update History (${propHistory.length})`, icon: History },
        ] as const).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                subTab === t.id
                  ? 'bg-white text-[#2563EB] shadow-xs'
                  : 'text-[#64748B] hover:text-[#1E293B]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ============ TAB 1: CALENDAR ============ */}
      {subTab === 'calendar' && activeProperty && (
        <div className="space-y-4">
          {/* Legend + View Mode + Date Nav */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigatePeriod(-1)}
                aria-label="Previous period"
                className="p-2 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 text-[#1E293B]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setAnchorDate(today);
                  setSelectedDate(today);
                }}
                className="px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg hover:bg-slate-50 text-[#1E293B]"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => navigatePeriod(1)}
                aria-label="Next period"
                className="p-2 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 text-[#1E293B]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <h2 className="font-display text-base font-semibold text-[#1E293B] ml-2">
                {viewMode === 'month'
                  ? `${MONTH_NAMES[anchorMonth - 1]} ${anchorYear}`
                  : viewMode === 'week'
                    ? `${weekDates[0]} → ${weekDates[6]}`
                    : `${filterStart} → ${filterEnd}`}
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              {(['month', 'week', 'list'] as CalendarViewMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setViewMode(m)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                    viewMode === m ? 'bg-white text-[#2563EB] shadow-xs' : 'text-[#64748B] hover:text-[#1E293B]'
                  }`}
                >
                  {m === 'list' && <List className="w-3 h-3 inline mr-1" />}
                  {m} View
                </button>
              ))}
            </div>
          </div>

          {/* Distinct Status Legend */}
          <div className="flex flex-wrap gap-2 text-[11px]">
            {(Object.keys(CALENDAR_STATUS_LABELS) as CalendarDayStatus[]).map((k) =>
              k === 'unconfirmed_availability' ? (
                <WhyRedPopover
                  key={k}
                  title="Why is Unconfirmed Availability Red?"
                  reason="This room or listing has not been confirmed recently, or available units dropped to 0 without a fresh confirmation date."
                  action="Select the date on the calendar and save the confirmed room count in the Day Detail panel."
                >
                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border font-medium ${STATUS_BADGE[k]}`}>
                    {CALENDAR_STATUS_LABELS[k]}
                    <Info className="w-3 h-3" />
                  </span>
                </WhyRedPopover>
              ) : (
                <span key={k} className={`inline-flex items-center px-2.5 py-0.5 rounded-md border font-medium ${STATUS_BADGE[k]}`}>
                  {CALENDAR_STATUS_LABELS[k]}
                </span>
              )
            )}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Calendar Surface */}
            <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
              {viewMode === 'month' && (
                <div>
                  <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-[#64748B]">
                    {WEEKDAYS.map((d) => (
                      <div key={d} className="px-2 py-2 text-center">{d}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
                    {monthGrid.map((cell) => {
                      const snap = daySnapshot(cell.date);
                      if (!snap) return null;
                      const visible = matchesStatusFilter(snap.statuses);
                      const isSelected = selectedDate === cell.date;
                      const isToday = cell.date === today;
                      return (
                        <div
                          key={cell.date}
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            setSelectedDate(cell.date);
                            setPendingManualConfirm(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedDate(cell.date);
                              setPendingManualConfirm(null);
                            }
                          }}
                          className={`min-h-[82px] sm:min-h-[96px] p-1.5 sm:p-2 text-left flex flex-col justify-between transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB] ${
                            !cell.inCurrentMonth ? 'bg-slate-50/70 opacity-50' : 'bg-white'
                          } ${isSelected ? 'ring-2 ring-inset ring-[#2563EB] bg-[#2563EB]/5' : 'hover:bg-slate-50'} ${
                            !visible ? 'opacity-25' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span
                              className={`text-xs font-mono font-semibold ${
                                isToday
                                  ? 'w-6 h-6 rounded-full bg-[#2563EB] text-white flex items-center justify-center'
                                  : 'text-[#1E293B]'
                              }`}
                            >
                              {Number(cell.date.slice(8))}
                            </span>
                            {snap.unconfirmed && (
                              <WhyRedPopover
                                title="Why is this date marked Red?"
                                reason="Availability on this date is unconfirmed (either marked 'unconfirmed' or awaiting fresh provider verification)."
                                action="Update and save the room count in the Day Detail panel to mark it confirmed."
                                align="right"
                              >
                                <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626] ring-2 ring-red-100 block" />
                              </WhyRedPopover>
                            )}
                          </div>
                          <div className="space-y-0.5 mt-1 w-full">
                            <div className={`text-[10px] font-mono px-1.5 py-0.5 rounded truncate ${
                              snap.availableUnits > 0 ? 'bg-[#10B981]/12 text-[#047857]' : 'bg-slate-100 text-[#64748B]'
                            }`}>
                              {snap.availableUnits} avail
                            </div>
                            {snap.confirmedUnits > 0 && (
                              <div className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#2563EB]/12 text-[#2563EB] truncate">
                                {snap.confirmedUnits} conf
                              </div>
                            )}
                            {snap.blockedUnits > 0 && (
                              <div className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200 text-[#1E293B] truncate">
                                {snap.blockedUnits} blk
                              </div>
                            )}
                            {snap.pendingUnits > 0 && (
                              <div className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-100 text-[#B45309] truncate">
                                {snap.pendingUnits} req
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {viewMode === 'week' && (
                <div className="divide-y divide-slate-100">
                  {weekDates.map((d) => {
                    const snap = daySnapshot(d);
                    if (!snap || !matchesStatusFilter(snap.statuses)) return null;
                    const isSelected = selectedDate === d;
                    return (
                      <div
                        key={d}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedDate(d)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedDate(d);
                          }
                        }}
                        className={`w-full px-4 py-3.5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB] ${
                          isSelected ? 'bg-[#2563EB]/5' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div>
                          <p className="font-mono text-xs font-semibold text-[#1E293B]">{d}</p>
                          <p className="text-[11px] text-[#64748B] mt-0.5">
                            Total {snap.totalUnits} configured · {snap.availableUnits} available
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          {snap.statuses.map((st) =>
                            st === 'unconfirmed_availability' ? (
                              <WhyRedPopover
                                key={st}
                                title="Why is Unconfirmed Availability Red?"
                                reason="Availability hasn't been confirmed yet for this room/listing on this date."
                                action="Click this date row and save the confirmed count."
                                align="right"
                              >
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-medium ${STATUS_BADGE[st]}`}>
                                  {CALENDAR_STATUS_LABELS[st]}
                                  <Info className="w-3 h-3" />
                                </span>
                              </WhyRedPopover>
                            ) : (
                              <span key={st} className={`px-2 py-0.5 rounded border font-medium ${STATUS_BADGE[st]}`}>
                                {CALENDAR_STATUS_LABELS[st]}
                              </span>
                            )
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {viewMode === 'list' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[#64748B]">
                        <th className="text-left font-medium px-4 py-2.5">Date</th>
                        <th className="text-right font-medium px-3 py-2.5">Total</th>
                        <th className="text-right font-medium px-3 py-2.5">Available</th>
                        <th className="text-right font-medium px-3 py-2.5">Confirmed</th>
                        <th className="text-right font-medium px-3 py-2.5">Blocked</th>
                        <th className="text-right font-medium px-3 py-2.5">Pending</th>
                        <th className="text-left font-medium px-4 py-2.5">Indicators</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {listDates.map((d) => {
                        const snap = daySnapshot(d);
                        if (!snap || !matchesStatusFilter(snap.statuses)) return null;
                        return (
                          <tr
                            key={d}
                            onClick={() => setSelectedDate(d)}
                            className={`cursor-pointer ${selectedDate === d ? 'bg-[#2563EB]/5' : 'hover:bg-slate-50'}`}
                          >
                            <td className="px-4 py-2.5 font-mono font-medium text-[#1E293B] whitespace-nowrap">{d}</td>
                            <td className="px-3 py-2.5 text-right font-mono">{snap.totalUnits}</td>
                            <td className="px-3 py-2.5 text-right font-mono text-[#047857] font-semibold">{snap.availableUnits}</td>
                            <td className="px-3 py-2.5 text-right font-mono text-[#2563EB]">{snap.confirmedUnits}</td>
                            <td className="px-3 py-2.5 text-right font-mono text-[#1E293B]">{snap.blockedUnits}</td>
                            <td className="px-3 py-2.5 text-right font-mono text-[#B45309]">{snap.pendingUnits}</td>
                            <td className="px-4 py-2.5">
                              <div className="flex flex-wrap gap-1">
                                {snap.statuses.map((st) =>
                                  st === 'unconfirmed_availability' ? (
                                    <WhyRedPopover
                                      key={st}
                                      title="Why is Unconfirmed Availability Red?"
                                      reason="Availability hasn't been confirmed yet for this date."
                                      action="Update room count in Day Detail to confirm."
                                      align="right"
                                    >
                                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium ${STATUS_BADGE[st]}`}>
                                        {CALENDAR_STATUS_LABELS[st]}
                                        <Info className="w-2.5 h-2.5" />
                                      </span>
                                    </WhyRedPopover>
                                  ) : (
                                    <span key={st} className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${STATUS_BADGE[st]}`}>
                                      {CALENDAR_STATUS_LABELS[st]}
                                    </span>
                                  )
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Right Panel: Selected Date Detail & Manage Availability */}
            <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
              <div className="pb-3 border-b border-slate-100">
                <p className="text-[11px] font-semibold text-[#2563EB] uppercase tracking-wider">Selected date</p>
                <h3 className="font-display text-lg font-semibold text-[#1E293B] font-mono mt-0.5">
                  {selectedDate || today}
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {activeProperty.title} · {effectiveRoomFilter === 'all' ? 'All room types' : effectiveRoomFilter}
                </p>
              </div>

              {summarySnapshot && (
                <>
                  {/* Bookings on this date */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-[#1E293B]">Confirmed bookings ({summarySnapshot.confirmedBookings.length})</h4>
                    {summarySnapshot.confirmedBookings.length === 0 ? (
                      <p className="text-xs text-[#64748B]">None on this date.</p>
                    ) : (
                      summarySnapshot.confirmedBookings.map((b) => (
                        <div key={b.id} className="text-xs bg-[#2563EB]/5 border border-[#2563EB]/20 rounded-lg p-2.5 flex items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold text-[#1E293B]">{b.referenceId} · {firstNameOnly(b.studentName)}</p>
                            <p className="text-[#64748B]">{b.roomLabel}</p>
                          </div>
                          {onOpenBooking && (
                            <button type="button" onClick={() => onOpenBooking(b)} className="text-[#2563EB] font-semibold hover:underline">
                              Open
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-[#1E293B]">Pending requests ({summarySnapshot.pendingBookings.length})</h4>
                    <p className="text-[11px] text-[#64748B]">Pending requests do not reduce available inventory.</p>
                    {summarySnapshot.pendingBookings.map((b) => (
                      <div key={b.id} className="text-xs bg-amber-50 border border-amber-200 rounded-lg p-2.5 flex items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#1E293B]">{b.referenceId} · {firstNameOnly(b.studentName)}</p>
                          <p className="text-[#B45309]">{BOOKING_STATUS_LABELS[b.status]}</p>
                        </div>
                        {onOpenBooking && (
                          <button type="button" onClick={() => onOpenBooking(b)} className="text-[#2563EB] font-semibold hover:underline">
                            Review
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {summarySnapshot.maintenanceBlocks.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-[#1E293B]">Maintenance blocks ({summarySnapshot.maintenanceBlocks.length})</h4>
                      {summarySnapshot.maintenanceBlocks.map((m) => (
                        <div key={m.id} className="text-xs bg-slate-100 border border-slate-300 rounded-lg p-2.5">
                          <p className="font-semibold text-[#1E293B]">{m.roomLabel} · {m.unitsBlocked} room(s)</p>
                          <p className="text-[#475569]">{m.reason}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Quick Manage Availability Form with Review-before-Save */}
                  <div className="pt-4 border-t border-slate-100 space-y-3">
                    <h4 className="text-xs font-semibold text-[#1E293B]">Update available quantity</h4>
                    {!pendingManualConfirm ? (
                      <form onSubmit={handlePrepareManualUpdate} className="space-y-2.5 text-xs">
                        <label className="block space-y-1">
                          <span className="text-[#64748B]">New available rooms (max {summarySnapshot.totalUnits})</span>
                          <input
                            type="number"
                            min={0}
                            max={summarySnapshot.totalUnits}
                            required
                            value={editAvailInput}
                            onChange={(e) => setEditAvailInput(e.target.value)}
                            placeholder={`Current: ${summarySnapshot.availableUnits}`}
                            className="w-full border border-slate-200 rounded-lg px-3 py-2 font-mono"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[#64748B]">Change reason (optional)</span>
                          <input
                            type="text"
                            maxLength={180}
                            value={editReason}
                            onChange={(e) => setEditReason(e.target.value)}
                            placeholder="e.g., Seasonal release or check-out"
                            className="w-full border border-slate-200 rounded-lg px-3 py-2"
                          />
                        </label>
                        <button
                          type="submit"
                          className="w-full px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8]"
                        >
                          Review Change
                        </button>
                      </form>
                    ) : (
                      <div className="bg-[#2563EB]/5 border border-[#2563EB]/25 rounded-lg p-3 space-y-2.5 text-xs">
                        <p className="font-semibold text-[#1E293B]">Confirm availability change</p>
                        <p className="text-[#475569]">
                          {pendingManualConfirm.roomLabel}: <strong className="font-mono">{pendingManualConfirm.previousAvailable}</strong> →{' '}
                          <strong className="font-mono text-[#2563EB]">{pendingManualConfirm.newAvailable}</strong> (out of {pendingManualConfirm.totalInventory})
                        </p>
                        <p className="text-[#64748B]">Reason: {pendingManualConfirm.reason}</p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleConfirmManualUpdate()}
                            className="flex-1 px-3 py-2 bg-[#10B981] text-white font-semibold rounded-lg hover:bg-[#059669] disabled:opacity-50"
                          >
                            {busy ? 'Saving...' : 'Save Change'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingManualConfirm(null)}
                            className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-[#475569]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </aside>
          </div>
        </div>
      )}

      {/* ============ TAB 2: MAINTENANCE BLOCKS ============ */}
      {subTab === 'maintenance' && activeProperty && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <form onSubmit={handleSubmitMaintenance} className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
            <h2 className="font-display text-base font-semibold text-[#1E293B]">
              {editingBlockId ? 'Edit Maintenance Block' : 'Create Maintenance Block'}
            </h2>
            <p className="text-[#64748B]">
              Private to your organisation. Never displayed as a confirmed booking to students and blocked from overriding confirmed bookings.
            </p>
            <label className="block space-y-1">
              <span className="font-medium text-[#1E293B]">Room type</span>
              <select
                value={maintRoom || roomOptions[0]?.label || ''}
                onChange={(e) => setMaintRoom(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white"
              >
                {roomOptions.map((r) => (
                  <option key={r.label} value={r.label}>{r.label} (max {r.totalUnits})</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-medium text-[#1E293B]">Start date</span>
                <input type="date" required value={maintStart} onChange={(e) => setMaintStart(e.target.value)} className="w-full border border-slate-200 rounded-lg px-3 py-2 font-mono" />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[#1E293B]">End date</span>
                <input type="date" required value={maintEnd} onChange={(e) => setMaintEnd(e.target.value)} className="w-full border border-slate-200 rounded-lg px-3 py-2 font-mono" />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-medium text-[#1E293B]">Rooms to block</span>
              <input type="number" min={1} required value={maintUnits} onChange={(e) => setMaintUnits(Number(e.target.value))} className="w-full border border-slate-200 rounded-lg px-3 py-2 font-mono" />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-[#1E293B]">Reason</span>
              <input type="text" required maxLength={200} value={maintReason} onChange={(e) => setMaintReason(e.target.value)} placeholder="e.g., Plumbing inspection / repainting" className="w-full border border-slate-200 rounded-lg px-3 py-2" />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-[#1E293B]">Internal notes (optional)</span>
              <textarea rows={2} maxLength={500} value={maintNotes} onChange={(e) => setMaintNotes(e.target.value)} className="w-full border border-slate-200 rounded-lg px-3 py-2" />
            </label>
            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{busy ? 'Saving...' : editingBlockId ? 'Update Block' : 'Add Maintenance Block'}</span>
              </button>
              {editingBlockId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingBlockId(null);
                    setMaintReason('');
                    setMaintNotes('');
                  }}
                  className="px-3 py-2 border border-slate-200 rounded-lg text-[#475569]"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="xl:col-span-7 space-y-3">
            {propBlocks.length === 0 ? (
              <EmptyState title="No maintenance blocks" description="Create a block to temporarily hold rooms for inspection or repair." />
            ) : (
              propBlocks.map((b) => (
                <article key={b.id} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-slate-800/10 text-[#1E293B] font-semibold">{b.unitsBlocked} room(s)</span>
                      <span className="font-mono text-[#475569]">{b.startDate} → {b.endDate}</span>
                      <span className="text-[#64748B]">{b.roomLabel}</span>
                    </div>
                    <p className="font-semibold text-[#1E293B]">{b.reason}</p>
                    {b.internalNotes && <p className="text-[#64748B]">{b.internalNotes}</p>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBlockId(b.id);
                        setMaintRoom(b.roomLabel);
                        setMaintUnits(b.unitsBlocked);
                        setMaintStart(b.startDate);
                        setMaintEnd(b.endDate);
                        setMaintReason(b.reason);
                        setMaintNotes(b.internalNotes || '');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 text-[#1E293B]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteMaintenanceBlock(b)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-red-200 rounded-lg hover:bg-red-50 text-[#DC2626]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      )}

      {/* ============ TAB 3: BULK UPDATES ============ */}
      {subTab === 'bulk' && activeProperty && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 text-xs">
          <div>
            <h2 className="font-display text-base font-semibold text-[#1E293B]">Bulk Availability Update</h2>
            <p className="text-[#64748B] mt-0.5">
              Update multiple room types over a date range with mandatory conflict preview. Confirmed bookings and maintenance blocks are never silently overwritten.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <p className="font-medium text-[#1E293B]">Affected room types (leave unchecked for all)</p>
              <div className="space-y-1.5 border border-slate-200 rounded-lg p-3">
                {roomOptions.map((r) => {
                  const checked = bulkRoomLabels.includes(r.label);
                  return (
                    <label key={r.label} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setBulkPreviewed(false);
                          setBulkRoomLabels((prev) =>
                            e.target.checked ? [...prev, r.label] : prev.filter((x) => x !== r.label)
                          );
                        }}
                        className="accent-[#2563EB]"
                      />
                      <span className="text-[#1E293B]">{r.label}</span>
                      <span className="text-[#64748B] font-mono">({r.availableUnits}/{r.totalUnits})</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-[#1E293B]">Start date</span>
                  <input type="date" value={bulkStart} onChange={(e) => { setBulkStart(e.target.value); setBulkPreviewed(false); }} className="w-full border border-slate-200 rounded-lg px-3 py-2 font-mono" />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-[#1E293B]">End date</span>
                  <input type="date" value={bulkEnd} onChange={(e) => { setBulkEnd(e.target.value); setBulkPreviewed(false); }} className="w-full border border-slate-200 rounded-lg px-3 py-2 font-mono" />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-medium text-[#1E293B]">Target available quantity per room type</span>
                <input type="number" min={0} value={bulkNewQty} onChange={(e) => { setBulkNewQty(e.target.value); setBulkPreviewed(false); }} className="w-full border border-slate-200 rounded-lg px-3 py-2 font-mono" />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-[#1E293B]">Reason (optional)</span>
                <input type="text" value={bulkReason} onChange={(e) => setBulkReason(e.target.value)} placeholder="e.g., September intake release" className="w-full border border-slate-200 rounded-lg px-3 py-2" />
              </label>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setBulkPreviewed(true)}
            className="px-4 py-2 font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8]"
          >
            Preview Changes &amp; Detect Conflicts
          </button>

          {bulkPreviewed && (
            <div className="space-y-3 pt-3 border-t border-slate-200">
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-[#64748B] border-b border-slate-200">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium">Room Type</th>
                      <th className="text-right px-3 py-2 font-medium">Previous</th>
                      <th className="text-right px-3 py-2 font-medium">New</th>
                      <th className="text-right px-3 py-2 font-medium">Max Conf. / Blk</th>
                      <th className="text-left px-3 py-2 font-medium">Conflict Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bulkAnalysis.map((row) => (
                      <tr key={row.roomLabel}>
                        <td className="px-3 py-2 font-medium text-[#1E293B]">{row.roomLabel}</td>
                        <td className="px-3 py-2 text-right font-mono">{row.previousAvailable}</td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-[#2563EB]">{row.newAvailable}</td>
                        <td className="px-3 py-2 text-right font-mono">{row.maxConfirmed} / {row.maxBlocked}</td>
                        <td className="px-3 py-2">
                          {row.conflict ? (
                            <WhyRedPopover
                              title="Why is this Bulk Update blocked (Red)?"
                              reason={row.conflict}
                              action="Lower the new available quantity or adjust the date range so it never exceeds total inventory minus confirmed bookings and maintenance blocks."
                              align="right"
                            >
                              <span className="inline-flex items-center gap-1 text-[#DC2626] font-medium">
                                {row.conflict}
                                <Info className="w-3.5 h-3.5 shrink-0" />
                              </span>
                            </WhyRedPopover>
                          ) : (
                            <span className="text-[#047857] font-semibold">Ready (no conflict)</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={busy || hasBulkConflicts}
                  onClick={() => void handleConfirmBulkUpdate()}
                  className="px-4 py-2 font-semibold bg-[#10B981] text-white rounded-lg hover:bg-[#059669] disabled:opacity-50"
                >
                  {busy ? 'Applying...' : 'Confirm & Save Bulk Update'}
                </button>
                {hasBulkConflicts && (
                  <span className="text-[#DC2626] font-medium">Resolve conflicts above before saving.</span>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============ TAB 4: UPCOMING CHECK-INS & CHECK-OUTS ============ */}
      {subTab === 'operations' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="font-display text-base font-semibold text-[#1E293B] flex items-center gap-2">
              <LogIn className="w-4 h-4 text-[#10B981]" />
              <span>Upcoming Move-ins (next 90 days)</span>
            </h2>
            {upcoming.checkIns.length === 0 ? (
              <p className="text-xs text-[#64748B]">No upcoming move-ins recorded in booking records.</p>
            ) : (
              upcoming.checkIns.map((b) => (
                <div key={b.id} className="text-xs border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#1E293B]">{b.referenceId} · {firstNameOnly(b.studentName)}</p>
                    <p className="text-[#64748B]">{b.propertyTitle} · {b.roomLabel}</p>
                    <p className="font-mono text-[#475569] mt-0.5">Move-in: {b.moveInDate}</p>
                  </div>
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                    b.status === 'confirmed' ? STATUS_BADGE.confirmed_booking : STATUS_BADGE.pending_request
                  }`}>
                    {BOOKING_STATUS_LABELS[b.status]}
                  </span>
                </div>
              ))
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="font-display text-base font-semibold text-[#1E293B] flex items-center gap-2">
              <LogOut className="w-4 h-4 text-[#2563EB]" />
              <span>Upcoming Move-outs (next 90 days)</span>
            </h2>
            {upcoming.checkOuts.length === 0 ? (
              <p className="text-xs text-[#64748B]">No confirmed upcoming move-outs with an explicit move-out date.</p>
            ) : (
              upcoming.checkOuts.map((b) => (
                <div key={b.id} className="text-xs border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#1E293B]">{b.referenceId} · {firstNameOnly(b.studentName)}</p>
                    <p className="text-[#64748B]">{b.propertyTitle} · {b.roomLabel}</p>
                    <p className="font-mono text-[#475569] mt-0.5">Move-out: {b.moveOutDate}</p>
                  </div>
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${STATUS_BADGE.confirmed_booking}`}>
                    Confirmed
                  </span>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* ============ TAB 5: AVAILABILITY UPDATE HISTORY ============ */}
      {subTab === 'history' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          {propHistory.length === 0 ? (
            <div className="p-8">
              <EmptyState title="No availability updates logged yet" description="Manual changes, bulk updates, maintenance blocks, and booking confirmations will appear here." />
            </div>
          ) : (
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[#64748B]">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Property / Room</th>
                  <th className="text-left px-3 py-3 font-medium">Dates</th>
                  <th className="text-right px-3 py-3 font-medium">Prev → New</th>
                  <th className="text-left px-3 py-3 font-medium">Type</th>
                  <th className="text-left px-3 py-3 font-medium">Updated By</th>
                  <th className="text-left px-3 py-3 font-medium">Timestamp</th>
                  <th className="text-left px-4 py-3 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {propHistory.map((h) => (
                  <tr key={h.id}>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-[#1E293B] block">{h.propertyTitle}</span>
                      <span className="text-[#64748B]">{h.roomLabel}</span>
                    </td>
                    <td className="px-3 py-3 font-mono text-[#475569] whitespace-nowrap">{h.dateRangeLabel}</td>
                    <td className="px-3 py-3 text-right font-mono whitespace-nowrap">
                      <span>{h.previousAvailable}</span> → <strong className="text-[#2563EB]">{h.newAvailable}</strong>
                      <span className="text-[#64748B]"> / {h.totalInventory}</span>
                    </td>
                    <td className="px-3 py-3 capitalize text-[#475569]">{h.changeType.replace(/_/g, ' ')}</td>
                    <td className="px-3 py-3 text-[#1E293B]">{h.updatedByName}</td>
                    <td className="px-3 py-3 font-mono text-[#64748B] whitespace-nowrap">
                      <Clock className="w-3 h-3 inline mr-1" />
                      {formatDateTime(h.updatedAtIso)}
                    </td>
                    <td className="px-4 py-3 text-[#475569]">{h.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
