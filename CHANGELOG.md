# Changelog

## [2.4.0](https://github.com/dodoflix/lessonbook/compare/v2.3.0...v2.4.0) (2026-12-06)


### Features

* sounds, in-app print preview, automatic Drive reconnect ([13321d9](https://github.com/dodoflix/lessonbook/commit/13321d932690c64ad767df8099499e4739fc592c))


### Bug Fixes

* **print:** installed app and iOS print from an in-app preview with ([13321d9](https://github.com/dodoflix/lessonbook/commit/13321d932690c64ad767df8099499e4739fc592c))
* **sync:** reconnect Drive automatically at launch and on return, ([13321d9](https://github.com/dodoflix/lessonbook/commit/13321d932690c64ad767df8099499e4739fc592c))

## [2.3.0](https://github.com/dodoflix/lessonbook/compare/v2.2.0...v2.3.0) (2026-12-05)


### Features

* **money:** export to Excel, CSV, PDF and JSON ([5a03f2c](https://github.com/dodoflix/lessonbook/commit/5a03f2c5e8d9cf45db0a84b4da9da752244c71a6))


### Bug Fixes

* **calendar:** 44px event targets on touch screens ([4d4d814](https://github.com/dodoflix/lessonbook/commit/4d4d81471b9c7c09ef4d1c14a56c62d85f41e6f7))
* lesson counts and other figures match the data ([c740609](https://github.com/dodoflix/lessonbook/commit/c74060978d2bf1cdd1f28a2802d0d735caed56bd))
* **money:** past lessons keep the billing mode they were logged with ([5a03f2c](https://github.com/dodoflix/lessonbook/commit/5a03f2c5e8d9cf45db0a84b4da9da752244c71a6))
* **money:** warn before changing how lessons are charged or paid ([5a03f2c](https://github.com/dodoflix/lessonbook/commit/5a03f2c5e8d9cf45db0a84b4da9da752244c71a6))
* **ui:** sheets on iPad are full height and stay above the keyboard ([5a03f2c](https://github.com/dodoflix/lessonbook/commit/5a03f2c5e8d9cf45db0a84b4da9da752244c71a6))

## [2.2.0](https://github.com/dodoflix/lessonbook/compare/v2.1.0...v2.2.0) (2026-12-05)


### Features

* delete all data, archive-first lifecycle, kit-only styling ([340aa69](https://github.com/dodoflix/lessonbook/commit/340aa699ffb9d62e3412a2e166eeb9be6b80a29b))


### Bug Fixes

* **deps:** override workbox-build glob to patched 14.x ([fb4a807](https://github.com/dodoflix/lessonbook/commit/fb4a80722bf959ea71d897ee0f6b33fb8a4d5a28))
* **ui:** hidden onboarding Skip leaves the a11y tree; sweep waits for sheets ([fbdce71](https://github.com/dodoflix/lessonbook/commit/fbdce715dfde47fd8159fe0f89146116bf9f1f2a))
* **ui:** one sheet save at a time; install hint close stays put ([97a4645](https://github.com/dodoflix/lessonbook/commit/97a4645b1afa0f56f4319253da86b67bd250dea2))

## [2.1.0](https://github.com/dodoflix/lessonbook/compare/v2.0.0...v2.1.0) (2026-12-05)


### Features

* calm colourful redesign, earnings PIN, plan from +, group avatars ([13803cb](https://github.com/dodoflix/lessonbook/commit/13803cb19023b467841b0932aad64cca3229ec25))


### Bug Fixes

* **db:** never wipe the OPFS pool on a contended open ([11afaea](https://github.com/dodoflix/lessonbook/commit/11afaead0c55b8f45add3d539d1ab48544ba5c10))

## [2.0.0](https://github.com/dodoflix/lessonbook/compare/v1.1.1...v2.0.0) (2026-12-04)


### ⚠ BREAKING CHANGES

* migrate foundation to Vite + React PWA
* Lessonbook is now a web-only PWA: the Android, iOS and desktop apps and Expo updates are discontinued. Install it from https://dodoflix.github.io/lessonbook/ and bring data over with Google Drive sync or a backup export/import.

### Features

* **avatar:** character creator and avatar sheet ([ad706d3](https://github.com/dodoflix/lessonbook/commit/ad706d35992c44890d9d89789f0e36e37fb3e1cf))
* **calendar:** agenda, week grid and session sheet ([e2a45a4](https://github.com/dodoflix/lessonbook/commit/e2a45a4d9ee4a50f9e581265f17d33c8ac1d9674))
* **calendar:** occurrence card, state and conflict badges ([54198d7](https://github.com/dodoflix/lessonbook/commit/54198d7220b1bd41898cdaf014772af764b1e004))
* installable offline PWA on GitHub Pages ([31e9f47](https://github.com/dodoflix/lessonbook/commit/31e9f479a747fa8cf1a1219fab7b8dfced899bb9))
* migrate foundation to Vite + React PWA ([04de13d](https://github.com/dodoflix/lessonbook/commit/04de13de63ca40f847a8596404b32161366203f2))
* **money:** BillingSettings and LessonCountField ([faacf30](https://github.com/dodoflix/lessonbook/commit/faacf301f15de37ddb2c450f2a01322af070a81e))
* **money:** earnings page and payment sheet ([1e8c4a2](https://github.com/dodoflix/lessonbook/commit/1e8c4a26bcbb870ca6bca6533398c64c6a9ad3aa))
* **people:** students list and split view, student/group detail and forms, report sheet ([0bcfa4c](https://github.com/dodoflix/lessonbook/commit/0bcfa4c7e280866ddef0cde0f6420f0f9ef9da52))
* **settings:** settings page, sync UI, onboarding flow, reminder settings and install affordance ([9234294](https://github.com/dodoflix/lessonbook/commit/9234294535655974f95e92656978f04ecc9b1c36))
* **today:** port Today page and Log sheet to the Vite kit ([967d4fc](https://github.com/dodoflix/lessonbook/commit/967d4fc91adad8f66105fddcacbbcf62b46dc246))
* **today:** show the install hint ([8b01578](https://github.com/dodoflix/lessonbook/commit/8b0157817e6cc1543970e8f51baefad95c496b43))


### Bug Fixes

* **avatar:** keep inactive creator panels aria-hidden instead of visibility-toggled; deterministic picks in people e2e ([9ea716d](https://github.com/dodoflix/lessonbook/commit/9ea716df0cb0bd1adbd288e9b92299896910b75e))
* **calendar:** accessible names from visible text, success contrast, no layout shift when changing weeks ([c76401a](https://github.com/dodoflix/lessonbook/commit/c76401ae652dbd7da2ea832febb499bc32d9f3bc))
* **calendar:** expose overlap in session accessible names ([844eb1f](https://github.com/dodoflix/lessonbook/commit/844eb1fc0512c6d33509e06cf93b0a6ec78bf4fa))
* **db:** calls cut off by a closing database are expected, not unhandled errors ([1f116ba](https://github.com/dodoflix/lessonbook/commit/1f116ba199523ba1435c9a9d923e344bdd4558df))
* **log:** accessible names, no layout shift, localized rate ([579423b](https://github.com/dodoflix/lessonbook/commit/579423b8f1808c04f8e625c5ed32ce042f122cbf))
* **log:** never hide typed notes, homework or time with a stray chip tap ([b5b6b7a](https://github.com/dodoflix/lessonbook/commit/b5b6b7a3f88e1e911d7c36881cdb17cdab4439fe))
* **money:** locale decimal mark in amount prefills; stable earnings period header ([2001671](https://github.com/dodoflix/lessonbook/commit/2001671959b460c81381ce119bbc9a2f8bdfcc9f))
* **money:** payment sheet uses the Earnings colours when opened by URL ([d586e7b](https://github.com/dodoflix/lessonbook/commit/d586e7be211f7ab8783664ea958b884436a6b10f))
* **nav:** opening a sheet from a directly loaded sheet keeps Today behind it ([637251e](https://github.com/dodoflix/lessonbook/commit/637251e06e6cd9a68ebbc9433110dc84faf82050))
* **nav:** strip the base path from the sheet background location ([078a988](https://github.com/dodoflix/lessonbook/commit/078a988ce45a68893fa81b56267ff602ba893aa2))
* **onboarding:** save the step before moving on; await WebKit profile cleanup in e2e fixtures ([1859143](https://github.com/dodoflix/lessonbook/commit/185914331e64c0bbb8fa0c824d3bd9af20282bed))
* **people:** prefill rates and scores with the language's decimal mark ([5898d54](https://github.com/dodoflix/lessonbook/commit/5898d5442af7ed948360187c0b5f5ea4370b6a5f))
* **pwa:** the visibility-triggered update check must not leave an unhandled rejection ([5816c0b](https://github.com/dodoflix/lessonbook/commit/5816c0b91bb12fa0e70982c4653a57922aea9cbd))
* **settings:** load settings before the first screen so no screen renders or acts on defaults ([82efb4d](https://github.com/dodoflix/lessonbook/commit/82efb4d546f909c43c0f3d0e210a92ccaccc4293))


### Reverts


## [1.1.1](https://github.com/dodoflix/lessonbook/compare/v1.1.0...v1.1.1) (2026-12-04)


### Bug Fixes

* show ₺, $, € symbols on iOS and Android where Hermes ignores narrowSymbol ([bb58340](https://github.com/dodoflix/lessonbook/commit/bb58340bd21103208479a6e8c8fff4f76cb2dd6e))

## [1.1.0](https://github.com/dodoflix/lessonbook/compare/v1.0.0...v1.1.0) (2026-12-04)


### Features

* host web app and legal pages on GitHub Pages ([552267d](https://github.com/dodoflix/lessonbook/commit/552267dccd0a749769dd36a92fe257c235ccee8e))
