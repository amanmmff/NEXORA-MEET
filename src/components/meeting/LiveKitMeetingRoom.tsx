import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Room,
  RoomEvent,
  ConnectionState,
  Track,
  VideoPresets,
  VideoQuality,
  RemoteTrackPublication,
  type Participant,
  type RemoteParticipant,
} from 'livekit-client';
import {
  RoomAudioRenderer,
  RoomContext,
  VideoTrack,
  isTrackReference,
  useConnectionQualityIndicator,
  useParticipants,
  useTracks,
  type TrackReferenceOrPlaceholder,
} from '@livekit/components-react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flag,
  LayoutGrid,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  MoreVertical,
  PhoneOff,
  RefreshCw,
  Search,
  Send,
  Shield,
  Unlock,
  UserMinus,
  Users,
  Video,
  VideoOff,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { BrandMark } from '../BrandMark';
import type { LobbyJoinSelection } from './PreJoinLobby';

interface ServerParticipant {
  participantId: string;
  identity: string;
  displayName: string;
  role: 'host' | 'participant' | 'guest';
  joinedAt?: string;
  requestedAt?: string;
}

interface ChatMsg {
  messageId: string;
  senderId: string;
  senderName: string;
  message: string;
  createdAt: string;
}

interface LiveKitMeetingRoomProps {
  meetingId: string;
  meetingTitle: string;
  maxParticipants: number;
  isHost: boolean;
  initialLocked: boolean;
  livekitUrl: string;
  livekitToken: string;
  participantTicket: string;
  inviteSecret?: string;
  selection: LobbyJoinSelection;
  onLeave: () => void;
}

type LayoutMode = 'gallery3' | 'gallery4' | 'speaker' | 'audioOnly';

