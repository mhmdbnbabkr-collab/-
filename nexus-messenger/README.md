# NEXUS Messenger

Android-first messaging platform with Internet, Bluetooth and Wi-Fi Direct communication.

## Repository layout
- `mobile/`: Flutter application and Android-native Kotlin integration.
- `backend/`: NestJS modular monolith and Prisma schema.
- `shared/`: protocol and API contracts.
- `infrastructure/`: local development services.
- `docs/`: architecture and implementation decisions.

## Prerequisites
- Node.js 20 LTS or newer
- npm 10+
- Flutter stable (Dart version compatible with installed Flutter)
- Android Studio + Android SDK
- Docker Desktop or Docker Engine with Compose

## Local backend setup
1. Copy `.env.example` to `backend/.env` and adjust values.
2. Start PostgreSQL: `docker compose up -d postgres`
3. `cd backend && npm install`
4. `npx prisma generate`
5. `npx prisma migrate dev --name init`
6. `npm run start:dev`

Backend listens on `http://localhost:3000`.

## Mobile setup
The `mobile/` directory is a Flutter package. From that directory run:
`flutter pub get`
`flutter run`

For a real Android device, set the API base URL to the development machine's LAN IP; `localhost` on a phone means the phone itself.

## Current status
This is a foundation scaffold, not a production-ready messenger. Internet messaging, cryptographic protocol integration, Bluetooth, Wi-Fi Direct, QR pairing and synchronization are intentionally implemented in later milestones and must be tested on physical devices.
