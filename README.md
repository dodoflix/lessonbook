# <img src="assets/icon.svg" width="30" alt=""> Lessonbook

[![CI](https://github.com/dodoflix/lessonbook/actions/workflows/ci.yml/badge.svg)](https://github.com/dodoflix/lessonbook/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/dodoflix/lessonbook)](https://github.com/dodoflix/lessonbook/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A teaching companion for school teachers, tutoring-centre instructors and private tutors. Log a lesson in seconds after class, follow each student's progress, and see who owes you what. It works offline and needs no account.

<p align="center"><img src="docs/screenshots/banner.jpg" alt="Log the lesson, know who owes: Lessonbook showing the week calendar on a laptop, today's sessions on one phone and a student's page on another" width="100%"></p>

Open it at <https://dodoflix.github.io/lessonbook/> and install it from your browser to the home screen or desktop. It works in any modern browser on phones and computers.

Or run your own copy (needs [Node.js](https://nodejs.org) 26+):

```sh
npm install && npm run dev
```

Your data lives in this browser on this device, and there is no Lessonbook server. Clearing the browser's site data deletes it, so export a backup, or connect your own Google Drive in Settings to keep devices in sync. On iPhone and iPad, connect Google in Safari rather than in the home-screen app.

Also: sample data to try it with, weekly timetable and `.ics` export, class reminders, a customisable character for you and each student, earnings exports (Excel, CSV, PDF, JSON) and parent reports to print or save as PDF, an optional PIN that hides amounts, light and dark themes, and English and Turkish.

- [Using Lessonbook](docs/usage.md)
- [How it works](docs/architecture.md) and [sync](docs/sync.md)
- [Deploying](docs/deploying.md) and [releasing](docs/releasing.md)
- [Contributing](CONTRIBUTING.md) and [translations](docs/translations.md)
- [Privacy](https://dodoflix.github.io/lessonbook/privacy/) and [terms](https://dodoflix.github.io/lessonbook/terms/)

No analytics, no telemetry, no accounts. Student data leaves your device only when you connect Google Drive or share a file yourself.
