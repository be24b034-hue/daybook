# Daybook

A private planner for what you need to do and what you want to remember. Daybook uses the same paper-diary interface on Windows, Android, and the web.

![Daybook’s Windows planner with task list, calendar, streak, and artwork](public/screens/daybook-windows.webp)

## Download

- [Windows x64 setup EXE](https://github.com/be24b034-hue/daybook/releases/latest/download/Daybook_Windows_x64.exe)
- [Windows x64 MSI](https://github.com/be24b034-hue/daybook/releases/latest/download/Daybook_Windows_x64.msi)
- [Android APK](https://github.com/be24b034-hue/daybook/releases/latest/download/Daybook_Android.apk)
- [Website](https://be24b034-hue.github.io/daybook/) · [Open web app](https://be24b034-hue.github.io/daybook/app/) · [All releases](https://github.com/be24b034-hue/daybook/releases)

The Windows installers are unsigned. If SmartScreen appears, choose **More info → Run anyway**. For the APK, open the download on Android and allow installation from your browser or file manager when prompted. To install the web app, open it in Chrome and choose **Install app** or **Add to Home screen**. The first PWA launch needs internet so the app can cache its files.

## Class notes, daily notes and PDFs

Create titled documents in **Notes** for class notes and other writing independent of the calendar. Use formatting, preview, search, pin, duplicate, and export each document separately. Choose plain, ruled, grid, or dotted paper, switch paper colors, and paste or upload resizable images. Exports and backups include those images.

Open **Journal**, then expand **PDF export** and choose a folder in the Windows app or a supported desktop browser such as Chrome or Edge. Writing updates that date’s `Daybook-YYYY-MM-DD.pdf`. Each titled sticky note also gets an individual PDF. Renaming a sticky updates its filename. Use the note toolbar for titles, pins, paper colors, checklists, copies, and PDF export. If the browser asks for renewed access, choose **Reconnect folder**. Use **Export PDF** for an individual note on other devices. ZIP backups include saved notes, task history, and photos.

## Features

- Today, Tomorrow and Later, with natural-language quick entry, recurring tasks, drag-to-reorder, and carry-over
- Daily goals, streaks, a photo calendar with comparison and GIF export, a Pomodoro timer, and daily review
- Light and dark modes with Studio, Ink, and Clay palettes, twelve landscape photographs, and a rotating selection of short quotes
- Task timelines with dated notes, completion history, and multiple photos per day
- Daily notes with automatic local saving, search, and PDF exports to a connected folder
- Windows tray quick add, startup, reminders, and frameless window with size and position persistence

On Windows, **Ctrl+Shift+Space** opens quick add and **Ctrl+K** opens the command palette. **Ctrl+N** opens the full task editor. **Ctrl+1/2/3** change planner ranges. Use **← / →** to turn pages, **Space** to check the focused task, **Ctrl+P** to choose a photo, and **Ctrl+\** to toggle artwork.

## Stack and privacy

React, TypeScript, Vite, Framer Motion, Workbox, Dexie, Tauri 2, SQLite, and Capacitor. Windows stores the journal and photos in the app configuration directory using SQLite. Android and the web app use IndexedDB. Browser storage is scoped to the website’s origin. Export a backup before changing the website address or clearing browser data. Your data stays on your device.

The Android APK uses native camera capture, local notification scheduling, and native sharing for exports. Browser-based Android reminders depend on the PWA running. Windows reminders continue while Daybook is running in the tray.

## Run locally

Install Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

The download site is at `http://localhost:5173/`. The planner is at `/app/`. The [interaction playground](http://localhost:5173/playground) is development-only.

## Build

**Web** builds the landing page and the offline app into `dist/`.

```sh
npm ci
npm run build
npm run preview
```

GitHub Pages publishes `dist/` on each push to `main`. The project works both at the standard project URL and at an apex custom domain. To use a custom domain, verify ownership in GitHub, point its DNS to GitHub Pages, add it to the repository’s Pages settings, and enable HTTPS. [GitHub custom-domain setup](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)

**Windows** requires Rust stable with the MSVC toolchain, Visual Studio Build Tools with Desktop development with C++, and WebView2. [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) · [Installer formats](https://v2.tauri.app/distribute/windows-installer/)

```powershell
npm ci
npm run tauri build
```

Installers appear in `src-tauri/target/release/bundle/msi` and `src-tauri/target/release/bundle/nsis`. Use `npm run tauri dev` for the desktop development build.

**Android** requires Java 21 and Android SDK 36 with Build Tools 36.0.0. For a signed release, set `DAYBOOK_ANDROID_KEYSTORE` to your release keystore path and `DAYBOOK_ANDROID_STORE_PASSWORD` in your environment. The configured alias is `daybook`. Keep the same release key for updates. [Capacitor Android prerequisites](https://capacitorjs.com/docs/v8/getting-started/environment-setup)

```powershell
npm ci
npm run build
npx cap sync android
Set-Location android
.\gradlew.bat --no-daemon :app:assembleRelease
```

The signed APK is `android/app/build/outputs/apk/release/app-release.apk`. Release automation builds all three artifacts on `v*` tags and uploads them with versioned names and permanent download aliases. It uses two encrypted repository secrets for the Android signing key and password. Update both platform versions before creating a new release tag.

## Artwork and quotations

See [photograph credits](ARTWORK.md) and the [design system](DESIGN.md). Existing saved quotations retain their original identifiers.

![Daybook’s mobile planner](public/screens/daybook-android.webp)


### Artwork and full screen

Drag the inside edge of the artwork to resize it. With the divider focused, use the arrow keys to adjust its width or Home and End to reach its limits. Double-click to restore the original width. The arrow on the artwork advances through that screen’s collection. Windows starts in full screen. F11 or the title-bar control switches back to a window.
