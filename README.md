# PPUSA War Call Notifier (paid)

Automated GitHub workflow that gives a player notification info when they pay you,
paired with a Chrome extension that checks whether you have updated and pushed your
notifications to the repo.

Two extensions, one repo:

| Folder | Who runs it | What it does |
| --- | --- | --- |
| `publisher/` | you | Reads your `/notifications` page, flags war calls, encrypts the payload, commits `locked/notis_<timestamp>.enc`, updates `index.json` |
| `buyer/` | the player | Checks `paid.json` for their GitHub username, unlocks for 1 hour, downloads and decrypts the newest locked file |

## Publish (you)

1. Load `publisher/` unpacked in Chrome.
2. Open `https://powerplayusa.net/notifications` while signed in.
3. Click the toolbar icon. Fill **repo** (`owner/ppusa-notify`), a fine-grained
   GitHub token with **Contents: read/write**, and an **encryption passphrase**.
4. Click **Publish notis**. You get `locked/notis_2026-11-30T08-15-00-000Z.enc`,
   `index.json` and a refreshed `paid.json`. The timestamp in the filename is the
   publish time; the buyer extension shows it.

## Payment (you decide)

Edit `paid.json` in the repo (or let the publisher keep the file current):

```json
{
  "buyers": {
    "their-github-username": {
      "paidUntil": "2026-12-31T00:00:00Z",
      "note": "1 month, paid 2026-11-30"
    }
  }
}
```

`paidUntil` is the only gate. Revoke by deleting the entry or moving the date back.
The player's copy re-checks on unlock; an unlock bought before a revocation lasts at
most one hour.

## Issue a buyer copy

1. Copy `buyer/` into a folder for that player.
2. In `config.js` set `repo`, the **same passphrase** you used to publish, and keep
   `PROTECTED` as-is.
3. Re-run `node tools/make-integrity.mjs` and push, so `integrity.json` matches your
   edited `config.js`. If you skip this, the copy refuses to unlock (that is the gate
   working, not a bug).
4. Zip and send. They load it unpacked, type the GitHub username they paid with, and
   press **Unlock**. Access lasts one hour, then they unlock again (still paid) or pay.

## "He can't change his extension"

`buyer/background.js` re-hashes every protected file against `integrity.json` on
startup and every 5 minutes, and on any mismatch clears the unlock and shows
*"was modified"*. `tools/make-integrity.mjs` (and the included workflow) rebuild that
manifest whenever the buyer build changes.

**Honest limit:** a browser extension cannot be made tamper-proof for someone who
controls the machine. They could remove the check, or read the passphrase out of
`config.js`, because the extension must contain whatever it needs to decrypt. The
integrity gate stops casual editing and re-zipping, not a determined reverse
engineer. Real enforcement needs the payload to stay on a server you control and be
served per-buyer; this design deliberately avoids a server.

## Security notes

- Never commit the GitHub token; it lives in the publisher's `chrome.storage`.
- `paid.json`, `index.json` and `locked/` are public by design (buyer must read them).
- The payload is AES-GCM with PBKDF2-SHA256 (200k iterations, random salt + IV per
  publish). Without the passphrase the public files are useless.

## Updating

Both builds ship the same drop-in updater (`updater.js`, `updater-page.js`,
`updater.html`, `updater-config.js`):

- **Buyer**: **Update** button in the popup opens `updater.html`.
- **Publisher**: **Updates** button in the publisher panel opens the same page.

The updater links the installed folder once, compares git blob SHAs against the latest
`main` commit through jsDelivr, downloads only changed files and verifies each one. This
repo keeps the extensions in subfolders, so both configs set `basePath` (`buyer` /
`publisher`): local paths are the installed folder, `basePath` is where it lives here.

The buyer's `config.js` `PROTECTED` list now includes the four updater files, so
`integrity.json` covers them too and a tampered updater fails the unlock check.

Buyers who already installed 1.0.0 have no updater yet and need the new zip once;
after that the button works.
