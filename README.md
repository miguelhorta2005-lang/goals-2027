# 2027 Goals

A simple, private, offline-capable web app (PWA) for tracking 2027 running goals, weight loss, and daily habits on your phone.

## Privacy

- Zero servers, accounts, cookies, analytics, or external CDNs.
- All personal details and logs are stored strictly in `localStorage` on your device.
- No personal body metrics are hardcoded in this repository.

## Install on iPhone (Safari)

1. Open the GitHub Pages URL in **Safari**.
2. Tap **Share** → **Add to Home Screen**.
3. Open the app from the **home-screen icon** and complete the first-run setup **there**.
   - iOS keeps home-screen app storage separate from Safari tabs, so data entered in a browser tab will not appear in the installed app.

## Backup & Restore

- Go to **Goals → Data & backup → Backup JSON**.
- On iOS, choose **Save to Files** (or iCloud Drive) from the Share sheet.
- To restore on a new device, tap **Restore JSON** and select your saved `.json` file.
- The Home screen reminds you if no backup has been made in over 14 days.

## Local Tests

```sh
node tests/logic.test.js
node --check app.js logic.js sw.js
```
