# LiveKit SFU Setup Guide — NEXORA MEET

## 1. Create a LiveKit Cloud Project
1. Sign in to [LiveKit Cloud](https://cloud.livekit.io/) and create a new project (choose a United States region for low latency).
2. Copy your **WebSocket URL** (`wss://your-project.livekit.cloud`), **API Key**, and **API Secret**.

## 2. Configure Server Environment Variables
Add the following server-side variables (never prefix them with `VITE_`):
```env
LIVEKIT_URL="wss://your-project.livekit.cloud"
LIVEKIT_API_KEY="APIxxxxxxxxxxxx"
LIVEKIT_API_SECRET="xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
```

## 3. Configure LiveKit Webhooks
1. In LiveKit Cloud -> **Settings -> Webhooks**, add an endpoint pointing to:
   `https://<your-domain>/api/webhooks/livekit`
2. Select the same API key used by the server so `WebhookReceiver` verifies signatures cryptographically.
3. Events handled idempotently: `room_started`, `room_finished`, `participant_joined`, `participant_left`.

## 4. 100-Participant Scaling Notes
- Rooms enforce a hard backend cap of `100` participants (`maxParticipants <= 100`).
- Clients connect with `adaptiveStream: true`, `dynacast: true`, simulcast (`180p / 360p / 720p`), and visible-tile subscription control (default 3x3 page).
- Verify your LiveKit Cloud plan quota and run staged participant load testing before declaring 100-participant capacity operational.