function formatElapsed(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function ParticipantTile({
  participant,
  videoTrackRef,
  isSpeaking,
}: {
  participant: Participant;
  videoTrackRef?: TrackReferenceOrPlaceholder;
  isSpeaking: boolean;
}) {
  const { quality } = useConnectionQualityIndicator({ participant });
  const isMicMuted = !participant.isMicrophoneEnabled;
  const hasVideo = Boolean(
    videoTrackRef && isTrackReference(videoTrackRef) && !videoTrackRef.publication.isMuted
  );

  return (
    <div
      className={`relative rounded-xl overflow-hidden bg-[#101B15] border transition-colors aspect-video flex items-center justify-center ${
        isSpeaking ? 'border-[#00D084] ring-1 ring-[#00D084]/40' : 'border-white/10'
      }`}
    >
      {hasVideo && videoTrackRef && isTrackReference(videoTrackRef) ? (
        <VideoTrack
          trackRef={videoTrackRef}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="flex flex-col items-center gap-2 text-[#A7B5AC]">
          <div className="w-14 h-14 rounded-full bg-[#0B1510] border border-white/10 flex items-center justify-center font-display text-lg font-semibold text-[#00D084]">
            {(participant.name || participant.identity || 'U').slice(0, 2).toUpperCase()}
          </div>
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/80 via-black/40 to-transparent pointer-events-none" />

      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-medium text-[#F5FFF8] truncate">
            {participant.name || participant.identity}
            {participant.isLocal ? ' (You)' : ''}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10px] font-mono text-[#A7B5AC] uppercase">
            {quality}
          </span>
          {isMicMuted ? (
            <MicOff className="w-3.5 h-3.5 text-red-400" />
          ) : (
            <Mic className="w-3.5 h-3.5 text-[#00D084]" />
          )}
        </div>
      </div>
    </div>
  );
}

function RoomStage({
  meetingId,
  meetingTitle,
  maxParticipants,
  isHost,
  initialLocked,
  participantTicket,
  inviteSecret,
  room,
  selection,
  onLeave,
}: {
  meetingId: string;
  meetingTitle: string;
  maxParticipants: number;
  isHost: boolean;
  initialLocked: boolean;
  participantTicket: string;
  inviteSecret?: string;
  room: Room;
  selection: LobbyJoinSelection;
  onLeave: () => void;
}) {
  const participants = useParticipants();
  const cameraTracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }], {
    onlySubscribed: false,
  });
  const screenTracks = useTracks([{ source: Track.Source.ScreenShare, withPlaceholder: false }], {
    onlySubscribed: true,
  });

  const [connState, setConnState] = useState<ConnectionState>(room.state);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('gallery3');
  const [page, setPage] = useState(0);
  const [activeSpeakerIds, setActiveSpeakerIds] = useState<string[]>([]);

  const [micOn, setMicOn] = useState(selection.micEnabled);
  const [camOn, setCamOn] = useState(selection.camEnabled);
  const [screenOn, setScreenOn] = useState(false);
  const [screenError, setScreenError] = useState('');

  const [drawer, setDrawer] = useState<'none' | 'participants' | 'chat'>('none');
  const [moreOpen, setMoreOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Disruptive participant');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitted, setReportSubmitted] = useState(false);

  const [locked, setLocked] = useState(initialLocked);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [currentInviteUrl, setCurrentInviteUrl] = useState(() => {
    const base = `${window.location.origin}/meet/${meetingId}`;
    return inviteSecret ? `${base}?invite=${encodeURIComponent(inviteSecret)}` : base;
  });

  const [rosterSearch, setRosterSearch] = useState('');
  const [serverRoster, setServerRoster] = useState<{
    admitted: ServerParticipant[];
    waiting: ServerParticipant[];
  }>({ admitted: [], waiting: [] });

  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatError, setChatError] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Elapsed timer
  useEffect(() => {
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  // LiveKit Room listeners: connection state, active speakers, screen share browser stop, data chat
  useEffect(() => {
    const onConn = (state: ConnectionState) => setConnState(state);
    const onSpeakers = (speakers: Participant[]) => {
      setActiveSpeakerIds(speakers.map((s) => s.identity));
    };
    const onTrackUnpub = (pub: { source: Track.Source }) => {
      if (pub.source === Track.Source.ScreenShare) {
        setScreenOn(room.localParticipant.isScreenShareEnabled);
      }
    };
    const onData = (payload: Uint8Array) => {
      try {
        const decoded = JSON.parse(new TextDecoder().decode(payload)) as {
          type?: string;
          msg?: ChatMsg;
        };
        if (decoded.type === 'chat' && decoded.msg) {
          setMessages((prev) =>
            prev.some((m) => m.messageId === decoded.msg!.messageId)
              ? prev
              : [...prev, decoded.msg!]
          );
        }
      } catch {
        // Ignore malformed data packets
      }
    };
    const onDisconnected = () => {
      setConnState(ConnectionState.Disconnected);
    };

    room.on(RoomEvent.ConnectionStateChanged, onConn);
    room.on(RoomEvent.ActiveSpeakersChanged, onSpeakers);
    room.on(RoomEvent.LocalTrackUnpublished, onTrackUnpub);
    room.on(RoomEvent.DataReceived, onData);
    room.on(RoomEvent.Disconnected, onDisconnected);

    return () => {
      room.off(RoomEvent.ConnectionStateChanged, onConn);
      room.off(RoomEvent.ActiveSpeakersChanged, onSpeakers);
      room.off(RoomEvent.LocalTrackUnpublished, onTrackUnpub);
      room.off(RoomEvent.DataReceived, onData);
      room.off(RoomEvent.Disconnected, onDisconnected);
    };
  }, [room]);

  // Poll server roster (waiting room queue & participant IDs for host moderation)
  useEffect(() => {
    let active = true;
    async function fetchRoster() {
      try {
        const res = await apiRequest<{
          admitted: ServerParticipant[];
          waiting: ServerParticipant[];
        }>(`/api/meetings/${meetingId}/participants`, {
          method: 'GET',
          participantTicket,
        });
        if (active) setServerRoster(res);
      } catch {
        // Ignore transient polling failures
      }
    }
    void fetchRoster();
    const timer = setInterval(fetchRoster, isHost ? 3000 : 7000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [meetingId, participantTicket, isHost]);

  // Sync persistent meeting chat messages
  useEffect(() => {
    let active = true;
    async function fetchChat() {
      try {
        const res = await apiRequest<{ messages: ChatMsg[] }>(
          `/api/meetings/${meetingId}/messages?limit=100`,
          {
            method: 'GET',
            participantTicket,
          }
        );
        if (active) setMessages(res.messages);
      } catch {
        // Ignore transient failures
      }
    }
    void fetchChat();
    const timer = setInterval(fetchChat, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [meetingId, participantTicket]);

  useEffect(() => {
    if (drawer === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, drawer]);

  // Pagination & Visible-Tile Subscription Management for 100-participant scalability
  const pageSize = layoutMode === 'gallery4' ? 16 : layoutMode === 'speaker' ? 4 : 9;
  const sortedParticipants = useMemo(() => {
    return [...participants].sort((a, b) => {
      if (a.isLocal) return -1;
      if (b.isLocal) return 1;
      const aSpk = activeSpeakerIds.includes(a.identity) ? 1 : 0;
      const bSpk = activeSpeakerIds.includes(b.identity) ? 1 : 0;
      return bSpk - aSpk;
    });
  }, [participants, activeSpeakerIds]);

  const totalPages = Math.max(1, Math.ceil(sortedParticipants.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const visibleParticipants = useMemo(
    () => sortedParticipants.slice(safePage * pageSize, (safePage + 1) * pageSize),
    [sortedParticipants, safePage, pageSize]
  );

  // Dynamically subscribe/unsubscribe remote camera video tracks based on visible page & audioOnly mode
  useEffect(() => {
    const visibleIds = new Set(visibleParticipants.map((p) => p.identity));
    for (const p of participants) {
      if (p.isLocal) continue;
      const remote = p as RemoteParticipant;
      const isVisible = layoutMode !== 'audioOnly' && visibleIds.has(remote.identity);
      remote.trackPublications.forEach((pub) => {
        if (pub instanceof RemoteTrackPublication && pub.source === Track.Source.Camera) {
          pub.setSubscribed(isVisible);
          if (isVisible) {
            pub.setVideoQuality(
              layoutMode === 'speaker' || visibleParticipants.length <= 4
                ? VideoQuality.HIGH
                : VideoQuality.MEDIUM
            );
          }
        }
      });
    }
  }, [participants, visibleParticipants, layoutMode]);

  async function toggleMic() {
    const next = !micOn;
    await room.localParticipant.setMicrophoneEnabled(next);
    setMicOn(next);
  }

  async function toggleCam() {
    const next = !camOn;
    await room.localParticipant.setCameraEnabled(next);
    setCamOn(next);
  }

  async function toggleScreenShare() {
    setScreenError('');
    try {
      const next = !screenOn;
      await room.localParticipant.setScreenShareEnabled(next, {
        audio: false,
      });
      setScreenOn(next);
    } catch (err) {
      setScreenError(
        err instanceof Error
          ? err.message
          : 'Screen sharing permission was declined or unavailable.'
      );
      setScreenOn(false);
    }
  }

  async function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    setChatError('');
    setChatInput('');
    try {
      const res = await apiRequest<{ message: ChatMsg }>(`/api/meetings/${meetingId}/messages`, {
        method: 'POST',
        participantTicket,
        body: JSON.stringify({ message: trimmed }),
      });
      setMessages((prev) =>
        prev.some((m) => m.messageId === res.message.messageId) ? prev : [...prev, res.message]
      );
      // Also broadcast over LiveKit data channel for instant peer update
      const encoded = new TextEncoder().encode(JSON.stringify({ type: 'chat', msg: res.message }));
      await room.localParticipant.publishData(encoded, { reliable: true });
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to send message.');
    }
  }

  async function handleAdmit(participantId: string) {
    await apiRequest(`/api/meetings/${meetingId}/admit`, {
      method: 'POST',
      body: JSON.stringify({ participantId }),
    });
    setServerRoster((prev) => ({
      ...prev,
      waiting: prev.waiting.filter((w) => w.participantId !== participantId),
    }));
  }

  async function handleReject(participantId: string) {
    await apiRequest(`/api/meetings/${meetingId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ participantId }),
    });
    setServerRoster((prev) => ({
      ...prev,
      waiting: prev.waiting.filter((w) => w.participantId !== participantId),
    }));
  }

  async function handleMuteRemote(participantId: string) {
    await apiRequest(`/api/meetings/${meetingId}/mute`, {
      method: 'POST',
      body: JSON.stringify({ participantId, muted: true }),
    });
  }

  async function handleRemoveRemote(participantId: string) {
    await apiRequest(`/api/meetings/${meetingId}/remove`, {
      method: 'POST',
      body: JSON.stringify({ participantId }),
    });
  }

  async function handleToggleLock() {
    const next = !locked;
    await apiRequest(`/api/meetings/${meetingId}/settings`, {
      method: 'PATCH',
      body: JSON.stringify({ locked: next }),
    });
    setLocked(next);
  }

  async function handleRegenerateInvite() {
    const res = await apiRequest<{ invitePath: string }>(`/api/meetings/${meetingId}/invite`, {
      method: 'POST',
      body: JSON.stringify({ action: 'regenerate' }),
    });
    const nextUrl = `${window.location.origin}${res.invitePath}`;
    setCurrentInviteUrl(nextUrl);
    navigator.clipboard.writeText(nextUrl);
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2000);
  }

  async function handleEndMeetingForAll() {
    await apiRequest(`/api/meetings/${meetingId}/end`, { method: 'POST' });
    room.disconnect(true);
    onLeave();
  }

  async function handleLeaveRoom() {
    try {
      await apiRequest(`/api/meetings/${meetingId}/leave`, {
        method: 'POST',
        participantTicket,
      });
    } catch {
      // Proceed with local disconnect
    }
    room.disconnect(true);
    onLeave();
  }

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    await apiRequest('/api/reports', {
      method: 'POST',
      body: JSON.stringify({ meetingId, reason: reportReason, details: reportDetails }),
    });
    setReportSubmitted(true);
    setTimeout(() => {
      setReportOpen(false);
      setReportSubmitted(false);
      setReportDetails('');
    }, 1500);
  }

  function copyInvite() {
    navigator.clipboard.writeText(currentInviteUrl);
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2000);
  }

  const activeScreenShare = screenTracks[0];
  const filteredAdmitted = serverRoster.admitted.filter((p) =>
    p.displayName.toLowerCase().includes(rosterSearch.trim().toLowerCase())
  );

  return (
    <div className="h-screen bg-[#050807] text-[#F5FFF8] flex flex-col overflow-hidden">
      <RoomAudioRenderer />

      {/* Top Bar */}
      <header className="h-14 border-b border-white/10 bg-[#0B1510] px-4 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-4 min-w-0">
          <div className="hidden sm:block">
            <BrandMark />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-sm font-semibold truncate">{meetingTitle}</h1>
              {locked && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-[#A7B5AC] flex items-center gap-2">
              <span>{formatElapsed(elapsedSec)}</span>
              <span>·</span>
              <span
                className={
                  connState === ConnectionState.Connected
                    ? 'text-[#00D084]'
                    : connState === ConnectionState.Reconnecting
                      ? 'text-amber-400'
                      : 'text-red-400'
                }
              >
                {connState}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-[#A7B5AC] px-2.5 py-1.5 rounded-lg bg-[#050807] border border-white/10">
            <Users className="w-3.5 h-3.5 text-[#00D084]" />
            {participants.length} / {maxParticipants}
          </span>
          <button
            type="button"
            onClick={copyInvite}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#101B15] border border-white/15 text-xs font-medium hover:border-[#00D084]/50 transition-colors min-h-[36px]"
          >
            {copiedInvite ? <Check className="w-3.5 h-3.5 text-[#00D084]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedInvite ? 'Copied' : 'Copy Invite'}</span>
          </button>
        </div>
      </header>

      {/* Reconnection / Screen-Share Error Banner */}
      {connState === ConnectionState.Reconnecting && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-xs text-amber-200 flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4" />
          <span>Network interrupted. Reconnecting to LiveKit SFU...</span>
        </div>
      )}
      {screenError && (
        <div className="bg-red-500/15 border-b border-red-500/30 px-4 py-2 text-xs text-red-200 flex items-center justify-between">
          <span>{screenError}</span>
          <button type="button" onClick={() => setScreenError('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Main Video Area + Side Drawer */}
      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 p-3 sm:p-5 flex flex-col justify-between gap-3 overflow-y-auto">
          {activeScreenShare && isTrackReference(activeScreenShare) ? (
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4">
              <div className="flex-1 min-h-[260px] rounded-2xl overflow-hidden bg-[#0B1510] border border-[#00D084]/40 relative flex items-center justify-center">
                <VideoTrack trackRef={activeScreenShare} className="w-full h-full object-contain" />
                <div className="absolute top-3 left-3 px-3 py-1 rounded-lg bg-[#050807]/85 border border-white/15 text-xs font-medium">
                  Screen Share · {activeScreenShare.participant.name || activeScreenShare.participant.identity}
                </div>
              </div>
              <div className="lg:w-64 flex lg:flex-col gap-3 overflow-x-auto lg:overflow-y-auto">
                {visibleParticipants.slice(0, 4).map((p) => {
                  const camTrack = cameraTracks.find((t) => t.participant.identity === p.identity);
                  return (
                    <div key={p.identity} className="w-44 lg:w-full shrink-0">
                      <ParticipantTile
                        participant={p}
                        videoTrackRef={camTrack}
                        isSpeaking={activeSpeakerIds.includes(p.identity)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div
              className={`grid gap-3 m-auto w-full max-w-6xl ${
                visibleParticipants.length <= 1
                  ? 'grid-cols-1 max-w-3xl'
                  : visibleParticipants.length <= 2
                    ? 'grid-cols-1 md:grid-cols-2'
                    : layoutMode === 'gallery4'
                      ? 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
                      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {visibleParticipants.map((p) => {
                const camTrack = cameraTracks.find((t) => t.participant.identity === p.identity);
                return (
                  <ParticipantTile
                    key={p.identity}
                    participant={p}
                    videoTrackRef={camTrack}
                    isSpeaking={activeSpeakerIds.includes(p.identity)}
                  />
                );
              })}
            </div>
          )}

          {/* Pagination bar for large calls */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="p-2 rounded-lg bg-[#101B15] border border-white/10 disabled:opacity-40"
                aria-label="Previous participant page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono tabular-nums text-[#A7B5AC]">
                Page {safePage + 1} / {totalPages} ({sortedParticipants.length} total)
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="p-2 rounded-lg bg-[#101B15] border border-white/10 disabled:opacity-40"
                aria-label="Next participant page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Participants / Chat Side Drawer */}
        {drawer !== 'none' && (
          <aside className="w-80 sm:w-96 border-l border-white/10 bg-[#0B1510] flex flex-col shrink-0">
            <div className="h-12 px-4 border-b border-white/10 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold">
                {drawer === 'participants' ? `Participants (${serverRoster.admitted.length || participants.length})` : 'Meeting Chat'}
              </h2>
              <button
                type="button"
                onClick={() => setDrawer('none')}
                className="p-1.5 rounded-md text-[#A7B5AC] hover:text-[#F5FFF8]"
                aria-label="Close side panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {drawer === 'participants' ? (
              <div className="flex-1 overflow-y-auto p-4 space-y-5">
                {isHost && serverRoster.waiting.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="text-xs font-semibold text-[#00D084]">
                      Waiting Room ({serverRoster.waiting.length})
                    </div>
                    <div className="space-y-2">
                      {serverRoster.waiting.map((w) => (
                        <div
                          key={w.participantId}
                          className="p-3 rounded-xl bg-[#101B15] border border-white/10 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium truncate">{w.displayName}</div>
                            <div className="text-[11px] text-[#A7B5AC] capitalize">{w.role}</div>
                          </div>
                          <div className="flex gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleAdmit(w.participantId)}
                              className="px-2.5 py-1 rounded-md bg-[#00D084] text-[#050807] text-xs font-semibold"
                            >
                              Admit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReject(w.participantId)}
                              className="px-2 py-1 rounded-md bg-red-500/15 text-red-300 text-xs"
                            >
                              Deny
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {isHost && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleToggleLock}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#101B15] border border-white/10 text-xs font-medium hover:border-[#00D084]/40"
                    >
                      {locked ? <Unlock className="w-3.5 h-3.5 text-amber-400" /> : <Lock className="w-3.5 h-3.5" />}
                      {locked ? 'Unlock Room' : 'Lock Room'}
                    </button>
                    <button
                      type="button"
                      onClick={handleRegenerateInvite}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#101B15] border border-white/10 text-xs font-medium hover:border-[#00D084]/40"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Reset Invite
                    </button>
                  </div>
                )}

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#A7B5AC] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={rosterSearch}
                    onChange={(e) => setRosterSearch(e.target.value)}
                    placeholder="Search participants..."
                    className="w-full bg-[#050807] border border-white/10 rounded-lg pl-8 pr-3 py-2 text-xs"
                  />
                </div>

                <div className="space-y-2">
                  {filteredAdmitted.map((p) => (
                    <div
                      key={p.participantId}
                      className="p-2.5 rounded-lg bg-[#101B15] border border-white/10 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">{p.displayName}</div>
                        <div className="text-[11px] text-[#A7B5AC] capitalize">{p.role}</div>
                      </div>
                      {isHost && p.role !== 'host' && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMuteRemote(p.participantId)}
                            title="Mute microphone"
                            className="p-1.5 rounded-md text-[#A7B5AC] hover:text-[#F5FFF8] hover:bg-white/5"
                          >
                            <VolumeX className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveRemote(p.participantId)}
                            title="Remove from meeting"
                            className="p-1.5 rounded-md text-[#A7B5AC] hover:text-red-400 hover:bg-red-500/10"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col">
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {messages.length === 0 ? (
                    <p className="text-xs text-[#A7B5AC] text-center py-8">
                      No messages yet. Messages are visible only to admitted participants.
                    </p>
                  ) : (
                    messages.map((m) => (
                      <div key={m.messageId} className="bg-[#101B15] border border-white/10 rounded-xl p-3 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-[#00D084] truncate">{m.senderName}</span>
                          <span className="font-mono text-[#A7B5AC] shrink-0">
                            {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-xs text-[#F5FFF8] break-words whitespace-pre-wrap">{m.message}</p>
                      </div>
                    ))
                  )}
                  <div ref={chatEndRef} />
                </div>

                <form onSubmit={handleSendChat} className="p-3 border-t border-white/10 space-y-2">
                  {chatError && <p className="text-[11px] text-red-400">{chatError}</p>}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={1000}
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Send message to room..."
                      className="flex-1 bg-[#050807] border border-white/15 rounded-lg px-3 py-2 text-xs text-[#F5FFF8] focus:outline-none focus:border-[#00D084]"
                    />
                    <button
                      type="submit"
                      aria-label="Send message"
                      className="px-3 py-2 rounded-lg bg-[#00D084] text-[#050807] hover:bg-[#00A86B]"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Touch-Friendly Controls */}
      <footer className="border-t border-white/10 bg-[#0B1510] px-4 py-3 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 shrink-0 relative">
        <button
          type="button"
          onClick={toggleMic}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors min-h-[44px] ${
            micOn ? 'bg-[#101B15] border border-white/15 text-[#F5FFF8]' : 'bg-red-500/20 border border-red-500/40 text-red-200'
          }`}
        >
          {micOn ? <Mic className="w-4 h-4 text-[#00D084]" /> : <MicOff className="w-4 h-4" />}
          <span className="hidden sm:inline">{micOn ? 'Mute' : 'Unmute'}</span>
        </button>

        <button
          type="button"
          onClick={toggleCam}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors min-h-[44px] ${
            camOn ? 'bg-[#101B15] border border-white/15 text-[#F5FFF8]' : 'bg-red-500/20 border border-red-500/40 text-red-200'
          }`}
        >
          {camOn ? <Video className="w-4 h-4 text-[#00D084]" /> : <VideoOff className="w-4 h-4" />}
          <span className="hidden sm:inline">{camOn ? 'Stop Video' : 'Start Video'}</span>
        </button>

        <button
          type="button"
          onClick={toggleScreenShare}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors min-h-[44px] ${
            screenOn
              ? 'bg-[#00D084]/20 border border-[#00D084]/50 text-[#00D084]'
              : 'bg-[#101B15] border border-white/15 text-[#F5FFF8]'
          }`}
        >
          {screenOn ? <MonitorOff className="w-4 h-4" /> : <MonitorUp className="w-4 h-4" />}
          <span className="hidden sm:inline">{screenOn ? 'Stop Share' : 'Share Screen'}</span>
        </button>

        <button
          type="button"
          onClick={() => setDrawer((d) => (d === 'participants' ? 'none' : 'participants'))}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors min-h-[44px] ${
            drawer === 'participants'
              ? 'bg-[#00D084]/15 border border-[#00D084]/40 text-[#00D084]'
              : 'bg-[#101B15] border border-white/15 text-[#F5FFF8]'
          }`}
        >
          <Users className="w-4 h-4" />
          <span className="hidden sm:inline">Participants</span>
          {isHost && serverRoster.waiting.length > 0 && (
            <span className="font-mono text-xs text-[#00D084]">({serverRoster.waiting.length})</span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setDrawer((d) => (d === 'chat' ? 'none' : 'chat'))}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors min-h-[44px] ${
            drawer === 'chat'
              ? 'bg-[#00D084]/15 border border-[#00D084]/40 text-[#00D084]'
              : 'bg-[#101B15] border border-white/15 text-[#F5FFF8]'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span className="hidden sm:inline">Chat</span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMoreOpen((m) => !m)}
            aria-label="More room settings"
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#101B15] border border-white/15 text-xs sm:text-sm font-medium min-h-[44px]"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {moreOpen && (
            <div className="absolute bottom-14 right-0 w-64 bg-[#101B15] border border-white/15 rounded-xl p-3 space-y-2 z-40 shadow-2xl">
              <div className="text-[11px] font-semibold text-[#A7B5AC] px-2 pt-1 flex items-center gap-1.5">
                <LayoutGrid className="w-3.5 h-3.5" /> Layout &amp; Bandwidth
              </div>
              {(
                [
                  ['gallery3', 'Gallery 3×3 (Default)'],
                  ['gallery4', 'Gallery 4×4'],
                  ['speaker', 'Active Speaker'],
                  ['audioOnly', 'Audio-Only Saver'],
                ] as const
              ).map(([modeKey, label]) => (
                <button
                  key={modeKey}
                  type="button"
                  onClick={() => {
                    setLayoutMode(modeKey);
                    setPage(0);
                    setMoreOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-xs ${
                    layoutMode === modeKey
                      ? 'bg-[#00D084]/15 text-[#00D084]'
                      : 'text-[#F5FFF8] hover:bg-white/5'
                  }`}
                >
                  {label}
                </button>
              ))}

              <div className="border-t border-white/10 pt-2 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setReportOpen(true);
                    setMoreOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-[#A7B5AC] hover:text-[#F5FFF8] hover:bg-white/5"
                >
                  <Flag className="w-3.5 h-3.5" /> Report Abuse
                </button>
                {isHost && (
                  <button
                    type="button"
                    onClick={handleEndMeetingForAll}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-red-300 hover:bg-red-500/15"
                  >
                    <Shield className="w-3.5 h-3.5" /> End Meeting For All
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleLeaveRoom}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 text-white text-xs sm:text-sm font-semibold hover:bg-red-700 transition-colors min-h-[44px]"
        >
          <PhoneOff className="w-4 h-4" />
          <span>Leave</span>
        </button>
      </footer>

      {/* Report Abuse Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitReport}
            className="max-w-md w-full bg-[#101B15] border border-white/15 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold">Report Safety Issue</h3>
              <button type="button" onClick={() => setReportOpen(false)}>
                <X className="w-4 h-4 text-[#A7B5AC]" />
              </button>
            </div>
            <label className="block space-y-1 text-xs">
              <span className="text-[#A7B5AC]">Reason</span>
              <input
                type="text"
                required
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full bg-[#050807] border border-white/15 rounded-lg px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#A7B5AC]">Details</span>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                className="w-full bg-[#050807] border border-white/15 rounded-lg px-3 py-2 text-sm"
              />
            </label>
            {reportSubmitted ? (
              <p className="text-xs text-[#00D084]">Report submitted for admin review.</p>
            ) : (
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#00D084] text-[#050807] font-semibold text-sm"
              >
                Submit Report
              </button>
            )}
          </form>
        </div>
      )}
    </div>
  );
}

export function LiveKitMeetingRoom(props: LiveKitMeetingRoomProps) {
  const [room] = useState(
    () =>
      new Room({
        adaptiveStream: true,
        dynacast: true,
        publishDefaults: {
          simulcast: true,
          videoEncoding: VideoPresets.h720.encoding,
          videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360, VideoPresets.h720],
        },
      })
  );

  const [connectError, setConnectError] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function connect() {
      try {
        await room.connect(props.livekitUrl, props.livekitToken, {
          autoSubscribe: true,
        });
        if (cancelled) {
          room.disconnect(true);
          return;
        }
        if (props.selection.micEnabled) {
          await room.localParticipant.setMicrophoneEnabled(true, {
            deviceId: props.selection.audioDeviceId,
          }).catch(() => undefined);
        }
        if (props.selection.camEnabled) {
          await room.localParticipant.setCameraEnabled(true, {
            deviceId: props.selection.videoDeviceId,
          }).catch(() => undefined);
        }
        setReady(true);
      } catch (err) {
        if (!cancelled) {
          setConnectError(err instanceof Error ? err.message : 'Unable to connect to LiveKit SFU.');
        }
      }
    }

    void connect();

    return () => {
      cancelled = true;
      room.disconnect(true);
    };
  }, [room, props.livekitUrl, props.livekitToken, props.selection]);

  if (connectError) {
    return (
      <div className="min-h-screen bg-[#050807] text-[#F5FFF8] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#101B15] border border-red-500/30 rounded-2xl p-8 space-y-4">
          <h1 className="font-display text-xl font-bold">SFU Connection Failed</h1>
          <p className="text-sm text-[#A7B5AC]">{connectError}</p>
          <button
            type="button"
            onClick={props.onLeave}
            className="px-4 py-2.5 rounded-lg bg-[#00D084] text-[#050807] text-sm font-semibold"
          >
            Return
          </button>
        </div>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="min-h-screen bg-[#050807] text-[#F5FFF8] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-sm text-[#A7B5AC]">
          <div className="w-8 h-8 rounded-full border-2 border-[#00D084]/30 border-t-[#00D084] animate-spin" />
          <span>Connecting to LiveKit SFU...</span>
        </div>
      </div>
    );
  }

  return (
    <RoomContext.Provider value={room}>
      <RoomStage
        meetingId={props.meetingId}
        meetingTitle={props.meetingTitle}
        maxParticipants={props.maxParticipants}
        isHost={props.isHost}
        initialLocked={props.initialLocked}
        participantTicket={props.participantTicket}
        inviteSecret={props.inviteSecret}
        room={room}
        selection={props.selection}
        onLeave={props.onLeave}
      />
    </RoomContext.Provider>
  );
}
