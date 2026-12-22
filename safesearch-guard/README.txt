SafeSearch Guard v3 (AI-powered)

INSTALL
1. Open chrome://extensions and turn on Developer mode.
2. Load unpacked -> select this folder.
3. The settings page opens. Set a password.

AI CHECK
- Open settings, tick "Turn on AI check", paste your Anthropic API key, save.
- Searches not caught by the lists are checked by Claude (claude-haiku-5-5).
- Only the search text is sent, never page content. Answers are cached.
- If the AI or internet is unavailable, the search is allowed.
- The key is stored in the extension, so keep the settings password private.

WHAT IS PROTECTED
- Settings and lists need the password.
- Opening chrome://extensions needs the password (unlocks for 5 minutes).

EXTRA STEPS (needs a Windows admin account)
- Double-click disable-incognito.reg, then restart Chrome. This turns off
  Incognito, where extensions do not run. Use enable-incognito-again.reg to undo.
- Use a different account for daily use (no admin rights), and keep the admin
  password to yourself. Otherwise the person can just undo these steps.
- Best add-on: set DNS to CleanBrowsing Family (185.228.168.168 / 185.228.169.168)
  on the router or the device. It blocks adult sites in every browser.

LIMITS
- The password only guards the extension's own pages. Someone with admin access
  can still remove it from the Chrome folder or use another browser.
