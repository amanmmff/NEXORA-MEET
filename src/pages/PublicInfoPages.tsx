import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, Send } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { apiRequest } from '../lib/api';

export function AboutPage() {
  return (
    <PublicLayout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-14">
        <div className="space-y-4 max-w-3xl">
          <p className="text-xs font-medium text-[#00D084]">About NEXORA MEET</p>
          <h1 className="font-display text-4xl font-bold tracking-tight text-balance">
            Built for teams who demand clarity, privacy, and reliable media routing
          </h1>
          <p className="text-base text-[#A7B5AC] leading-relaxed">
            NEXORA MEET was architected for United States professionals, freelancers, educators, and distributed organizations who want modern WebRTC video conferencing without intrusive recording bots or cluttered interfaces.
          </p>
        </div>

        <div className="rounded-2xl overflow-hidden border border-white/10 bg-[#101B15] aspect-[16/9]">
          <img
            src="/src/assets/images/about_architecture_node_1796141629452.jpg"
            alt="Precision fiber-optic SFU data routing hardware"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-4">
          <div className="space-y-2">
            <h2 className="font-display text-lg font-semibold">SFU-First Media</h2>
            <p className="text-sm text-[#A7B5AC] leading-relaxed">
              Rather than fragile peer-to-peer meshes that collapse past a handful of callers, every NEXORA MEET session uses LiveKit SFU with simulcast and adaptive stream delivery.
            </p>
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-lg font-semibold">Server-Authoritative Security</h2>
            <p className="text-sm text-[#A7B5AC] leading-relaxed">
              Firebase Authentication verifies registered hosts and users, while our Node.js backend enforces meeting capacity, waiting room approvals, and short-lived token issuance.
            </p>
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-lg font-semibold">Zero Recording Policy</h2>
            <p className="text-sm text-[#A7B5AC] leading-relaxed">
              We do not implement audio recording, video recording, or automated media archiving. Conversations stay ephemeral and private to active room participants.
            </p>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}

export function FeaturesPage() {
  const features = [
    {
      num: '01',
      title: '100-Participant Scalable Video Grid',
      desc: 'Default 3×3 paginated grid, configurable 4×4 gallery or Active Speaker spotlight, participant search, and visible-tile subscription management so bandwidth stays under control.',
    },
    {
      num: '02',
      title: 'Cryptographic Guest Invitations',
      desc: 'Invite external guests via unique URLs carrying high-entropy secrets. Only SHA-256 hashes are stored server-side, with one-click revocation and regeneration.',
    },
    {
      num: '03',
      title: 'Waiting Room & Host Moderation',
      desc: 'Screen entrants before admission, mute participant microphones via server-side LiveKit APIs, remove disruptive attendees, lock rooms, or end meetings for all.',
    },
    {
      num: '04',
      title: 'Screen Sharing Spotlight',
      desc: 'Share an entire monitor, application window, or browser tab with automatic presenter detection and clean handling when the browser stops capture.',
    },
    {
      num: '05',
      title: 'Persistent Real-Time Meeting Chat',
      desc: 'Exchange validated messages with timestamps and pagination. Only active admitted participants and the meeting host can read or send room messages.',
    },
    {
      num: '06',
      title: 'Managed ICE, STUN & TURN over TLS',
      desc: 'Built on LiveKit Cloud network traversal supporting UDP, TCP fallback, and TURN over TLS for strict corporate and university firewalls.',
    },
  ];

  return (
    <PublicLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-12">
        <div className="max-w-2xl space-y-4">
          <p className="text-xs font-medium text-[#00D084]">Platform Features</p>
          <h1 className="font-display text-4xl font-bold tracking-tight text-balance">
            Everything required for structured, real-time meetings
          </h1>
          <p className="text-base text-[#A7B5AC]">
            Purpose-built capabilities designed around low-latency audio/video, privacy, and host control.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((f) => (
            <div key={f.num} className="bg-[#101B15] border border-white/10 rounded-2xl p-6 space-y-3">
              <div className="font-mono text-xs text-[#00D084]">{f.num}</div>
              <h2 className="font-display text-lg font-semibold">{f.title}</h2>
              <p className="text-sm text-[#A7B5AC] leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>

        <div className="bg-[#0B1510] border border-white/10 rounded-2xl p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1">
            <h3 className="font-display text-xl font-semibold">Ready to host your first room?</h3>
            <p className="text-sm text-[#A7B5AC]">Create an account or sign in with Google to launch an instant meeting.</p>
          </div>
          <Link
            to="/dashboard/new"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#00D084] text-[#050807] font-semibold text-sm hover:bg-[#00A86B] transition-colors whitespace-nowrap"
          >
            Start Free Meeting
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}

export function PricingPage() {
  const tiers = [
    {
      name: 'Starter',
      audience: 'For freelancers and solo professionals',
      price: '$0',
      cadence: 'Free tier · No card required',
      limits: [
        'Up to 25 participants per room (verified infrastructure dependent)',
        'Guest invitation links with SHA-256 verification',
        'Waiting room & host moderation controls',
        'Screen sharing & persistent room chat',
      ],
      cta: 'Start Free',
      to: '/auth?mode=signup',
      featured: false,
    },
    {
      name: 'Pro Teams',
      audience: 'For growing US teams and educators',
      price: '$18',
      cadence: 'per host / month (no checkout required in preview)',
      limits: [
        'Up to 100 participants per room (subject to LiveKit Cloud plan)',
        'Paginated 3×3 / 4×4 grid with visible-tile subscription control',
        'Meeting scheduling, contacts directory & history search',
        'Custom invitation expiration & instant link revocation',
      ],
      cta: 'Open Workspace',
      to: '/dashboard/new',
      featured: true,
    },
    {
      name: 'Enterprise',
      audience: 'For security-first organizations',
      price: 'Custom',
      cadence: 'Dedicated LiveKit SFU & IAM deployment',
      limits: [
        'Dedicated LiveKit Cloud region & TURN over TLS',
        'Admin security console & audit trail',
        'Custom participant caps & domain policies',
        'Zero-recording compliance attestation',
      ],
      cta: 'Contact Team',
      to: '/contact',
      featured: false,
    },
  ];

  return (
    <PublicLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-12">
        <div className="max-w-2xl space-y-4">
          <p className="text-xs font-medium text-[#00D084]">Transparent Plans</p>
          <h1 className="font-display text-4xl font-bold tracking-tight text-balance">
            Predictable capacity without hidden recording upsells
          </h1>
          <p className="text-base text-[#A7B5AC]">
            Start hosting immediately. Maximum participant capacity scales up to 100 participants subject to your configured LiveKit Cloud plan and load verification.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {tiers.map((tier) => (
            <div
              key={tier.name}
              className={`rounded-2xl p-7 flex flex-col justify-between space-y-8 border ${
                tier.featured
                  ? 'bg-[#101B15] border-[#00D084]/50'
                  : 'bg-[#0B1510] border-white/10'
              }`}
            >
              <div className="space-y-4">
                <div className="space-y-1">
                  <h2 className="font-display text-xl font-bold">{tier.name}</h2>
                  <p className="text-xs text-[#A7B5AC]">{tier.audience}</p>
                </div>
                <div>
                  <div className="font-display text-3xl font-bold tabular-nums">{tier.price}</div>
                  <div className="text-xs text-[#A7B5AC] mt-1">{tier.cadence}</div>
                </div>
                <ul className="space-y-2.5 pt-2 border-t border-white/10">
                  {tier.limits.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm text-[#F5FFF8]/90">
                      <Check className="w-4 h-4 text-[#00D084] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                to={tier.to}
                className={`inline-flex items-center justify-center px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors min-h-[44px] ${
                  tier.featured
                    ? 'bg-[#00D084] text-[#050807] hover:bg-[#00A86B]'
                    : 'bg-[#101B15] border border-white/15 text-[#F5FFF8] hover:border-[#00D084]/50'
                }`}
              >
                {tier.cta}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </PublicLayout>
  );
}

export function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ submitted: boolean; id: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, company, message }),
      });
      setSubmittedId(res.id);
      setName('');
      setEmail('');
      setCompany('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send inquiry.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-10">
        <div className="space-y-3">
          <p className="text-xs font-medium text-[#00D084]">Contact NEXORA MEET</p>
          <h1 className="font-display text-4xl font-bold tracking-tight">Get in touch with our team</h1>
          <p className="text-base text-[#A7B5AC]">
            Questions about LiveKit Cloud capacity, enterprise deployment, or security? Send us a message directly.
          </p>
        </div>

        {submittedId ? (
          <div className="bg-[#101B15] border border-[#00D084]/40 rounded-2xl p-8 space-y-4">
            <h2 className="font-display text-xl font-semibold text-[#00D084]">Message received</h2>
            <p className="text-sm text-[#A7B5AC]">
              Thank you for contacting NEXORA MEET. Your reference ID is <span className="font-mono text-[#F5FFF8]">{submittedId}</span>.
            </p>
            <button
              type="button"
              onClick={() => setSubmittedId(null)}
              className="px-4 py-2 rounded-lg bg-[#00D084] text-[#050807] text-sm font-semibold hover:bg-[#00A86B]"
            >
              Send Another Message
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-[#101B15] border border-white/10 rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <label className="block space-y-1.5 text-sm">
                <span className="text-[#F5FFF8] font-medium">Full Name</span>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#050807] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm text-[#F5FFF8] focus:outline-none focus:border-[#00D084]"
                />
              </label>
              <label className="block space-y-1.5 text-sm">
                <span className="text-[#F5FFF8] font-medium">Work Email</span>
                <input
                  type="email"
                  required
                  maxLength={160}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-[#050807] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm text-[#F5FFF8] focus:outline-none focus:border-[#00D084]"
                />
              </label>
            </div>

            <label className="block space-y-1.5 text-sm">
              <span className="text-[#F5FFF8] font-medium">Company or Team (Optional)</span>
              <input
                type="text"
                maxLength={80}
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="w-full bg-[#050807] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm text-[#F5FFF8] focus:outline-none focus:border-[#00D084]"
              />
            </label>

            <label className="block space-y-1.5 text-sm">
              <span className="text-[#F5FFF8] font-medium">Message</span>
              <textarea
                required
                rows={4}
                minLength={5}
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full bg-[#050807] border border-white/15 rounded-lg px-3.5 py-2.5 text-sm text-[#F5FFF8] focus:outline-none focus:border-[#00D084]"
              />
            </label>

            {error && <p className="text-sm text-red-400">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#00D084] text-[#050807] font-semibold text-sm hover:bg-[#00A86B] disabled:opacity-60 transition-colors min-h-[44px]"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        )}
      </div>
    </PublicLayout>
  );
}

export function FaqPage() {
  const faqs = [
    {
      q: 'Do guests need an account to join a meeting?',
      a: 'No. When the host enables Guest Access, anyone with a valid, non-revoked invitation link can enter their display name, check their camera and microphone in the lobby, and join after host admission.',
    },
    {
      q: 'Does NEXORA MEET record audio, video, or screen shares?',
      a: 'No. Recording, automatic archiving, and silent media capture are strictly excluded from NEXORA MEET by design.',
    },
    {
      q: 'How does NEXORA MEET support up to 100 participants?',
      a: 'Meetings route through LiveKit SFU with simulcast and adaptive streaming, rather than peer-to-peer mesh. The interface paginates a 3×3 default grid and subscribes to off-page participants as audio-only unless displayed, subject to your LiveKit Cloud plan capacity.',
    },
    {
      q: 'What happens if an invitation link is leaked?',
      a: 'Hosts can lock the meeting room immediately or click Revoke & Regenerate Invite inside the meeting room to invalidate prior invitation hashes and issue a new secret.',
    },
    {
      q: 'Why do you ask for camera and microphone permissions?',
      a: 'Browsers require explicit user consent before accessing your microphone, camera, or screen-sharing source. Media tracks are transmitted only while you remain in the active meeting and stop immediately when you leave.',
    },
  ];

  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <PublicLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-10">
        <div className="space-y-3">
          <p className="text-xs font-medium text-[#00D084]">Frequently Asked Questions</p>
          <h1 className="font-display text-4xl font-bold tracking-tight">Answers about rooms, security, and privacy</h1>
        </div>

        <div className="space-y-3">
          {faqs.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div key={item.q} className="bg-[#101B15] border border-white/10 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left font-display font-semibold text-base hover:bg-white/[0.02] transition-colors"
                >
                  <span>{item.q}</span>
                  <ChevronDown className={`w-4 h-4 text-[#A7B5AC] shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <div className="px-6 pb-5 text-sm text-[#A7B5AC] leading-relaxed border-t border-white/5 pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </PublicLayout>
  );
}

export function PrivacyPolicyPage() {
  return (
    <PublicLayout>
      <article className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-8">
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#00D084]">Privacy Policy</p>
          <h1 className="font-display text-4xl font-bold tracking-tight">NEXORA MEET Privacy Policy</h1>
          <p className="text-sm text-[#A7B5AC]">Effective Date: December 1, 2026</p>
        </div>

        <div className="space-y-6 text-sm text-[#A7B5AC] leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display text-lg font-semibold text-[#F5FFF8]">1. Strict No-Recording Policy</h2>
            <p>
              NEXORA MEET does not provide audio recording, video recording, screen-share recording, or automated media archiving. Real-time audio, video, and screen streams are processed solely in transit through LiveKit SFU for active meeting delivery and are never stored as media files.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg font-semibold text-[#F5FFF8]">2. Camera, Microphone, and Screen Permissions</h2>
            <p>
              When you enter a pre-join lobby or click Share Screen, your browser prompts for explicit permission to access your camera, microphone, or selected display surface. NEXORA MEET never silently captures audio or screens, and releases all local media tracks immediately when you mute, stop sharing, or leave the meeting.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg font-semibold text-[#F5FFF8]">3. Account Data and Opaque Identities</h2>
            <p>
              For registered users, we store your display name, email, and meeting history in Firebase Firestore with strict owner-only access rules. LiveKit participant tokens use opaque identifiers (such as <code className="text-[#F5FFF8]">usr_...</code> or <code className="text-[#F5FFF8]">gst_...</code>) and never include email addresses or personal credentials.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg font-semibold text-[#F5FFF8]">4. Invitation Security</h2>
            <p>
              Guest invitation links use high-entropy secrets whose SHA-256 cryptographic hashes are stored on the server. Plaintext invitation secrets are never saved in the database.
            </p>
          </section>
        </div>
      </article>
    </PublicLayout>
  );
}

export function TermsPage() {
  return (
    <PublicLayout>
      <article className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-8">
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#00D084]">Terms of Service</p>
          <h1 className="font-display text-4xl font-bold tracking-tight">NEXORA MEET Terms of Service</h1>
          <p className="text-sm text-[#A7B5AC]">Effective Date: December 1, 2026</p>
        </div>

        <div className="space-y-6 text-sm text-[#A7B5AC] leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display text-lg font-semibold text-[#F5FFF8]">1. Acceptable Use</h2>
            <p>
              You agree to use NEXORA MEET solely for lawful communication and collaboration. Harassment, unauthorized room disruption, automated spam, or attempts to bypass waiting rooms and invitation controls are prohibited and subject to participant removal and abuse reporting.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg font-semibold text-[#F5FFF8]">2. Host Responsibilities</h2>
            <p>
              Meeting hosts are responsible for managing invitation distribution, waiting-room admission, room locking, and participant moderation during active sessions.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg font-semibold text-[#F5FFF8]">3. Service Availability &amp; Capacity</h2>
            <p>
              Room capacity supports up to 100 participants subject to configured LiveKit infrastructure capacity, network bandwidth, and client device performance.
            </p>
          </section>
        </div>
      </article>
    </PublicLayout>
  );
}
