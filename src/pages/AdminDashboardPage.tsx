import React, { useEffect, useState } from 'react';
import { ShieldAlert, Square } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { apiRequest } from '../lib/api';

interface AdminStats {
  registeredUsersCount: number;
  totalMeetingsCount: number;
  activeMeetingsCount: number;
  activeParticipantsCount: number;
  openReportsCount: number;
  auditLogsCount: number;
}

interface AdminMeeting {
  meetingId: string;
  title: string;
  hostName: string;
  status: string;
  maxParticipants: number;
  activeParticipantsCount: number;
  createdAt: string;
}

interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  lastSeenAt: string;
}

interface AbuseReport {
  reportId: string;
  meetingId: string;
  reporterUid: string;
  reason: string;
  details?: string;
  status: 'open' | 'reviewed' | 'dismissed';
  createdAt: string;
}

interface AdminLog {
  logId: string;
  adminUid: string;
  action: string;
  targetId?: string;
  details?: string;
  createdAt: string;
}

interface PlatformSettings {
  maxParticipantsCap: number;
  defaultWaitingRoom: boolean;
  defaultGuestAccess: boolean;
  maintenanceNotice: string;
}

export default function AdminDashboardPage() {
  const [tab, setTab] = useState<'meetings' | 'users' | 'reports' | 'settings' | 'logs'>('meetings');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [meetings, setMeetings] = useState<AdminMeeting[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [reports, setReports] = useState<AbuseReport[]>([]);
  const [logs, setLogs] = useState<AdminLog[]>([]);
  const [settings, setSettings] = useState<PlatformSettings>({
    maxParticipantsCap: 100,
    defaultWaitingRoom: true,
    defaultGuestAccess: true,
    maintenanceNotice: '',
  });
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  async function loadAll() {
    setError('');
    try {
      const [ov, mt, us, rp, lg] = await Promise.all([
        apiRequest<{ stats: AdminStats; platformSettings: PlatformSettings }>('/api/admin/overview'),
        apiRequest<{ meetings: AdminMeeting[] }>('/api/admin/meetings'),
        apiRequest<{ users: AdminUser[] }>('/api/admin/users'),
        apiRequest<{ reports: AbuseReport[] }>('/api/admin/reports'),
        apiRequest<{ logs: AdminLog[] }>('/api/admin/logs'),
      ]);
      setStats(ov.stats);
      setSettings(ov.platformSettings);
      setMeetings(mt.meetings);
      setUsers(us.users);
      setReports(rp.reports);
      setLogs(lg.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin console.');
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function handleEndMeeting(meetingId: string) {
    await apiRequest(`/api/admin/meetings/${meetingId}/end`, { method: 'POST' });
    await loadAll();
  }

  async function handleUpdateReport(reportId: string, status: 'reviewed' | 'dismissed') {
    await apiRequest(`/api/admin/reports/${reportId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadAll();
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavedNotice('');
    await apiRequest('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(settings),
    });
    setSavedNotice('Platform settings saved and logged.');
    await loadAll();
  }

  return (
    <DashboardLayout title="Admin Security Console">
      <div className="space-y-6">
        {error && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-300 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Stats Strip */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: 'Users', value: stats.registeredUsersCount },
              { label: 'Total Rooms', value: stats.totalMeetingsCount },
              { label: 'Active Rooms', value: stats.activeMeetingsCount },
              { label: 'Active Callers', value: stats.activeParticipantsCount },
              { label: 'Open Reports', value: stats.openReportsCount },
              { label: 'Audit Events', value: stats.auditLogsCount },
            ].map((item) => (
              <div key={item.label} className="bg-[#101B15] border border-white/10 rounded-xl p-4">
                <div className="text-xs text-[#A7B5AC]">{item.label}</div>
                <div className="font-display text-2xl font-bold font-mono tabular-nums mt-1">{item.value}</div>
              </div>
            ))}
          </div>
        )}

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-1.5 p-1 bg-[#0B1510] border border-white/10 rounded-xl w-fit">
          {(['meetings', 'users', 'reports', 'settings', 'logs'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium capitalize transition-colors ${
                tab === t
                  ? 'bg-[#101B15] text-[#00D084] border border-[#00D084]/30'
                  : 'text-[#A7B5AC] hover:text-[#F5FFF8]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Meetings Management */}
        {tab === 'meetings' && (
          <div className="bg-[#101B15] border border-white/10 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 text-xs text-[#A7B5AC] bg-[#0B1510]">
                  <tr>
                    <th className="py-3 px-5 font-medium">Title</th>
                    <th className="py-3 px-5 font-medium">ID</th>
                    <th className="py-3 px-5 font-medium">Host</th>
                    <th className="py-3 px-5 font-medium">Status</th>
                    <th className="py-3 px-5 font-medium text-right">Active / Cap</th>
                    <th className="py-3 px-5 font-medium text-right">Moderation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {meetings.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[#A7B5AC]">
                        No meetings recorded on the server yet.
                      </td>
                    </tr>
                  ) : (
                    meetings.map((m) => (
                      <tr key={m.meetingId}>
                        <td className="py-3.5 px-5 font-medium">{m.title}</td>
                        <td className="py-3.5 px-5 font-mono text-xs text-[#A7B5AC]">{m.meetingId}</td>
                        <td className="py-3.5 px-5 text-xs text-[#A7B5AC]">{m.hostName}</td>
                        <td className="py-3.5 px-5 text-xs capitalize text-[#00D084]">{m.status}</td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums text-xs">
                          {m.activeParticipantsCount} / {m.maxParticipants}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          {m.status !== 'ended' && (
                            <button
                              type="button"
                              onClick={() => handleEndMeeting(m.meetingId)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-500/15 text-red-300 text-xs hover:bg-red-500/25"
                            >
                              <Square className="w-3 h-3" /> End Room
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* User Management */}
        {tab === 'users' && (
          <div className="bg-[#101B15] border border-white/10 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 text-xs text-[#A7B5AC] bg-[#0B1510]">
                  <tr>
                    <th className="py-3 px-5 font-medium">Name</th>
                    <th className="py-3 px-5 font-medium">Email</th>
                    <th className="py-3 px-5 font-medium">UID</th>
                    <th className="py-3 px-5 font-medium text-right">Last Active</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {users.map((u) => (
                    <tr key={u.uid}>
                      <td className="py-3.5 px-5 font-medium">{u.displayName}</td>
                      <td className="py-3.5 px-5 text-xs text-[#A7B5AC]">{u.email}</td>
                      <td className="py-3.5 px-5 font-mono text-xs text-[#A7B5AC]">{u.uid}</td>
                      <td className="py-3.5 px-5 text-right text-xs tabular-nums text-[#A7B5AC]">
                        {new Date(u.lastSeenAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Abuse Reports */}
        {tab === 'reports' && (
          <div className="bg-[#101B15] border border-white/10 rounded-2xl divide-y divide-white/10">
            {reports.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#A7B5AC]">No abuse reports submitted.</div>
            ) : (
              reports.map((r) => (
                <div key={r.reportId} className="p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-sm font-semibold">
                      {r.reason} · <span className="font-mono text-xs text-[#A7B5AC]">{r.meetingId}</span>
                    </div>
                    {r.details && <p className="text-xs text-[#A7B5AC]">{r.details}</p>}
                    <div className="text-xs text-[#A7B5AC]">Status: {r.status}</div>
                  </div>
                  {r.status === 'open' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleUpdateReport(r.reportId, 'reviewed')}
                        className="px-3 py-1.5 rounded-lg bg-[#00D084]/15 text-[#00D084] text-xs font-medium"
                      >
                        Mark Reviewed
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateReport(r.reportId, 'dismissed')}
                        className="px-3 py-1.5 rounded-lg border border-white/15 text-xs text-[#A7B5AC]"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* Platform Settings */}
        {tab === 'settings' && (
          <form onSubmit={handleSaveSettings} className="max-w-xl bg-[#101B15] border border-white/10 rounded-2xl p-6 space-y-5">
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Global Participant Cap (2–100)</span>
              <input
                type="number"
                min={2}
                max={100}
                value={settings.maxParticipantsCap}
                onChange={(e) => setSettings((s) => ({ ...s, maxParticipantsCap: Number(e.target.value) }))}
                className="w-full bg-[#050807] border border-white/15 rounded-lg px-3.5 py-2 text-sm font-mono tabular-nums"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer text-sm">
              <span>Default Waiting Room</span>
              <input
                type="checkbox"
                checked={settings.defaultWaitingRoom}
                onChange={(e) => setSettings((s) => ({ ...s, defaultWaitingRoom: e.target.checked }))}
                className="w-4 h-4 accent-[#00D084]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer text-sm">
              <span>Default Guest Access</span>
              <input
                type="checkbox"
                checked={settings.defaultGuestAccess}
                onChange={(e) => setSettings((s) => ({ ...s, defaultGuestAccess: e.target.checked }))}
                className="w-4 h-4 accent-[#00D084]"
              />
            </label>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Maintenance Notice</span>
              <input
                type="text"
                maxLength={300}
                value={settings.maintenanceNotice}
                onChange={(e) => setSettings((s) => ({ ...s, maintenanceNotice: e.target.value }))}
                className="w-full bg-[#050807] border border-white/15 rounded-lg px-3.5 py-2 text-sm"
              />
            </label>

            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#00D084] text-[#050807] text-sm font-semibold hover:bg-[#00A86B]"
            >
              Save Platform Settings
            </button>
            {savedNotice && <p className="text-xs text-[#00D084]">{savedNotice}</p>}
          </form>
        )}

        {/* Security Audit Logs */}
        {tab === 'logs' && (
          <div className="bg-[#101B15] border border-white/10 rounded-2xl divide-y divide-white/10">
            {logs.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#A7B5AC]">No audit log entries yet.</div>
            ) : (
              logs.map((l) => (
                <div key={l.logId} className="p-4 px-5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-mono text-[#00D084]">{l.action}</span>
                    {l.targetId && <span className="text-[#A7B5AC]"> · Target: {l.targetId}</span>}
                    {l.details && <div className="text-[#A7B5AC] mt-0.5">{l.details}</div>}
                  </div>
                  <span className="font-mono tabular-nums text-[#A7B5AC]">
                    {new Date(l.createdAt).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
