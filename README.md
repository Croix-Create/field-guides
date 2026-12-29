# Breezlebub's Guide

Two fan-made game guides behind one start page. Plain HTML, CSS and JavaScript, with no build step.

- `index.html`: the start page
- `hunger/`: guide to HUNGER (characters, builds, professions, quests, maps)
- `remnant2/`: guide to Remnant 2 (bosses, enemies, items), with a Labyrinth Sentinel practice page

## Run it

The Hunger guide loads its data from files, so open the folder through a small web server:

    python3 -m http.server 8080

Then go to http://localhost:8080. Any static host works too. Progress is saved in the browser.

## Update it

`node sync.mjs` copies the latest versions from `../hunger-guide` and `../remnant2-guide`. It only reads those folders.

Unofficial. Game names, art and data belong to their owners. Sources are listed inside each guide.
