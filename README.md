# SkyHoops 3D (Basket-R)

A 3D basketball shooting game for Android. Use your phone's camera to shoot with real hand motions (MediaPipe hand tracking), pick from six 3D human players, and mirror/cast to a TV.

## Download

Open the **Releases** page of this repo and download `SkyHoops3D.apk` from the **latest** release, then install it (allow "install unknown apps" for your browser/files app when asked).

## Play

- Tap **📷 Enable Camera Throw** and allow camera access.
  - **Upward Shoot:** lower your hand to load the ball, flick it up through the green release line.
  - **Grab & Release:** close your fist or pinch to hold the ball, open your hand to shoot.
- Touch/mouse: hold the **SHOOT** button (or drag on the court) and release on the green zone.
- **🧑 Players** opens the character picker (Jay, Marcus, Sofia, Aarav, Liam, Mei). Your pick is remembered.
- Modes: Around the World, 60-second contest, free shootaround.

## Play on a TV

Use your phone's screen mirroring (Smart View / Cast screen / Miracast). The camera stays on the phone, so stand in front of the phone and watch the TV. A native Android TV launcher is planned next.

## Project layout

- `app/src/main/assets/game/` - the game (HTML/JS, bundled Three.js, MediaPipe Hands, fonts, Tailwind CSS). Works offline.
- `app/src/main/java/com/skyhoops/game/MainActivity.kt` - full-screen WebView host, camera permission bridge, serves assets over a secure origin.
- `.github/workflows/android.yml` - builds the APK on every push and publishes it to the `latest` release.

## Build locally

Android Studio: open this folder and run the `app` configuration. Or with Gradle 8.9+, JDK 17 and the Android SDK: `gradle assembleDebug`.

## Rebuilding the Tailwind CSS (only if you change classes in the HTML)

```
npm i tailwindcss@3.4.17
echo '@tailwind base;@tailwind components;@tailwind utilities;' > in.css
npx tailwindcss --content app/src/main/assets/game/index.html -i in.css -o app/src/main/assets/game/tailwind.css --minify
```
