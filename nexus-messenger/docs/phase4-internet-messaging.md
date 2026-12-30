# المرحلة 4: نظام المحادثات عبر الإنترنت (Internet Messaging & WebSocket)

## ما تم بناؤه في هذه المرحلة
- **تحديث مخطط قاعدة البيانات (`backend/prisma/schema.prisma`)**:
  - إضافة `ConversationRole` (`OWNER`, `ADMIN`, `MEMBER`) و`lastReadSequence` و`mutedUntil` إلى `ConversationMember`.
  - إضافة `sequenceNumber` متسلسل تصاعدياً لكل محادثة (`@@unique([conversationId, sequenceNumber])`) إلى `Message` لتمكين الترتيب والمزامنة بعد الانقطاع.
  - إضافة `replyToId` (رد على رسالة)، و`editedAt`، و`deletedAt` (حذف منطقي مع تصفير `ciphertext`).
  - إضافة نموذج `MessageReceipt` لتسجيل تأكيد `DELIVERED` و`READ` لكل جهاز مستقبِل بشكل منفصل عن قبول الخادم (`ACCEPTED`).
  - إصلاح المفتاح الأساسي المركّب في `BlockedUser` (`@@id([blockerId, blockedId])`) و`ConversationMember` (`@@id([conversationId, userId])`).
- **وحدة المحادثات (`src/modules/conversations/`)**:
  - إنشاء/إعادة استخدام المحادثة الفردية (مع منع مراسلة النفس والمحظورين).
  - إنشاء المجموعات مع تعيين المنشئ `OWNER`، وإدارة الأعضاء بصلاحيات تُفرض في الـ Backend فقط.
  - سرد المحادثات مع حساب `unreadCount` وآخر رسالة مشفرة.
  - توفير `assertMembership()` المشترك بين REST وWebSocket.
- **وحدة الرسائل (`src/modules/messages/`)**:
  - `sendMessage`: منع التكرار (`clientMessageId` Idempotency)، رفض إعادة استخدام المعرف بين محادثتين مختلفتين، التحقق من حجم الحزمة (64 KiB كحد أقصى للرسالة النصية المضمّنة)، تعيين `sequenceNumber` ذرياً، وحفظ `ciphertext` فقط دون نص مكشوف.
  - `listMessages`: يدعم التصفح التاريخي (`beforeSequence`) ومزامنة التعويض بعد الانقطاع (`afterSequence`).
  - `recordReceipt`: تسجيل `DELIVERED`/`READ` لكل جهاز مع ترقية حالة الرسالة أحادية الاتجاه (لا تهبط `READ` إلى `DELIVERED`).
  - `deleteMessage`: حذف منطقي مع مسح بايتات النص المشفر.
- **بوابة WebSocket (`src/infrastructure/websocket/`)**:
  - `WsAuthService`: التحقق من توقيع JWT ونشاط الجلسة والجهاز في قاعدة البيانات عند المصافحة.
  - `NexusGateway` (مساحة `/ws`): الانضمام للمحادثات (مع فحص العضوية)، `message:send`، `message:ack`، `typing:start/stop`، وإرسال `message:new` و`message:receipt` و`message:deleted`.
- **العقد المشترك والاختبارات والجوال**:
  - `shared/contracts/messaging-v1.md`
  - `mobile/lib/features/conversations/models/messaging_models.dart`
  - `mobile/lib/communication/internet/messaging_transport.dart`
  - اختبارات Jest: `conversations.service.spec.ts` و`messages.service.spec.ts`.

## تشغيل المرحلة على جهازك المحلي
```bash
cd backend
npm install
npx prisma generate
npx prisma migrate dev --name phase4_internet_messaging
npm run test
npm run build
npm run start:dev
```
الـ WebSocket متاح على: `ws://localhost:3000/ws` (باستخدام Socket.IO v4).
