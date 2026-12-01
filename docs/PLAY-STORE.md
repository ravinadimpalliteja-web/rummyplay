# Play Store readiness

A checklist for publishing **Ambaro** (`com.royalclubgames.app`) on Google Play. Items marked ✅ are done in the code;
items marked ☐ need someone with the Play Console / Firebase / repository-secrets access.

## 1. Build and signing

| | Item | Where |
|---|---|---|
| ✅ | Target and compile SDK 36 (Play needs 35 or newer for new apps) | Capacitor 8 defaults |
| ✅ | App bundle (`RoyalClub-play.aab`) built and signed with the upload key | `.github/workflows/android-app.yml` |
| ✅ | `versionCode` = workflow run number, `versionName` = `0.1.<run>` | same workflow |
| ✅ | Source maps left out of the app (about 5 MB smaller) | same workflow |
| ☐ | Repository secrets `ANDROID_UPLOAD_KEYSTORE_B64`, `ANDROID_UPLOAD_STORE_PASSWORD`, `ANDROID_UPLOAD_KEY_ALIAS`, `ANDROID_UPLOAD_KEY_PASSWORD` | GitHub → Settings → Secrets |
| ☐ | Turn on **Play App Signing** when creating the app (Google keeps the app signing key) | Play Console |

App size: the web part of the app is about 4 MB without source maps (the 3D Snakes board is loaded only when chosen).
Check the final download size in Play Console → **App bundle explorer** after the first upload.

## 2. Invite links open the app (Android App Links)

✅ The app asks Android to open `https://royalclubgames.com`, `www.` and `test.` links (invites such as
`/?join=ludo&room=K7QM`), and routes them to the right screen (`web/src/lib/native.ts`).

☐ Android only trusts this if `https://royalclubgames.com/.well-known/assetlinks.json` lists the key that signs the
installed app. The file (`web/public/.well-known/assetlinks.json`) has the **test APK** key now. After the first
upload, copy the **SHA-256 of the app signing key** from Play Console → *Setup → App signing* and add it to the
`sha256_cert_fingerprints` list (keep the test key too). Check with:
`https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://royalclubgames.com&relation=delegate_permission/common.handle_all_urls`

## 3. Crash reporting

✅ Two layers, both send only the error message, page and line (no names, coins or game data):

1. **Firebase Crashlytics** (native crashes and JavaScript errors), when the `GOOGLE_SERVICES_JSON` secret is set.
   ☐ Create a Firebase project, add the Android app `com.royalclubgames.app`, download `google-services.json`
   and save its contents as that secret.
2. **Fallback**: when Firebase isn't set up, JavaScript errors go to the `app_errors` table in Supabase (at most 5 per
   page load, rate-limited on the server, kept 30 days). Read them in the Supabase SQL editor:
   ```sql
   select message, page, count(*), max(at) from app_errors group by 1, 2 order by 3 desc limit 50;
   ```

## 4. Data safety form (Play Console → App content → Data safety)

Answer from what the app actually does today:

| Data type | Collected | Shared | Why | Optional |
|---|---|---|---|---|
| Email address | Yes (only when signing in) | No | Account management | Yes, guests play without it |
| Name (username / display name) | Yes | Shown to friends and on leaderboards | App functionality | Yes |
| User IDs | Yes (Supabase account id) | No | Account management | Yes |
| App interactions (games played, wins, coins, avatar) | Yes | Name, avatar and points on leaderboards | App functionality | — |
| In-app messages (room chat, stickers) | The last few messages are kept with the room (so a player who rejoins sees them) and go away when the room closes; not saved to any account | Other players in the room | App functionality | Yes |
| Crash logs / diagnostics | Yes (see section 3) | No (Firebase is a processor) | App performance | — |

- Data is encrypted in transit: **Yes** (HTTPS / WSS only).
- Users can ask for deletion: **Yes** — in the app (Settings → Delete my account) and at
  `https://royalclubgames.com/delete-account/`. Use that URL in the form.
