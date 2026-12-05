# Translations

English and Turkish ship in the app. Strings live in `src/i18n/locales/<lang>/<namespace>.json` (i18next JSON v4: nested keys, `{{var}}` placeholders, `_one` / `_other` plural suffixes), so tools like Weblate, Crowdin or i18n Ally can read them.

To add a language:

1. Copy `src/i18n/locales/en/` to `src/i18n/locales/<code>/` (for example `de`) and translate the values. Keep keys and `{{placeholders}}` unchanged.
2. In `src/i18n/locales/index.ts`, import the new files, add them to `RESOURCES`, and add an entry to `LANGUAGES` (`code`, native `name`, `defaultTag` such as `de-DE`).
3. Run `npm test`. It fails if a language is missing or has extra keys compared with English, or if a `t("namespace.key")` call uses a key that is not in English.

Missing keys fall back to English at runtime. How the code uses them: [architecture.md](architecture.md#internationalization).
