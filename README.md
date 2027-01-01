# Gathering Winds

**Play it now: https://sinsatbir.github.io/gathering-winds/**

![Birds over the Oeschinensee](public/ui/share.jpg)

A bird-flight game for the browser (three.js + Vite) by Satbir Singh. You lead a flock along a
real route across real terrain: call the flock with a press or touch, gather the lone birds,
ride thermals and winds, and reach the goal. Inspired by *Gathering Sky* (A Stranger Gravity, 2015).

How it was made, from the first page to the last map: **[The making of Gathering Winds](JOURNEY.md)**

Every technique in it, by name and in plain words: **[Techniques used in Gathering Winds](TECHNIQUES.md)**

## Maps
| Map | Route | Notes |
| --- | --- | --- |
| **Oeschinensee to Lake Thun** (`?chapter=kander`) | Swiss Alps, about 31 km | swisstopo terrain, photos and real buildings, falls, rivers, villages |
| **Crater Lake to Mount Scott** (`?chapter=crater`) | Oregon, USA | USGS 3DEP terrain, NAIP photos |
| **Canyon of Wonders** (`?chapter=wonders`) | a stitched 10 x 10 km world, about 26 km | Grand Canyon (USGS/NAIP), Verdon Gorge (IGN), finger and floating mountains, a waterfall and Heaven's Gate to fly through, giant sequoias, a clear morning by default with the sun standing in Heaven's Gate, moons, planets and meteors (G), lakes with herds of long-necked dinosaurs, Tyrannosaurus on the open ground, the odd distant meteorite and one great impact near the end, pterodactyl nests, plants that glow where you pass, spaceships and ancient flyers to summon (Shift+1 to 5), a flight through the Ark's hangar (Shift+6), a lightning storm (Shift+7) and a great gathering at the end; built by `tools/wonders_build.py` |
| **Lapland, Christmas Eve** (`?chapter=lapland`) | the whole chain of the Pallas fells, Finland, one long line of 26 km from north to south | real terrain and forest from Finnish open data, snow laid on by us; the last low sun on laden treetops, then blue dusk, then night with northern lights as you fly; a frozen waterfall, river and lake; lone homes with families out round the fire, Santas and husky teams on the snow, reindeer herds, skiers and a chairlift, red helicopters, glowing balloons and paper lanterns, a Christmas train that keeps you company down the river, an ice castle and a Christmas village of cone-roofed log halls with fireworks at the end |
| **Utah Beach to Carentan** (`?chapter=normandy`) | Normandy, June 1944, about 16 km | IGN terrain and photos; a cinematic, casualty-free WWII battle with ships, aircraft, tanks, bunkers and destructible buildings; always summer, defaults to a stormy night |
| **Hong Kong** (`?chapter=hongkong`) | over Kowloon, across the harbour and through the streets of Central, Admiralty and Wan Chai, 12.6 km | the city's own photographed 3D buildings; by night with lit windows, signs, a drone show and fireworks; ferries, junks and container ships, trams, taxis and buses, the Peak tram; reflections of the city in paint, glass and water. Phones get a lighter copy (about 100 MB at the first start) |

