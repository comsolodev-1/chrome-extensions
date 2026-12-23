SafeSearch Guard v7

INSTALL
1. Open chrome://extensions and turn on Developer mode.
2. Load unpacked -> select this folder.
3. Click the shield icon (pin it to the toolbar). Follow the 2 setup steps:
   password and recovery code.
4. Everything (settings, lists, AI, security, theme) is inside the popup.

PASSWORD RULES
- At least 8 characters, with letters and numbers. Common passwords are refused.
- 5 wrong tries = locked for 1 minute. Locks get longer each time:
  1 min, 5 min, 15 min, 1 hour, 24 hours. Applies to every password check.
- Changing the password or making a new recovery code needs the current
  password or the recovery code.
- Forgot the password? Use the recovery code on the lock screen.

AI CHECK (Gemini)
- Models are tried top to bottom. If one fails, the next is used. A model that
  fails is skipped for a few minutes. If all fail, the search is allowed.
- Edit the model list in the AI tab. Use "Test models" to see which ones work.

THEME
- Light, dark, or match system. Use the icons at the top of the popup.

EXTRA STEPS (Windows admin account)
- disable-incognito.reg turns off Incognito (extensions do not run there).
  enable-incognito-again.reg undoes it.
- Use a normal (non-admin) account for daily use and keep the admin password private.
- Set DNS to CleanBrowsing Family (185.228.168.168 / 185.228.169.168) to block
  adult sites in every browser.

LIMITS
- Someone with admin access can still remove the extension files or use another browser.
