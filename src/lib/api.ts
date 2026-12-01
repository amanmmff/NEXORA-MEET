import { auth } from './firebase';

export interface IntegrationStatusResponse {
  ok: boolean;
  service: string;
  integrations: {
    firebase: {
      configured: boolean;
      projectId: string | null;
      databaseId: string;
    };
    livekit: {
      configured: boolean;
      missingVars: string[];
      hostConfigured: boolean;
      turnManagedByLiveKit: boolean;
      maxParticipantsConfiguredCap: number;
    };
  };
}

export class ApiError extends Error {
  status: number;
  code?: string;
  missingVars?: string[];

  constructor(message: string, status: number, code?: string, missingVars?: string[]) {
    super(message);
    this.status = status;
    this.code = code;
    this.missingVars = missingVars;
  }
}

async function getOptionalAuthHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  try {
    const token = await user.getIdToken();
    return { Authorization: `Bearer ${token}` };
  } catch {
    return {};
  }
}

export async function apiRequest<T>(
  url: string,
  options: RequestInit & { participantTicket?: string; inviteSecret?: string } = {}
): Promise<T> {
  const { participantTicket, inviteSecret, headers: customHeaders, ...rest } = options;
  const authHeader = await getOptionalAuthHeader();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...authHeader,
    ...(participantTicket ? { 'x-participant-ticket': participantTicket } : {}),
    ...(inviteSecret ? { 'x-invite-secret': inviteSecret } : {}),
    ...((customHeaders as Record<string, string>) || {}),
  };

  const response = await fetch(url, {
    ...rest,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      data?.error || `Request failed (${response.status})`,
      response.status,
      data?.code,
      data?.missingVars
    );
  }
  return data as T;
}

export function fetchIntegrationStatus(): Promise<IntegrationStatusResponse> {
  return apiRequest<IntegrationStatusResponse>('/api/health/integrations', { method: 'GET' });
}
