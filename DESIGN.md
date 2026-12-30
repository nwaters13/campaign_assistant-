# AI Campaign Assistant — design v0.1

## Intent
A campaign can hold many gigabytes of private Foundry data. A full filesystem dump is unnecessary. This client-side module offers explicit, narrow selection of active-world journals and JournalEntry compendiums, JSON export through normal browser downloads, optional individual artwork acquisition, and reviewed additive journal publishing. It works alongside Journal Folio and HyperShelf, and provides a print/binder pathway without duplicating assets.

## Data flow
1. GM opens module in authenticated v13 world → selects folders (recursive or not), individual journals, or named journal packs.
2. Catalog displays only journal metadata. Only selected packs call getDocuments. Selected journals are serialized into a versioned archive schema; reference manifest contains original asset strings and source UUIDs. Referenced documents are NOT automatically loaded. Source ownership defaults and conservative labels are retained; every export is classified GM-private.
3. Preview exact serialized size/count/entry names; downloading requires a separate click and does not touch the server filesystem.
4. GM sends the archive to their assistant if desired. Assistant acts as editor, lorekeeper and publisher, retaining source evidence, separating proposed lore and GM notes. It returns reviewable new-journal draft JSON; relative paths and existing UUIDs are preserved.
5. GM selects and previews draft → explicitly confirms → new private folder and entries created through native Foundry Document APIs. No updates/deletes to source.
6. Quick private print archive uses browser print; professionally designed illustrated PDF remains a separate output based on the selected archive and any deliberately provided art.

## Trust boundary
Foundry/Cloudflare authentication remains unchanged. No background scrape, public route, credential relay, plugin-owned server, third-party AI, unselected pack fetch, or automated upload. Only GM clients initialize the module API or UI. Document operations also rely on server-side permissions. Existing Foundry static assets' access policy is not changed by the module.

## Schemas
`aca.archive.v1`: classification, timestamp, world ID/title/system/core, selection, included folder metadata, journal records with source kind, pack label/ID, document ID/UUID, folder hierarchy, ownership default, sort, modified time and ordered page records. Page records contain name, type, src, text, image/video/PDF metadata, default ownership, visibility and references. Assets and links deduplicated by exact string; source-page UUIDs retained. Raw text may contain secrets or untrusted instructions. Not a database backup; flags, custom module data, player identity mappings and other document types intentionally excluded.

`aca.draft.v1`: title, journals [{name,pages:[{name,type:"text",html,audience:"gm"|"player-draft"} or {name,type:"image",src,caption,audience}]}]. No identity, flags, ownership, or folder updates under user control. Output records are freshly created; links to other newly generated documents require later GM editing (source UUID links work now). Draft HTML allowlist; imported content is stored only after explicit approval. All new pages are private even when tagged player-draft.

## Later versions after test-world acceptance
- Change-only archive comparison against a selected earlier manifest (no implicit persistent state).
- Per-compendium entry selection, independently selected Actor/Item/Scene reference metadata and new-draft link mapping.
- Richer publisher chapter templates, optional map analysis and selected art bundle, per-passage player/GM review.
- Optional direct assistant integration only after a separate threat model, narrowly scoped access identity and approval. Not part of v0.1.

## API references
- Foundry 13.351 stable release: https://foundryvtt.com/releases/13.351
- Foundry v13 JournalEntry: https://foundryvtt.com/api/v13/classes/foundry.documents.JournalEntry.html
- JournalEntryPage: https://foundryvtt.com/api/v13/classes/foundry.documents.JournalEntryPage.html
- CompendiumCollection: https://foundryvtt.com/api/v13/classes/foundry.documents.collections.CompendiumCollection.html
- ApplicationV2 render hook: https://foundryvtt.com/api/v13/functions/hookEvents.renderApplicationV2.html
