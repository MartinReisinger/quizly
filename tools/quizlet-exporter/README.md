# Quizly for Chrome

## Install

1. Unzip the extension or download the [Quizly repository](https://github.com/MartinReisinger/quizly/archive/refs/heads/main.zip) and unzip it. In the repository, the extension is in `tools/quizlet-exporter`.
2. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select the folder containing `manifest.json`. If you updated the same folder, click **Reload** on the Quizly card.
3. Sign in to Quizlet and open the extension on any Quizlet page. Pin Quizly in Chrome’s extensions menu if you want quick access.

## Sync

Open Quizly in the extensions menu. Choose **Sign in to Quizly** and use your passkey or password in the Quizly tab. Reopen the popup, check both accounts and click **Sync**.

Keep Chrome and both sites open. You can close the popup. Use **Pause** and **Resume** to continue later. If Quizlet requests a security check, choose **Open Quizlet**, complete the check and resume.

Sync creates private sets and folders. Repeat runs protect your edits in Quizly and keep progress on unchanged cards. Quizlet is never modified. The extension uses your existing browser sessions and only sends library data to Quizly when you request sync.

## Download a file

Use **Export** below the sync controls and then **Download JSON**. Quizly sign-in is optional for this. You can import the file later in Settings under **Import / Export** in Quizly.

If Quizlet does not offer export for a set, expand the issues list to see its title. **Reset** clears this Quizlet account’s local JSON checkpoint. Downloaded files and synced items stay intact.
