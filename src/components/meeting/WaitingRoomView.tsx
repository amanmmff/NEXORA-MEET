import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../../lib/api';

interface WaitingRoomViewProps {
  meetingId: string;
  meetingTitle: string;
  participantTicket: string;
  onAdmitted: () => void;
  onCancel: () => void;
}

export function WaitingRoomView({
  meetingId,
  meetingTitle,
  participantTicket,
  onAdmitted,
  onCancel,
}: WaitingRoomViewProps) {
  const [status, setStatus] = useState<'waiting' | 'rejected' | 'removed' | 'ended'>('waiting');

  useEffect(() => {
    let active = true;

    async function pollStatus() {
      try {
        const res = await apiRequest<{
          status: 'waiting' | 'admitted' | 'rejected' | 'removed' | 'left';
          meetingStatus: string;
        }>(`/api/meetings/${meetingId}/join-status`, {
          method: 'GET',
          participantTicket,
        });
        if (!active) return;
        if (res.meetingStatus === 'ended' || res.meetingStatus === 'expired') {
          setStatus('ended');
          return;
        }
        if (res.status === 'admitted') {
          onAdmitted();
          return;
        }
        if (res.status === 'rejected' || res.status === 'removed') {
          setStatus(res.status);
        }
      } catch {
        // Retry on next tick
      }
    }

    void pollStatus();
    const timer = setInterval(pollStatus, 2500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [meetingId, participantTicket, onAdmitted]);

  return (
    <div className="min-h-screen bg-[#050807] text-[#F5FFF8] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-[#101B15] border border-white/10 rounded-2xl p-8 text-center space-y-6">
        {status === 'waiting' ? (
          <>
            <div className="w-12 h-12 rounded-xl bg-[#00D084]/15 border border-[#00D084]/30 text-[#00D084] flex items-center justify-center mx-auto">
              <Clock className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-2xl font-bold">Waiting for Host Approval</h1>
              <p className="text-sm text-[#A7B5AC]">
                You are in the waiting room for <span className="text-[#F5FFF8] font-medium">{meetingTitle}</span>. You will enter automatically as soon as the host admits you.
              </p>
            </div>
            <button
              type="button"
              onClick={onCancel}
              className="px-5 py-2.5 rounded-lg border border-white/15 text-sm text-[#A7B5AC] hover:text-[#F5FFF8] min-h-[44px]"
            >
              Leave Waiting Room
            </button>
          </>
        ) : (
          <>
            <div className="w-12 h-12 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-2xl font-bold">
                {status === 'ended' ? 'Meeting Ended' : 'Entry Not Approved'}
              </h1>
              <p className="text-sm text-[#A7B5AC]">
                {status === 'ended'
                  ? 'This meeting has been ended by the host.'
                  : 'The host declined your request to join this meeting.'}
              </p>
            </div>
            <Link
              to="/"
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#00D084] text-[#050807] font-semibold text-sm min-h-[44px]"
            >
              Return Home
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
