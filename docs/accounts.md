# Accounts and privacy

[Back to README](../README.md)

## Signing up

Sign-up verifies the email address with a six-digit code. Codes last five minutes and allow five
attempts. Sending is rate limited per address, per IP address and globally.

A new account must then add a **passkey or a password** before it can do anything else. Closing the
app does not skip this step. This way, signing in later never depends on receiving an email.

Setting a password needs an email verification from the last five minutes. If it is older, the app
sends a new code first. Adding a passkey requires a sign-in from the last 15 minutes.

## Signing in

- **Passkey or password.** No email is sent.
- **Forgot password.** After a failed password sign-in, request a single-use reset link valid for
  15 minutes. A successful reset signs out every session.

Passkeys are named after the password manager that stores them, for example Google Password Manager
or 1Password. Apple Passwords does not identify itself, so a passkey from an iPhone, iPad or Mac
without an identifier is named Apple Passwords. Rename passkeys in Settings → Account.

Passwords need at least 15 characters. Changing the password signs out other sessions. Sessions last
60 days and renew after a day of use. Keep access to your email for recovery.

## Username and avatar

After securing the account, you choose a username. Others see it on the sets you share, never your
email address.

- 3 to 20 letters, numbers, dots, underscores or hyphens
- unique, ignoring upper and lower case
- changeable any time in Settings → Account

The avatar shows the initials of the username in one of nine muted colors, picked at random when the
account is created. Tap the avatar in Settings → Account to choose another. There are no profile
pictures, so there is nothing to moderate or store.

## Your data

Settings → Account lets you change your username, manage passkeys and password, sign out and delete
your account.

Deleting the account removes your account, sets, folders, drafts and progress, signs out all
sessions and clears the library and audio on the current device. Signing in again later creates a
new, empty account. Server backups and copies already downloaded to other devices are not affected.

The app sends usage events to a self-hosted Umami instance and error reports without secrets or free
text to a self-hosted GlitchTip instance.

In Umami, the Library, Folder, Set, Flashcards and Learn heat maps display a static Quizly
example for the selected screen. The examples contain sample content and load without an account.
The overlay uses rounded tap positions, so its alignment can vary with the original screen layout.
