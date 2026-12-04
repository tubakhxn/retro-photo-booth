# Retro Photo Booth

A vintage photo booth that runs in your browser. Open it, smile at your webcam, and get a real-looking black-and-white photo strip you can download as a PNG.

Everything happens on your device. No backend, no accounts, no API keys. Photos are never uploaded.

## What it does

- Live webcam preview in a retro booth interface
- 3-second countdown before each of 4 photos, with time to change your pose in between
- Shutter flash and sound
- Combines the 4 photos into one tall, aged-paper photo strip with film grain
- Switch between black and white or natural color
- Vintage filters: Classic, Amber, Faded, Noir
- Optional perforated booth wall look
- Retake all four, or download the strip as a PNG

## How to use it

1. Click **Enter Photo Booth** and allow camera access.
2. Click **Start Photo Session**.
3. Pose after each 3-2-1 countdown. Four photos are taken.
4. Pick a color mode and filter, then click **Download PNG**.
5. Not happy? Click **Retake all four**.

## Run it on your computer

**Windows:** extract the ZIP and double-click `START.bat`. It installs Node.js if needed and opens the site at `http://localhost:5173`.

**Mac / Linux:** run `./START.sh`.

Or manually, with Node.js installed:

```
node server.js
```

The camera only works on `localhost` or HTTPS, so don't open `index.html` by double-clicking it in some browsers.

## Put it on GitHub Pages

The site files live in the `docs` folder, so GitHub Pages can serve them directly.

1. Create a new repository, for example `retro-photo-booth`.
2. Upload everything in this folder to it.
3. Go to **Settings > Pages**.
4. Under **Build and deployment**, set Source to **Deploy from a branch**, Branch to `main`, and Folder to `/docs`. Click Save.
5. After a minute it is live at `https://YOUR-USERNAME.github.io/retro-photo-booth/`.

GitHub Pages uses HTTPS, so the webcam works.

## Project structure

```
docs/index.html   page
docs/style.css    styling
docs/app.js       camera, countdown, strip rendering
server.js         tiny local server
START.bat         Windows launcher
START.sh          Mac / Linux launcher
```

dev/creator=tubakhxn
