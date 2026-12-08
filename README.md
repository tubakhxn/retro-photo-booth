# Retro Photo Booth

A vintage photo booth that runs in your browser. Make a four-photo strip or a single Polaroid, then download it as a PNG. Everything happens on your device; photos are never uploaded to a server.

## Features

- Camera sessions with a 3-second countdown: four shots for a strip or one for a Polaroid
- Upload one photo for a Polaroid or four for a strip
- Switch print formats after a four-photo session and choose which photo appears in the Polaroid
- Black and white or natural color, eight filters, and an optional perforated wall effect
- Mirror or replace a photo using the buttons on the print (always visible on touch screens)
- Download the finished print as a PNG

## Run locally

With Node.js installed, run from the `retro-photo-booth` folder:

```sh
node server.js
```

Open `http://localhost:5173/`. Camera access requires `localhost` or HTTPS; opening `index.html` directly may block it.

## Deploy to Vercel

The deployable static site lives in `public/`. `vercel.json` sets Vercel's **Other** framework and `public` output directory, so no build command or environment variables are needed.

1. Import the repository into Vercel.
2. If the repository root is the parent `PhotoBooth` folder, set **Root Directory** to `retro-photo-booth`. If this folder is the repository root, leave Root Directory at `.`.
3. Deploy. The site runs over HTTPS, which permits camera access.

## Project structure

```text
public/index.html   page
public/style.css    styling
public/app.js       camera, countdown, print rendering
server.js           local development server
vercel.json         Vercel static site configuration
```

dev/creator=tubakhxn
