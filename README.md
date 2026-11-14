# World 001 — The Village

An independent ambient world: one fictional square kilometre of East Asian countryside. It is not part of [TinyWorlds](https://github.com/sanketssapre-dev/TinyWorlds) and does not share that project's code.

The village runs in the browser with Three.js. Leave it fullscreen on a second monitor. The landscape keeps its own time whether or not anyone is watching.

## Published

A push to `main` runs [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml): Node 20, `npm run build`, then the `dist` artifact is deployed to GitHub Pages.

**https://sanketssapre-dev.github.io/TinyWorldsKilometers/**

## Run

```bash
npm install
npm start
```

Open http://127.0.0.1:4730 . After install, the page does not need a network connection.

## Looking around

- Left and right arrows travel around the village.
- Up and down arrows move slightly higher or lower on the viewing dome.
- F toggles fullscreen. Double-click the view to do the same.
- H hides the control hint. That choice is remembered.

The camera stays where you leave it.

## Time

Twelve real hours pass for each hour in the village, so a full day and night lasts twelve real days. The clock is stored in this browser. Refreshing or reopening the page continues the same morning, afternoon, or night.
