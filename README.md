# Breezlebub's Guide

Two fan-made game guides behind one start page. Plain HTML, CSS and JavaScript. `build.mjs` turns every guide section into its own page so search engines can find it.

- `index.html`: the start page
- `hunger/`: guide to HUNGER (characters, builds, professions, quests, maps)
- `remnant2/`: guide to Remnant 2 (bosses, enemies, items), with a Labyrinth Sentinel practice page

## Run it

Build the site into `dist/`, then open it through a small web server (needs Node 22):

    node build.mjs
    python3 -m http.server 8080 -d dist

Then go to http://localhost:8080. Netlify runs the same build on every push. Only the live site (`main`) may appear in search results. Progress is saved in the browser.

## Update it

`node sync.mjs` copies the latest versions from `../hunger-guide` and `../remnant2-guide`. It only reads those folders.

Unofficial. Game names, art and data belong to their owners. Sources are listed inside each guide.
