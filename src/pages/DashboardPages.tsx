import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  LogIn,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Video,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { DashboardLayout } from '../components/DashboardLayout';
import { apiRequest, fetchIntegrationStatus, type IntegrationStatusResponse } from '../lib/api';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';

interface FirestoreMeetingDoc {
  id: string;
  meetingId: string;
  title: string;
  hostName?: string;
  status: string;
  maxParticipants: number;
  guestAccessEnabled: boolean;
  waitingRoomEnabled: boolean;
  scheduledFor?: { toDate?: () => Date };
  createdAt?: { toDate?: () => Date };
  expiresAt?: { toDate?: () => Date };
}

interface FirestoreHistoryDoc {
  id: string;
  meetingId: string;
  meetingTitle: string;
  hostName: string;
  participantCount: number;
  durationSeconds?: number;
  joinedAt?: { toDate?: () => Date };
}

interface FirestoreContactDoc {
  id: string;
  name: string;
  email: string;
  company?: string;
}

function formatDate(d?: Date | string | null): string {
  if (!d) return '—';
  const dateObj = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(dateObj.getTime())) return '—';
  return dateObj.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatDuration(seconds?: number): string {
  if (!seconds || seconds <= 0) return '< 1 min';
  const mins = Math.floor(seconds / 60);
  const hrs = Math.floor(mins / 60);
  if (hrs > 0) return `${hrs}h ${mins % 60}m`;
  return `${mins} min`;
}

