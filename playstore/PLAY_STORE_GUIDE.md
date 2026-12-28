# AURA — Google Play Store Deployment Runbook

Everything needed to package and publish **AURA** (`com.aura.soundscape`) to the Google Play Store is built right into this project.

---

## Phase 1: Build Your Signed Play Store Bundle (`.aab`)

Google Play requires a cryptographically signed **Android App Bundle (`.aab`)** rather than a debug `.apk`.

### Step 1 — Create Your Production Upload Keystore (One-Time Setup)
Open PowerShell or Command Prompt in the project root folder and run:
```bat
android\create-keystore.cmd
```
- Enter a password (at least 6 characters), your developer name, and studio name.
- This generates `android\aura-upload-key.jks` (2048-bit RSA, 10,000-day validity) and `android\keystore.properties` (both are git-ignored in `.gitignore` so they are never leaked).
- **Important:** Back up `android\aura-upload-key.jks` + your password in a safe place (e.g. password manager or cloud drive). Every future update to AURA on Google Play must be signed with this key.

### Step 2 — Compile the Signed `.aab` Release Bundle
Whenever you are ready to upload a release (or push an update):
```bat
android\build-playstore.cmd
```
*(Tip: For future updates, run `android\build-playstore.cmd -BumpVersion` to automatically increment `versionCode` in `android/app/build.gradle` before compiling!)*

Outputs are placed in `playstore\release\`:
1. **`AURA-PlayStore-v4.5.0-code46.aab`** — Upload this file to Google Play Console.
2. **`mapping-v4.5.0-code46.txt`** — R8 deobfuscation mapping file (upload alongside the `.aab` so Play Console symbolicates crash stack traces and clears obfuscation warnings).

---

## Phase 2: Google Play Console Account & Testing Rules

1. **Register a Google Play Developer Account:**
   - Go to https://play.google.com/console/signup ($25 one-time registration fee) and complete identity verification.
2. **Know the Personal Account 12-Tester Rule (if registering a new Personal account):**
   - Google requires newly created **Personal** developer accounts to run a **Closed Test with at least 12 opted-in testers for 14 continuous days** before unlocking the **Apply for Production** button.
   - *(Organization / LLC accounts with a D-U-N-S number are exempt from the 12-tester wait and can publish directly to Production).*
   - If using a Personal account: upload your `.aab` to **Testing $\rightarrow$ Closed testing** first, share the opt-in link with 12 friends/family emails, and after 14 days click **Apply for Production**.

---

## Phase 3: Ready-to-Upload Store Graphics & Privacy Policy

All required visual assets and policy files are pre-generated in `playstore\`:

| Requirement | Ready File / Action |
| :--- | :--- |
| **App Icon (`512 x 512` PNG)** | `playstore\assets\icon-512x512.png` |
| **Feature Graphic (`1024 x 500` PNG)** | `playstore\assets\feature-graphic-1024x500.png` |
| **Privacy Policy URL** | Host `playstore\privacy-policy.html` on GitHub Pages, Cloudflare Pages, or Netlify Drop (free, 60 seconds) and paste the HTTPS link into **Policy $\rightarrow$ App content $\rightarrow$ Privacy policy**. |
| **Phone Screenshots (2–8 PNGs)** | Capture 2–4 screenshots on your Android phone (e.g. Sound Diagram + Presets, Smart Alarm Modal, Wake-Up Light, Nightstand Clock). |
| **7" & 10" Tablet Screenshots** | Capture 2 screenshots on your Android tablet in landscape cockpit view and upload them to both the 7-inch and 10-inch tablet slots so Google Play badges AURA as **Tablet Optimized**. |

---

## Phase 4: Copy-Paste Answers for Google Play Console Forms

Use these exact responses inside **Policy $\rightarrow$ App content** so you pass review on the first submission:

### 1. Store Listing Text
- **App Name (max 30 chars):** `AURA: Soundscape & Smart Alarm`
- **Short Description (max 80 chars):** `Offline ambient noise blender, randomized rain/ocean/wind, sunrise wake & alarm.`
- **Category:** `Health & Fitness` (or `Lifestyle` / `Music & Audio`)
- **Full Description:**
  > Drift asleep and wake gently with AURA — a 100% offline procedural soundscape blender and smart bedside alarm built for both phones and tablets.
  >
  > **ORGANIC REAL-TIME SOUNDSCAPES**
  > • Blend White, Pink, and Brown noise with non-repeating randomized Ocean Waves, Rainfall, and Wind on an intuitive radial sound pad.
  > • Tap any sound icon on the wheel to sculpt its character — Wave Tempo, Droplet Intensity, Wind Gust Sweep, Sub-Rumble, Tone Shimmer, or Air Softness.
  > • Fine-tune individual sound volumes to layer any combination (like Ocean + Brown) and save 1-tap Mix Presets.
  >
  > **SMART MULTI-STAGE ALARMS & SUNRISE LIGHT**
  > • Wake with synthesized instruments (Zen Bowl, Marimba, Celestial Harp), pick any custom song/audio file from your device, or schedule a smooth 2-stage Silence-then-Backup wake window.
  > • Gradual volume crescendo (15s to 5m) and screen Sunrise Wake-Up Light palettes (Warm Sunrise, Pure Daylight, Ember, Ocean Dawn).
  > • Optional Wake Missions (Mental Math, On-Demand Memory Pattern, or Shake/Tap) so you never oversleep.
  >
  > **BUILT FOR YOUR NIGHTSTAND**
  > • True-black OLED Dim theme and dedicated Bedside Nightstand Clock mode with hardware backlight dimming.
  > • Runs 100% offline with zero ads, zero subscriptions, and zero data collection.

### 2. Foreground Service Permission Declaration (`FOREGROUND_SERVICE_MEDIA_PLAYBACK`)
Google Play asks why AURA declares `FOREGROUND_SERVICE_MEDIA_PLAYBACK` and asks for a short 20-second screen recording link:
- **Use-case checkbox:** Select **Media playback** (Audio player / sleep sound generator & alarm).
- **Justification text (copy-paste):**
  > AURA is an ambient sleep soundscape player and bedside alarm app. When the user starts continuous ambient audio playback or arms a bedside wake alarm, AURA starts a foreground mediaPlayback service with a visible ongoing notification so audio playback and scheduled alarm playback continue reliably when the screen turns off or the user switches apps. Stopping playback and disabling alarms immediately stops the foreground service.
- **Video demo tip:** Record a quick 20-second phone screen video showing: (1) tapping Play in AURA, (2) swiping down the Android notification shade to show the ongoing `"AURA — Ambient Soundscape Playing"` notification, and (3) locking/unlocking or going to the Home screen while audio continues playing. Upload as an unlisted YouTube or Google Drive link.

### 3. Data Safety Form
- **Does your app collect or share any of the required user data types?** $\rightarrow$ **No**
- *(AURA includes zero analytics, zero network tracking, and zero account sign-ins).*

### 4. Other Quick App Content Declarations
- **App Access:** *All functionality in my app is available without any access restrictions* (no login required).
- **Ads:** *No, my app does not contain ads.*
- **Content Rating (IARC):** Utility / Productivity / Health — answer **No** to all violence, user-generated content, location sharing, and purchases $\rightarrow$ receives **Everyone (E) / PEGI 3**.
- **Target Audience:** Select **13+** (or **18+**) — *avoid selecting Under 13 unless you want extra Designed-for-Families review requirements*.
