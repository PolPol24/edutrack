# EduTrack Android WebView App

Native Android WebView wrapper for the **EduTrack** web application, built with Kotlin and Jetpack Compose.

## Features

- **EduTrack Branding & Icon**: Uses the EduTrack web app icon (`public/edutrack-blue.png`) as the Android launcher icon (adaptive icon + all mipmap densities) and in-app brand badge.
- **Full EduTrack Web App Support**:
  - Session cookies & DOM storage (`localStorage` theme persistence).
  - Runtime camera permissions (`getUserMedia`) for Face Enrollment and Attendance scanning.
  - Multi-file upload chooser (`<input type="file">`) for Freshman Registration documents.
  - Authenticated file downloads via Android `DownloadManager`.
  - Local HTTPS (`mkcert` root CA + LAN self-signed certs) and HTTP support for local/campus servers.
  - Strictly scoped navigation (`EduTrackUrlGuard`) so users cannot browse external websites outside the configured EduTrack server.
- **Private Secret-Key URL Configuration**:
  - No visible URL bar or server switcher is shown to normal users.
  - The URL configuration field is locked behind the static secret key: `EduTrack2026_BSCS-3D`.
  - Automatically re-locks whenever the sheet is closed, a URL is saved, or the app moves to the background.

## Accessing Private URL Settings

1. In the top bar (or on the connection error screen), **long-press** the **EduTrack** logo/title — or **tap it 5 times** rapidly.
2. In the **Private Access** dialog, enter the static secret key:
   ```text
   EduTrack2026_BSCS-3D
   ```
3. Once unlocked, edit the **EduTrack Server URL** (or pick a quick preset), then tap **Save & Connect**.

## Building the APK

Open the `mobile/` folder in **Android Studio** (or build from the command line with Android SDK configured):

```powershell
cd mobile
.\gradlew.bat testDebugUnitTest
.\gradlew.bat assembleDebug
```

To build a release APK:

```powershell
cd mobile
.\gradlew.bat assembleRelease
```

The generated debug APK will be located at `mobile/app/build/outputs/apk/debug/app-debug.apk`.
