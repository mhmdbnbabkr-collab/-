# المرحلة 3: المصادقة وهوية الأجهزة (Authentication & Device Identity)

## ما تم بناؤه في هذه المرحلة
- **تحديث مخطط قاعدة البيانات (`backend/prisma/schema.prisma`)**:
  - توسيع `User` بحقول البريد/الهاتف/تجزئة كلمة المرور/التحقق/التفعيل.
  - إضافة `Profile` (النبذة، الصورة، الحالة، إعدادات الخصوصية).
  - توسيع `Device` ببصمة الجهاز، حالة الإلغاء، إصدار التطبيق والنظام، وربطه بالمفاتيح والجلسات.
  - إضافة `DeviceKey` (المفاتيح العامة فقط: `IDENTITY_PUBLIC`, `SIGNED_PREKEY`, `ONE_TIME_PREKEY`).
  - إضافة `DeviceSession` لإدارة جلسات كل جهاز وتدوير الـ Refresh Tokens.
  - إضافة `OtpChallenge` للتحقق مع حد أقصى للمحاولات وانتهاء الصلاحية.
  - إضافة `BlockedUser` و`AuditLog`.
  - مواءمة `Message` بإضافة `senderDeviceId` و`protocolVersion`.
- **خدمات الأمان والمصادقة**:
  - `PasswordService`: تجزئة `scrypt` بملح عشوائي 16 بايت ومقارنة `timingSafeEqual` (دون إضافات C++ قد تفشل أثناء التثبيت).
  - `TokenService`: إصدار JWT Access Tokens (`HS256`) + Refresh Tokens عشوائية 48 بايت تُخزَّن كتجزئة SHA-256 فقط + توليد OTP بـ CSPRNG.
  - `JwtAuthGuard`: حارس عام يختبر توقيع JWT **ويتحقق من قاعدة البيانات** أن الجلسة والجهاز والمستخدم نشطون وغير ملغَين.
- **وحدات Backend المكتملة**:
  - `src/modules/auth/` (`register`, `login`, `refresh`, `logout`, `logout-all`, `otp/request`, `otp/verify`, `me`).
  - `src/modules/devices/` (`GET /devices`, `POST /devices`, `POST /devices/:id/keys`, `GET /devices/users/:userId/keys`, `DELETE /devices/:id`).
  - `src/modules/users/` (`GET /users/me`, `PATCH /users/me`, `GET /users/search`).

## خطوات التشغيل على جهازك المحلي
```bash
cp .env.example backend/.env
# عدّل JWT_ACCESS_SECRET و POSTGRES_PASSWORD في backend/.env
docker compose up -d postgres
cd backend
npm install
npx prisma generate
npx prisma migrate dev --name phase3_auth_and_devices
npm run test
npm run build
npm run start:dev
```
ثم افتح توثيق OpenAPI التفاعلي على: `http://localhost:3000/api/docs`.

## قيود حالية / غير مكتملة في هذه المرحلة
- إرسال OTP عبر SMS/Email الفعلي غير موصول بمزود خارجي بعد (في وضع التطوير يُطبع في الـ Logger فقط ولا يُعاد في الـ Response).
- تكامل `flutter_secure_storage` / Android Keystore الفعلي في تطبيق Flutter لم يُختبر على جهاز Android بعد.
- المراسلة عبر الإنترنت (WebSocket Gateway) هي المرحلة التالية (المرحلة 4).
