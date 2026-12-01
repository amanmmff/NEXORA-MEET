import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { AlertTriangle, Lock, ShieldAlert, Wrench } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiRequest, type IntegrationStatusResponse } from '../lib/api';
import { db } from '../lib/firebase';
import { PreJoinLobby, type LobbyJoinSelection } from '../components/meeting/PreJoinLobby';
import { WaitingRoomView } from '../components/meeting/WaitingRoomView';
import { LiveKitMeetingRoom } from '../components/meeting/LiveKitMeetingRoom';

interface MeetingDetailsResponse {
  meeting: {
    meetingId: string;
    title: string;
    hostName: string;
    status: string;
    maxParticipants: number;
    guestAccessEnabled: boolean;
    waitingRoomEnabled: boolean;
    locked: boolean;
    expiresAt: string;
    activeParticipantsCount: number;
  };
  isHost: boolean;
  inviteStatus: {
    provided: boolean;
    valid: boolean;
    reason: string | null;
  };
  integrationStatus: IntegrationStatusResponse['integrations'] | IntegrationStatusResponse;
}

type Stage =
  | { name: 'loading' }
  | { name: 'error'; title: string; message: string }
  | { name: 'lobby' }
  | { name: 'waiting'; ticket: string; selection: LobbyJoinSelection }
  | { name: 'missingLiveKit'; missingVars: string[] }
  | {
      name: 'room';
      url: string;
      token: string;
      ticket: string;
      selection: LobbyJoinSelection;
      joinedAtMs: number;
    };

