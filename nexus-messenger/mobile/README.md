# NEXUS Android client

This is the Flutter source package. If the Android platform wrapper is not present in your local checkout, generate it from this directory with:

```bash
flutter create --platforms=android .
```

Then keep the NEXUS Kotlin integration files under `android/app/src/main/kotlin/` and configure the Android application ID to `com.nexus.messenger`.

Run `flutter pub get` and `flutter run` after installing the Android SDK and accepting its licenses.
