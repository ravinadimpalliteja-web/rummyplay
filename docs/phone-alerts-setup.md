# Phone alerts for games by turns: one-time setup

The code is already in the app and the room server. Alerts stay off until these two secrets exist.
Never paste either file into a chat or a commit.

## 1. Firebase project (about 5 minutes)
1. Open console.firebase.google.com and sign in.
2. Create a project named **Ambaro** (Google Analytics: off).

## 2. The Android app file: GitHub secret `GOOGLE_SERVICES_JSON`
1. In the Firebase project: **Add app → Android**.
2. Android package name: `com.royalclubgames.app`, nickname `Ambaro`. Register app.
3. Download **google-services.json**. Skip the remaining Firebase steps (the build adds them).
4. GitHub → the rummyplay repository → Settings → Secrets and variables → Actions → **New repository secret**.
   Name `GOOGLE_SERVICES_JSON`; value: open the file in Notepad, copy everything, paste.
   (This also switches on crash reports.)

## 3. The room server key: Cloudflare secret `FIREBASE_SERVICE_ACCOUNT`
1. In Firebase: the gear icon → **Project settings → Service accounts → Generate new private key**. A .json file downloads.
2. Cloudflare dashboard → Workers & Pages → **royal-club-rooms** → Settings → Variables and Secrets → **Add**.
   Type **Secret**, name `FIREBASE_SERVICE_ACCOUNT`, value: the whole file's contents. Deploy.
3. Delete the downloaded key file from your computer afterwards.

## 4. Try it
The next "Ambaro Android app" build includes alerts. Install the new test APK on two phones, sign in as two
friends, start a game by turns and make a move: the other phone gets "Your turn". Android asks once to allow
notifications the first time a game by turns exists.
