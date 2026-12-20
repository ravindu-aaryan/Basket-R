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

**Option 1 - Mirror your phone:** use Smart View / Cast screen / Miracast. The camera stays on the phone.

**Option 2 - Install on Android TV / Google TV:** install `SkyHoops3D.apk` on the TV (e.g. with the "Send Files to TV" app or `adb install`). It appears in the TV launcher as **SkyHoops 3D**.
- Plug a **USB webcam** into the TV, open the game, press **Menu** (or ☰), choose **Enable Camera Throw** and allow the camera. Place the webcam so it sees you from the chest up.
- Remote: **D-pad** moves the player, **OK** holds/releases the shot meter, **Menu** (or Play/Pause) opens the menu, **Back** closes menus.
- Not every TV exposes USB webcams to apps. If the TV supports `android.hardware.camera.external` it works; otherwise use Option 1.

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
