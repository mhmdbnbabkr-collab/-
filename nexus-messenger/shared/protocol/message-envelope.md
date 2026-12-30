# NEXUS Message Envelope (draft)

Every transport carries the same logical envelope. The payload must be encrypted on the sender device before leaving the device.

Required fields:
- `protocolVersion`: supported protocol version.
- `messageId`: globally unique UUID used for deduplication.
- `conversationId`: conversation identifier.
- `senderDeviceId`: authenticated sending device.
- `createdAt`: sender timestamp; receiver also records local receive time.
- `kind`: message content kind.
- `ciphertext`: opaque encrypted bytes.

Transport metadata (RSSI, route, retry count) must not be treated as trusted message content. Define a canonical binary encoding and signature rules before interoperability work begins.
