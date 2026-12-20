# Quizlet sync and library files

[Back to the app guide](app.md)

## Sync from Quizlet

1. [Install the Quizly Chrome extension](../tools/quizlet-exporter/README.md) and sign in on any Quizlet page.
2. Open the extension and choose **Sign in to Quizly**. Use your password or passkey in the Quizly tab. If you already have Quizly open and signed in, the extension uses that session.
3. Reopen the extension, check the Quizlet username and Quizly email address, then choose **Sync**. Keep the Quizlet and Quizly tabs open. You can close the popup.
4. Choose **Open Quizly** to study. Expand issues to see which titles need attention.

Sync runs only on request and never writes to Quizlet. Each new run reads the library again, including sets found inside folders. The popup shows folder progress while discovering sets and set progress once discovery finishes. **Resume** uses the saved checkpoint for the same accounts. **Start over** reads the library afresh. Neither option rolls back completed saves.

## Use files instead

- In the extension, **Export** and then **Download JSON** save a Quizlet library without sending it to Quizly. Reset the completed export before capturing a fresh one.
- In Quizly, open **Settings → Import / Export → Choose JSON files**, select one or more extension exports and choose **Import files**. Import requires a signed-in account and a connection. For individual CSV or TSV sets, use the set editor.
- **Download JSON** in Quizly saves your own sets and folders, drafts, study progress, preferences, username, avatar color and selected device settings. Offline exports contain the data available on that device. This file is a Quizly data export. The Quizlet importer accepts the extension's format only.

## How updates work

New items are private. Quizly identifies them by your Quizly account, Quizlet username, item type and Quizlet ID. Importing the same file twice or syncing after a file import avoids duplicates. Renaming a Quizlet account creates a new source. If you import multiple snapshots of the same library, import the newest last.

When Quizlet changes, Quizly updates the matching item unless it was edited, deleted or shared in Quizly. This also protects sets shared through folders. A missing source item never deletes a Quizly item. Folder changes require all members to be available. Removing members also requires a verified membership count or an explicitly empty folder. Unchanged term and definition pairs keep their card IDs and progress. Edited pairs start fresh.

Quizly imports the last activity date when Quizlet provides one. Sync again or reimport a file to add dates to previously imported sets. These dates are private and separate from Quizly study progress. Recent lists use the latest Quizly study time or Quizlet activity date, with undated items last. A folder uses the latest activity among its sets.

Images, audio and individual Quizlet study sessions are excluded. The extension requests custom separators to preserve line breaks and tabs when possible. For older tab-separated files, Quizly treats extra lines as continuations of the preceding definition when the card count matches. Review those line breaks after import. Such guesses cannot overwrite an existing set. Re-export if a card has a missing side or the count is inconsistent.

## Data handling

The extension uses the signed-in tabs. Credentials stay on their respective sites. The extension keeps unfinished work in this browser profile and discards the raw sync checkpoint after completion. The independent JSON checkpoint stays until reset. Quizly stores the source mapping, a content digest and the last imported version alongside your library. Deleting your Quizly account clears the mappings.
