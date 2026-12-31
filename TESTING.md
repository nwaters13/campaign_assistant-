# Validation report — 0.1.2

Target: Foundry VTT 13.351 (latest official v13 release listed on December 30, 2026).
Status: private test build; not tested inside a licensed live Foundry server.

## Passed
- Node syntax checks for both ES modules.
- Node test suite: five tests covering recursive/individual/unfiled folder selection, deduplication, selective pack reads, asset references and source UUIDs, private/archive guard, local image allowlist, GM access gate, and new/private import payloads.
- Chromium integration test against a synthetic Foundry v13-shaped API: GM-only launch from the Journal directory, no initial selection, checked-folder descendants plus chosen pack, no unrelated pack reads, local JSON download with exact data and references, print preview, no image requests until explicit individual raster download, sanitized draft preview, confirmation gate, creation of a fresh private journal/page payload, removal of script/event-handler/external URL/macro content, no player UI/API, no JavaScript errors.
- Visual inspection of the mock export panel. This is not a screenshot of a live world.

Test commands:
```sh
node --test tests/core.test.mjs
# Python Playwright + a compatible local Chromium binary:
CHROMIUM_PATH=/path/to/chromium python tests/browser_test.py
```

## 0.1.1 download regression
- A real visible download link inside the modal was tested with 1,674 synthetic journal pages and a JSON archive above 18 MiB. Browser download completed and parsed with every record accounted for.
- Save JSON as… was tested using a mocked native file-picker handle and exact byte-count assertion; the actual operating-system picker remains to be verified on the user’s browser.
- No archive content or generated blob URLs are transmitted to the server.

## Test-world acceptance (still required)
1. Install and enable on Foundry v13.351 with a test world/backup. Try journal-sidebar button and GM Script macro fallback.
2. Create a world journal folder with descendants and an unrelated world journal. Select folder, an individual journal and a small journal compendium. Confirm preview count and JSON content, then check no unrelated material is exported.
3. Verify artwork paths with spaces, compendium UUID links, PDF pages, GM notes and image captions. Download one explicitly selected small image; do not change Cloudflare policy.
4. Open a raw print preview, enable images only as needed, save a PDF. Confirm binder margin and printed pages.
5. Import examples/campaign-draft.json, review and confirm. Verify new entries are under a new folder with no player access; original record IDs and content are unchanged.
6. Connect a normal player account to confirm no launch control, and no access to newly imported draft content. Test with Journal Folio enabled.
7. Verify private installation or authorized manifest release from the GitHub repository.

No production credentials, data or assets were used in the tests.

## 0.1.2 regression
- Native page title display defaults off for both text and image pages, with explicit opt-in. Node test verifies both paths; browser integration checks the default private create payload. Existing journals remain untouched.

## v0.1.3
Chromium regression includes unique secret IDs (source IDs discarded), scoped CSS and the local cover resource. Ordinary journal styling is unmodified. The live licensed Foundry v13 world remains the final acceptance test.
