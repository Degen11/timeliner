# Taking Timeliner to the app stores

Timeliner already installs from the browser as a full-screen, offline app. This is what a store version would add on top, if it's ever wanted. Nothing here is needed for the installed web app.

## Google Play

Play accepts a web app in a thin wrapper (a Trusted Web Activity) that runs the live site in Chrome, so updates ship with every deploy and timelines saved in Chrome carry over.

1. Generate the Android project from `https://www.timeliner.app/manifest.webmanifest` with [PWABuilder](https://www.pwabuilder.com) or Bubblewrap.
2. Serve the `assetlinks.json` it produces at `/.well-known/assetlinks.json` (put it in `public/.well-known/`). Without it the app shows a browser address bar.
3. Upload the bundle. The store listing can reuse `public/screenshots/` and the privacy policy at `/privacy`.

Use the `www` address. Everyone's data is stored under it.

## Apple App Store

Apple has no equivalent and tends to turn down apps that only show a website, so this is a real project, most likely with [Capacitor](https://capacitorjs.com) and some features of its own (a share extension, widgets, notifications). What would need to change:

- **API address.** The app calls `/api/...` on its own origin. A bundled app needs the full address, and its origin allowed through `ALLOWED_ORIGIN`.
- **Storage.** IndexedDB in a web view can be cleared by the system. Events and photos should move to native storage behind `src/lib/dataStore.js` and `src/lib/photoStore.js`.
- **Accounts.** Sync is tied to a device ID, so a new app install starts empty. Moving timelines between the website and the app without backup files needs sign-in.
- **Service worker.** Skip `registerServiceWorker()`; the files ship inside the app.

Device checks all live in `src/utils/platform.js`, which is where "running in the native app" would go.
