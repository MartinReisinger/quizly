# Quizly for Chrome

## Install

1. Download **Quizly.zip** from [GitHub Releases](https://github.com/MartinReisinger/quizly/releases). Choose the named asset under **Assets**.
2. Unzip it and keep the **Quizly** folder in a permanent location.
3. Open `chrome://extensions` in desktop Chrome and enable **Developer mode**.
4. Click **Load unpacked** and select the **Quizly** folder containing `manifest.json`.
5. Sign in to Quizlet and open Quizly from Chrome’s extensions menu on any Quizlet page.

For updates, replace the files in that folder and click **Reload** on the Quizly card.
If you cloned the repository, load `tools/quizlet-exporter` directly.

## Sync

Open Quizly in the extensions menu. Choose **Sign in to Quizly** and use your passkey or password in the Quizly tab. Reopen the popup, check both accounts and click **Sync**.

Keep Chrome and both sites open. You can close the popup. Use **Pause** and **Resume** to continue later. If Quizlet requests a security check, choose **Open Quizlet**, complete the check and resume.

After a few items, the popup estimates the time left in the current step. The estimate starts fresh when you resume.

Sync includes the last activity date when available and creates private sets and folders. Repeat runs protect your edits in Quizly and keep progress on unchanged cards. Quizlet is never modified. The extension uses your existing browser sessions and only sends library data to Quizly when you request sync.

## Download a file

Use **Export** below the sync controls and then **Download JSON**. Quizly sign-in is optional for this. You can import the file later in Settings under **Import / Export** in Quizly.

If Quizlet does not offer export for a set, expand the issues list to see its title. **Reset** clears this Quizlet account’s local JSON checkpoint. Downloaded files and synced items stay intact.
