# Using Lessonbook

Lessonbook is for school teachers, tutoring-centre instructors and private tutors. Open it at <https://dodoflix.github.io/lessonbook/>; there is nothing to sign up for.

## First launch

A short welcome of nine steps asks for your language, whether to connect Google Drive (so a returning teacher gets their lessons back first), your name and character, how you charge (by the hour or per lesson), how you get paid (each student or class pays you, or one payer pays monthly on a payday), whether to hide earnings behind a PIN, whether you want class reminders, and your first students. The last screen offers to install the app where the browser can. Every step is optional and the defaults are already chosen, so **Continue** is always enough: **Skip setup** jumps to the end, where you start empty or **Try sample data**. In Settings the same button adds sample data later, and turns into **Remove sample data**, which deletes only the made-up students and groups with the lessons, payments and notes added for them. Your own students stay.

## Install and offline

Lessonbook is a PWA: it runs in any modern browser, can be installed, and works fully offline once it has loaded.

- **Chrome, Edge, Android**: use the install button (Today, in the sidebar or the header) or **Install app** in Settings, or the browser's own install icon or menu.
- **iPhone and iPad**: in Safari, tap Share, then **Add to Home Screen**. Safari 16.4 or newer.
- **Safari on a Mac**: File, then **Add to Dock**.
- **Firefox** has no install; the app still works in a tab.

Today also suggests installing once you have logged a lesson or opened the app a second time. **Not now** hides the suggestion for 14 days.

When a new version is ready the app shows **Update available · Reload**. Nothing reloads on its own, so no unsaved edit is lost.

Your data is stored in the browser, on the device. One tab uses it at a time: a second tab shows "Lessonbook is open in another tab" with a **Use here** button. If the browser offers no persistent storage at all (for example in private browsing), Lessonbook shows "Not saved on this device". Clearing the site data in the browser deletes your lessons, so back up first (see below).

## Today

Today shows the sessions of the day and the next one. **Complete** turns a session into a logged lesson with its earnings, and the topic is pre-filled with the next item on the syllabus. **Cancel** drops it. A session that has ended and isn't logged yet is listed under **Needs check-in**. A small celebration follows each logged lesson, a bigger one for milestones (10, 50, 100, 250, 500 and 1000 lessons) and when a syllabus is finished. With "reduce motion" turned on in your system, celebrations don't move.

## Logging and planning lessons

The big **+** button (**Log lesson**, or `N` on a desktop keyboard) opens one sheet for both:

- Choose a student or group (search, or add a new student on the spot), a duration, topic (the next syllabus item is suggested), notes and homework. The sheet shows what you did last time and asks how the previous homework went. For groups, mark attendance. The rate, billable switch and total are shown before you save.
- Pick a future date or time and the button becomes **Plan**: the lesson is saved as a planned session on the calendar. **Repeat weekly** makes it a weekly series.

A planned session is completed or cancelled later from Today, the calendar or a reminder.

## Calendar

Week and agenda views. Schedule weekly sessions (several weekdays at once) or one-off ones. Reschedule or cancel a single session, or change a series from a date on without touching history. Overlapping sessions are flagged. The download button exports the schedule as an `.ics` file for any calendar app.

## Reminders

A reminder before class and a check-in when it ends, with **Completed** and **Cancelled** buttons. They show as a banner in the app, or as a system notification while the tab is in the background. They work only while Lessonbook is open in a tab, because nothing leaves your device. Change or turn off both in Settings → Reminders.

## Students and groups

Each student and group has a page with the last lesson, schedule, syllabus progress, a lesson timeline, assessment scores, attendance and homework rates, and shortcuts to log a lesson, record a payment, make a report or edit. `/` jumps to the student search on desktop.

You and every student get a character. New students get a random one; **Edit character** opens a creator with ten tabs (hair, face, eyes, mouth, details, glasses, headwear, outfit, extras, background), a **Shuffle tab** button for each and **Randomize** for everything. A group has no character of its own: its picture shows its members' faces.

## Rates and money

Set a global rate, and override it per group or per student. Each lesson keeps the rate it was logged at, so changing a rate never rewrites history. In Settings → Money you choose the currency, whether you charge by the hour or per lesson, and whether you are paid by each student or by one payer on a monthly payday.

Earnings shows what you earned and received by week, month and year, a chart, who owes you, the payments, a breakdown, and exports:

