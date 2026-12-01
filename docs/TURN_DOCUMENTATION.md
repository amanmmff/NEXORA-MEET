# TURN & Network Connectivity Documentation

## Managed Infrastructure (Default)
NEXORA MEET delegates ICE candidate negotiation, STUN, TURN over UDP, TCP fallback, and TURN over TLS to **LiveKit Cloud** managed edge nodes.
- Clients never receive permanent TURN credentials.
- Short-lived LiveKit room tokens (15-minute TTL) include dynamic ICE/TURN session configuration provisioned by LiveKit at connection time.

## Self-Hosted TURN (Optional Future Configuration)
If deploying a self-hosted `coturn` cluster alongside self-hosted LiveKit:
1. Configure `use-auth-secret` and a high-entropy `static-auth-secret` inside `turnserver.conf` (never hardcode in application source).
2. Enable TLS (`tls-listening-port=5349`) with a valid Let's Encrypt / CA certificate (`cert`, `pkey`) for TURN over TLS (`turns:`).
3. Have LiveKit server generate short-lived HMAC-SHA1 ephemeral TURN REST credentials (`username = expiryTimestamp:identity`, `credential = base64(hmac_sha1(secret, username))`).
4. Restrict `denied-peer-ip` ranges in `coturn` to block SSRF into private RFC1918 and cloud metadata (`169.254.169.254`) addresses.
