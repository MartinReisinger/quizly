# App guide

[Back to README](../README.md)

## First launch

Quizly opens an Italian example set. Tap **+** to create your own set or folder,
or use the back arrow to open the library. Public links open the shared material directly.

Guest sets, folders, drafts and study progress stay in this browser. Anyone using the
same browser profile can access them. Clearing site data deletes them.

- Open **Settings** to install Quizly or sign in. On iPhone, use Safari's Share menu
  and choose Add to Home Screen.
- New accounts require a passkey or password and a username. Voice downloads and
  Quizlet import are optional. See [accounts](accounts.md).
- To sync guest work, sign in and choose **Copy guest sets to account** in the library.
  This creates private copies with study progress. Originals and drafts stay in the
  guest library. Later edits to guest originals stay separate.

See [Quizlet sync and library files](quizlet-sync.md) to move a library in or out of Quizly.

## Studying

Open a set and pick a mode.

**Flashcards** remembers the last mode per set. Browse, basic sorting and spaced repetition keep
their own card order and position. Stars are shared across modes.

In Browse, press Play between the arrows to hear the visible side, flip to the answer and continue
through the deck. Playback stops on the last answer. Pause keeps your place, and Play reads the
current side again. Autoplay leaves your text-to-speech preference unchanged.

In spaced repetition, drag a card sideways to rate it. Past 13% of the card width the first rating
applies, past 38% the second. From far left to far right the next review is in 1 minute, 5 minutes,
10 minutes or at least 4 days. The back button beside Show answer undoes the last rating.

**Learn** asks multiple choice questions in rounds. Answer by tapping or with the keys 1 to 4.
Correct answers play a chime and advance after two seconds. Wrong answers wait for Continue.

## Editing

- **Import cards** reads CSV, TSV or text files, or a pasted table. Common headers and separators
  are detected and every field is trimmed. Review the cards before adding them.
- **Create with ChatGPT** copies a prompt with a TSV example to the clipboard. Nothing is sent to an
  AI service from Quizly.
- **Export cards** downloads the current terms and definitions as CSV, TSV or TXT with a header,
  in UTF-8, including unsaved edits.
- Drafts save locally. Signed-in drafts also sync privately until saved or discarded.

## Sharing

Sharing requires an account. Only the owner can edit. Each set or folder has one of three access levels:

| Access | Who can study it |
| --- | --- |
| Only me | The owner |
| Anyone with the link | Everyone with the link, also without an account |
| Public in search | Also every signed-in user through search |

Copy link saves the selected access first, so the copied link works immediately. Sharing a folder
grants access to all its sets. Search covers titles, authors, terms and definitions.

Sets and folders by other people, including the example set, can't be deleted. Hide them instead from
the options menu. Hidden items stay out of the library, search and the progress card on all your
devices. Their link still opens them.

Sets shared with specific usernames before that option was removed keep their grants until their
access changes.

## Library

Signed-in users see only their own sets and folders by default. Turn off **Mine only** to include
shared and public ones. The card with your last studied set and its progress always stays visible.

## Offline and sync

Quizly stores your sets, folders, settings, progress and unsent changes in IndexedDB, so it works
without a connection. Signed-in changes sync when the connection returns or the app reopens online. Use the set menu to download a
shared set for offline use or to remove the local copy.

- Editing the same set on two devices at once keeps both versions. The second becomes a private
  conflict copy, so nothing is lost.
- Progress and preferences use the last write.
- Several open tabs append changes through IndexedDB transactions and take turns syncing with Web Locks.

Signing out clears the cached account library and leaves guest work in place. Quizly retains the ID mapping for copied sets and folders so it can skip them on later imports. Use a personal browser profile.

## Voices

Voices are generated on the device by [Kyutai Pocket TTS](https://github.com/kyutai-labs/pocket-tts),
so pronunciation also works offline and no text leaves the device.

- Set the language of terms and definitions in the editor menu.
- Turn on text-to-speech in Learn or Flashcards. Each mode has its own speed from 0.5x to 2x, and the
  tempo changes without changing the pitch.
- While speech is on, the next answers are prepared ahead in queue order.
- **Prepare audio in advance** also prepares the visible card for manual playback. It is off by
  default because it uses battery even for audio you never play.
- Each time you turn on text-to-speech or advance audio preparation, Quizly asks you to confirm.
  Generating speech with AI on your device uses more battery and warms it up.
- Download voices during onboarding, in Settings, or by tapping a speaker.

Each language needs about 132 MB, plus a shared 15 MB runtime. Downloads resume after reconnecting.
The browser may remove cached data when storage runs low. Removing a voice also clears its audio.

## Appearance and feedback

The interface follows the device language (German or English) and appearance. Choose light or dark
in Settings to override it. The selected accent color generates the palette for both modes.

Haptic feedback depends on the browser and device. On iPhone it uses the native switch tick.
