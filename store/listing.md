# Store listing: Plasmabricks 1.0.0

Copy for App Store Connect and the Play Console. Limits are in brackets.

| | |
|---|---|
| Publisher | 302 Comedy LLC |
| Bundle id / application id | `com.comedy302.plasmabricks` |
| Price | Paid up front: USD 2.99 (tier equivalents elsewhere). No in-app purchases, no ads. Free copies go out as store promo codes (see `docs/mobile.md` → "Free download codes"). |
| Category | Games → Action, secondary Casual (the App Store has no Arcade subcategory; on Play: Arcade) |
| Privacy policy URL | `https://kaiserleib.github.io/plasmabricks/privacy.html` |
| Data collected | Meta SDK on iOS and Android for ad install measurement. See "Privacy answers" below. |
| Ads | No |
| Devices | iPhone and iPad (universal; iPad rotates freely and letterboxes); Android phones, portrait |

## Name [30]
Plasmabricks

## Subtitle (App Store) [30]
Brick-breaker in living plasma

## Short description (Play) [80]
A neon brick-breaker where your paddle breathes plasma that carries the ball.

## Promotional text (App Store) [170]
The plasma is a real fluid simulation. Blow the ball back up with the jet, pull a stray one home with the intake, and keep it off the paddle to build the combo.

## Keywords (App Store) [100]
brick breaker,breakout,arcade,pixel,retro,neon,synthwave,vaporwave,fluid,paddle,ball,offline,blocks

## Description [4000]
Plasmabricks is a brick-breaker where the paddle breathes plasma. The plasma is a real fluid: it swirls, curls around the bricks and carries the ball. You don't just bounce the ball, you steer the weather it flies through.

ONE THUMB
Drag anywhere to move the paddle. Push up to fire the jet and blow the ball back into the bricks. Pull down to run the intake and drag a stray ball home. That's the whole control scheme, and it takes a while to master.

THE PLASMA IS THE GAME
A full jet under a falling ball turns it around before it ever touches the paddle. Your combo only resets on a paddle touch, so keeping the ball in the air is how big scores happen. The jet drains your reserve, so every save is a decision. Bricks block the flow too: open a channel and the current follows it.

TWENTY LEVELS, FOUR ZONES, FOUR CORES
Sunset Strip. Chrome Lagoon. Laser Bazaar. Midnight Mainframe. Each zone has its own look, its own song and a new idea: vents that blow the ball across the field, vortices that bend its path, bumpers, bombs, prisms that split the ball. Each ends in a core, a machine that fights back through the plasma.

CAPSULES THAT DRIFT
Multiball, wide paddle, overcharge, barrier, slow, fire, catch and extra lives fall from broken bricks and float on the current. Blow one back up or pull it in.

THREE STARS A LEVEL
Clear it. Beat the star score. Clear it without losing a life.

NO NONSENSE
- Pay once. No ads, no in-app purchases, no accounts.
- Plays offline.
- Portrait, one thumb, with haptics.
- Hand-made pixel art over glowing plasma, and a hypnotic house soundtrack synthesised as you play.

## What's new (1.0.0)
First release.

## Review notes (App Store)
Purpose and audience: Plasmabricks is a single-player arcade brick-breaker for phones and tablets. It is entertainment only. The player moves a paddle, bounces a ball into bricks, and steers the ball with a simulated fluid ("plasma") that the paddle blows or pulls.

Access: No account, login or setup. Launch the app and tap PLAY. Drag anywhere to move the paddle; tap to serve; push the thumb up for the jet, pull down for the intake. Levels open one at a time as the one before is cleared (20 levels). Settings are on the title screen and in the pause menu.

Purchases: the app is paid up front. It contains no in-app purchases, subscriptions or ads, and nothing in the app links to a purchase.

External services: Meta's SDK (FacebookCore), used only to measure installs from our Instagram and Facebook ads. On first launch the app shows the App Tracking Transparency prompt, and the SDK sends the advertising identifier only if the user allows it. There are no ads, no other analytics, no authentication and no AI services. The only link out is Settings → PRIVACY POLICY, which opens our policy page in the browser.

Regions: the app works the same in every region.

Regulated or third-party material: none. All art, music and sound are original and generated in code.

## Age rating answers
Everything: none. No violence (a ball breaks bricks), no user-generated content, no web access, no gambling, no ads.

## Screenshots
`node tools/release/screenshots.mjs` (against `npx vite --port 5134`) writes `store/screenshots/ios` (1290×2796, the 6.9" slot), `store/screenshots/ipad` (2048×2732) and `store/screenshots/android` (1080×1920). A scripted player keeps the ball up with the jet so each shot is full of plasma.

## Play feature graphic (1024×500)
`node tools/release/feature-graphic.mjs` composes `store/screenshots/feature-graphic.png` from the Android screenshots.

## Privacy answers (from the version with ad attribution)

The iOS and Android apps include Meta's SDK (FacebookCore on iOS, facebook-core on Android) for ad install measurement; the web build does not. These are drafts for the store forms; whoever submits them makes the declaration.

**App Store Connect → App Privacy** (replaces the earlier answers)
- Do you or your third-party partners collect data from this app? **Yes.**
- **Identifiers → Device ID**: collected. Used for **Third-Party Advertising** and **Analytics**. Linked to the user's identity: **No**. Used to track: **Yes** (this is the advertising identifier, sent only after the user allows tracking).
- **Usage Data → Product Interaction**: collected. Used for **Analytics** and **Third-Party Advertising** (Meta's install, app open and session events). Linked: **No**. Used to track: **Yes**, because Meta links these events to the Device ID when the user allows tracking.
- **Usage Data → Advertising Data**: collected (which Meta ad led to the install). Used for **Third-Party Advertising** and **Analytics**. Linked: **No**. Used to track: **Yes**.
- Check these against Meta's current App Store privacy guidance for the SDK before submitting; Meta updates it.
- The app now shows Apple's tracking prompt (App Tracking Transparency) once, on first launch. Apple rejects an app that tracks without it, or that shows it while the label says no tracking.

**Play Console → Data safety**
- Does the app collect or share any of the required user data types? **Yes.**
- Is all user data encrypted in transit? **Yes.**
- Way for users to request deletion: **No** (no accounts; the game itself keeps nothing about a person).
- **Device or other IDs**: collected **and shared** (with Meta). Not processed ephemerally. Collection is required. Purposes: **Analytics**, **Advertising or marketing**.
- **App activity → App interactions**: collected **and shared** (Meta's automatic install, app open and session events). Collection is required. Purposes: **Analytics**, **Advertising or marketing**.
- Approximate location: Meta sees the IP address and may derive a rough location from it. Meta's own guidance does not map this to a Play data type; leave it unticked unless Meta's current guidance says otherwise.

**Play Console → App content**
- Advertising ID: **Yes**, the app uses it. Purposes: **Analytics**, **Advertising or marketing**.
- Ads: still **No**. The SDK shows no ads.
- Target audience: must stay **13 and over**. An audience that includes children brings the Families policy, which does not allow sending the advertising ID from children's devices.
