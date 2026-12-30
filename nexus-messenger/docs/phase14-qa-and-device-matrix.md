# المرحلة 14: مصفوفة الاختبارات والجودة (QA & Device Test Matrix)

## 1. اختبارات الوحدة والتكامل (Automated)
- Backend (`jest`): اختبارات `auth`, `devices`, `conversations`, `messages`, `pairing`, و`groups` (RBAC).
- Mobile (`flutter test`): اختبارات `SmartRoutingEngine`, `BleFramer`, `SyncEngine`, و`ChunkedUploadPlanner`.

## 2. اختبارات الأمان (Security Checklist)
- التحقق من عدم تخزين `raw nonce` أو كلمات مرور أو مفاتيح خاصة في قاعدة البيانات أو السجلات.
- التحقق من رفض إعادة استخدام رموز `QR Pairing` (`409 Conflict`).
- التحقق من رفض رفع الملفات غير المسموحة أو فشل فحص `SHA-256`.
- التحقق من فرض الصلاحيات في `GroupsService` و`StatusesService` على الخادم وليس في الواجهة فقط.

## 3. اختبارات الأجهزة الفعلية (10 سيناريوهات إلزامية)
1. جهازان Android متوافقان مع فحص `BleCapabilities` و`WifiCapabilities`.
2. إرسال رسالة عبر الإنترنت مع تأكيد `SENT` ثم `DELIVERED`.
3. إرسال رسالة عبر BLE مع التحقق من التجزئة `MTU` وإعادة التجميع.
4. إرسال رسالة عبر Wi-Fi Direct / LAN مع التحقق من سلامة الملف.
5. قطع الاتصال أثناء الإرسال وبقاء الرسالة في `Offline Queue`.
6. إعادة الاتصال واستكمال الإرسال بـ `Backoff`.
7. منع التكرار عبر `(senderDeviceId, idempotencyKey)`.
8. التحقق من عدم ظهور النص الأصلي في PostgreSQL.
9. اختبار `QR Pairing` (انتهاء الصلاحية + منع إعادة الاستخدام).
10. اختبار التخزين المحلي المشفر وإدارة المساحة.

ملاحظة: لم يتم تشغيل أوامر `jest` أو `flutter test` داخل هذه الجلسة؛ يجب تنفيذها في بيئة التطوير قبل اعتماد الإطلاق.
