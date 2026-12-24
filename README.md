# SkyHoops 3D (Basket-R)

**Play in a browser:** https://ravindu-aaryan.github.io/Basket-R/

A realistic 3D basketball shooting game for Android phones and Android TV. Shoot with your real body through the camera, with eight human players animated from real basketball motion capture, in a full arena.

## Download

Open the **Releases** page of this repo and download `SkyHoops3D.apk` from the **latest** release, then install it (allow "install unknown apps" for your browser/files app when asked).

## Play

- **Touch:** hold anywhere (or HOLD), and let go at the top of the jump, when the meter reaches the green. The meter follows the real shooting motion. A quick tap is a pump fake. Drag while holding to aim by hand.
- **Camera:** choose **Play with camera** and stand 2-3 m back. *Two hands* (default) is a real jump shot: hold the ball (real or imaginary) in both hands at your chest, bend your knees, push up and release above your head. Your player copies your motion live, and you get feedback on legs, finish and follow-through. Raising the ball and bringing it back down is a pump fake. *Hand flick* and *Grab* work close to the phone.
- **Remote / keyboard / gamepad:** OK, Enter, Space or A = hold and release the shot. D-pad = move. Menu = pause. Back = back.
- **Training (outdoor playground):** Form Shooting, Free Throws, Layups, Mid-Range, Spot-Up Threes and Open Court. Every shot shows your timing in milliseconds, arc and a coaching tip; each drill ends with stars, a shot chart and advice.
- **Courts:** Arena or Playground for every other mode.
- **Modes:** Around the World, Versus (AI opponent: Rookie, Pro, Legend), 60s Shootout, Free Shoot.
- **Graphics:** Auto adjusts to the device. Force Low/Med/High in the pause menu.

## Play on a TV

**Option 1 - Mirror your phone:** use Smart View / Cast screen / Miracast. The camera stays on the phone.

**Option 2 - Install on Android TV / Google TV:** install `SkyHoops3D.apk` on the TV (e.g. with the "Send Files to TV" app or `adb install`). It appears in the TV launcher as **SkyHoops 3D**.
- Plug a **USB webcam** into the TV, open the game and choose **Play with camera**. Place it so it sees you from the hips up, 2-3 m away.
- Not every TV exposes USB webcams to apps. If the TV supports `android.hardware.camera.external` it works; otherwise use Option 1.

## Project layout

- `game-src/` - game source (three.js modules). Build with `npm ci && npm run build`; this writes `game.js` into the app assets.
- `app/src/main/assets/game/` - the finished game: page, styles, 3D models, textures, motion data, MediaPipe. Works offline.
- `tools/art-pipeline/` - the Blender/Python scripts that built the players, crowd, court and animations.
- `app/src/main/java/.../MainActivity.kt` - full-screen WebView host and camera permission bridge.
- `.github/workflows/android.yml` - builds the APK on every push and publishes it to the `latest` release.

Builds are signed with the public key in `app/sideload.keystore`, so updates install over each other. Use your own private key for the Play Store.

## Credits

See `app/src/main/assets/game/CREDITS.txt`: Microsoft Rocketbox avatars (MIT), CMU motion capture database, three.js, MediaPipe, Teko and Inter fonts.
