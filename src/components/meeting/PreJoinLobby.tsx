import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CameraOff,
  Mic,
  MicOff,
  RefreshCw,
  ShieldCheck,
  Video,
} from 'lucide-react';
import type { IntegrationStatusResponse } from '../../lib/api';

export interface LobbyJoinSelection {
  displayName: string;
  micEnabled: boolean;
  camEnabled: boolean;
  audioDeviceId?: string;
  videoDeviceId?: string;
}

interface PreJoinLobbyProps {
  meetingTitle: string;
  hostName: string;
  meetingId: string;
  initialDisplayName: string;
  isAuthenticated: boolean;
  waitingRoomEnabled: boolean;
  activeCount: number;
  maxParticipants: number;
  integrationStatus: IntegrationStatusResponse | null;
  joining: boolean;
  joinError: string;
  onSubmitJoin: (selection: LobbyJoinSelection) => void;
}

export function PreJoinLobby({
  meetingTitle,
  hostName,
  meetingId,
  initialDisplayName,
  isAuthenticated,
  waitingRoomEnabled,
  activeCount,
  maxParticipants,
  integrationStatus,
  joining,
  joinError,
  onSubmitJoin,
}: PreJoinLobbyProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioId, setSelectedAudioId] = useState<string>('');
  const [selectedVideoId, setSelectedVideoId] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [mediaError, setMediaError] = useState('');
  const [permissionState, setPermissionState] = useState<'idle' | 'granted' | 'denied'>('idle');

  useEffect(() => {
    if (initialDisplayName && !displayName) {
      setDisplayName(initialDisplayName);
    }
  }, [initialDisplayName, displayName]);

  function stopCurrentStream() {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }

  async function initPreview(audioId?: string, videoId?: string, camFacing: 'user' | 'environment' = facingMode) {
    setMediaError('');
    stopCurrentStream();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPermissionState('denied');
      setMediaError('Camera and microphone APIs are unavailable in this browser context.');
      return;
    }

    try {
      const constraints: MediaStreamConstraints = {
        audio: audioId ? { deviceId: { exact: audioId } } : true,
        video: videoId
          ? { deviceId: { exact: videoId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: camFacing, width: { ideal: 1280 }, height: { ideal: 720 } },
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      setPermissionState('granted');

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      const devices = await navigator.mediaDevices.enumerateDevices();
      const audios = devices.filter((d) => d.kind === 'audioinput');
      const videos = devices.filter((d) => d.kind === 'videoinput');
      setAudioDevices(audios);
      setVideoDevices(videos);
      if (!selectedAudioId && audios[0]?.deviceId) setSelectedAudioId(audios[0].deviceId);
      if (!selectedVideoId && videos[0]?.deviceId) setSelectedVideoId(videos[0].deviceId);
    } catch (err) {
      setPermissionState('denied');
      const name = (err as { name?: string })?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMediaError('Camera/microphone permission was denied. Allow browser access in site settings or join muted.');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setMediaError('No camera or microphone hardware was detected on this device.');
      } else {
        setMediaError(err instanceof Error ? err.message : 'Unable to access media devices.');
      }
      setCamEnabled(false);
    }
  }

  useEffect(() => {
    void initPreview();
    return () => {
      stopCurrentStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const stream = streamRef.current;
    if (!stream) return;
    for (const t of stream.getAudioTracks()) t.enabled = micEnabled;
    for (const t of stream.getVideoTracks()) t.enabled = camEnabled;
  }, [micEnabled, camEnabled]);

  function handleJoinSubmit(e: React.FormEvent) {
    e.preventDefault();
    stopCurrentStream();
    onSubmitJoin({
      displayName: displayName.trim(),
      micEnabled,
      camEnabled,
      audioDeviceId: selectedAudioId || undefined,
      videoDeviceId: selectedVideoId || undefined,
    });
  }

  const lkMissing = integrationStatus && !integrationStatus.integrations.livekit.configured;

  return (
    <div className="min-h-screen bg-[#050807] text-[#F5FFF8] flex items-center justify-center p-4 sm:p-8">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Local Video Preview */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#0B1510] aspect-video flex items-center justify-center">
            {camEnabled && permissionState === 'granted' ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`}
              />
            ) : (
              <div className="flex flex-col items-center gap-3 text-[#A7B5AC] p-6 text-center">
                <div className="w-16 h-16 rounded-full bg-[#101B15] border border-white/10 flex items-center justify-center">
                  <CameraOff className="w-7 h-7" />
                </div>
                <p className="text-sm font-medium text-[#F5FFF8]">Camera preview is off</p>
                <p className="text-xs max-w-sm">
                  {mediaError || 'Enable your camera below or join with audio only.'}
                </p>
              </div>
            )}

            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-[#050807]/85 backdrop-blur-md border border-white/15 rounded-xl px-4 py-2">
              <button
                type="button"
                onClick={() => setMicEnabled((m) => !m)}
                aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
                className={`w-11 h-11 rounded-lg flex items-center justify-center transition-colors ${
                  micEnabled ? 'bg-[#101B15] text-[#F5FFF8] hover:bg-white/10' : 'bg-red-500/20 text-red-300'
                }`}
              >
                {micEnabled ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
              </button>
              <button
                type="button"
                onClick={() => setCamEnabled((c) => !c)}
                aria-label={camEnabled ? 'Turn camera off' : 'Turn camera on'}
                className={`w-11 h-11 rounded-lg flex items-center justify-center transition-colors ${
                  camEnabled ? 'bg-[#101B15] text-[#F5FFF8] hover:bg-white/10' : 'bg-red-500/20 text-red-300'
                }`}
              >
                {camEnabled ? <Camera className="w-5 h-5" /> : <CameraOff className="w-5 h-5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = facingMode === 'user' ? 'environment' : 'user';
                  setFacingMode(next);
                  void initPreview(selectedAudioId, undefined, next);
                }}
                title="Switch camera"
                aria-label="Switch camera"
                className="w-11 h-11 rounded-lg bg-[#101B15] text-[#A7B5AC] hover:text-[#F5FFF8] flex items-center justify-center"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Device Pickers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              aria-label="Select microphone"
              value={selectedAudioId}
              onChange={(e) => {
                setSelectedAudioId(e.target.value);
                void initPreview(e.target.value, selectedVideoId);
              }}
              className="bg-[#101B15] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5FFF8]"
            >
              {audioDevices.length === 0 ? (
                <option value="">Default Microphone</option>
              ) : (
                audioDevices.map((d, i) => (
                  <option key={d.deviceId || i} value={d.deviceId}>
                    {d.label || `Microphone ${i + 1}`}
                  </option>
                ))
              )}
            </select>

            <select
              aria-label="Select camera"
              value={selectedVideoId}
              onChange={(e) => {
                setSelectedVideoId(e.target.value);
                void initPreview(selectedAudioId, e.target.value);
              }}
              className="bg-[#101B15] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5FFF8]"
            >
              {videoDevices.length === 0 ? (
                <option value="">Default Camera</option>
              ) : (
                videoDevices.map((d, i) => (
                  <option key={d.deviceId || i} value={d.deviceId}>
                    {d.label || `Camera ${i + 1}`}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* Join Form Card */}
        <form onSubmit={handleJoinSubmit} className="lg:col-span-5 bg-[#101B15] border border-white/10 rounded-2xl p-6 sm:p-7 space-y-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-[#00D084]">
              <Video className="w-4 h-4" />
              <span>Pre-Join Check</span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight">{meetingTitle}</h1>
            <p className="text-xs text-[#A7B5AC] font-mono tabular-nums">
              Host: {hostName} · ID: {meetingId} · {activeCount}/{maxParticipants} inside
            </p>
          </div>

          {lkMissing && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>LiveKit SFU not configured:</strong> Server missing{' '}
                <code className="text-[#F5FFF8]">{integrationStatus.integrations.livekit.missingVars.join(', ')}</code>.
                Token issuance will explain setup requirements instead of simulating media.
              </div>
            </div>
          )}

          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Your Display Name</span>
            <input
              type="text"
              required
              minLength={1}
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Enter your name"
              className="w-full bg-[#050807] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm text-[#F5FFF8] focus:outline-none focus:border-[#00D084]"
            />
          </label>

          <div className="text-xs text-[#A7B5AC] space-y-1.5 bg-[#050807] border border-white/10 rounded-xl p-3.5">
            <div className="flex items-center gap-2 text-[#F5FFF8] font-medium">
              <ShieldCheck className="w-4 h-4 text-[#00D084]" />
              <span>{isAuthenticated ? 'Signed-In Participant' : 'Guest Invitation Access'}</span>
            </div>
            <p>
              {waitingRoomEnabled
                ? 'Waiting room is active. The host will admit you before audio/video connects.'
                : 'You will enter the live SFU meeting room immediately upon joining.'}
            </p>
            <p className="text-[#A7B5AC]/80">Zero recording: audio and video are never stored.</p>
          </div>

          {joinError && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {joinError}
            </div>
          )}

          <button
            type="submit"
            disabled={joining || !displayName.trim()}
            className="w-full py-3 px-4 rounded-lg bg-[#00D084] text-[#050807] font-semibold text-sm hover:bg-[#00A86B] disabled:opacity-60 transition-colors min-h-[44px]"
          >
            {joining ? 'Requesting Entry...' : waitingRoomEnabled ? 'Request to Join' : 'Join Meeting'}
          </button>
        </form>
      </div>
    </div>
  );
}