- No ads, no advertising ID, no location, no contacts, no photos.

## 5. Content rating (IARC questionnaire)

- Category: **Game** (board and card games, puzzles).
- Violence, fear, sex, drugs, bad language: **None**.
- **Gambling**: *no real-money gambling, no simulated gambling*. Coins are earned by playing and can't be bought or
  cashed out. (If coins are ever sold, this answer and the store listing must change.)
- **Users can interact**: **Yes** (room chat with friends by room code). Chat is limited to people in the same room,
  and players can mute others.
- Shares location: No. Digital purchases: No.

Expected rating: **Everyone / PEGI 3** with the "Users Interact" notice.

## 6. Store listing

☐ To prepare in Play Console → *Main store listing*:

- App name (≤ 30 characters): `Ambaro: Ludo, Chess & more`
- Short description (≤ 80): `Ludo, Snakes & Ladders, EKAH, Chess, Sudoku & Word Puzzle. Play offline or with friends.`
- App icon 512 × 512 PNG and feature graphic 1024 × 500 (from `web/public/brand/`).
- **Phone screenshots** (2–8, 1080 × 1920 or larger, 9:16): Home, Ludo board, Snakes & Ladders board, EKAH table,
  Chess, Word Puzzle, Leaderboard, a room with chat bubbles. Take them on a phone with the release APK, or with
  Playwright at 412 × 915, `deviceScaleFactor: 2.625`, in app mode.
- Privacy policy URL: `https://royalclubgames.com/privacy/`.
- Target audience: 13+ is simplest (chat between players). Choosing under-13 brings the Families policy
  requirements.

## 7. Before each release

```bash
cd server && npm test
```

```bash
cd web && npm run build
```

```bash
cd web && (npx vite preview --port 5180 --strictPort &) && npm run slow-phone
```

The slow-phone check opens the app on a CPU slowed 6× with a slow 4G connection and fails if the home screen, the
lobbies or the game pages are over budget, or if Snakes & Ladders runs below 45 frames per second.

Then install the APK on a real low-end phone (2–3 GB RAM) and play one game of each, a room with a second phone,
and an invite link from WhatsApp.

## Sign in without retyping: email set-up before launch

The "Email me a sign-in link" button (and Forgot password, and confirming a recovery email) sends email through
Supabase. Supabase's built-in sender only allows a few emails per hour for the whole project, which is fine for
testing but not for real players.

1. **Connect your own email service** (free tiers are enough to start): Resend, Brevo or SendGrid.
   - In the service: add and verify your sending domain (for example `mail.royalclubgames.com`), and create SMTP
     credentials.
   - In Supabase: Authentication → Emails → SMTP Settings → enable custom SMTP and enter the host, port, username,
     password, and the sender `Ambaro <no-reply@mail.royalclubgames.com>`.
   - Then raise the email rate limit in Authentication → Rate Limits.
2. **Email wording** (Authentication → Emails → Templates → Magic Link):
   - Subject: `Your Ambaro sign-in link`
   - Body:
     ```html
     <h2>Sign in to Ambaro</h2>
     <p>Tap the button on your phone to sign in. Ambaro opens already signed in.</p>
     <p><a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:12px 20px;border-radius:12px;background:#ff9f3a;color:#3a1d00;font-weight:700;text-decoration:none">SIGN IN TO AMBARO</a></p>
     <p style="color:#777;font-size:12px">The link works once, for 1 hour. Didn't ask for this? You can ignore this email.</p>
     ```
3. **Redirect URLs** (Authentication → URL Configuration): keep `com.royalclubgames.app://auth-callback` and the
   website addresses in the list (they are already used by Google sign-in and the recovery email).

The saved-password sheets ("Save password for Ambaro?", "Continue as …") need nothing set up: they use Google
Password Manager on the phone and come with the Play Store build.
