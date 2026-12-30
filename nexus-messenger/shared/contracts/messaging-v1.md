# messaging-v1 API & WebSocket Contract

## REST Endpoints (`/api/v1`)
All endpoints require `Authorization: Bearer <accessToken>` and enforce conversation membership on the backend.

### Conversations
- `POST /conversations/direct` — `{ peerUserId }` (idempotent: reuses existing DIRECT chat; blocks self & blocked users).
- `POST /conversations/group` — `{ title, memberIds[] }` (creator becomes `OWNER`).
- `GET /conversations?limit=30` — Lists user's conversations with `unreadCount` and latest encrypted envelope.
- `GET /conversations/:conversationId` — Details & members (members only).
- `POST /conversations/:conversationId/members` — Add members (`OWNER`/`ADMIN` only).
- `DELETE /conversations/:conversationId/members/:userId` — Remove member (`OWNER`/`ADMIN`) or leave (`self`).

### Messages
- `POST /conversations/:conversationId/messages` — `{ clientMessageId, kind?, ciphertextBase64, protocolVersion?, replyToId? }`
  - Idempotent by `clientMessageId`. Returns `{ ..., deduplicated: true }` on retries.
  - Inline ciphertext limit: `65,536` bytes.
- `GET /conversations/:conversationId/messages?afterSequence=<n>&limit=50` — Reconnection catch-up sync (ascending).
- `GET /conversations/:conversationId/messages?beforeSequence=<n>&limit=50` — History pagination (oldest-first window).
- `POST /messages/:messageId/receipts` — `{ status: "DELIVERED" | "READ" }`. Updates per-device `MessageReceipt` and advances `Message.state` monotonically.
- `DELETE /messages/:messageId` — Soft-deletes message (sender or group `OWNER`/`ADMIN`), wiping ciphertext bytes.

## WebSocket Gateway (Socket.IO namespace `/ws`)
Handshake auth: `auth: { token: "<accessToken>" }` or `Authorization: Bearer <accessToken>`.

### Client -> Server Events
- `conversation:join` `{ conversationId }`
- `conversation:leave` `{ conversationId }`
- `message:send` `{ conversationId, clientMessageId, kind?, ciphertextBase64, protocolVersion?, replyToId? }`
- `message:ack` `{ messageId, status: "DELIVERED" | "READ" }`
- `typing:start` `{ conversationId }`
- `typing:stop` `{ conversationId }`

### Server -> Client Events
- `connection:ready` `{ userId, deviceId, timestamp }`
- `connection:error` `{ message }`
- `message:new` `SerializedMessage`
- `message:receipt` `{ messageId, conversationId, userId, deviceId, status, messageState, deliveredAt, readAt }`
- `message:deleted` `{ id, conversationId, deletedAt }`
- `typing:update` `{ conversationId, userId, deviceId, isTyping }`
