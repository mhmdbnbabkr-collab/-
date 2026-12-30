# تقرير مواءمة NEXUS Messenger مع الوثيقة الرئيسية (الإصدار 1.0)

## ما تمت مواءمته في `nexus-messenger-release-v1.3-aligned.zip`
1. **قاعدة البيانات (`backend/prisma/schema.prisma`):** إضافة الجداول الناقصة من القسم 15 (`Contacts`, `BlockedUsers`, `Notifications`, `Reports`, `AuditLogs`) و`NotificationType`/`ReportStatus` دون تكرار أو حذف أي جدول.
2. **إشارات المكالمات (`nexus.gateway.ts`):** إضافة معالج `call:signal` لتمرير `offer` / `answer` / `ice-candidate` بين المستخدمين عبر WebSocket.
3. **طبقات Android الأصلية (Kotlin):** إضافة `LanSocketEngine.kt` (LAN)، و`WifiDirectManager.kt` (Wi-Fi Direct)، و`BleTransportManager.kt` (BLE Scan) منفصلة كما ينص القسم 7.
4. **CI/CD والربط مع GitHub:** الإبقاء على `.github/workflows/build-apk.yml` (بناء APK + GitHub Releases على `v*`) و`.github/workflows/backend-health.yml`.

## ما يتطلب تنفيذاً/تحققاً خارج هذه الجلسة قبل الإطلاق التجاري
- ربط مكتبة Double Ratchet / X3DH مدققة داخل `e2ee_engine.dart` (لا تزال الدوال الحساسة ترمي `UnimplementedError`).
- استكمال بناء شاشات Flutter الثلاثين (القسم 4) وربطها بمستودعات البيانات الفعلية.
- تشغيل `npx prisma migrate dev` ثم `npm test` و`flutter test` واختبارات الأجهزة الفعلية العشرة.
