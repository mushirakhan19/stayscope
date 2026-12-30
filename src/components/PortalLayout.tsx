import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronRight, Info, X } from 'lucide-react';

export interface SidebarNavItem<T extends string> {
  id: T;
  label: string;
  count?: number;
}

interface PortalLayoutProps<T extends string> {
  portalTitle: string;
  portalSubtitle: string;
  items: SidebarNavItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
  breadcrumbCurrent: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

export function PortalLayout<T extends string>({
  portalTitle,
  portalSubtitle,
  items,
  activeId,
  onSelect,
  breadcrumbCurrent,
  headerAction,
  children,
}: PortalLayoutProps<T>) {
  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 items-start">
        <aside className="w-full lg:w-[240px] shrink-0 bg-white border border-slate-200 rounded-xl p-4">
          <div className="px-3 pb-4 mb-3 border-b border-slate-100">
            <h2 className="font-display text-sm font-semibold text-[#1E293B]">{portalTitle}</h2>
            <p className="text-xs text-[#64748B] mt-0.5">{portalSubtitle}</p>
          </div>
          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {items.map((item) => {
              const isActive = item.id === activeId;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelect(item.id)}
                  className={`flex items-center justify-between gap-2 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 text-left ${
                    isActive
                      ? 'bg-[#2563EB]/8 text-[#2563EB]'
                      : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#1E293B]'
                  }`}
                >
                  <span>{item.label}</span>
                  {typeof item.count === 'number' && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isActive ? 'text-[#2563EB] font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        <section className="flex-1 min-w-0 w-full">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 mb-6 border-b border-slate-200">
            <div className="flex items-center gap-2 text-sm text-[#64748B] min-w-0">
              <span className="truncate">{portalTitle}</span>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="font-medium text-[#1E293B] truncate">{breadcrumbCurrent}</span>
            </div>
            {headerAction && <div className="shrink-0">{headerAction}</div>}
          </div>
          {children}
        </section>
      </div>
    </div>
  );
}

const STATUS_COLOR_MAP: Record<string, string> = {
  available: 'text-[#10B981]',
  approved: 'text-[#10B981]',
  replied: 'text-[#10B981]',
  viewed: 'text-[#047857]',
  submitted: 'text-[#2563EB]',
  follow_up_needed: 'text-[#B45309]',
  limited: 'text-[#B45309]',
  pending: 'text-[#B45309]',
  unconfirmed: 'text-[#64748B]',
  closed: 'text-[#64748B]',
  archived: 'text-[#64748B]',
  sold_out: 'text-[#DC2626]',
  rejected: 'text-[#DC2626]',
};

const STATUS_RED_EXPLANATIONS: Record<string, { title: string; reason: string; action: string }> = {
  sold_out: {
    title: 'Why is this Sold out (Red)?',
    reason: '0 units are currently marked available for this listing or room type, so students cannot request new bookings.',
    action: 'Increase available room quantity or release a cancelled/expired booking to make it bookable again.',
  },
  rejected: {
    title: 'Why is this Rejected (Red)?',
    reason: 'This submission was declined because details, policies, or supporting documents did not meet requirements.',
    action: 'Review the feedback note, update the missing details, and resubmit for review.',
  },
};

export function WhyRedPopover({
  title,
  reason,
  action,
  children,
  align = 'left',
}: {
  title: string;
  reason: string;
  action?: string;
  children: ReactNode;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <span ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-label={`${title} — tap for explanation`}
        className="inline-flex items-center gap-1 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/40 rounded"
      >
        {children}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={title}
          onClick={(e) => e.stopPropagation()}
          className={`absolute z-50 top-full mt-2 w-64 sm:w-72 bg-white border border-red-200 rounded-xl shadow-lg p-3.5 text-left ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#DC2626] shrink-0" />
              <p className="text-xs font-semibold text-[#1E293B]">{title}</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close explanation"
              className="text-[#64748B] hover:text-[#1E293B] p-0.5 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[11px] text-[#475569] mt-1.5 leading-relaxed">{reason}</p>
          {action && (
            <p className="text-[11px] text-[#047857] bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 mt-2 leading-relaxed">
              <span className="font-semibold">Next step:</span> {action}
            </p>
          )}
        </div>
      )}
    </span>
  );
}

export function StatusText({ status }: { status: string }) {
  const key = status.toLowerCase();
  const pretty = key.replace(/_/g, ' ');
  const label = pretty.charAt(0).toUpperCase() + pretty.slice(1);
  const redInfo = STATUS_RED_EXPLANATIONS[key];

  if (redInfo) {
    return (
      <WhyRedPopover title={redInfo.title} reason={redInfo.reason} action={redInfo.action}>
        <span className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap ${STATUS_COLOR_MAP[key]}`}>
          {label}
          <Info className="w-3 h-3 opacity-80" />
        </span>
      </WhyRedPopover>
    );
  }

  return (
    <span className={`text-xs font-semibold whitespace-nowrap ${STATUS_COLOR_MAP[key] || 'text-[#64748B]'}`}>
      {label}
    </span>
  );
}

export function KpiBlock({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <p className="text-xs font-medium text-[#64748B]">{label}</p>
      <p className="font-mono text-2xl font-semibold text-[#1E293B] mt-1.5 tabular-nums tracking-tight">
        {value}
      </p>
      {hint && <p className="text-xs text-[#64748B] mt-1">{hint}</p>}
    </div>
  );
}

export function SignInPromptCard({
  title,
  description,
  onSignIn,
  signingIn,
}: {
  title: string;
  description: string;
  onSignIn: () => void;
  signingIn: boolean;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-xl">
      <h3 className="font-display text-lg font-semibold text-[#1E293B]">{title}</h3>
      <p className="text-sm text-[#64748B] mt-2 leading-relaxed">{description}</p>
      <button
        onClick={onSignIn}
        disabled={signingIn}
        className="mt-5 px-5 py-2.5 text-sm font-medium bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors whitespace-nowrap"
      >
        {signingIn ? 'Opening Google Sign-In...' : 'Sign in with Google'}
      </button>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
      <h3 className="font-display text-base font-semibold text-[#1E293B]">{title}</h3>
      <p className="text-sm text-[#64748B] mt-1.5 max-w-md mx-auto">{description}</p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="mt-5 px-4 py-2 text-sm font-medium bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
