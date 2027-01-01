# ARB Atlas · Flutter ARB translation coverage

**Find the file behind a Flutter translation.** Open a set of ARB files, select a message and follow its path through regional, script, language and template files. The fix plan groups missing entries by the file that can fix them together.

[**Try the browser example ↗**](https://abdallah-mosulhy.github.io/kitfold-html/examples.html#arb-atlas) · [Downloads](https://github.com/abdallah-mosulhy/arb-atlas/releases/latest) · No sign-in

[Download the offline app](https://github.com/abdallah-mosulhy/arb-atlas/releases/latest/download/arb-atlas.html) · [العربية](README_AR.md) · [CLI & CI](#check-a-pull-request)

[![ar_EG locale → Check inherited keys → Fallback to ar](walkthrough.gif)](https://abdallah-mosulhy.github.io/kitfold-html/examples.html#arb-atlas)

Open the downloaded HTML file in a modern browser. The built-in example runs immediately. No installation, account, server or API key required.

## One edit can fix several locales

An Egyptian Arabic message can inherit a perfectly good translation from Arabic. If the base message is also missing, both variants can fall back to the template. Treating every absent key as a separate translation task hides that distinction.

| Example key | ar | ar_EG | pt | pt_BR |
| --- | --- | --- | --- | --- |
| `checkout` | 🟢 ar | 🟢 ar_EG | 🟢 pt | 🟣 pt |
| `eta` | 🟠 en | 🟠 en | 🟢 pt | 🟣 pt |
| `gift` | 🟠 en | 🟢 ar_EG | 🟠 en | 🟠 en |
| `payment` | 🟢 ar | 🟣 ar | 🟢 pt | 🔴 blank |

🟢 Direct · 🟣 Inherited · 🟠 Template fallback · 🔴 Blank

Select **eta → ar_EG** to see `ar_EG → ar → en`. Adding `eta` to `app_ar.arb` supplies both Arabic locales. A blank `payment` in `pt_BR` is different. The empty string is already present in the regional file, so editing the Portuguese parent won't replace it.

In the full example, **six results need review and four edits cover them**. The remaining 18 inherited values are left alone. The example includes Arabic, Portuguese and Chinese with a script and region.

## Review your files

1. Choose **Open ARB files** or drop all the files for one localization bundle. Include the template and the base language for every variant. Source ARBs stay on your device.
2. Check **Template** against `template-arb-file` in your Flutter configuration. The browser suggests `en` when present, otherwise the locale with the most messages.
3. Click a count to filter matching rows. Search by key or text in any language. Select a cell to see the supplying filename, raw message and path.
4. Open **Fix plan** to see suggested edits ranked by affected locales. **Download plan** exports the complete plan as JSON, regardless of the active filter. It contains keys, locale IDs and diagnostic metadata, including filenames in warnings. Review it before sharing.

The tool never modifies an ARB file. Check the wording with a translator before sharing a base message across regions.

## Check a pull request

The CLI uses the same resolution code as the browser. Use Node.js 20+ with no dependency installation.

```sh
git clone https://github.com/abdallah-mosulhy/arb-atlas.git
cd arb-atlas
node cli.cjs --demo
node cli.cjs ../my-app/lib/l10n --template en --json
```

To ignore already known issues, pass two directories containing the old and new catalogs. Both must include the same template locale.

```sh
node cli.cjs ./new/l10n --template en --base ./old/l10n --check --json > review.json
```

- **Exit 0** means the scan completed and any requested check passed.
- **Exit 1** with `--check` means a new template fallback, blank result or blank template value was detected. Without `--base`, all current findings count. A change between blank and fallback is also flagged.
- **Exit 2** indicates a bad argument, missing language file or invalid input.

`plan` always describes the current catalog. `changes` compares target results by key, locale and status. Removed keys, removed locales and keys outside the template are listed separately. They do not fail the check.

## Model and limits

This independent tool estimates **message inheritance** for a known supported locale. It does not decide which locale a device will select. The implementation follows the [Flutter generator](https://github.com/flutter/flutter/blob/fd84ba6db81a704a5cc59ea539c3ecc244c930b3/packages/flutter_tools/lib/src/localizations/gen_l10n.dart#L1029-L1096) and [base language requirements](https://github.com/flutter/flutter/blob/fd84ba6db81a704a5cc59ea539c3ecc244c930b3/packages/flutter_tools/lib/src/localizations/gen_l10n_types.dart#L744-L792) at the linked revision. Check your SDK when versions differ.

- Lookup starts in the target file. For `zh_Hant_TW`, the next candidate is `zh_Hant` when supplied, then `zh`. It does not switch to `zh_TW`. If the entire chain lacks a message, Atlas shows the template value.
- A template in the same language chain can supply an inherited message. Empty or whitespace-only strings are flagged separately. Copying the template text into a target still counts as a direct definition.
- Only top-level string resources in the chosen template define the matrix. Metadata beginning with `@` is skipped. ICU patterns and placeholders are displayed literally. Always run `flutter gen-l10n` for syntax and SDK validation.
- Supply a single folder of UTF-8 `.arb` files. Use unambiguous names such as `app_fr_CA.arb` or set `@@locale`. Filename inference covers two-letter language suffixes with optional script and region. Use explicit `@@locale` for three-letter languages. This is not a language registry validator. Conflicting locale hints, duplicate top-level keys, duplicate locales and missing language bases are rejected.
- The browser and CLI accept up to 32 MiB per catalog and 500,000 template-key × locale pairs. The CLI scans one directory, ignores unrelated files and rejects symbolic links to ARB files.

## Development

Open `index.html` with its sibling assets for the source version, or build the standalone file locally. Run the tests before submitting changes.

```sh
node --test
node bundle.cjs
```

The tests include CI exit codes, duplicate keys, Arabic data, script inheritance and 81 combinations of present, absent and blank values. For bug reports, share a small synthetic example instead of private translations.

[MIT License](LICENSE)

## Related tools

- [Webfont Gaps](https://github.com/abdallah-mosulhy/webfont-gaps) — Find translated characters that a webfont cannot display.
- [Bidi Assert](https://github.com/abdallah-mosulhy/bidi-assert) — Check how mixed Arabic and Latin text actually reads on screen.
