import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Lock,
  Mic,
  MonitorUp,
  MessageSquare,
  PhoneOff,
  ShieldCheck,
  Users,
  Video,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PublicLayout } from '../components/PublicLayout';

export default function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [workspaceImgFailed, setWorkspaceImgFailed] = useState(false);

  function handleQuickJoin(e: React.FormEvent) {
    e.preventDefault();
    const raw = joinCode.trim();
    if (!raw) {
      setJoinError('Enter a meeting ID or paste an invite link.');
      return;
    }
    setJoinError('');

    // Accept either raw meeting ID or full invite URL
    try {
      if (raw.startsWith('http://') || raw.startsWith('https://')) {
        const parsed = new URL(raw);
        if (parsed.pathname.startsWith('/meet/')) {
          navigate(parsed.pathname + parsed.search);
          return;
        }
      }
    } catch {
      // Treat as meeting ID below
    }

    const sanitizedId = raw.replace(/[^a-zA-Z0-9_-]/g, '');
    if (sanitizedId.length < 4) {
      setJoinError('Meeting ID must be at least 4 characters.');
      return;
    }
    navigate(`/meet/${sanitizedId}`);
  }

  return (
    <PublicLayout>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-white/10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-40 right-0 w-[640px] h-[640px] rounded-full bg-[#00D084]/8 blur-3xl"
        />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-7">
            <div className="text-xs font-medium text-[#00D084] tracking-wide">
              Connect. Meet. Collaborate. · LiveKit SFU Architecture
            </div>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight leading-[1.08] text-balance text-[#F5FFF8]">
              Meet Anyone. Anywhere. In Real Time.
            </h1>
            <p className="text-base sm:text-lg text-[#A7B5AC] leading-relaxed max-w-xl">
              Simple, secure video meetings for teams, professionals, and people everywhere. Host up to 100 participants with waiting rooms, guest invitation links, and zero meeting recording.
            </p>

            <div className="flex flex-wrap items-center gap-3.5">
              <Link
                to={user ? '/dashboard/new' : '/auth?mode=signup'}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#00D084] text-[#050807] font-semibold text-sm hover:bg-[#00A86B] transition-colors whitespace-nowrap min-h-[44px]"
              >
                Start Free Meeting
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/dashboard/join"
                className="inline-flex items-center justify-center px-5 py-3 rounded-lg bg-[#101B15] border border-white/15 text-[#F5FFF8] font-medium text-sm hover:border-[#00D084]/50 transition-colors whitespace-nowrap min-h-[44px]"
              >
                Join a Meeting
              </Link>
              <Link
                to="/features"
                className="inline-flex items-center justify-center px-4 py-3 text-sm font-medium text-[#A7B5AC] hover:text-[#F5FFF8] transition-colors whitespace-nowrap min-h-[44px]"
              >
                Explore Features
              </Link>
            </div>

            {/* Direct Join with Meeting ID or Invite Link */}
            <form onSubmit={handleQuickJoin} className="pt-2 max-w-lg space-y-2">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  placeholder="Enter meeting ID (e.g. nxr-4a9b-c12d) or paste invite URL"
                  aria-label="Meeting ID or Invite URL"
                  className="flex-1 bg-[#0B1510] border border-white/15 rounded-lg px-4 py-2.5 text-sm text-[#F5FFF8] placeholder:text-[#A7B5AC]/60 focus:outline-none focus:border-[#00D084] min-h-[44px]"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#101B15] border border-[#00D084]/40 text-[#00D084] font-medium text-sm hover:bg-[#00D084]/10 transition-colors whitespace-nowrap min-h-[44px]"
                >
                  Enter Lobby
                </button>
              </div>
              {joinError && <p className="text-xs text-red-400">{joinError}</p>}
            </form>
          </div>

          <div className="lg:col-span-6 flex items-stretch">
            <div className="relative w-full rounded-2xl overflow-hidden border border-white/10 bg-[#0B1510] min-h-[340px]">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/hero_meeting_studio_1796141628842.jpg"
                  alt="Modern dark executive video conferencing room with architectural emerald lighting"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#0B1510] via-[#101B15] to-[#050807] flex items-center justify-center p-10">
                  <Video className="w-16 h-16 text-[#00D084]/60" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#050807]/85 via-transparent to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#F5FFF8]">
                <span className="font-medium">Adaptive SFU Routing · Simulcast Video</span>
                <span className="font-mono tabular-nums text-[#A7B5AC]">Capacity up to 100 participants</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Capabilities Bento Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 space-y-12">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-medium text-[#00D084]">Core Capabilities</p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
            Built for high-stakes collaboration without media bloat
          </h2>
          <p className="text-[#A7B5AC] text-base leading-relaxed">
            Every meeting runs over a Selective Forwarding Unit with encrypted invitations, waiting-room approval, and strict role isolation.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-[#101B15] border border-white/10 rounded-2xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
            <div className="space-y-4">
              <p className="text-xs text-[#A7B5AC]">01. Adaptive Scale</p>
              <h3 className="font-display text-xl font-semibold">
                Up to 100 participants with visible-tile optimization
              </h3>
              <p className="text-sm text-[#A7B5AC] leading-relaxed">
                Instead of saturating your browser with 100 simultaneous full-HD streams, NEXORA MEET paginates a crisp 3×3 video grid, prioritizes the active speaker, and dynamically adapts video layers to your network.
              </p>
              <ul className="space-y-2 text-sm text-[#F5FFF8]">
                <li className="flex items-center gap-2"><Check className="w-4 h-4 text-[#00D084]" /> Simulcast &amp; Adaptive Stream</li>
                <li className="flex items-center gap-2"><Check className="w-4 h-4 text-[#00D084]" /> Managed TURN over TLS fallback</li>
                <li className="flex items-center gap-2"><Check className="w-4 h-4 text-[#00D084]" /> Active speaker spotlight &amp; screen share</li>
              </ul>
            </div>
            <div className="rounded-xl overflow-hidden border border-white/10 aspect-[4/3] bg-[#0B1510]">
              {!workspaceImgFailed ? (
                <img
                  src="/src/assets/images/feature_workspace_setup_1796141629181.jpg"
                  alt="Remote professional desk setup running NEXORA MEET multi-tile call"
                  referrerPolicy="no-referrer"
                  onError={() => setWorkspaceImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <MonitorUp className="w-10 h-10 text-[#00D084]" />
                </div>
              )}
            </div>
          </div>

          <div className="bg-[#101B15] border border-white/10 rounded-2xl p-6 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <p className="text-xs text-[#A7B5AC]">02. Guest Access</p>
              <h3 className="font-display text-xl font-semibold">
                Cryptographic invitation links
              </h3>
              <p className="text-sm text-[#A7B5AC] leading-relaxed">
                External clients and collaborators join from any modern browser without creating an account. Only SHA-256 hashes are stored, and hosts can revoke or regenerate links instantly.
              </p>
            </div>
            <div className="border-t border-white/10 pt-4 text-xs text-[#A7B5AC] font-mono">
              /meet/nxr-84f1-a2c0?invite=••••••
            </div>
          </div>

          <div className="bg-[#101B15] border border-white/10 rounded-2xl p-6 sm:p-8 space-y-3">
            <p className="text-xs text-[#A7B5AC]">03. Waiting Room &amp; Moderation</p>
            <h3 className="font-display text-lg font-semibold">Server-enforced host control</h3>
            <p className="text-sm text-[#A7B5AC] leading-relaxed">
              Admit or reject guests in the lobby, mute audio tracks, lock rooms mid-session, or remove disruptive attendees directly via server-side LiveKit moderation APIs.
            </p>
          </div>

          <div className="bg-[#101B15] border border-white/10 rounded-2xl p-6 sm:p-8 space-y-3">
            <p className="text-xs text-[#A7B5AC]">04. Persistent Chat &amp; Screen Share</p>
            <h3 className="font-display text-lg font-semibold">Real-time room messaging</h3>
            <p className="text-sm text-[#A7B5AC] leading-relaxed">
              Share your full screen, application window, or browser tab in spotlight mode while exchanging persistent, participant-scoped chat messages.
            </p>
          </div>

          <div className="bg-[#101B15] border border-white/10 rounded-2xl p-6 sm:p-8 space-y-3">
            <p className="text-xs text-[#A7B5AC]">05. Zero Recording Guarantee</p>
            <h3 className="font-display text-lg font-semibold">Ephemeral media, nothing archived</h3>
            <p className="text-sm text-[#A7B5AC] leading-relaxed">
              NEXORA MEET never records audio, video, or screen shares. Real-time streams transit encrypted channels solely for active session delivery.
            </p>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="border-y border-white/10 bg-[#0B1510]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 space-y-12">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-medium text-[#00D084]">How It Works</p>
            <h2 className="font-display text-3xl font-bold tracking-tight">
              From invitation link to live collaboration in three steps
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-3">
              <div className="font-mono text-sm text-[#00D084]">01</div>
              <h3 className="font-display text-lg font-semibold">Create &amp; Share Invite</h3>
              <p className="text-sm text-[#A7B5AC] leading-relaxed">
                Sign in to launch an instant or scheduled meeting. Our backend generates a secure meeting ID, an opaque invite secret, and sets capacity and waiting room rules.
              </p>
            </div>
            <div className="space-y-3">
              <div className="font-mono text-sm text-[#00D084]">02</div>
              <h3 className="font-display text-lg font-semibold">Pre-Join Check &amp; Waiting Room</h3>
              <p className="text-sm text-[#A7B5AC] leading-relaxed">
                Guests and team members preview their camera and microphone, select audio/video devices, and request entry. Hosts approve lobby guests with one click.
              </p>
            </div>
            <div className="space-y-3">
              <div className="font-mono text-sm text-[#00D084]">03</div>
              <h3 className="font-display text-lg font-semibold">Connect via Short-Lived SFU Token</h3>
              <p className="text-sm text-[#A7B5AC] leading-relaxed">
                Once admitted, the backend mints a scoped 15-minute LiveKit access token with an opaque participant identity—no emails or secrets exposed to peers.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Meeting Interface Preview */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-medium text-[#00D084]">Meeting Interface Preview</p>
            <h2 className="font-display text-3xl font-bold tracking-tight">
              Focused, uncluttered room controls
            </h2>
          </div>
          <p className="text-sm text-[#A7B5AC]">
            Interface layout preview · Real LiveKit video connects inside live rooms
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#0B1510] overflow-hidden">
          {/* Mockup Top Bar */}
          <div className="px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-4 bg-[#050807]/70">
            <div className="flex items-center gap-4 text-sm">
              <span className="font-display font-semibold text-[#F5FFF8]">Q4 Architecture Review</span>
              <span className="text-[#A7B5AC] font-mono tabular-nums text-xs">24:18</span>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#A7B5AC] font-mono tabular-nums">
              <span>SFU Encrypted</span>
              <span>12 / 100 participants</span>
            </div>
          </div>

          {/* Preview Video Stage */}
          <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="relative rounded-xl overflow-hidden border border-[#00D084]/50 bg-[#101B15] aspect-video">
              <img
                src="/src/assets/images/avatar_host_sarah_1796141629616.jpg"
                alt="Host presenter view in NEXORA MEET preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs">
                <span className="font-medium text-[#F5FFF8]">Sarah Jenkins · Host</span>
                <span className="text-[#00D084]">Speaking</span>
              </div>
            </div>

            <div className="relative rounded-xl overflow-hidden border border-white/10 bg-[#101B15] aspect-video">
              <img
                src="/src/assets/images/avatar_guest_marcus_1796141628961.jpg"
                alt="Participant view in NEXORA MEET preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs">
                <span className="font-medium text-[#F5FFF8]">Marcus Vance · Guest</span>
                <span className="text-[#A7B5AC]">Muted</span>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#101B15] aspect-video flex flex-col items-center justify-center p-6 text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-[#0B1510] border border-white/10 flex items-center justify-center text-sm font-semibold text-[#00D084]">
                +10
              </div>
              <p className="text-sm font-medium text-[#F5FFF8]">Paginated 3×3 Grid</p>
              <p className="text-xs text-[#A7B5AC]">
                Off-screen tiles subscribe to audio only until paged into view.
              </p>
            </div>
          </div>

          {/* Preview Bottom Controls */}
          <div className="px-5 py-4 border-t border-white/10 bg-[#050807]/80 flex flex-wrap items-center justify-center gap-3">
            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#101B15] border border-white/10 text-xs text-[#F5FFF8]">
              <Mic className="w-3.5 h-3.5 text-[#00D084]" /> Mic
            </span>
            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#101B15] border border-white/10 text-xs text-[#F5FFF8]">
              <Video className="w-3.5 h-3.5 text-[#00D084]" /> Camera
            </span>
            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#101B15] border border-white/10 text-xs text-[#F5FFF8]">
              <MonitorUp className="w-3.5 h-3.5" /> Share Screen
            </span>
            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#101B15] border border-white/10 text-xs text-[#F5FFF8]">
              <Users className="w-3.5 h-3.5" /> Participants
            </span>
            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#101B15] border border-white/10 text-xs text-[#F5FFF8]">
              <MessageSquare className="w-3.5 h-3.5" /> Chat
            </span>
            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-red-500/20 border border-red-500/30 text-xs text-red-300">
              <PhoneOff className="w-3.5 h-3.5" /> Leave
            </span>
          </div>
        </div>
      </section>

      {/* Security & Privacy Strip */}
      <section className="border-t border-white/10 bg-[#0B1510]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 grid grid-cols-1 md:grid-cols-2 gap-10 items-center">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#00D084]">
              <ShieldCheck className="w-4 h-4" /> Security &amp; Privacy Architecture
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Private by architecture. Never recorded.
            </h2>
            <p className="text-sm sm:text-base text-[#A7B5AC] leading-relaxed">
              All LiveKit API secrets stay exclusively on our backend. Participant identities are opaque tokens with zero email leakage, invitations store only cryptographic SHA-256 hashes, and media streams are never recorded or archived.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-[#101B15] border border-white/10 rounded-xl p-5 space-y-1.5">
              <Lock className="w-4 h-4 text-[#00D084]" />
              <div className="font-display font-semibold text-sm">15-Minute Scoped Tokens</div>
              <p className="text-xs text-[#A7B5AC]">Minted only after host/waiting-room verification.</p>
            </div>
            <div className="bg-[#101B15] border border-white/10 rounded-xl p-5 space-y-1.5">
              <ShieldCheck className="w-4 h-4 text-[#00D084]" />
              <div className="font-display font-semibold text-sm">Strict Firestore Rules</div>
              <p className="text-xs text-[#A7B5AC]">PII isolation, Master Gate checks, zero blanket reads.</p>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
