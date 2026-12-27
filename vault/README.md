# Strongbox

## Install
1. Unzip this folder somewhere permanent.
2. Open chrome://extensions and turn on Developer mode.
3. Click "Load unpacked" and choose the vault-extension folder.

## Use
- Create a master password (it cannot be recovered).
- Log in form filled in but not submitted: open Strongbox > Save from page > Save login.
- On a saved site: open Strongbox > Fill.

## Save prompts
After you log in, a "1" badge appears on the icon. Open Strongbox to save or update. Offers expire after 5 minutes.
Reload open tabs after installing or updating.

## Security
- AES-256-GCM, key derived with PBKDF2-SHA256 (600,000 rounds).
- Key is held in session memory and dropped after 5 idle minutes or browser restart.
- A content script runs on every http/https page to detect logins.
- Fills only on an exact origin match, and only when you click.
- Not independently audited. No sync. Uninstalling deletes the vault, so keep a backup.
