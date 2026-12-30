# المرحلة 15: النشر والإطلاق (Deployment & Release Runbook)

## 1. المتطلبات قبل الإطلاق
- دمج ملفات Prisma patches (`schema-phase5-6-patch.prisma`, `schema-phase10-patch.prisma`, `schema-phase11-patch.prisma`, `schema-phase12-patch.prisma`, `schema-phase13-patch.prisma`) في `backend/prisma/schema.prisma` وتوليد Migration رسمي.
- تسجيل الوحدات الجديدة في `AppModule`: `PairingModule`, `GroupsModule`, `MediaModule`, `StickersModule`, `CallsModule`, `StatusesModule`.
- ضبط المتغيرات السرية في بيئة التشغيل (دون رفع أي أسرار إلى Git).
- إكمال ربط مكتبة Double Ratchet / X3DH المدققة في `e2ee_engine.dart` قبل الإطلاق التجاري.

## 2. خطوات التشغيل
1. تشغيل قاعدة البيانات والخدمات عبر `deploy/docker-compose.prod.yml` خلف `nginx`.
2. تنفيذ `./scripts/migrate-and-verify.sh`.
3. فحص `/health` والتأكد من عمل WebSocket (`/socket.io/`) وREST API (`/api/`).
4. جدولة `./scripts/backup-postgres.sh` والتحقق من ملفات `.sha256`.

## 3. ما لم يُنفّذ في هذه الجلسة (شفافية الإطلاق)
- لم يتم تشغيل `docker compose` أو `pg_dump` أو `jest` أو `flutter test` داخل بيئة الجلسة.
- بناء حزمة Android الموقّعة (`.aab` / `.apk`) واختبار الأجهزة الفعلية العشرة يجب أن يتم في CI/CD أو على أجهزة Android حقيقية.