export default function MeetingRoomPage() {
  const { meetingId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const inviteSecret = searchParams.get('invite') || undefined;
  const { user, profile, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [details, setDetails] = useState<MeetingDetailsResponse | null>(null);
  const [stage, setStage] = useState<Stage>({ name: 'loading' });
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;

    async function loadMeeting() {
      setStage({ name: 'loading' });
      try {
        const qs = inviteSecret ? `?invite=${encodeURIComponent(inviteSecret)}` : '';
        const res = await apiRequest<MeetingDetailsResponse>(`/api/meetings/${meetingId}${qs}`, {
          method: 'GET',
        });
        if (cancelled) return;
        setDetails(res);

        if (res.meeting.status === 'ended') {
          setStage({
            name: 'error',
            title: 'Meeting Ended',
            message: 'This meeting has already been ended by the host.',
          });
          return;
        }
        if (res.meeting.status === 'expired') {
          setStage({
            name: 'error',
            title: 'Meeting Expired',
            message: 'This meeting room and its invitation link have expired.',
          });
          return;
        }
        if (res.meeting.locked && !res.isHost) {
          setStage({
            name: 'error',
            title: 'Meeting Locked',
            message: 'The host has locked this meeting room to new entrants.',
          });
          return;
        }
        if (!user) {
          if (!res.meeting.guestAccessEnabled) {
            setStage({
              name: 'error',
              title: 'Sign In Required',
              message: 'Guest access is disabled for this meeting. Please sign in with your account to join.',
            });
            return;
          }
          if (!res.inviteStatus.valid) {
            const reasonMap: Record<string, string> = {
              missing: 'A valid invitation link is required to join as a guest.',
              invalid: 'This invitation link is invalid.',
              revoked: 'This invitation link has been revoked by the host.',
              expired: 'This invitation link has expired.',
            };
            setStage({
              name: 'error',
              title: 'Invalid Invitation',
              message: reasonMap[res.inviteStatus.reason || 'invalid'] || 'Invitation rejected.',
            });
            return;
          }
        }
        setStage({ name: 'lobby' });
      } catch (err) {
        if (cancelled) return;
        setStage({
          name: 'error',
          title: 'Unable to Load Meeting',
          message: err instanceof Error ? err.message : 'Meeting could not be found.',
        });
      }
    }

    void loadMeeting();
    return () => {
      cancelled = true;
    };
  }, [meetingId, inviteSecret, user, authLoading]);

  const requestLiveKitToken = useCallback(
    async (ticket: string, selection: LobbyJoinSelection) => {
      try {
        const res = await apiRequest<{
          token: string;
          url: string;
        }>(`/api/meetings/${meetingId}/token`, {
          method: 'POST',
          participantTicket: ticket,
          inviteSecret,
          body: JSON.stringify({ inviteSecret }),
        });
        setStage({
          name: 'room',
          url: res.url,
          token: res.token,
          ticket,
          selection,
          joinedAtMs: Date.now(),
        });
      } catch (err) {
        if (err instanceof ApiError && err.code === 'LIVEKIT_NOT_CONFIGURED') {
          setStage({
            name: 'missingLiveKit',
            missingVars: err.missingVars || ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET'],
          });
          return;
        }
        setJoinError(err instanceof Error ? err.message : 'Unable to obtain LiveKit access token.');
        setStage({ name: 'lobby' });
      }
    },
    [meetingId, inviteSecret]
  );

  async function handleLobbySubmit(selection: LobbyJoinSelection) {
    setJoinError('');
    setJoining(true);
    try {
      const res = await apiRequest<{
        participantTicket: string;
        waitingRoom: boolean;
      }>(`/api/meetings/${meetingId}/join`, {
        method: 'POST',
        body: JSON.stringify({
          displayName: selection.displayName,
          inviteSecret,
        }),
      });

      if (res.waitingRoom) {
        setStage({ name: 'waiting', ticket: res.participantTicket, selection });
      } else {
        await requestLiveKitToken(res.participantTicket, selection);
      }
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Failed to join meeting.');
    } finally {
      setJoining(false);
    }
  }

  async function handleLeaveRoom() {
    if (user && details && stage.name === 'room') {
      const durationSeconds = Math.max(1, Math.round((Date.now() - stage.joinedAtMs) / 1000));
      try {
        await addDoc(collection(db, 'meetingHistory'), {
          meetingId: details.meeting.meetingId,
          meetingTitle: details.meeting.title,
          hostName: details.meeting.hostName,
          userUid: user.uid,
          participantCount: Math.max(1, details.meeting.activeParticipantsCount),
          durationSeconds,
          joinedAt: new Date(stage.joinedAtMs),
          leftAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking history log
      }
    }
    navigate(user ? '/dashboard' : '/');
  }

  if (stage.name === 'loading') {
    return (
      <div className="min-h-screen bg-[#050807] text-[#F5FFF8] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-sm text-[#A7B5AC]">
          <div className="w-8 h-8 rounded-full border-2 border-[#00D084]/30 border-t-[#00D084] animate-spin" />
          <span>Validating meeting &amp; invitation security...</span>
        </div>
      </div>
    );
  }

  if (stage.name === 'error') {
    return (
      <div className="min-h-screen bg-[#050807] text-[#F5FFF8] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#101B15] border border-white/10 rounded-2xl p-8 space-y-5">
          <div className="w-11 h-11 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400 flex items-center justify-center">
            {stage.title.includes('Locked') ? <Lock className="w-5 h-5" /> : <ShieldAlert className="w-5 h-5" />}
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold">{stage.title}</h1>
            <p className="text-sm text-[#A7B5AC] leading-relaxed">{stage.message}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            {!user && (
              <Link
                to={`/auth?redirect=${encodeURIComponent(`/meet/${meetingId}`)}`}
                className="px-4 py-2.5 rounded-lg bg-[#00D084] text-[#050807] text-sm font-semibold"
              >
                Sign In
              </Link>
            )}
            <Link
              to="/"
              className="px-4 py-2.5 rounded-lg border border-white/15 text-sm text-[#F5FFF8]"
            >
              Return Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (stage.name === 'missingLiveKit') {
    return (
      <div className="min-h-screen bg-[#050807] text-[#F5FFF8] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-[#101B15] border border-amber-500/40 rounded-2xl p-8 space-y-5">
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 flex items-center justify-center">
            <Wrench className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold">LiveKit SFU Credentials Required</h1>
            <p className="text-sm text-[#A7B5AC] leading-relaxed">
              Your meeting admission was verified, but the backend cannot mint a LiveKit media token because the following server environment variables are missing:
            </p>
            <div className="bg-[#050807] border border-white/10 rounded-xl p-4 font-mono text-xs text-amber-200 space-y-1">
              {stage.missingVars.map((v) => (
                <div key={v}>{v}</div>
              ))}
            </div>
            <p className="text-xs text-[#A7B5AC]">
              Configure these secrets in AI Studio Settings → Secrets (never in frontend <code className="text-[#F5FFF8]">VITE_</code> variables) and reload to connect real audio/video.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setStage({ name: 'lobby' })}
              className="px-4 py-2.5 rounded-lg bg-[#00D084] text-[#050807] text-sm font-semibold"
            >
              Retry Connection
            </button>
            <Link
              to={user ? '/dashboard' : '/'}
              className="px-4 py-2.5 rounded-lg border border-white/15 text-sm"
            >
              Exit Lobby
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!details) return null;

  const normalizedIntegration: IntegrationStatusResponse | null =
    'integrations' in details.integrationStatus
      ? (details.integrationStatus as IntegrationStatusResponse)
      : {
          ok: true,
          service: 'NEXORA MEET',
          integrations: details.integrationStatus as IntegrationStatusResponse['integrations'],
        };

  if (stage.name === 'lobby') {
    return (
      <PreJoinLobby
        meetingTitle={details.meeting.title}
        hostName={details.meeting.hostName}
        meetingId={details.meeting.meetingId}
        initialDisplayName={profile?.displayName || user?.displayName || ''}
        isAuthenticated={Boolean(user)}
        waitingRoomEnabled={details.meeting.waitingRoomEnabled && !details.isHost}
        activeCount={details.meeting.activeParticipantsCount}
        maxParticipants={details.meeting.maxParticipants}
        integrationStatus={normalizedIntegration}
        joining={joining}
        joinError={joinError}
        onSubmitJoin={handleLobbySubmit}
      />
    );
  }

  if (stage.name === 'waiting') {
    return (
      <WaitingRoomView
        meetingId={details.meeting.meetingId}
        meetingTitle={details.meeting.title}
        participantTicket={stage.ticket}
        onAdmitted={() => void requestLiveKitToken(stage.ticket, stage.selection)}
        onCancel={() => navigate(user ? '/dashboard' : '/')}
      />
    );
  }

  if (stage.name === 'room') {
    return (
      <LiveKitMeetingRoom
        meetingId={details.meeting.meetingId}
        meetingTitle={details.meeting.title}
        maxParticipants={details.meeting.maxParticipants}
        isHost={details.isHost}
        initialLocked={details.meeting.locked}
        livekitUrl={stage.url}
        livekitToken={stage.token}
        participantTicket={stage.ticket}
        inviteSecret={inviteSecret}
        selection={stage.selection}
        onLeave={() => void handleLeaveRoom()}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#050807] text-[#F5FFF8] flex items-center justify-center">
      <AlertTriangle className="w-6 h-6 text-amber-400" />
    </div>
  );
}
