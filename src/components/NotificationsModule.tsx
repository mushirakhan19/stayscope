import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  Clock,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag,
  TrendingDown,
} from 'lucide-react';
import { formatDateTime } from './EnquiryTimeline';
import { EmptyState } from './PortalLayout';
import type {
  AppNotification,
  NotificationCategory,
  NotificationPreferences,
} from '../types/stayscope';

export type DemoNotificationScenario =
  | 'price_drop'
  | 'low_availability'
  | 'cost_transparency'
  | 'offer_expiring'
  | 'nearby_offer';

export function NotificationBell({
  unreadCount,
  onClick,
}: {
  unreadCount: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Notifications (${unreadCount} unread)`}
      title={unreadCount > 0 ? `${unreadCount} new notification${unreadCount === 1 ? '' : 's'}` : 'Notifications'}
      className="relative p-2 text-[#64748B] hover:text-[#2563EB] hover:bg-slate-100 rounded-lg transition-colors shrink-0"
    >
      <Bell className="w-4 h-4" />
      {unreadCount > 0 && (
        <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#2563EB] text-white text-[10px] font-bold flex items-center justify-center font-mono ring-2 ring-white shadow-xs">
          {unreadCount > 9 ? '9+' : unreadCount}
        </span>
      )}
    </button>
  );
}

const CATEGORY_OPTIONS: { id: 'all' | NotificationCategory; label: string }[] = [
  { id: 'all', label: 'All categories' },
  { id: 'bookings', label: 'Bookings' },
  { id: 'enquiries', label: 'Enquiries' },
  { id: 'support', label: 'Support' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'verification', label: 'Verification' },
];

const DEMO_TRIGGERS: {
  id: DemoNotificationScenario;
  label: string;
  hint: string;
  icon: typeof TrendingDown;
  accent: string;
}[] = [
  {
    id: 'price_drop',
    label: 'Rate Drop Alert',
    hint: 'Simulates a £20/wk rent drop',
    icon: TrendingDown,
    accent: 'text-[#047857] bg-emerald-50 border-emerald-200 hover:bg-emerald-100/70',
  },
  {
    id: 'low_availability',
    label: 'Limited Rooms Left',
    hint: 'Only 2 rooms left for intake',
    icon: AlertTriangle,
    accent: 'text-[#B45309] bg-amber-50 border-amber-200 hover:bg-amber-100/70',
  },
  {
    id: 'cost_transparency',
    label: 'Policy Disclosed',
    hint: 'Deposit & utility fees updated',
    icon: ShieldCheck,
    accent: 'text-[#2563EB] bg-blue-50 border-blue-200 hover:bg-blue-100/70',
  },
  {
    id: 'offer_expiring',
    label: 'Offer Expiring Soon',
    hint: '24h left to review booking offer',
    icon: Clock,
    accent: 'text-[#1E293B] bg-slate-50 border-slate-200 hover:bg-slate-100',
  },
  {
    id: 'nearby_offer',
    label: 'Nearby Offer Savings',
    hint: 'Apply EARLYBIRD to save £35/wk',
    icon: Tag,
    accent: 'text-[#047857] bg-emerald-50 border-emerald-200 hover:bg-emerald-100/70',
  },
];

export function NotificationCentreView({
  notifications,
  preferences,
  onChangePreferences,
  onMarkRead,
  onMarkAllRead,
  onOpenRecord,
  onTriggerDemo,
}: {
  notifications: AppNotification[];
  preferences: NotificationPreferences;
  onChangePreferences: (next: NotificationPreferences) => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenRecord: (n: AppNotification) => void;
  onTriggerDemo?: (scenario: DemoNotificationScenario) => void;
}) {
  const [readFilter, setReadFilter] = useState<'all' | 'unread'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | NotificationCategory>('all');
  const [showPrefs, setShowPrefs] = useState(false);
  const [showDemo, setShowDemo] = useState(false);

  const visible = useMemo(
    () =>
      notifications
        .filter((n) => {
          if (!preferences[n.category]) return false;
          if (readFilter === 'unread' && n.read) return false;
          if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
          return true;
        })
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso)),
    [notifications, readFilter, categoryFilter, preferences]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read && preferences[n.category]).length,
    [notifications, preferences]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#1E293B]">Notification Centre</h1>
          <p className="text-sm text-[#64748B] mt-1">
            In-app notifications only. Email, SMS, push, and WhatsApp delivery are not configured in this prototype.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onTriggerDemo && (
            <button
              type="button"
              onClick={() => {
                setShowDemo((v) => !v);
                setShowPrefs(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border rounded-lg transition-colors ${
                showDemo
                  ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#2563EB]'
                  : 'border-slate-200 bg-white text-[#1E293B] hover:bg-slate-50'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Demo Alerts</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowPrefs((v) => !v);
              setShowDemo(false);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border rounded-lg transition-colors ${
              showPrefs
                ? 'border-[#2563EB] bg-[#2563EB]/5 text-[#2563EB]'
                : 'border-slate-200 bg-white text-[#1E293B] hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Preferences</span>
          </button>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#2563EB] text-white rounded-lg hover:bg-[#1D4ED8]"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark all read</span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Prototype Demo Triggers */}
      {onTriggerDemo && showDemo && (
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#2563EB] shrink-0" />
              <h2 className="text-sm font-semibold text-[#1E293B]">Prototype Demo Triggers</h2>
              <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-slate-100 text-[#64748B]">
                Simulated In-App
              </span>
            </div>
            <p className="text-[11px] text-[#64748B]">
              Fire a sample alert straight to your bell &amp; feed. Lowering rent in Supply also triggers a Rate Drop alert.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {DEMO_TRIGGERS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTriggerDemo(item.id)}
                  className={`flex items-start gap-2.5 p-3 rounded-lg border text-left transition-colors ${item.accent}`}
                >
                  <Icon className="w-4 h-4 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold leading-tight">{item.label}</p>
                    <p className="text-[11px] opacity-80 mt-0.5 leading-snug">{item.hint}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Collapsible Preferences */}
      {showPrefs && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <p className="font-semibold text-[#1E293B]">In-app notification categories</p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {(['bookings', 'enquiries', 'support', 'reviews', 'verification'] as NotificationCategory[]).map((cat) => (
              <label key={cat} className="flex items-center gap-2 capitalize text-[#1E293B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={preferences[cat]}
                  onChange={(e) => onChangePreferences({ ...preferences, [cat]: e.target.checked })}
                  className="accent-[#2563EB]"
                />
                <span>{cat}</span>
              </label>
            ))}
          </div>
          <p className="text-[11px] text-[#64748B]">
            Only active in-app channels are displayed. External push/email/SMS channels are not configured.
          </p>
        </div>
      )}

      {/* Clean Compact Filter Bar (replaces stretched 7-tab strip) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setReadFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              readFilter === 'all' ? 'bg-white text-[#1E293B] shadow-xs' : 'text-[#64748B] hover:text-[#1E293B]'
            }`}
          >
            All ({notifications.filter((n) => preferences[n.category]).length})
          </button>
          <button
            type="button"
            onClick={() => setReadFilter('unread')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              readFilter === 'unread' ? 'bg-white text-[#1E293B] shadow-xs' : 'text-[#64748B] hover:text-[#1E293B]'
            }`}
          >
            <span>Unread</span>
            {unreadCount > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#2563EB] text-white text-[10px] font-bold flex items-center justify-center font-mono">
                {unreadCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="notif-category-filter" className="text-xs font-medium text-[#64748B]">
            Category
          </label>
          <select
            id="notif-category-filter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | NotificationCategory)}
            className="text-xs font-medium bg-white border border-slate-200 text-[#1E293B] rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title="You're all caught up"
          description="No matching notifications right now. Click Demo Alerts above to simulate rate-drop, availability, or booking reminders."
        />
      ) : (
        <div className="space-y-2.5">
          {visible.map((n) => (
            <article
              key={n.id}
              className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                n.read ? 'bg-white border-slate-200' : 'bg-[#2563EB]/[0.04] border-[#2563EB]/25'
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {!n.read && <span className="w-2 h-2 rounded-full bg-[#2563EB] shrink-0" />}
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">{n.category}</span>
                  {n.isPreviewOnly && (
                    <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-slate-100 text-[#64748B]">
                      Demo
                    </span>
                  )}
                  <span className="font-mono text-[11px] text-[#64748B]">{formatDateTime(n.createdAtIso)}</span>
                </div>
                <p className="text-sm font-semibold text-[#1E293B] mt-1">{n.title}</p>
                <p className="text-xs text-[#64748B] mt-0.5">{n.message}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => onMarkRead(n.id)}
                    className="px-3 py-1.5 text-xs font-medium text-[#64748B] hover:text-[#1E293B]"
                  >
                    Mark read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenRecord(n)}
                  className="px-3.5 py-1.5 text-xs font-semibold border border-slate-200 bg-white text-[#2563EB] rounded-lg hover:bg-slate-50"
                >
                  Open
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
