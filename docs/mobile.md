# Mobile: Capacitor shells and store release

The same `dist/` runs in a browser tab, as an installed PWA and inside the Capacitor shells for iOS and Android. Platform services sit behind `src/platform/platform.ts`; `main.ts` awaits `selectPlatform()` and only then loads the Capacitor code. The setup mirrors `../captain-blastroid/docs/mobile.md`, which has the long-form notes (LAN testing, PWA, save durability, device QA).

## What ships where

| Build | Content | Price |
|---|---|---|
| iOS and Android apps | The full game: 20 levels | Paid up front, USD 2.99. No in-app purchases, no ads |
| Web (GitHub Pages) | Zone 1 demo: levels 1-1 to 1-5. Later zones read "FULL GAME ON IOS AND ANDROID" | Free |

The demo is a build flag: `.github/workflows/pages.yml` sets `VITE_WEB_DEMO=1`. Release builds don't set it, and the native shell ignores it anyway (`demoLevelCount` in `src/ui/campaign.ts`). `?demo` previews it in dev.

The game collects nothing and makes no network requests. The privacy policy is `public/privacy.html`, linked from Settings → PRIVACY POLICY.

## Native projects

`capacitor.config.ts`: `appId: com.comedy302.plasmabricks` (302 Comedy LLC, Apple team `V9498DP3CU`; permanent once a build is uploaded), `webDir: dist`, system bars hidden, insets handled in CSS.

`ios/` and `android/` are committed. Phones are portrait-only (Info.plist / AndroidManifest); iPad rotates freely and the game letterboxes itself. iOS uses Swift Package Manager.

```sh
npm run build && npx cap sync          # copy dist/ + plugin config into both projects
npx cap run ios | android
CAP_ASSETS=1 npm run build             # re-render every launcher icon and splash from the sprites
```

`@capgo/native-purchases` is installed and wrapped (`Platform.store`) but nothing in the game calls it: the app is sold up front. It is there for a later paid pack, as in the sibling.

Toolchain on the dev Mac: Android SDK at `/opt/homebrew/share/android-commandlinetools`, and Capacitor 8 needs JDK 21+ (`brew --prefix openjdk`); `tools/release/android.sh` sets `JAVA_HOME` itself, and `android/local.properties` holds `sdk.dir`.

## Store release

**Builds**
- Android: `tools/release/android.sh` → `android/app/build/outputs/bundle/release/app-release.aab`, signed with the upload key at `~/keystores/plasmabricks-upload.jks`. Its passwords are in `android/local.properties` (gitignored) as `RELEASE_*`. **Back up both.** Play App Signing holds the real signing key, so a lost upload key can be reset.
- iOS: `set -a; . ./.env.local; set +a; tools/release/ios.sh` archives, signs and uploads to App Store Connect with the API key in `~/.appstoreconnect/private_keys` (`--no-upload` stops after the export). The app record has to exist first.
- Bump `versionCode` (Android) and `CURRENT_PROJECT_VERSION` (iOS) for every upload.

**Listing:** copy, category, rating answers and review notes are in `store/listing.md`.
- `node tools/release/screenshots.mjs` (against `npx vite --port 5134`) regenerates `store/screenshots/` for both stores; `node tools/release/feature-graphic.mjs` composes the Play feature graphic.
- `node tools/release/asc-listing.mjs` fills the App Store listing; `node tools/release/asc-screenshot-set.mjs ios APP_IPHONE_67` and `… ipad APP_IPAD_PRO_3GEN_129` upload the screenshots. `node tools/release/asc-price.mjs 2.99` sets the price and turns on every territory. None of them submits anything.

**Free download codes**
- App Store: App Store Connect → the app → Promo Codes. 100 codes per version, available once the version is approved; each is redeemed in the App Store and is good for 28 days.
- Play: Play Console → Monetize → Promo codes. Up to 500 per quarter for a paid app, available once the app is published.

**Where it isn't sold**
- App Store: every territory except China mainland (new apps there need a security assessment and an AIGC filing first).
- Play: 173 countries. A paid app can't target "Rest of World", China, Cuba, Iran or Sudan.
- Play's store images are declared as AI-generated (the art is drawn in code by Claude).

**Accounts**
- Play Console is the 302 Comedy organization account (Chrome profile signed in as the 302 Comedy address). Selling a paid app needs a merchant (payments) profile on it.
- App Store Connect is under the personal Apple ID (the other Chrome profile). Selling a paid app needs the Paid Apps agreement, with tax and banking, to be active.

## Ad attribution (Android only)

The Android app carries Meta's SDK (`com.facebook.android:facebook-core`, in `android/app/build.gradle`) so Instagram and Facebook ads can see installs. The game logs no events of its own: the SDK reports installs, app opens and session time automatically, with the advertising ID. For Plasmabricks, an install from Play is a purchase, so the install event is the sale. iOS and the web build have no SDK, so their privacy answers are unchanged. The privacy policy (`public/privacy.html`) and the Play answers (`store/listing.md`) describe it.

Google App campaigns need no code: link Play Console to the Google Ads account and Play installs are counted.

**Before a release build**
1. In Meta for Developers, create an app (type Business) for the game, add the Android platform with package name `com.comedy302.plasmabricks` and class name `com.comedy302.plasmabricks.MainActivity`, and link it to the ad account in Business Settings.
2. Put the App ID (Settings → Basic) and Client Token (Settings → Advanced) in `android/app/src/main/res/values/strings.xml`. Both are public values that ship inside the app. A release build stops with an error while they are placeholders.
3. Bump `versionCode`, build with `tools/release/android.sh`, and check in Meta's Events Manager that a test install shows up.
4. Publish the updated privacy policy (merge to `main`, which deploys Pages) and update Play Data safety, the Advertising ID declaration and the description in the same release.
