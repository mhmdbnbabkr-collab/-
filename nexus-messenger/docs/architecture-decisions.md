# Architecture decisions — NEXUS

## Approved baseline
- Android-first client: Flutter/Dart.
- Native radio integration: Kotlin through platform channels/Pigeon.
- Backend: NestJS + TypeScript as a modular monolith.
- Persistent backend data: PostgreSQL + Prisma.
- Local-first client persistence: encrypted local database; exact library and key lifecycle to be selected in the storage milestone.
- Offline communication: direct peer-to-peer in the first release; no mesh relay in MVP.

## Important constraints
- Android Bluetooth and Wi-Fi Direct behavior varies by device and OS version.
- Local discovery does not imply authorization; all peers must authenticate before accepting messages.
- Internet and local transports share a message envelope and deduplication identifier.
- Do not implement custom cryptography. Select a reviewed E2EE protocol/library after platform compatibility and maintenance review.
- Do not claim exactly-once delivery; use at-least-once delivery plus idempotent processing.
- This repository is a scaffold. It is not yet a production messenger.
