import { Check, Clock } from 'lucide-react';
import {
  ENQUIRY_STAGE_ORDER,
  ENQUIRY_STATUS_DESCRIPTIONS,
  ENQUIRY_STATUS_LABELS,
  type EnquiryHistoryItem,
  type EnquiryStatus,
} from '../types/stayscope';

export function formatDateTime(iso?: string): string {
  if (!iso) return 'Not recorded';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not recorded';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const BADGE_CLASSES: Record<EnquiryStatus, string> = {
  submitted: 'bg-[#2563EB]/10 text-[#2563EB] border-[#2563EB]/20',
  viewed: 'bg-[#10B981]/12 text-[#047857] border-[#10B981]/25',
  replied: 'bg-[#10B981]/10 text-[#047857] border-[#10B981]/25',
  follow_up_needed: 'bg-[#F59E0B]/12 text-[#B45309] border-[#F59E0B]/30',
  closed: 'bg-slate-100 text-[#64748B] border-slate-200',
};

const ACTOR_LABELS: Record<EnquiryHistoryItem['actorRole'], string> = {
  student: 'Student',
  provider: 'Provider',
  admin: 'Admin',
};

export function EnquiryStatusBadge({ status }: { status: EnquiryStatus }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 text-xs font-semibold rounded-md border whitespace-nowrap ${BADGE_CLASSES[status]}`}
    >
      {ENQUIRY_STATUS_LABELS[status]}
    </span>
  );
}

export function EnquiryProgressBar({ status }: { status: EnquiryStatus }) {
  const currentIdx = ENQUIRY_STAGE_ORDER.indexOf(status);

  return (
    <div aria-label={`Enquiry stage: ${ENQUIRY_STATUS_LABELS[status]}`} className="w-full">
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {ENQUIRY_STAGE_ORDER.map((stage, idx) => {
          const isCompleted = idx < currentIdx;
          const isCurrent = idx === currentIdx;
          const barColor = isCurrent
            ? stage === 'follow_up_needed'
              ? 'bg-[#F59E0B]'
              : stage === 'replied'
                ? 'bg-[#10B981]'
                : stage === 'viewed'
                  ? 'bg-[#10B981]'
                  : stage === 'closed'
                    ? 'bg-[#2563EB]'
                    : 'bg-[#2563EB]'
            : isCompleted
              ? 'bg-[#2563EB]'
              : 'bg-slate-200';

          return (
            <div key={stage} className="min-w-0">
              <div className={`h-1.5 rounded-full transition-colors ${barColor}`} />
              <p
                className={`mt-1.5 text-[10px] sm:text-[11px] truncate ${
                  isCurrent
                    ? 'font-semibold text-[#1E293B]'
                    : isCompleted
                      ? 'font-medium text-[#2563EB]'
                      : 'text-[#64748B]'
                }`}
                title={ENQUIRY_STATUS_LABELS[stage]}
              >
                {ENQUIRY_STATUS_LABELS[stage]}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function EnquiryTimeline({
  status,
  statusHistory,
  compact = false,
}: {
  status: EnquiryStatus;
  statusHistory: EnquiryHistoryItem[];
  compact?: boolean;
}) {
  const orderedHistory = [...statusHistory];

  return (
    <div className="space-y-4">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <p className="text-xs font-semibold text-[#1E293B]">Progress timeline</p>
          <EnquiryStatusBadge status={status} />
        </div>
        <EnquiryProgressBar status={status} />
        {!compact && (
          <p className="text-xs text-[#64748B] mt-2 leading-relaxed">
            {ENQUIRY_STATUS_DESCRIPTIONS[status]}
          </p>
        )}
      </div>

      {!compact && (
        <div className="pt-3 border-t border-slate-100">
          <p className="text-xs font-semibold text-[#1E293B] mb-3">Status history</p>
          {orderedHistory.length === 0 ? (
            <p className="text-xs text-[#64748B]">No status history entries have been recorded yet.</p>
          ) : (
            <ol className="relative space-y-4 border-l border-slate-200 ml-2 pl-5">
              {orderedHistory.map((item, idx) => {
                const isLatest = idx === orderedHistory.length - 1;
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
                          {ENQUIRY_STATUS_LABELS[item.status] || item.status}
                        </span>
                        <span className="text-[11px] font-medium text-[#64748B]">
                          · {ACTOR_LABELS[item.actorRole] || item.actorRole}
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
          )}
        </div>
      )}
    </div>
  );
}

export function EnquiryHonestyNotice({ mode }: { mode: 'student' | 'provider' | 'admin' }) {
  const text =
    mode === 'provider'
      ? 'Internal demo tracking: saving a response note updates this enquiry inside StayScope only. No external email, SMS, or WhatsApp message is delivered.'
      : 'An enquiry does not confirm a room booking. Status updates and provider notes appear only when actually recorded inside StayScope (no external email, SMS, or WhatsApp messaging is connected).';

  return (
    <p className="text-[11px] text-[#64748B] bg-[#F8FAFC] border border-slate-200 rounded-lg px-3 py-2 leading-relaxed">
      {text}
    </p>
  );
}