The game is fully offline: it never contacts an outside server, and every map, photo, bird and
sound is packaged in `public/data/`.
Hong Kong is the one exception: it is as large as all the other maps together, so online its files come from a page of
their own, [gathering-winds-hongkong](https://github.com/sinsatbir/gathering-winds-hongkong). To play it from a copy on
your own computer, put the two `data` folders of that repository into `public/`.

## Play
- **Windows:** double-click `Play Gathering Winds.bat` (starts a small local server and opens the browser).
- **Any system:** `npm install`, then `npm run dev` (development) or `npm run build` followed by
  `npm run preview` (the built game). Browsers do not load the data from a file:// address, so always use a server.
- Phone on the same Wi-Fi: `npx vite --host`, then open the "Network" address.

## Controls
- The first time, the game opens with **First Flight**, a short tutorial over Lake Thun that shows the controls one at a time. It is always there in Settings > Tutorial & Help (`?chapter=school`).
- **Rings:** a golden ring marks the birds that can join you. Settings > World > Goal marker has a quieter look, brightness and size, and switches it off; the radar always shows them.
- **Feedback and play statistics:** Settings > Feedback sends a message to the maker. The public page also counts visits without names: minutes on each map, birds gathered, country (from the clock's time zone), kind of device and browser, language, picture quality, game version and the site you came from; no address is written down. Settings > Feedback > Count my visits turns it off, and browsers that ask not to be tracked are not counted. The script that writes both into a Google Sheet is `tools/feedback/Code.gs`.
- **Keys and mouse, touch, or a game controller:** what is on the screen follows what you use. By touch: a thumb stick, a boost button and ✦ to call something (six ready-made layouts are in Settings > Controls: two thumbs, action game, one hand, retro handheld, floating stick, drag to steer). **Move and resize on the screen**, in the same place, lets you drag every control and the radar where you want it and pull its corners to resize it; upright and sideways screens keep their own places. With keys, mouse or a controller those stay out of the picture.
- **Progress** is saved in your browser as you fly (one flight for each map, and the stages you have finished), so a refresh or a closed tab loses nothing. It stays on that device and is never sent anywhere.
- **Feathers** (`tools/birds/feathers.py`): on every bird the primaries, secondaries and tail feathers are separate, cut-out feathers in the bird's own colours, with their own underside.
- **Cinematic** (Settings > Graphics): flight motion blur, a soft background behind your bird, and a closer camera. Each has its own switch.
- **Light** (Settings > Graphics): shadows of mountains, trees and houses, soft shade in corners, rays of a low sun, mountains mirrored in the lakes, and each map's own film colours. Each has its own switch.
- **Ground close up**: the shadows painted into the aerial photos are taken out near the camera, and scanned meadow, forest floor, gravel and scree (Poly Haven, CC0; `tools/ground`) hold up when you skim the land.
- **Clouds**: real volumes on strong computers (`src/deepclouds.js`), soft cards elsewhere; one pattern decides the clouds, their shadows on the land and their reflections.
- **Bounced light**: slopes, walls, trees and birds pick up the colour of the ground around them (`src/bounce.js`).
- **Close to the ground**: grass, flowers, ferns and stones that follow the aerial photo (`src/cover.js`).
- **Wind**: gusts cross the land like the clouds; forests lean and shimmer as one goes through, meadows with them.
- **Phones**: a phone with real graphics power (Mali-G77 and up, Adreno 640 and up, recent Apple) gets a sharper picture that follows what it can hold, sharper photos and an even beat on 120 and 144 Hz screens (`src/phone.js`).
- **Water**: lakes, bays and the Kander carry real waves: fifty wavelengths, each at its own speed, summed on the graphics chip every frame (`src/waves.js`), with rain rings, a sun road and clear shallows over a pebble bed. Shorelines and river outlines are taken from the aerial photo, and the ground is bent to meet them (`tools/water`). The idea of one repeating tile of travelling waves is from [water-world](https://github.com/iamtechartist/water-world) (MIT licence); the code here is our own. Dive over open water to **skim a lake**: the camera comes down with you, wing tips leave rings, clouds lie in the water and a low sun glows through the waves.
- **Snow and rain** (`src/precip.js`): flakes and drops at three distances, drawn over the finished picture at the screen's full sharpness, with motion blur, soft out-of-focus ones close by, shared gusts, light from the sky and lamps round them, and veils of distant fall over the land. Rain is gentle and a storm is heavy. Drops splash on the ground, roofs, lakes and the birds, whose feathers get wet; wet land shines, puddles tremble, mist lies in the valley, snow glitters in the sun. No snowfall in summer, no rain in winter.
- **Waterfalls** (`src/falls.js`): threads and beads in the curtain, falling drops, bursts of splash where the water lands and a boiling pool below.
- **Houses and hedges**: rain stains, cracks and bare brick, ivy, and painted trade boards in the villages round Lake Thun (`src/marks.js`); Normandy's hedges stand rounded, with leaf sprays close up (`src/hedges.js`).
- **Forests** (Settings > Graphics > 3D trees, Tree distance): round Lake Thun every tree is a real one, measured by the Swiss laser survey (position, height, crown; `tools/trees/laser`), and round Crater Lake every tree comes from Oregon's laser survey; elsewhere every crown found in the aerial photo stands up in 3D, out to about 1.1 km on phones and 1.6 to 3 km on computers. The nearest trees are real models with their own leaves, needles and bark (3,000 to 8,000 triangles); further out each is a sharp picture of the same model, taken from twelve sides and lit in the game (`src/farwood.js`, `tools/trees`). Fourteen species, made from the procedural trees of [ProcThreeTree](https://github.com/SamG-Coder/ProcThreeTree) by SamG-Coder and contributors (MIT licence). Every tree within the set distance is planted before the flight and stays: none sprout ahead of the bird. The crowns are found ahead of time (`tools/trees/crowns.py`).
- **Surround** (Settings > Audio): Cinema for speakers, 3D for headphones, or a 5.1 system; gunfire, bursts and aircraft come from where they are.
- **Q** (✦ by touch, X on a controller) lists what can be called across your way on each map; Shift+number calls it at once.
- **Steer:** press and hold where you want the flock to go (touch: drag from where your thumb lands), or arrows / A D.
- **Climb / dive:** the ▲ ▼ buttons, W S, arrows, Space / Shift or the mouse wheel. **Boost:** » button, E or Ctrl.
- **Camera view:** the round button at the top-left, or C: Auto (the start setting: it picks the best view for each place), overhead (from above and behind), top (straight down), horizon, bird's-eye (first person). Z / X zoom.
- **Rivers of air:** let go of the controls and long drafts carry the flock along the route in parts, up over the ridges and down into the valleys. Lose your way for a while and a wind comes to carry you back. Steer at any time to leave one.
- **The end of a stage** is a scene of its own, with a button to the next stage; "Keep flying here" stays on. Lapland ends with the end titles.
- **P** pause (Help and Settings are in the pause menu) · **M** map · **V** sound · **T** picture tone (six looks, also in Settings › Graphics) · **F** stats · **B** next bird · **R** weather · **N** time of day.
- **Music player:** Settings › Audio › Music opens the whole score as a playlist (Space play or pause, N next, P previous, ← → ten seconds, Esc back to the game). **End credits:** Settings › Credits plays them at any time.
- Normandy only: **Shift+1 to 5** call in a glider, paratroopers, fighters, bombers or a German jet.
- Lapland only: **Shift+1** the sleigh · **2** a reindeer herd · **3** fireworks · **4** the northern lights at their strongest · **5** snowfall · **G** shooting stars.
- The Settings panel (O) has map, bird, world, graphics, audio, controls, tutorial and help, feedback, release notes and credits. The notes are in `src/releases.js`.

## Develop
`npm install` · `npm run dev` · `npm run build` (output in `dist/`).
- `src/main.js`: loop, camera rig, input, UI. `src/world*.js`: map data, terrain and water.
- `src/flock.js` (flight model, wings, trails), `src/sky.js` (sun, weather, time of day), `src/fx.js` (clouds, rain).
- Normandy: `src/ww2.js` (vehicles, ships, destructible buildings), `src/air44.js` (aircraft, paratroopers),
  `src/fx44.js` (explosions, smoke, flak), `src/battle44.js` (Utah strongpoints and route skirmishes), `src/ground44.js`, `src/sound44.js`.
- Lapland: `src/lapland.js` (forest, waterfall, moon shadows), `src/northlight.js` (aurora, snow and ice), `src/snowtrees.js`, `src/xmas-village.js`, `src/xmas-lodge.js` (halls, tents, fences, lit woods, sleigh trail), `src/xmas-joy.js` (homes, ski slopes, helicopters, balloons, lanterns, crowds), `src/xmas-life.js` (animals, sleigh, fireworks, sounds). Models: `src/xmas-craft.js` (helicopter, balloons, steam train, sleighs, chairlift, built part by part), `src/xmas-beasts.js` (reindeer, huskies and people, with real fur on the nearest animals; sculpted by `tools/creatures/nordic.py`), `src/xmas-surface.js` (paint, glass, steel, wicker, balloon cloth), `src/xmas-build.js`.
- `src/school.js` (the tutorial), `src/programme.js` (what crosses your way, and when: every aircraft, ship or visitor of a map at least once in a flight), `src/ending.js` (the scene at the end of each stage and the end titles), `src/titles.js` (their text), `src/autocam.js` (the Auto camera: a plan of views for each map), `src/currents.js` (the drafts that carry the flock and the wind that brings it back).
- `tools/birds/relief.py` gives the other birds feathers in relief, from their paint and their anatomy.
- Birds: `tools/birds/sculpt.py` builds a bird feather by feather (lofted body, wing arm with rows of coverts, a card for every flight and tail feather); `tools/birds/photo.py` takes the plumage from photographs (CC0 and CC BY, listed in `birds.py` by observation number, not included here), `tools/birds/ao.c` works out how much light reaches each point; `tools/birds/birds.py` holds the peacock, vulture, pelican, toucan and Formosan magpie. No scans and no AI generator (it needs the photographs in a folder named by `BIRD_PHOTOS`): `python3 tools/birds/birds.py peacock`. The other birds were modelled with Meshy AI (CC BY 4.0). `src/bird-models.js` joints and lights them, `src/spirit.js` is the spirit orb.
- Music: `src/score-files.js` fetches a map's film score phrase by phrase (the opening before anything else, so the music starts with the flight even on a slow connection); `src/score.js` plays it and follows the flock's place on the route (four pieces and three joining pieces per map, three and two for Normandy; `tools/score_measure.py` finds the beat, bars and phrases of a recording, `tools/score_build.py` cuts and packs them into `public/data/music/<map>`); `src/music.js` is quiet generative music, the fallback when a score cannot be loaded. `node tools/audit/score_flight.cjs lapland 46 out.wav` renders the score of a whole flight at 46 m/s to a file. `src/xmas-sound.js` plays the bands at the homes and the fireworks. The recommended mix (music first) is `MIX` in `src/main.js`; Settings > Audio can always go back to it.
- `tools/`: Python scripts that build the map data (`*_build.py`, `*_tiles.py`) and `tools/audit/run_browser.cjs`,
  the automated browser check: `node tools/audit/run_browser.cjs normandy kander crater`.
- Quality is automatic (render scale adapts to the frame rate); `?scale=1` fixes it, F shows the technical readout.

## Data sources and credits

**Made by** Satbir Singh (creator and director; [LinkedIn](https://www.linkedin.com/in/sinsatbir/), [Facebook](https://www.facebook.com/sinsatbir), [YouTube](https://www.youtube.com/@ArchQuest86)), with Claude by Anthropic (programming and rendering), Google Gemini (research, ideas and help along the way) and Google Flow Music (original music).
- **Kander:** terrain and imagery © swisstopo (swissALTI3D 2025, SWISSIMAGE 2024, trees from swissSURFACE3D); the houses are the real ones, roof by roof, from swissBUILDINGS3D 3.0 (© swisstopo); what kind each is, a few sheds, churches and meadows © OpenStreetMap contributors (ODbL); roof tiles, boards, plaster and stone from Poly Haven (CC0).
- **Crater Lake:** USGS 3DEP elevation and USDA NAIP aerial photography via The National Map (public domain); trees from the laser survey of the Oregon Department of Geology and Mineral Industries (DOGAMI), Oregon Lidar Consortium.
- **Normandy:** IGN Géoplateforme (RGE ALTI, historical aerial photographs coloured with BD ORTHO), Licence Ouverte Etalab 2.0.
- **Canyon of Wonders:** USGS 3DEP and USDA NAIP (public domain), IGN RGE ALTI and BD ORTHO (Etalab 2.0), close-up texture grain, and the scanned plants, bark, cliff and forest floor (`tools/flora`), from Poly Haven (CC0). The mountains' shapes are carved by `tools/islands`; the dinosaurs, lakes, nests and glowing plants are built in code (`src/valley.js`, `src/marvels.js`). The planets, moons, galaxy, water, waterfall and ship-hull textures are generated by `tools/skybake`; the ships and ancient flyers are built in code (`src/visitors.js`).
- **Lapland:** contains data from the National Land Survey of Finland (Maanmittauslaitos), Elevation model 2 m and orthophotos, 12/2026, CC BY 4.0, via CSC's Paituli service; relief x 1.45. The photos only tell the game where forest and rock are (`tools/lapland_fetch.py`, `tools/lapland_build.py`; homes and ski runs were placed with `tools/lapland_places.py`). Trees: Poly Haven models (CC0) and our own spruces and birches, snowed on and photographed by `tools/flora/snow_bake.py`. Village, animals and people (`tools/creatures/nordic.py`), sleigh, train and sounds are our own; the carol is "Stille Nacht" by Franz Xaver Gruber (1818, public domain).
- **Hong Kong:** 3D Visualisation Map, buildings, terrain, aerial photographs, roads and trees (c) The Government of the Hong Kong SAR, from the Lands Department and the Transport Department, via the CSDI Portal and DATA.GOV.HK; cut, reduced and in places redrawn by us (`tools/hongkong`). The Government has no part in this game. Cars, buses, trams and ships are our own models; company names are invented.
- **Music (all maps):** original pieces made with an AI music generator, Google Flow Music, to Satbir Singh's direction (AI-made audio, carrying Google's SynthID watermark); cut into phrases and joined by our own tools. The jingles at the homes in Lapland were made the same way. The seven carols are old public-domain tunes, arranged in `tools/carols_build.py` and played on the FluidR3 GM sampled instruments (Frank Wen, MIT licence). The firework sounds are synthesised by `tools/fireworks_sound.py`.
- **Bird sounds:** xeno-canto and iNaturalist recordings (CC0, CC BY, CC BY-SA); recordists are listed in Settings > Credits.
- **Bird photos:** Wikimedia Commons, credited in Settings > Credits.
- The full list is always in the game under Settings > Credits.

## Licence
Code and original artwork © 2026 Satbir Singh, all rights reserved: play it and read it freely, but ask before reusing it. Map data, photographs, sounds, 3D bird models and libraries belong to their makers and keep their own licences, listed above and in the game under Settings > Credits.
