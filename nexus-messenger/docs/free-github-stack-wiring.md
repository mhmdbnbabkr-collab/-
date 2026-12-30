# ربط المشروع بالمكدس المجاني عبر GitHub

هذا الدليل يوضح ربط **NEXUS Messenger** (من `nexus-messenger-release-v1.1-ci.zip`) بالخدمات المجانية دون تغيير كود المشروع الأساسي:

1. **GitHub Actions (البناء والإصدارات):**
   - الملف `.github/workflows/build-apk.yml` يبني `app-release.apk` ويفحص `backend/` تلقائياً.
   - عند رفع Tag بصيغة `v*` (مثلاً `v1.1.0`) يُرفق الـ APK تلقائياً في **GitHub Releases**.
   - الملف `.github/workflows/backend-health.yml` يفحص `/health` لأي رابط نشر مجاني (مثل Render) يدوياً من تبويب **Actions**.

2. **قاعدة البيانات المجانية (PostgreSQL):**
   - أنشئ قاعدة بيانات على Neon أو Supabase وانسخ `DATABASE_URL` إلى **GitHub Secrets / Environment Variables** في منصة الاستضافة.

3. **خادم Backend المجاني (NestJS + WebSocket):**
   - اربط المستودع بـ Render أو Koyeb مع ضبط `DATABASE_URL` و`JWT_SECRET` (لا تضع الأسرار داخل الملفات).
