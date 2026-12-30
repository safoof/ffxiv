# Safoof's gposes

A static gallery page for GitHub Pages. There is no build step on GitHub.

## Open or close commissions

Change `commissions` in `config.js` to `"open"` or `"closed"`, then push.

## Add new photos

1. Put the shots you want in the `photos` folder. Delete any you no longer want.
2. Run `python tools/build_gallery.py` (needs `pip install pillow`).
3. Look at the page, then push. **This page is public, so check for chat windows and player names.**

The `photos` folder stays on your PC. Only the smaller web copies are uploaded.

Photos taken within 21 minutes of each other are shown as one set. The last shot is the cover.