- **Export** (Earnings → Export earnings, or Export on a student's or group's page): lessons, payments, a summary per student and group, or everything, for the period on screen, a custom range or all time, as **Excel** (an `.xlsx` workbook with a sheet for each dataset, real numbers, dates and currency, a bold frozen header), **CSV**, **PDF** or **JSON**. A student's or group's page limits it to that person: their lessons, payments and balance. See [Exports](#exports).
- **Statements** for a student or group, to print or save as PDF.
- **Progress reports** for parents (Students → a student → Report): choose a period, add a note, then share, print or save as PDF.

Statements and reports open as a clean black-on-white document sized for A4 or Letter, with the app's fonts built in, so printing works offline too. In the print dialog choose **Save as PDF** to get a file.

### Exports

| Format | What you get |
| --- | --- |
| Excel | `.xlsx`, one sheet per dataset. Opens in Excel, Numbers, Google Sheets and LibreOffice. |
| CSV | UTF-8 text for any spreadsheet. Pick the separator: comma, or semicolon (the default in Turkish, which is what Turkish Excel expects; semicolon files also use a decimal comma, `50,00`, comma files a decimal point, `50.00`). **Everything** gives a `.zip` with one CSV for each dataset. |
| PDF | A printable report: the period's figures and each dataset as a table with totals. The print dialog opens: choose **Save as PDF**. |
| JSON | For other software: arrays of lessons, payments and summary rows, dates as `YYYY-MM-DD`, amounts as whole cents (`amountCents`) and as formatted text (`amountFormatted`), plus the period's totals. Not a backup: use Settings → Data for that. |

Files are named `lessonbook-<what>[-<person>]-<from>_<to>.<ext>`. The earnings PIN locks every export that contains amounts. Settings → Data also lists the export and, beside the backup, the calendar `.ics` file.

### Hide earnings behind a PIN

Settings → Privacy can hide every amount until a 4 to 6 digit PIN is entered, so you can show the app to someone. While it is locked, the Earnings page, statements, exports and payments show an unlock prompt, and the currency, rate and billing fields in Settings and in the log sheet are hidden too. It locks again when you reload or leave the app for a while, and after too many wrong tries it makes you wait. It keeps onlookers out; it is not encryption. The PIN is stored on this device only. If you forget it, **Forgot PIN?** lets you turn it off after a short wait, and nobody can recover it for you. You can also turn it on during the welcome.

## Backup and sync

Settings → Data exports everything to a file and restores it from one. Restoring merges; it never overwrites newer data. No account is needed.

To use several devices, connect Google in Settings → Sync (or during the welcome). Your data goes to a hidden app folder in your own Google Drive, which only Lessonbook can read. Google sign-in lasts about an hour, so Lessonbook renews it quietly when you open the app or come back to it after a while, never while you are working; if Google needs you to sign in again, Settings shows **Reconnect Google**. On iPhone and iPad, connect Google in Safari, not in the home-screen app. See [sync.md](sync.md).

### Delete your data

Settings → Data → **Delete data** has two choices. **Erase this device** removes everything Lessonbook keeps on this device (students, lessons, payments, settings, the earnings PIN and the Google sign-in) and returns to the welcome; your Google Drive copy stays, and connecting Google again brings it back. **Erase everything** (only when Google is connected) also deletes every Lessonbook file in your Google Drive, from all your devices. Neither can be undone, so Lessonbook says exactly what goes, offers **Export a backup first**, asks you to type a confirmation word (DELETE; SİL in Turkish, capitals don't matter) and, if you use the earnings PIN, the PIN. If Google Drive can't be reached nothing is deleted, here or there. Other devices of yours keep their data: the next time they sync they stop and ask whether to erase themselves too or to keep their data and upload it again.

## Sounds

Short, soft chimes mark a logged lesson, a recorded payment, a milestone or a finished syllabus, the end of setup, a confirmed delete and a wrong PIN. They are synthesized on the device (nothing is downloaded), stay silent while Lessonbook is in the background, and on iPhone the silent switch mutes them. Turn them off or pick **Quiet** or **Normal** volume in Settings → Sound, where **Play a sample** lets you hear the level. The choice is saved on this device only (it is not synced), and is separate from reduced motion.

## Languages and look

English and Turkish. The device language is picked on first launch (English if unsupported) and you can switch instantly in Settings. Dates, numbers and currencies follow it. The app has light and dark themes that follow your system. To add a language, see [translations.md](translations.md).

## Keyboard shortcuts (desktop)

| Key | Does |
| --- | --- |
| `N` | Log or plan a lesson |
| `/` | Search students |
| `Esc` | Close the open sheet or dialog |
| `Ctrl` / `⌘` + `Enter` | Save the open sheet |

## Privacy

No analytics, no telemetry, no Lessonbook accounts and no Lessonbook server. Student data leaves your device only if you connect Google Drive (into your own Drive) or share an export, calendar file or report yourself. Read the [Privacy Policy](https://dodoflix.github.io/lessonbook/privacy/) and [Terms of Service](https://dodoflix.github.io/lessonbook/terms/) (English and Turkish; sources in [`public/`](../public)).
