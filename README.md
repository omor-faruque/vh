# Photo Viewer (self-contained)

This folder is the entire site: `index.html`, `style.css`, `app.js`, `manifest.json` and `images/`.
No build step, no server. Upload the *contents of this folder* to the root of a GitHub repo.

## Deploy on GitHub Pages
1. Create a repo and upload everything in this folder (keep `images/` and `manifest.json`).
2. Settings → Pages → Deploy from a branch → `main` / `(root)`.
3. Open `https://<you>.github.io/<repo>/`.

## Add more photos later
Run the Node downloader (it writes into this folder), then re-upload `images/` and `manifest.json`. The intro page lists every listing automatically.
Optional prices entered in the downloader are saved in the manifest and shown on listing cards and in the photo viewer.

## Shortcuts
← → navigate · Space slideshow · F fullscreen · G grid · Z zoom · Home/End · Esc

The toolbar's Close button returns to the library, or dismisses the gallery popup when opened inside the downloader.

On mobile, pinch or double-tap a photo to zoom, then drag to pan. Double-tap again or use the zoom button to reset. Swipe to change photos when not zoomed. On desktop, use the zoom button or Z and drag to pan. Zooming pauses the slideshow.
The viewer displays the original downloaded image files without recompressing them; sharpness when zoomed depends on the source image resolution.
