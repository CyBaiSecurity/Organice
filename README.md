<p align="center">
  <img src="assets/images/icon.png" alt="Organice logo" width="160">
</p>

<h1 align="center">Organice</h1>

<p align="center">
  A day planner that lives on your phone.
</p>

<p align="center">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-111111"></a>
  <img alt="Android" src="https://img.shields.io/badge/platform-Android-111111">
  <img alt="iOS" src="https://img.shields.io/badge/platform-iOS-111111">
</p>

<p align="center">
  <img src="docs/screenshots/today.png" alt="Today" width="190">
  <img src="docs/screenshots/add.png" alt="Adding tasks" width="190">
  <img src="docs/screenshots/calendar.png" alt="Calendar" width="190">
</p>

<p align="center">
  <img src="docs/screenshots/focus.png" alt="Focus timer" width="190">
  <img src="docs/screenshots/routine.png" alt="Daily routine" width="190">
  <img src="docs/screenshots/dark.png" alt="Today in the dark look" width="190">
</p>

Organice shows one thing to do next, and the rest of today below it. Everything stays in one file on your phone. There is no account and no server.

## 📲 Install

1. On your Android phone, open [the latest release](https://github.com/CyBaiSecurity/Organice/releases/latest) and download the file that ends in `.apk`.
2. Open the file. If the phone asks, allow your browser to install apps.
3. Tap **Install**.

One file works on every Android phone and tablet with **Android 7 or newer**.

**Do you have Organice 1.x?** Version 2 is a separate app, so it installs next to the old one and starts empty. Copy over what you still need, then uninstall the old app. **Export database** in 1.x has a fault and may not give you a file, so do not count on it. If it does give you a file, open it in the new app with **More → Settings → Restore a backup**.

## 🛠 Build it yourself

You need Node.js with npm, a JDK (Java Development Kit) 17 or newer, and Android Studio with Android SDK Platform 36. Plug the phone in and turn on USB debugging. `adb devices` should list the phone with the word `device` beside it.

This repository uses npm. The lockfile is `package-lock.json`.

```bash
npm install
npm run android
```

`npm install` downloads the libraries pinned by the lockfile. `npm run android` compiles a development build and installs it on the attached phone. A development build is your own copy of Organice, with its native modules included. Open Organice from the phone after the command finishes.

Expo Go will not run this app. Expo Go is a sandbox, and it does not include the phone calendar module Organice uses. Use the two commands above.

On a Mac with Xcode installed:

```bash
npm run ios
```

## 🧪 Test

These two commands do not need a phone.

```bash
npm test
npm run typecheck
```

`npm test` runs the data rules. `npm run typecheck` checks the TypeScript types. It does not write output files.

## 📦 Compile

A release build packs the app into a file you can install without a development server.

Android:

```bash
npx expo run:android --variant release
```

The APK (Android Package, the file Android installs) is written under `android/app/build/outputs/apk/release/`. The `android` folder is generated when you compile. You do not create that folder by hand.

By default the APK holds the code for all four Android processors, so it runs on every phone.

If your own release build stops and the log says `Metaspace`, open the generated file `android/gradle.properties`. Metaspace is the memory Java uses to keep loaded classes. The generated cap is 256 MB, and the release check loads more classes than that. Change the `org.gradle.jvmargs` line so it includes `-XX:MaxMetaspaceSize=768m`, then run the same compile command again.

An iOS build needs a Mac and Xcode. `npm run ios` is the command on that Mac. This repository's release file is the Android APK.

## 🧭 Use it

1. Tap **Add** and write what you need to do. Tap **Add** again for the next one. Close it when you are finished.
2. **Today** shows the next thing in large letters. Tap **Done** when you did it. Made a mistake? Tap the filled circle to undo it.
3. Tap any task to change or delete it.

The day and time can be typed with the task, in English or Tagalog:

| You write | Organice saves |
|---|---|
| `Pay rent friday 5:45pm` | Pay rent, Friday, 5:45 PM |
| `Labada bukas ng 7am` | Labada, tomorrow, 7:00 AM |
| `Gym every mon wed fri 6pm` | Gym, every Monday, Wednesday and Friday, 6:00 PM |

You can also use the buttons: **Today**, **Tomorrow**, **Every day**, **Pick a day** and **Set a time**. The time wheel has every minute.

## ✨ What is in it

- **Today.** An unfinished task moves along to the next day. Nothing is marked as late.
- **Calendar.** A dot means there is something on that day. Tap a day to see it. **Add** then adds to that day.
- **More → Focus timer.** 10, 25 or 45 minutes, with rain, wind or café sounds. Pause it, or stop it. A short break is offered at the end.
- **More → Ideas.** Thoughts for later. **Make it a task** moves one to your day.
- **More → Lists.** For things that belong together, like groceries. Deleting a list keeps its tasks.
- **More → Daily routine.** How a usual day goes. See [the routine guide](docs/routine-guide.md).
- **More → Settings.** Light or dark, reminders, your phone calendar, and backups.

**Reminders** come at the time of the task, or earlier if you choose that in Settings. You can answer from the reminder: done, or remind me later. A task without a time has no reminder.

**Phone calendar.** Turn on **Show my phone calendar** to see your events in the Calendar. Organice reads the calendar that is already on the phone. It does not sign in to Google.

## 💾 Keep your data safe

**Settings → Save a backup** makes one file with everything. **Restore a backup** puts it back, also on a new phone. The file is not encrypted, so keep it somewhere private.

Your tasks, ideas, habits, and focus history are in `organice.db` on the phone. Installing a newer build over the existing app keeps that file when the package name and the signing certificate stay the same and the version code is higher. Releases from 2.0.0 on share one certificate. Uninstalling the app, or losing the phone without a backup, loses that file.

## 📄 License

Organice is released under the [MIT license](LICENSE).

The photos, fonts and icons are listed in [credits](docs/credits.md). The original create-expo-app template is also MIT licensed, by 650 Industries, Inc.