export function DashboardOverviewPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [joinId, setJoinId] = useState('');
  const [instantBusy, setInstantBusy] = useState(false);
  const [error, setError] = useState('');
  const [meetings, setMeetings] = useState<FirestoreMeetingDoc[]>([]);
  const [history, setHistory] = useState<FirestoreHistoryDoc[]>([]);
  const [integration, setIntegration] = useState<IntegrationStatusResponse | null>(null);

  useEffect(() => {
    fetchIntegrationStatus().then(setIntegration).catch(() => null);
  }, []);

  useEffect(() => {
    if (!user) return;
    const meetingsQ = query(
      collection(db, 'meetings'),
      where('hostUid', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(10)
    );
    const unsubMeetings = onSnapshot(
      meetingsQ,
      (snap) => {
        setMeetings(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FirestoreMeetingDoc, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'meetings')
    );

    const historyQ = query(
      collection(db, 'meetingHistory'),
      where('userUid', '==', user.uid),
      orderBy('joinedAt', 'desc'),
      limit(5)
    );
    const unsubHistory = onSnapshot(
      historyQ,
      (snap) => {
        setHistory(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FirestoreHistoryDoc, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'meetingHistory')
    );

    return () => {
      unsubMeetings();
      unsubHistory();
    };
  }, [user]);

  async function handleStartInstant() {
    setError('');
    setInstantBusy(true);
    try {
      const res = await apiRequest<{
        meeting: { meetingId: string };
        invitePath: string;
      }>('/api/meetings', {
        method: 'POST',
        body: JSON.stringify({
          title: `${profile?.displayName || 'Instant'}'s Meeting`,
          maxParticipants: 100,
          guestAccessEnabled: profile?.defaultGuestAccess ?? true,
          waitingRoomEnabled: profile?.defaultWaitingRoom ?? true,
          expiresInMinutes: 180,
        }),
      });
      navigate(res.invitePath);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start instant meeting.');
    } finally {
      setInstantBusy(false);
    }
  }

  function handleQuickJoin(e: React.FormEvent) {
    e.preventDefault();
    const raw = joinId.trim();
    if (!raw) return;
    try {
      if (raw.startsWith('http://') || raw.startsWith('https://')) {
        const parsed = new URL(raw);
        if (parsed.pathname.startsWith('/meet/')) {
          navigate(parsed.pathname + parsed.search);
          return;
        }
      }
    } catch {
      // treat as ID
    }
    const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '');
    if (clean.length >= 4) {
      navigate(`/meet/${clean}`);
    }
  }

  const upcomingMeetings = meetings.filter((m) => m.status === 'scheduled' || m.status === 'active');

  return (
    <DashboardLayout title="Workspace Overview">
      <div className="space-y-8">
        {/* LiveKit Configuration Notice if missing */}
        {integration && !integration.integrations.livekit.configured && (
          <div className="bg-[#101B15] border border-amber-500/40 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-sm">
                <div className="font-semibold text-[#F5FFF8]">
                  LiveKit Cloud SFU credentials required for live audio/video
                </div>
                <p className="text-xs text-[#A7B5AC]">
                  Configure <code className="text-[#F5FFF8]">{integration.integrations.livekit.missingVars.join(', ')}</code> in your server environment secrets to connect LiveKit rooms.
                </p>
              </div>
            </div>
            <Link
              to="/dashboard/settings"
              className="px-3.5 py-2 rounded-lg bg-[#050807] border border-white/15 text-xs font-medium text-[#F5FFF8] hover:border-[#00D084]/50 whitespace-nowrap"
            >
              Integration Status
            </Link>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-300">
            {error}
          </div>
        )}

        {/* Primary Action Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-[#101B15] border border-white/10 rounded-2xl p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-[#00D084]/15 text-[#00D084] flex items-center justify-center">
                <Video className="w-5 h-5" />
              </div>
              <h2 className="font-display text-lg font-semibold">Start Instant Meeting</h2>
              <p className="text-sm text-[#A7B5AC]">
                Launch a secure room immediately with a fresh invitation link.
              </p>
            </div>
            <button
              type="button"
              disabled={instantBusy}
              onClick={handleStartInstant}
              className="w-full py-2.5 px-4 rounded-lg bg-[#00D084] text-[#050807] font-semibold text-sm hover:bg-[#00A86B] disabled:opacity-60 transition-colors min-h-[44px]"
            >
              {instantBusy ? 'Creating Room...' : 'Start Instant Meeting'}
            </button>
          </div>

          <div className="bg-[#101B15] border border-white/10 rounded-2xl p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-white/5 text-[#F5FFF8] flex items-center justify-center">
                <Calendar className="w-5 h-5" />
              </div>
              <h2 className="font-display text-lg font-semibold">Schedule Meeting</h2>
              <p className="text-sm text-[#A7B5AC]">
                Configure participant cap, waiting room, guest access, and expiration.
              </p>
            </div>
            <Link
              to="/dashboard/new?mode=schedule"
              className="w-full inline-flex items-center justify-center py-2.5 px-4 rounded-lg bg-[#050807] border border-white/15 text-[#F5FFF8] font-medium text-sm hover:border-[#00D084]/50 transition-colors min-h-[44px]"
            >
              Schedule Meeting
            </Link>
          </div>

          <form
            onSubmit={handleQuickJoin}
            className="bg-[#101B15] border border-white/10 rounded-2xl p-6 flex flex-col justify-between space-y-5"
          >
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-white/5 text-[#F5FFF8] flex items-center justify-center">
                <LogIn className="w-5 h-5" />
              </div>
              <h2 className="font-display text-lg font-semibold">Join with Meeting ID</h2>
              <input
                type="text"
                value={joinId}
                onChange={(e) => setJoinId(e.target.value)}
                placeholder="nxr-xxxx-xxxx or invite URL"
                className="w-full bg-[#050807] border border-white/15 rounded-lg px-3.5 py-2 text-sm text-[#F5FFF8] focus:outline-none focus:border-[#00D084]"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-[#050807] border border-[#00D084]/40 text-[#00D084] font-medium text-sm hover:bg-[#00D084]/10 transition-colors min-h-[44px]"
            >
              Join Room
            </button>
          </form>
        </div>

        {/* Upcoming & Recent Meetings */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-[#101B15] border border-white/10 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">Upcoming &amp; Active Rooms</h2>
              <Link to="/dashboard/upcoming" className="text-xs text-[#00D084] hover:underline">
                View all
              </Link>
            </div>
            {upcomingMeetings.length === 0 ? (
              <p className="text-sm text-[#A7B5AC] py-6">
                No active or scheduled rooms yet. Start or schedule a meeting above.
              </p>
            ) : (
              <div className="divide-y divide-white/10">
                {upcomingMeetings.slice(0, 5).map((m) => (
                  <div key={m.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#F5FFF8] truncate">{m.title}</div>
                      <div className="text-xs text-[#A7B5AC] font-mono tabular-nums">
                        {m.meetingId} · {m.status} · Cap {m.maxParticipants}
                      </div>
                    </div>
                    <Link
                      to={`/meet/${m.meetingId}`}
                      className="px-3 py-1.5 rounded-lg bg-[#00D084]/15 text-[#00D084] text-xs font-medium hover:bg-[#00D084]/25 whitespace-nowrap"
                    >
                      Open
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[#101B15] border border-white/10 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">Recent Meetings</h2>
              <Link to="/dashboard/history" className="text-xs text-[#00D084] hover:underline">
                Full history
              </Link>
            </div>
            {history.length === 0 ? (
              <p className="text-sm text-[#A7B5AC] py-6">
                Your attended meetings will appear here once you join a live session.
              </p>
            ) : (
              <div className="divide-y divide-white/10">
                {history.map((h) => (
                  <div key={h.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#F5FFF8] truncate">{h.meetingTitle}</div>
                      <div className="text-xs text-[#A7B5AC] tabular-nums">
                        Host: {h.hostName} · {formatDate(h.joinedAt?.toDate?.())} · {formatDuration(h.durationSeconds)}
                      </div>
                    </div>
                    <span className="text-xs font-mono text-[#A7B5AC] tabular-nums shrink-0">
                      {h.participantCount} joined
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

export function NewMeetingPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isScheduleMode = searchParams.get('mode') === 'schedule';

  const [title, setTitle] = useState('Team Sync');
  const [maxParticipants, setMaxParticipants] = useState(100);
  const [guestAccessEnabled, setGuestAccessEnabled] = useState(profile?.defaultGuestAccess ?? true);
  const [waitingRoomEnabled, setWaitingRoomEnabled] = useState(profile?.defaultWaitingRoom ?? true);
  const [expiresInMinutes, setExpiresInMinutes] = useState(180);
  const [scheduledFor, setScheduledFor] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [createdResult, setCreatedResult] = useState<{
    meetingId: string;
    invitePath: string;
    title: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        title,
        maxParticipants: Number(maxParticipants),
        guestAccessEnabled,
        waitingRoomEnabled,
        expiresInMinutes: Number(expiresInMinutes),
      };
      if (isScheduleMode && scheduledFor) {
        payload.scheduledFor = new Date(scheduledFor).toISOString();
      }
      const res = await apiRequest<{
        meeting: { meetingId: string; title: string };
        invitePath: string;
      }>('/api/meetings', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setCreatedResult({
        meetingId: res.meeting.meetingId,
        invitePath: res.invitePath,
        title: res.meeting.title,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create meeting.');
    } finally {
      setBusy(false);
    }
  }

  function copyInviteUrl() {
    if (!createdResult) return;
    const fullUrl = `${window.location.origin}${createdResult.invitePath}`;
    navigator.clipboard.writeText(fullUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <DashboardLayout title={isScheduleMode ? 'Schedule Meeting' : 'Create New Meeting'}>
      <div className="max-w-2xl">
        {createdResult ? (
          <div className="bg-[#101B15] border border-[#00D084]/40 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#00D084]">Room Provisioned</p>
              <h2 className="font-display text-2xl font-bold">{createdResult.title}</h2>
              <p className="text-xs font-mono text-[#A7B5AC]">ID: {createdResult.meetingId}</p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-[#A7B5AC]">Shareable Guest Invitation URL</div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  readOnly
                  value={`${window.location.origin}${createdResult.invitePath}`}
                  className="flex-1 bg-[#050807] border border-white/15 rounded-lg px-3.5 py-2.5 text-xs font-mono text-[#F5FFF8]"
                />
                <button
                  type="button"
                  onClick={copyInviteUrl}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#050807] border border-white/15 text-xs font-medium hover:border-[#00D084]/50"
                >
                  {copied ? <Check className="w-4 h-4 text-[#00D084]" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Copied' : 'Copy Invite'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => navigate(createdResult.invitePath)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#00D084] text-[#050807] font-semibold text-sm hover:bg-[#00A86B]"
              >
                Enter Meeting Room
                <ExternalLink className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCreatedResult(null)}
                className="px-4 py-2.5 rounded-lg border border-white/15 text-sm hover:bg-white/[0.03]"
              >
                Create Another
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreate} className="bg-[#101B15] border border-white/10 rounded-2xl p-6 sm:p-8 space-y-5">
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Meeting Title</span>
              <input
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-[#050807] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm text-[#F5FFF8] focus:outline-none focus:border-[#00D084]"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium">Maximum Participants (2–100)</span>
                <input
                  type="number"
                  min={2}
                  max={100}
                  value={maxParticipants}
                  onChange={(e) => setMaxParticipants(Number(e.target.value))}
                  className="w-full bg-[#050807] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm font-mono tabular-nums text-[#F5FFF8] focus:outline-none focus:border-[#00D084]"
                />
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium">Invitation Expiration</span>
                <select
                  value={expiresInMinutes}
                  onChange={(e) => setExpiresInMinutes(Number(e.target.value))}
                  className="w-full bg-[#050807] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm text-[#F5FFF8] focus:outline-none focus:border-[#00D084]"
                >
                  <option value={60}>1 hour</option>
                  <option value={180}>3 hours</option>
                  <option value={1440}>24 hours</option>
                  <option value={10080}>7 days</option>
                </select>
              </label>
            </div>

            {isScheduleMode && (
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium">Scheduled Start Time</span>
                <input
                  type="datetime-local"
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  className="w-full bg-[#050807] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm text-[#F5FFF8] focus:outline-none focus:border-[#00D084]"
                />
              </label>
            )}

            <div className="space-y-3 pt-2 border-t border-white/10">
              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <div className="text-sm font-medium">Enable Waiting Room</div>
                  <div className="text-xs text-[#A7B5AC]">Participants wait for your admission before entering the room.</div>
                </div>
                <input
                  type="checkbox"
                  checked={waitingRoomEnabled}
                  onChange={(e) => setWaitingRoomEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#00D084]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <div className="text-sm font-medium">Allow Guest Joining via Invite Link</div>
                  <div className="text-xs text-[#A7B5AC]">Guests with a valid invite link can join without creating an account.</div>
                </div>
                <input
                  type="checkbox"
                  checked={guestAccessEnabled}
                  onChange={(e) => setGuestAccessEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#00D084]"
                />
              </label>
            </div>

            {error && <p className="text-sm text-red-400">{error}</p>}

            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-lg bg-[#00D084] text-[#050807] font-semibold text-sm hover:bg-[#00A86B] disabled:opacity-60 min-h-[44px]"
            >
              {busy ? 'Creating Room...' : 'Create Meeting & Generate Invite'}
            </button>
          </form>
        )}
      </div>
    </DashboardLayout>
  );
}

export function JoinMeetingPage() {
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [error, setError] = useState('');

  function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    const raw = input.trim();
    if (!raw) {
      setError('Enter a meeting ID or paste an invite link.');
      return;
    }
    try {
      if (raw.startsWith('http://') || raw.startsWith('https://')) {
        const u = new URL(raw);
        if (u.pathname.startsWith('/meet/')) {
          navigate(u.pathname + u.search);
          return;
        }
      }
    } catch {
      // treat as meeting ID
    }
    const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '');
    if (clean.length < 4) {
      setError('Invalid meeting ID.');
      return;
    }
    navigate(`/meet/${clean}`);
  }

  return (
    <DashboardLayout title="Join Meeting">
      <div className="max-w-lg bg-[#101B15] border border-white/10 rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold">Enter a Meeting ID or Invite URL</h2>
          <p className="text-sm text-[#A7B5AC]">
            You will inspect your camera and microphone in the pre-join lobby before connecting.
          </p>
        </div>

        <form onSubmit={handleJoin} className="space-y-4">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="nxr-4a9b-c12d or https://..."
            className="w-full bg-[#050807] border border-white/15 rounded-lg px-4 py-2.5 text-sm text-[#F5FFF8] focus:outline-none focus:border-[#00D084]"
          />
          {error && <p className="text-xs text-red-400">{error}</p>}
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-[#00D084] text-[#050807] font-semibold text-sm hover:bg-[#00A86B] min-h-[44px]"
          >
            Continue to Lobby
          </button>
        </form>
      </div>
    </DashboardLayout>
  );
}

export function UpcomingMeetingsPage() {
  const { user } = useAuth();
  const [meetings, setMeetings] = useState<FirestoreMeetingDoc[]>([]);

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'meetings'),
      where('hostUid', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    return onSnapshot(
      q,
      (snap) => {
        setMeetings(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FirestoreMeetingDoc, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'meetings')
    );
  }, [user]);

  return (
    <DashboardLayout title="Upcoming & Hosted Meetings">
      <div className="bg-[#101B15] border border-white/10 rounded-2xl overflow-hidden">
        {meetings.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-[#A7B5AC]">No hosted meetings found yet.</p>
            <Link
              to="/dashboard/new"
              className="inline-flex px-4 py-2 rounded-lg bg-[#00D084] text-[#050807] text-sm font-semibold"
            >
              Create First Meeting
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 text-xs text-[#A7B5AC] bg-[#0B1510]">
                <tr>
                  <th className="py-3 px-5 font-medium">Meeting Title</th>
                  <th className="py-3 px-5 font-medium">Meeting ID</th>
                  <th className="py-3 px-5 font-medium">Status</th>
                  <th className="py-3 px-5 font-medium text-right">Capacity</th>
                  <th className="py-3 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {meetings.map((m) => (
                  <tr key={m.id} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 px-5 font-medium">{m.title}</td>
                    <td className="py-3.5 px-5 font-mono text-xs text-[#A7B5AC]">{m.meetingId}</td>
                    <td className="py-3.5 px-5 capitalize text-xs text-[#00D084]">{m.status}</td>
                    <td className="py-3.5 px-5 text-right font-mono tabular-nums text-xs">{m.maxParticipants}</td>
                    <td className="py-3.5 px-5 text-right">
                      <Link
                        to={`/meet/${m.meetingId}`}
                        className="text-xs font-medium text-[#00D084] hover:underline"
                      >
                        {m.status === 'ended' ? 'View' : 'Enter Room'}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export function MeetingHistoryPage() {
  const { user } = useAuth();
  const [entries, setEntries] = useState<FirestoreHistoryDoc[]>([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'meetingHistory'),
      where('userUid', '==', user.uid),
      orderBy('joinedAt', 'desc'),
      limit(100)
    );
    return onSnapshot(
      q,
      (snap) => {
        setEntries(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FirestoreHistoryDoc, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'meetingHistory')
    );
  }, [user]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.meetingTitle.toLowerCase().includes(q) ||
        e.hostName.toLowerCase().includes(q) ||
        e.meetingId.toLowerCase().includes(q)
    );
  }, [entries, search]);

  async function handleDelete(id: string) {
    try {
      await deleteDoc(doc(db, 'meetingHistory', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `meetingHistory/${id}`);
    }
  }

  return (
    <DashboardLayout title="Meeting History">
      <div className="space-y-5">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#A7B5AC] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by meeting title, host, or ID..."
            className="w-full bg-[#101B15] border border-white/15 rounded-lg pl-10 pr-4 py-2.5 text-sm text-[#F5FFF8] focus:outline-none focus:border-[#00D084]"
          />
        </div>

        <div className="bg-[#101B15] border border-white/10 rounded-2xl overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#A7B5AC]">
              {entries.length === 0
                ? 'No meeting history recorded yet.'
                : 'No meetings match your search.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 text-xs text-[#A7B5AC] bg-[#0B1510]">
                  <tr>
                    <th className="py-3 px-5 font-medium">Title</th>
                    <th className="py-3 px-5 font-medium">Host</th>
                    <th className="py-3 px-5 font-medium">Start Time</th>
                    <th className="py-3 px-5 font-medium text-right">Duration</th>
                    <th className="py-3 px-5 font-medium text-right">Participants</th>
                    <th className="py-3 px-5 font-medium text-right">Delete</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-white/[0.02]">
                      <td className="py-3.5 px-5 font-medium">{item.meetingTitle}</td>
                      <td className="py-3.5 px-5 text-[#A7B5AC]">{item.hostName}</td>
                      <td className="py-3.5 px-5 text-xs tabular-nums text-[#A7B5AC]">
                        {formatDate(item.joinedAt?.toDate?.())}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono tabular-nums text-xs">
                        {formatDuration(item.durationSeconds)}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono tabular-nums text-xs">
                        {item.participantCount}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          aria-label={`Delete history entry ${item.meetingTitle}`}
                          className="p-1.5 rounded-md text-[#A7B5AC] hover:text-red-400 hover:bg-red-500/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

export function ContactsPage() {
  const { user } = useAuth();
  const [contacts, setContacts] = useState<FirestoreContactDoc[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'contacts'),
      where('ownerUid', '==', user.uid),
      orderBy('name', 'asc')
    );
    return onSnapshot(
      q,
      (snap) => {
        setContacts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FirestoreContactDoc, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'contacts')
    );
  }, [user]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    try {
      await addDoc(collection(db, 'contacts'), {
        ownerUid: user.uid,
        name: name.trim().slice(0, 80),
        email: email.trim().slice(0, 160),
        ...(company.trim() ? { company: company.trim().slice(0, 80) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setName('');
      setEmail('');
      setCompany('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'contacts');
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(id: string) {
    try {
      await deleteDoc(doc(db, 'contacts', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `contacts/${id}`);
    }
  }

  return (
    <DashboardLayout title="Contacts">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleAdd} className="bg-[#101B15] border border-white/10 rounded-2xl p-6 space-y-4 h-fit">
          <div className="flex items-center gap-2 font-display font-semibold">
            <UserPlus className="w-4 h-4 text-[#00D084]" />
            Add Contact
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-[#A7B5AC]">Name</span>
            <input
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-[#050807] border border-white/15 rounded-lg px-3 py-2 text-sm"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-[#A7B5AC]">Email</span>
            <input
              type="email"
              required
              maxLength={160}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-[#050807] border border-white/15 rounded-lg px-3 py-2 text-sm"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-[#A7B5AC]">Company (Optional)</span>
            <input
              type="text"
              maxLength={80}
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              className="w-full bg-[#050807] border border-white/15 rounded-lg px-3 py-2 text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#00D084] text-[#050807] text-sm font-semibold hover:bg-[#00A86B]"
          >
            <Plus className="w-4 h-4" />
            Save Contact
          </button>
        </form>

        <div className="lg:col-span-2 bg-[#101B15] border border-white/10 rounded-2xl overflow-hidden">
          {contacts.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#A7B5AC]">
              No contacts saved yet. Add colleagues or clients on the left.
            </div>
          ) : (
            <div className="divide-y divide-white/10">
              {contacts.map((c) => (
                <div key={c.id} className="p-4 sm:px-6 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#F5FFF8] truncate">{c.name}</div>
                    <div className="text-xs text-[#A7B5AC] truncate">
                      {c.email}
                      {c.company ? ` · ${c.company}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemove(c.id)}
                    aria-label={`Remove ${c.name}`}
                    className="p-2 rounded-lg text-[#A7B5AC] hover:text-red-400 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

export function SettingsPage() {
  const { profile, updateUserProfileSettings } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [defaultWaitingRoom, setDefaultWaitingRoom] = useState(profile?.defaultWaitingRoom ?? true);
  const [defaultGuestAccess, setDefaultGuestAccess] = useState(profile?.defaultGuestAccess ?? true);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [integration, setIntegration] = useState<IntegrationStatusResponse | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setDefaultWaitingRoom(profile.defaultWaitingRoom);
      setDefaultGuestAccess(profile.defaultGuestAccess);
    }
  }, [profile]);

  useEffect(() => {
    fetchIntegrationStatus().then(setIntegration).catch(() => null);
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setSaved(false);
    try {
      await updateUserProfileSettings({
        displayName,
        defaultWaitingRoom,
        defaultGuestAccess,
      });
      setSaved(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <DashboardLayout title="Account & Infrastructure Settings">
      <div className="max-w-2xl space-y-6">
        <form onSubmit={handleSave} className="bg-[#101B15] border border-white/10 rounded-2xl p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold">Profile &amp; Default Room Policy</h2>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Display Name</span>
            <input
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full bg-[#050807] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm"
            />
          </label>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium">Default Waiting Room</div>
              <div className="text-xs text-[#A7B5AC]">Require host admission for new meetings by default.</div>
            </div>
            <input
              type="checkbox"
              checked={defaultWaitingRoom}
              onChange={(e) => setDefaultWaitingRoom(e.target.checked)}
              className="w-4 h-4 accent-[#00D084]"
            />
          </label>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium">Default Guest Access</div>
              <div className="text-xs text-[#A7B5AC]">Allow invite link holders to join without signing in.</div>
            </div>
            <input
              type="checkbox"
              checked={defaultGuestAccess}
              onChange={(e) => setDefaultGuestAccess(e.target.checked)}
              className="w-4 h-4 accent-[#00D084]"
            />
          </label>

          <div className="flex items-center gap-4">
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-lg bg-[#00D084] text-[#050807] text-sm font-semibold hover:bg-[#00A86B]"
            >
              {busy ? 'Saving...' : 'Save Settings'}
            </button>
            {saved && <span className="text-xs text-[#00D084]">Settings saved</span>}
          </div>
        </form>

        <div className="bg-[#101B15] border border-white/10 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold">Live Integration Status</h2>
          {integration ? (
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between py-2 border-b border-white/10">
                <span className="text-[#A7B5AC]">Firebase Auth &amp; Firestore</span>
                <span className={integration.integrations.firebase.configured ? 'text-[#00D084]' : 'text-amber-400'}>
                  {integration.integrations.firebase.configured ? 'Configured' : 'Missing config'}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-white/10">
                <span className="text-[#A7B5AC]">LiveKit Cloud SFU</span>
                <span className={integration.integrations.livekit.configured ? 'text-[#00D084]' : 'text-amber-400'}>
                  {integration.integrations.livekit.configured
                    ? 'Configured (Ready)'
                    : `Missing: ${integration.integrations.livekit.missingVars.join(', ')}`}
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-[#A7B5AC]">Managed TURN / TLS</span>
                <span className="text-[#A7B5AC] text-xs font-mono">
                  {integration.integrations.livekit.turnManagedByLiveKit ? 'Enabled via LiveKit Cloud' : 'Pending LiveKit config'}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#A7B5AC]">Loading integration status...</p>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
