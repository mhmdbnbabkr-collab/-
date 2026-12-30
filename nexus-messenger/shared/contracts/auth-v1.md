# auth-v1 API Contract

Base path: `/api/v1`

## Public Endpoints (Rate-Limited)
- `POST /auth/register` — Creates user, profile, initial device, optional `IDENTITY_PUBLIC` key, and session.
- `POST /auth/login` — Authenticates by `username`, `email`, or `phone` (`identifier`), upserts device, creates session.
- `POST /auth/refresh` — Verifies opaque `refreshToken` (SHA-256 lookup), **rotates** it atomically, invalidating the old token.
- `POST /auth/otp/request` — Generates CSPRNG 6-digit OTP challenge (stored hashed only).
- `POST /auth/otp/verify` — Verifies OTP with attempt limit enforcement.

## Authenticated Endpoints (`Authorization: Bearer <accessToken>`)
- `GET /auth/me` — Returns user, profile, `currentDeviceId`, `currentSessionId`.
- `POST /auth/logout` — Revokes current session.
- `POST /auth/logout-all` — Revokes all active sessions for user.
- `GET /users/me` — Gets authenticated user profile.
- `PATCH /users/me` — Updates `displayName`, `bio`, `statusText`, `lastSeenVisibility`, `readReceiptsEnabled`.
- `GET /users/search?q=<prefix>` — Searches active users by username prefix (excludes blocked users).
- `GET /devices` — Lists user's registered devices and active session counts.
- `POST /devices` — Registers an additional device.
- `POST /devices/:deviceId/keys` — Uploads/rotates **public** device keys (`IDENTITY_PUBLIC`, `SIGNED_PREKEY`, `ONE_TIME_PREKEY`). Rejects private key headers.
- `GET /devices/users/:userId/keys` — Retrieves active public key bundles for E2EE session setup.
- `DELETE /devices/:deviceId` — Revokes device, all its active sessions, and marks keys inactive atomically.

## Security Rules
- Never send or store private encryption keys on the backend.
- Refresh tokens are opaque 48-byte CSPRNG strings stored as SHA-256 hashes only.
- Passwords use `scrypt` (N=16384, r=8, p=1) with 16-byte random salt and `timingSafeEqual`.
- Every protected request validates JWT signature **and** checks active non-revoked `DeviceSession`, `Device`, and `User`.
