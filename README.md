# Explore South

Explore South is a Progressive Web App and Capacitor Android wrapper for a South India travel guide.

## Run the web app

The PWA and API server must be served together.

```powershell
cd server
npm.cmd install
$env:WEATHER_API_KEY="your WeatherAPI.com key"
npm.cmd start
```

Open `http://localhost:3000`. For PWA installation and service-worker testing, use localhost or HTTPS.

## Configuration

- `WEATHER_API_KEY` is the preferred weather secret; it is read from the environment and is never sent to the browser.
- `server/config.json` may contain `weatherApiKey` for local-only use, but it should remain out of source control.
- `PORT` defaults to `3000`.

## Tests

From the repository root:

```powershell
npm.cmd --prefix server test
npm.cmd --prefix mobile test
```

The server tests validate API/auth/review/weather behavior. The mobile test validates that the bundled Capacitor web assets exist and match the PWA app-shell list.

## Android

The Android wrapper uses `mobile/www` as its Capacitor web directory.

```powershell
cd mobile
npm.cmd install
npm.cmd run sync
npm.cmd run build
```

`npm run sync` copies `mobile/www` into Android assets. Treat `mobile/www` as the source for Android; generated Android build assets under `mobile/android/app/build` should not be edited.

Release checklist:

- Update `mobile/android/app/build.gradle` `versionCode` and `versionName`.
- Run `npm --prefix mobile test`.
- Run `npx --prefix mobile cap sync android`.
- Build and install a release candidate on representative phones/emulators.
- Verify login, guest mode, reviews, weather fallback, offline pages, deep links, and Android network/API configuration.
- Sign and verify APK/AAB before distribution.

## PWA checklist

- Test in Chrome/Edge and iOS Safari.
- Verify offline navigation and recovery.
- Verify login/reviews/weather fallback.
- Test a cold start and an already-installed app.
- Replace/complete manifest screenshots if store-listing or richer install UI is required.
