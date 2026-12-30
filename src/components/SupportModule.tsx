import React, { useMemo, useState } from 'react';
import {
  FileQuestion,
  Home,
  MessageSquare,
  Paperclip,
  Receipt,
  ShieldCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import { validateSupportAttachment } from '../lib/domainRules';
import { formatDateShort } from '../lib/currency';
import { formatDateTime } from './EnquiryTimeline';
import { EmptyState, KpiBlock, SignInPromptCard } from './PortalLayout';
import {
  SUPPORT_CATEGORY_LABELS,
  SUPPORT_STATUS_LABELS,
  type BookingRequest,
  type SupportAttachmentMeta,
  type SupportCategory,
  type SupportTicket,
  type SupportTicketStatus,
} from '../types/stayscope';

const CAT_ICON: Record<SupportCategory, React.ReactNode> = {
  check_in: <Home className="w-4 h-4 text-[#2563EB]" />,
  room_mismatch: <FileQuestion className="w-4 h-4 text-[#B45309]" />,
  facilities_maintenance: <Wrench className="w-4 h-4 text-[#2563EB]" />,
  payment_billing: <Receipt className="w-4 h-4 text-[#047857]" />,
  contract_docs: <ShieldCheck className="w-4 h-4 text-[#2563EB]" />,
  cancellation_refund: <XCircle className="w-4 h-4 text-[#DC2626]" />,
  general: <MessageSquare className="w-4 h-4 text-[#64748B]" />,
};

const TICKET_STYLE: Record<SupportTicketStatus, string> = {
  open: 'bg-[#2563EB]/10 text-[#2563EB] border-[#2563EB]/25',
  assigned: 'bg-[#2563EB]/8 text-[#2563EB] border-[#2563EB]/20',
  in_progress: 'bg-[#10B981]/12 text-[#047857] border-[#10B981]/30',
  waiting_for_student: 'bg-amber-50 text-[#B45309] border-amber-200',
  waiting_for_provider: 'bg-amber-50 text-[#B45309] border-amber-200',
  resolved: 'bg-emerald-50 text-[#10B981] border-emerald-200',
  closed: 'bg-slate-100 text-[#64748B] border-slate-200',
};

export function SupportStatusBadge({ status }: { status: SupportTicketStatus }) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${TICKET_STYLE[status]}`}>
      {SUPPORT_STATUS_LABELS[status]}
    </span>
  );
}

function TicketDetailPanel({
  ticket,
  role,
  onClose,
  onReply,
}: {
  ticket: SupportTicket;
  role: 'student' | 'provider' | 'admin';
  onClose: () => void;
  onReply: (params: {
    ticket: SupportTicket;
    body: string;
    nextStatus?: SupportTicketStatus;
    assignedTo?: string;
    routedToProvider?: boolean;
    resolutionSummary?: string;
  }) => Promise<void>;
}) {
  const [body, setBody] = useState('');
  const [nextStatus, setNextStatus] = useState<SupportTicketStatus>(ticket.status);
  const [assignedTo, setAssignedTo] = useState(ticket.assignedTo || '');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim() && nextStatus === ticket.status && assignedTo === (ticket.assignedTo || '')) return;
    setBusy(true);
    try {
      await onReply({
        ticket,
        body: body.trim() || `Status updated to ${SUPPORT_STATUS_LABELS[nextStatus]}.`,
        nextStatus,
        ...(role === 'admin' && assignedTo.trim() ? { assignedTo: assignedTo.trim(), routedToProvider: true } : {}),
        ...(nextStatus === 'resolved' || nextStatus === 'closed'
          ? { resolutionSummary: body.trim() || ticket.resolutionSummary }
          : {}),
      });
      setBody('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-[#64748B]">{ticket.ticketRef}</span>
            <SupportStatusBadge status={ticket.status} />
            <span className="text-xs text-[#64748B]">Booking {ticket.bookingRef}</span>
          </div>
          <h3 className="font-display text-lg font-semibold text-[#1E293B] mt-1">{ticket.title}</h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            {ticket.propertyTitle} · {SUPPORT_CATEGORY_LABELS[ticket.category]}
          </p>
        </div>
        <button type="button" onClick={onClose} className="text-xs font-medium text-[#64748B] hover:text-[#1E293B]">
          Close detail
        </button>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2 text-[11px] text-amber-900">
        Simulated in-app conversation: no external email, SMS, WhatsApp, or phone call is sent from this prototype.
      </div>

      <div className="text-xs text-[#1E293B] bg-[#F8FAFC] border border-slate-200 rounded-lg p-4 space-y-1.5">
        <p className="font-semibold">Initial description</p>
        <p className="leading-relaxed">{ticket.description}</p>
        {ticket.attachment && (
          <p className="text-[11px] text-[#64748B] flex items-center gap-1 pt-1">
            <Paperclip className="w-3 h-3" />
            {ticket.attachment.fileName} ({Math.round(ticket.attachment.fileSizeBytes / 1024)} KB · metadata only)
          </p>
        )}
        {ticket.assignedTo && (
          <p className="text-[11px] text-[#2563EB] font-medium pt-1">Assigned to: {ticket.assignedTo}</p>
        )}
      </div>

      <ol className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
        {ticket.messages.map((m) => (
          <li key={m.id} className="border border-slate-100 rounded-lg p-3 text-xs bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[#64748B]">
              <span className="font-semibold text-[#1E293B] capitalize">
                {m.senderName} ({m.senderRole})
              </span>
              <span className="font-mono text-[11px]">{formatDateTime(m.timestamp)}</span>
            </div>
            <p className="text-[#1E293B] mt-1 leading-relaxed">{m.body}</p>
            {m.statusChangeTo && (
              <span className="inline-block mt-1 text-[10px] font-medium text-[#2563EB]">
                Status → {SUPPORT_STATUS_LABELS[m.statusChangeTo]}
              </span>
            )}
          </li>
        ))}
      </ol>

      <form onSubmit={submit} className="pt-3 border-t border-slate-100 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {role !== 'student' && (
            <label className="text-xs">
              <span className="text-[#64748B] block mb-1">Ticket status</span>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as SupportTicketStatus)}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white"
              >
                {(Object.keys(SUPPORT_STATUS_LABELS) as SupportTicketStatus[]).map((s) => (
                  <option key={s} value={s}>{SUPPORT_STATUS_LABELS[s]}</option>
                ))}
              </select>
            </label>
          )}
          {role === 'admin' && (
            <label className="text-xs">
              <span className="text-[#64748B] block mb-1">Assign to authorised staff (real name/email)</span>
              <input
                type="text"
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                placeholder="Leave blank if unassigned"
                className="w-full border border-slate-200 rounded-lg px-3 py-2"
              />
            </label>
          )}
        </div>
        <textarea
          rows={2}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Add a message or resolution note..."
          className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          {role === 'student' && ticket.status === 'closed' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onReply({ ticket, body: 'Student reopened this ticket for follow-up.', nextStatus: 'open' })}
              className="px-3.5 py-2 text-xs font-medium border border-[#2563EB] text-[#2563EB] rounded-lg"
            >
              Reopen Ticket
            </button>
          )}
          <button
            type="submit"
            disabled={busy}
            className="ml-auto px-4 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-50"
          >
            {busy ? 'Saving...' : 'Post Update'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function StudentSupportView({
  bookings,
  tickets,
  preselectedBookingId,
  user,
  signingIn,
  onSignIn,
  onCreateTicket,
  onReplyTicket,
}: {
  bookings: BookingRequest[];
  tickets: SupportTicket[];
  preselectedBookingId?: string | null;
  user: { uid: string; displayName: string | null } | null;
  signingIn: boolean;
  onSignIn: () => void;
  onCreateTicket: (payload: {
    booking: BookingRequest;
    category: SupportCategory;
    title: string;
    description: string;
    preferredContact: 'in_app' | 'email_not_configured';
    attachment?: SupportAttachmentMeta;
  }) => Promise<SupportTicket>;
  onReplyTicket: Parameters<typeof TicketDetailPanel>[0]['onReply'];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [bookingId, setBookingId] = useState(preselectedBookingId || bookings[0]?.id || '');
  const [category, setCategory] = useState<SupportCategory>('general');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [attachment, setAttachment] = useState<SupportAttachmentMeta | undefined>();
  const [err, setErr] = useState<string | null>(null);
  const [createdRef, setCreatedRef] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!user) {
    return (
      <SignInPromptCard
        title="Sign in for Help & Support"
        description="Raise and track support tickets linked to your StayScope bookings."
        onSignIn={onSignIn}
        signingIn={signingIn}
      />
    );
  }

  const activeTicket = tickets.find((t) => t.id === selectedId) || null;
  const targetBooking = bookings.find((b) => b.id === (bookingId || preselectedBookingId)) || bookings[0];

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const res = validateSupportAttachment(f);
    if (!res.valid) {
      setErr(res.error || 'Invalid attachment.');
      e.target.value = '';
      return;
    }
    setErr(null);
    setAttachment(res.meta);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetBooking) return setErr('You need at least one existing booking to raise a ticket.');
    if (title.trim().length < 3) return setErr('Provide a short issue title.');
    if (description.trim().length < 5) return setErr('Provide a clear issue description.');
    setBusy(true);
    setErr(null);
    try {
      const t = await onCreateTicket({
        booking: targetBooking,
        category,
        title: title.trim(),
        description: description.trim(),
        preferredContact: 'in_app',
        attachment,
      });
      setCreatedRef(t.ticketRef);
      setTitle('');
      setDescription('');
      setAttachment(undefined);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to submit ticket.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#1E293B]">Help &amp; Support</h1>
        <p className="text-sm text-[#64748B] mt-1">Raise post-booking support tickets and track simulated in-app updates.</p>
      </div>

      {activeTicket && (
        <TicketDetailPanel ticket={activeTicket} role="student" onClose={() => setSelectedId(null)} onReply={onReplyTicket} />
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-[#1E293B]">Raise a Support Ticket</h2>
        {bookings.length === 0 ? (
          <p className="text-xs text-[#64748B]">You need an existing booking request or confirmed booking before raising a support ticket.</p>
        ) : (
          <form onSubmit={handleCreate} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label>
                <span className="font-medium text-[#1E293B] block mb-1">Booking reference</span>
                <select
                  value={targetBooking?.id || ''}
                  onChange={(e) => setBookingId(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white"
                >
                  {bookings.map((b) => (
                    <option key={b.id} value={b.id}>{b.referenceId} — {b.propertyTitle}</option>
                  ))}
                </select>
              </label>
              <label>
                <span className="font-medium text-[#1E293B] block mb-1">Issue category</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SupportCategory)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white"
                >
                  {(Object.keys(SUPPORT_CATEGORY_LABELS) as SupportCategory[]).map((c) => (
                    <option key={c} value={c}>{SUPPORT_CATEGORY_LABELS[c]}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block">
              <span className="font-medium text-[#1E293B] block mb-1">Short issue title</span>
              <input
                required
                type="text"
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Check-in key collection time query"
                className="w-full border border-slate-200 rounded-lg px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="font-medium text-[#1E293B] block mb-1">Detailed description</span>
              <textarea
                required
                rows={3}
                maxLength={1500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-3 py-2"
              />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-[#64748B] cursor-pointer">
                <Paperclip className="w-4 h-4" />
                <span>{attachment ? `${attachment.fileName} (metadata only)` : 'Optional attachment (JPG/PNG/PDF, max 5 MB)'}</span>
                <input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" className="sr-only" onChange={handleFile} />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-50"
              >
                {busy ? 'Submitting...' : 'Submit Support Ticket'}
              </button>
            </div>
            {err && <p className="text-[#DC2626]">{err}</p>}
            {createdRef && (
              <p className="text-[#10B981] font-medium">
                Ticket created — Reference ID: <span className="font-mono">{createdRef}</span>
              </p>
            )}
          </form>
        )}
      </div>

      <div className="space-y-3">
        <h2 className="font-display text-base font-semibold text-[#1E293B]">My Support Tickets</h2>
        {tickets.length === 0 ? (
          <EmptyState title="No support tickets yet" description="Any tickets you submit will appear here with full status history." />
        ) : (
          tickets.map((t) => (
            <article key={t.id} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="p-2 bg-[#F8FAFC] rounded-lg shrink-0">{CAT_ICON[t.category]}</div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-[#64748B]">{t.ticketRef}</span>
                    <SupportStatusBadge status={t.status} />
                  </div>
                  <h3 className="text-sm font-semibold text-[#1E293B] mt-0.5 truncate">{t.title}</h3>
                  <p className="text-xs text-[#64748B]">
                    {t.propertyTitle} · Booking {t.bookingRef} · Updated {formatDateShort(t.lastUpdatedIso)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(t.id)}
                className="px-3.5 py-2 text-xs font-semibold border border-slate-200 text-[#2563EB] rounded-lg hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
              >
                Open Ticket
              </button>
            </article>
          ))
        )}
      </div>
    </div>
  );
}

export function SupplySupportView({
  tickets,
  onReplyTicket,
}: {
  tickets: SupportTicket[];
  onReplyTicket: Parameters<typeof TicketDetailPanel>[0]['onReply'];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const active = tickets.find((t) => t.id === selectedId) || null;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#1E293B]">Support Requests</h1>
        <p className="text-sm text-[#64748B] mt-1">Handle tickets linked strictly to your organisation's properties.</p>
      </div>
      {active && <TicketDetailPanel ticket={active} role="provider" onClose={() => setSelectedId(null)} onReply={onReplyTicket} />}
      {tickets.length === 0 ? (
        <EmptyState title="No support requests" description="Student support tickets linked to your properties will appear here." />
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => (
            <article key={t.id} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-[#64748B]">{t.ticketRef}</span>
                  <SupportStatusBadge status={t.status} />
                </div>
                <p className="text-sm font-semibold text-[#1E293B] mt-0.5">{t.title}</p>
                <p className="text-xs text-[#64748B]">{t.propertyTitle} · {SUPPORT_CATEGORY_LABELS[t.category]}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(t.id)}
                className="px-3.5 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg whitespace-nowrap shrink-0"
              >
                Respond
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminSupportView({
  tickets,
  onReplyTicket,
}: {
  tickets: SupportTicket[];
  onReplyTicket: Parameters<typeof TicketDetailPanel>[0]['onReply'];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const active = tickets.find((t) => t.id === selectedId) || null;
  const counts = useMemo(
    () => ({
      open: tickets.filter((t) => t.status === 'open').length,
      assigned: tickets.filter((t) => t.status === 'assigned').length,
      inProgress: tickets.filter((t) => t.status === 'in_progress').length,
      waiting: tickets.filter((t) => t.status === 'waiting_for_student' || t.status === 'waiting_for_provider').length,
      resolved: tickets.filter((t) => t.status === 'resolved' || t.status === 'closed').length,
    }),
    [tickets]
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#1E293B]">Support Overview</h1>
        <p className="text-sm text-[#64748B] mt-1">Assign tickets to authorised staff, route to providers, and resolve issues.</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiBlock label="Open" value={counts.open} />
        <KpiBlock label="Assigned" value={counts.assigned} />
        <KpiBlock label="In Progress" value={counts.inProgress} />
        <KpiBlock label="Waiting" value={counts.waiting} />
        <KpiBlock label="Resolved / Closed" value={counts.resolved} />
      </div>
      {active && <TicketDetailPanel ticket={active} role="admin" onClose={() => setSelectedId(null)} onReply={onReplyTicket} />}
      {tickets.length === 0 ? (
        <EmptyState title="No support tickets recorded" description="No support tickets have been raised yet." />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-[#64748B] bg-[#F8FAFC]">
                <th className="text-left font-medium px-4 py-3">Ticket</th>
                <th className="text-left font-medium px-4 py-3">Property</th>
                <th className="text-left font-medium px-4 py-3">Assigned</th>
                <th className="text-left font-medium px-4 py-3">Status</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tickets.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3 text-xs">
                    <span className="font-mono text-[#64748B]">{t.ticketRef}</span>
                    <span className="block font-medium text-[#1E293B]">{t.title}</span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">{t.propertyTitle}</td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">{t.assignedTo || 'Unassigned'}</td>
                  <td className="px-4 py-3"><SupportStatusBadge status={t.status} /></td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedId(t.id)}
                      className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
