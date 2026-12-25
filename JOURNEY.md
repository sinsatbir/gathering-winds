# The making of Gathering Winds

*How a one-page experiment became a flight over five real landscapes, in about 22 working days between 21 November and Christmas 2026.*

![Lapland, Christmas Eve](public/ui/still-lapland.webp)

The [README](README.md) says what the game is and how to run it. This page tells how it came to be: what was tried, what failed, what was thrown away, and how many different things had to come together.

Gathering Winds was directed by **Satbir Singh**, who chose the places, the birds and the music, flew every build and sent back what was wrong with it. The programming was done by **Claude**, Anthropic's AI. Almost all of the ground is real, measured by the mapping agencies of four countries.

## In numbers

| | |
| --- | --- |
| Days with work on them, first file to public release | about 22 |
| Calendar days over the same time | 35 (21 November to 25 December) |
| Hours with work going on, from 1 December | about 100 |
| AI tokens used | roughly 2 to 5 billion, nearly all of it re-reading (see [Tokens](#tokens)) |
| Stages in the game | 5, plus a tutorial |
| Maps built and then removed | 3 (Chicago, Melbourne, and an invented Alpine range) |
| Birds to fly | 32, and a spirit orb |
| Music | 19 film-score pieces, 14 joining pieces, and the end title "Homeward" |
| Game code | about 21,000 lines, plus the Python and C tools that build the maps, birds and sounds |
| Map, picture, model and sound data | about 760 MB |
| Swiss source files downloaded for the first map alone | 570 files, 1.3 GB |
| Saved versions since records began on 18 December | more than 70 |
| Computer it was tested on | a laptop with an Intel Core i5-12450H and no separate graphics card |

## Who and what took part

| Part | Tool or source |
| --- | --- |
| Programming, pictures, sound design | Claude: begun with Opus 4.6, continued with Opus 5.5, finished with Opus 5.6 |
| Showing the game in the browser | three.js and Vite |
| 3D birds | Meshy AI, then our own feather-by-feather modelling tool for the last five |
| Driving the Meshy website for a batch of birds | Google Antigravity, working from a written brief |
| Switzerland | swisstopo heights and aerial photographs |
| United States | USGS 3DEP heights, USDA NAIP photographs |
| France | IGN heights and photographs, including old ones of Normandy |
| Finland | National Land Survey heights and photographs |
| Houses, churches, meadows, streets | OpenStreetMap |
| Plants, bark, rock | Poly Haven |
| Bird photographs and voices | Wikimedia Commons, iNaturalist, xeno-canto |
| Music | Google Flow Music, cut and joined by our own tools |

## The days we really worked

The calendar says 35 days, but work could only go on while there was Claude usage left. Sometimes a week's allowance was gone within three days, and then everything waited until it came back. The records show work on 22 dates, in bursts:

| Burst | Days | What came out of it |
| --- | --- | --- |
| 21 November | 1 | The first page and the first project |
| 30 November to 6 December | 7 | The plan, the real Swiss valley, the first Meshy birds |
| 9 to 10 December | 2 | Most of the birds, recorded sounds |
| 12 to 14 December | 3 | Crater Lake, Chicago |
| 16 to 21 December | 6 | Melbourne, the audit, Normandy, the first half of the Canyon |
| 23 to 25 December | 3 | The rest of the Canyon, Lapland, the music, the release |

Between the bursts, 13 days left no trace of work at all. The working days were not all full ones either: 16 December was a single evening, and 20 December was the end of a night that began on the 19th. The limit shaped the work as much as the laptop did.

### Tokens

A token is a small piece of text, often a short word or part of one, and it is how an AI's work is measured. No complete count exists for this project, but two stretches were measured exactly:

| Stretch | Length | Replies and steps | Tokens in all | Written by Claude |
| --- | --- | --- | --- | --- |
| Night of 4 to 5 December (buildings, trees, birds) | 2 h 40 min | 331 | 131,283,575 | 283,339 |
| Night of 25 to 26 December (film maker, this page) | about 1 h | 67 | 18,074,845 | 56,558 |

That is 18 to 50 million tokens an hour. The traces left behind show about 100 hours of work from 1 December on, which gives a **rough estimate of 2 to 5 billion tokens** for the project, with 6 to 11 million of them written by Claude as code, thinking and replies.

The total sounds enormous because an AI reads the conversation again at every step. In both stretches about 98 to 99% of the tokens were this re-reading, which counts for much less against a usage limit than new text does.

The estimate leaves out November, for which there is no record, and the tokens or credits used by Meshy, Flow Music and Antigravity.

## Day by day

### 21 November: one page
The first Gathering Winds was a single web page with an invented Alpine valley and the title "Ultra-Realistic 3D Aerial Flight". The idea came from *Gathering Sky* (A Stranger Gravity, 2015), a quiet game about leading a flock on the wind. The same day it was rebuilt as a proper project with simulated erosion, made-up rock and forest, mist and thermals.

It worked, but it looked made up, and that question never went away: *how do we make this feel real?*

### 30 November to 1 December: a plan
Pictures of alpine peaks, calderas and canyons were collected as targets, along with a five-second AI-made clip of the look we wanted. From these came a full design document, which reached version 1.3 on 1 December. It set one rule that was kept to the end: learn from *Gathering Sky*, but use none of its code or assets.

### 2 to 3 December: real ground
The turning point. Instead of inventing mountains, we downloaded real ones: 275 height files and 295 aerial photographs from swisstopo, covering the Kander valley from the Oeschinensee to Lake Thun. A music plan was written too, for 26 terrains with a 12-minute orchestral track each. Hardly any of it happened that way, but the idea that music should follow the flight survived.

### 4 to 5 December: a living valley
Sharper photographs, 17,758 buildings from OpenStreetMap with roofs coloured from the photographs, trees standing where real trees stand, church bells, cowbells, boats, waterfalls and rivers.

It was also a day of bugs. A teal line floated in the air above the valley and came back after each repair, because it had three separate causes. The last was a lake mask being read upside down. Then the new trees and buildings dragged the laptop down to **13 pictures a second**, and most of them had to be made simpler.

And the birds: *"bird still looks not real."*

### 6 to 10 December: the birds
See [The long search for a real bird](#the-long-search-for-a-real-bird). In the same week came recorded wind, rain, thunder, rivers and bells, and real bird calls.

### 12 to 13 December: Crater Lake
A second country, with a different mapping agency, different file formats and a deep blue lake inside a volcano.

### 14 to 17 December: two cities, and an honest check
Chicago came first, then Melbourne's Docklands from a detailed 3D scan of the city. Both worked. But the birds were drawn four times life size and flew at 42 metres a second, which suits mountains better than streets. By 18 December both cities had been taken out.

They left something useful behind. On 17 December the whole game was audited: every map flown automatically, birds' speeds compared with published measurements, 41 drawing programs read line by line, and every sound licence checked. Most of the bird recordings did not allow commercial use, so they were replaced with ones that carry free licences.

### 18 to 19 December: Normandy
Utah Beach to Carentan, June 1944, in 15 saved versions over two days: flooded marshes, hedgerows, a fleet, aircraft, gliders and destructible bunkers. The rules were firm. Show the scale and the storm, never casualties, and leave the birds unharmed. The end titles remember everyone who was there.

### 20 December: tidying up
The invented Alpine map, the last trace of the first idea, was deleted. The game stopped asking any outside server for pictures, so it now runs entirely from its own files.

### 20 to 24 December: the Canyon of Wonders
The Grand Canyon, Verdon, Bryce and the giant sequoias stitched into one world that doesn't exist. It took 13 rounds of feedback: rivers that wrapped round boulders, a waterfall to fly through, floating mountains, moons, dinosaurs, spaceships and a gate of light. The balloons were taken out, the meteors made rare, and the default light moved from dusk to a clear morning.

In the middle of this, on 21 December, Anthropic released **Claude Opus 5.6**. The last stretch of the game was made with it.

### 24 to 25 December: Lapland, Christmas Eve
Six Finnish places were compared before the Pallas fells were chosen. The first version was ready on the evening of the 24th. Then Satbir sent photographs of Rovaniemi and asked, *"can we have this level of photorealism?"* The trees were regrown lump by lump of snow, the sun was lowered, and the village was rebuilt.

It was beautiful but silent. So came the families round their fires, reindeer, husky teams, skiers, a steam train and fireworks. The second half of the map also felt like flying in a circle, so the route was laid out again as one long line from north to south.

### 25 December: music, birds, release
The fullest day. By lunchtime Lapland had its own score, and by four o'clock so did the other stages. In the evening came endings for every stage, five new birds, a tutorial, controls for touch and gamepads, and end titles.

At 23:30 on Christmas night the game was ready for the public, and it went online where anyone could play it.

### 26 December: a film
Satbir wanted a video of the whole Lapland flight, but the laptop has no graphics card for recording. So the game learned to film itself, one picture at a time, however long each picture takes. The first try failed because the laptop's video chip refused the picture format. The second filmed in daylight when it should have been night. The third began at about two in the morning.

## The long search for a real bird

No part of the game was redone as often as the thing you look at the whole time.

1. **Painted feathers.** The first birds were shapes with feathers drawn on by code. The feathers were too evenly spaced, and the wingtips looked like combs, then like brooms.
2. **Measured birds.** Nearly every species turned out to be too thin. Wings were made about 35% deeper, and bodies were widened to match real ones.
3. **Free models.** Only three good ones could be found: a flamingo, a stork and a macaw.
4. **Meshy AI.** The golden eagle arrived just after midnight on 6 December. Meshy builds a 3D model from one photograph, so each bird needed a sharp picture with a free licence, wings spread, seen from straight above or below. A slanted photograph gave a bird with **four wings**. Some species had no usable photograph, so Meshy drew one first.
5. **Making them fly.** A Meshy bird is a statue. Each was slimmed down, levelled, had its feet removed or tucked in, and was given jointed wings with its own wingbeat.
6. **Feather by feather.** The last five (peacock, griffon vulture, pelican, toucan and Formosan blue magpie) were built without Meshy, by a tool that lays every flight and tail feather in place and takes the colours from real photographs.

## How the music was made

The plan of 3 December asked for 26 orchestral tracks. Two weeks later the game still had no music at all, and the first to arrive was a quiet tune that it composed by itself.

On Christmas Day an open-source music generator was tried first, but no usable track came of it. **Google Flow Music** did, starting from 1,000 credits:

- **Describing, not copying.** The *Gathering Sky* soundtrack was studied for its qualities: space, a solo voice, a slow rise. The recording itself was never used, and was never given to an AI tool. Prompts described instruments, pace and feeling.
- **Many takes.** After the first ones Satbir's answer was *"not yet, try more variations"*. He asked for something wider and more cinematic, and that is the sound that stayed.
- **Four pieces a stage.** Lapland has *Alone*, *Wings*, *Northern Lights* and *Home*, with three joining pieces between them. The others follow the same pattern; Normandy has three and two.
- **Cutting to the flight.** Our tools find the beat, bars and phrases of each recording and cut it into short files, so the music can wait for a slow flock or move on with a fast one without a seam.

Then came the listening. There was a gap. The music started a minute late on a slow connection. Over Lake Thun one short phrase kept repeating. The fireworks sounded wrong. Each was reported from a real flight and repaired. The carols at the homes are old public-domain tunes, arranged by us.

## The plan and what happened

| The plan of 1 December | What was made |
| --- | --- |
| 26 kinds of landscape | 5 stages and a tutorial |
| Flights of 4 to 6 km, 2 to 3 minutes | Routes of about 16 to 31 km; Lapland takes nearly 8 minutes, then the credits |
| 64 MB of pictures | About 760 MB of data in all, loaded piece by piece |
| Camera always looking down, no sky | Four views, and an Auto camera that chooses |
| Invented landscapes in a real style | Real landscapes, measured from the air |
| A 12-minute track for each landscape | Pieces that follow the flock |

## What made it hard

- **A usage limit.** Work came in bursts of a few days, and each new idea had to be worth the share of the allowance it would use.
- **A small laptop.** Every idea had to run without a graphics card. Many beautiful things were built twice: once to look right, and once to be fast enough.
- **Every country is different.** Each agency has its own map grid, height system, file format and licence.
- **Licences.** Each photograph, sound, model and dataset had to be free to use, and its maker credited.
- **Realism is never finished.** Snow at its true speed looked frozen in the air, because the flock flies faster than real birds do. Sometimes the true number looks wrong and has to be changed to feel right.
- **Size.** Hosting limits decided how sharp the online photographs could be.
- **Eyes and ears.** Programs can check for errors and measure sound, but they can't say that a place feels empty. That came from someone flying the game, again and again, often past midnight.

## What we learned

1. Real data beats clever invention.
2. A screenshot of what looks wrong is worth more than a long description. That is how the wings, the teal line and the rain were put right.
3. Be ready to delete. Three finished maps were removed, and the game is better for it.
4. A place comes alive through sound and small lives, not only through detail.
5. An AI can build quickly, but the direction, the taste and the *"not yet"* have to come from a person.

## What we would do differently

The game got made, but not in the cheapest way. This is Claude's own view, looking back over the records. Several of these mistakes were Claude's.

### Would Claude Code have been better?

For the programming, probably yes. For the whole project, a mix would have been best.

| | Claude app (what we used) | Claude Code on the laptop |
| --- | --- | --- |
| Where the game's files are | In a cloud workspace, copied to the laptop after every change | Edited directly in the game folder |
| Testing | Mostly in the cloud, without a graphics card | On the laptop the game had to run on |
| Good for | Plans, pictures, music, website work, sharing a playable link | Long stretches of coding and repairing |
| Usage limit | Shared | [The same shared limit](https://support.claude.com/en/articles/11145838) |

The last row matters: moving to Claude Code would **not** have given more usage. Any saving would come from shorter conversations, less copying and fewer repairs. How much can't be measured now.

### Would other tools have helped?

The base was right. The game had to open in any browser, run without a graphics card and load real maps, and three.js does all three. The gaps were around it.

**Would have helped**

| Tool | For what |
| --- | --- |
| **Blender**, with its [Claude connector](https://claude.com/resources/tutorials/using-the-blender-connector-in-claude) | Birds, animals, houses and trees. We wrote our own modelling and wing-jointing programs for work that Blender already does, with the result visible while it is made. This is the one we would add first. |
| **QGIS** (free map software) | Looking at a map's heights, photographs and roads together, and drawing the route on them, before any code is written. |
| **An automatic test on the real laptop** | A short flight over every map after each change, noting the pictures a second. It would have caught the drop to 13 at once. |
| **A separate file host for the maps** | The hosting limits decided how sharp the online photographs could be. |

**Would not have suited this game**

| Tool | Why not |
| --- | --- |
| **Unreal Engine 5** | The most realistic of all, but it [recommends a graphics card with 8 GB](https://dev.epicgames.com/documentation/unreal-engine/hardware-and-software-specifications-for-unreal-engine) and no longer makes games that run inside a browser. |
| **Godot** | Good and free, but in a browser it can use [only its simpler drawing method](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html). Our terrain, water and sky would still have had to be written by hand. |
| **Google's photorealistic 3D maps** | Beautiful cities with almost no work, but [offline use isn't allowed](https://developers.google.com/maps/documentation/tile/policies), and an account key is needed. This game carries all its maps with it. |

With a strong graphics card, and a game to download instead of one to open in a browser, Unreal would have been the better choice for realism.

### Where usage was lost

1. **One very long conversation.** Claude reads the whole conversation again at each step, so even a small question becomes expensive late in a long chat. A new chat for each map, for the birds and for the music would have kept each one small.
2. **No short project notes.** When a long chat is summarised, details are lost and have to be found again. One page with the rules, the folder layout and the decisions so far, read at the start of every chat, would have carried them over. Claude Code does this with a file called `CLAUDE.md`.
3. **Too many tools switched on.** On the last night, more than half of the weighted usage was Claude's instructions, tool list and similar background, not the game. Connections and plugins that aren't needed should be off.
4. **The strongest model for everything.** Hard work such as terrain, birds and drawing code deserves it. Renaming, copying files and small text changes could use a lighter model or a lower effort setting.

### Where work was lost

1. **Testing in the wrong place.** Many builds were checked in the cloud and not on the laptop. That is how the game fell to 13 pictures a second, and how the first film failed at once. Every large change should be tried on the real laptop before the next one starts.
2. **Finishing before asking.** Chicago and Melbourne were built and then removed. A rough flight over plain ground would have shown that birds this large and fast don't suit streets, before the detailed city was made.
3. **Planning too wide.** 26 landscapes and 26 pieces of music were planned before one valley felt right. One finished stage first, then the next, is what worked in the end.
4. **Birds in small steps.** They were remade six ways. Agreeing on one bird from good photographs, and accepting it only when it looked right in flight, would have saved several rounds.
5. **Saved versions came late.** They began on 18 December. Before that there was no easy way back, and no record of what changed.
6. **Licences checked late.** Most of the bird recordings had to be replaced after they were already in the game.
7. **Long jobs without a last check.** The film was started in daylight when night was wanted. Before any job that takes hours, one picture from the start, the middle and the end should be looked at and agreed.

### What worked, and is worth keeping

- **Numbered lists.** Ten problems in one message cost far less than ten messages, and nothing was forgotten.
- **Screenshots and short clips.** They showed in a second what words couldn't.
- **Clear limits.** "No casualties", "no original recording", "keep it smooth" and "never buy credits" prevented whole rounds of wrong work.
- **Trying small first.** A few music takes were judged before a full score was made.

### If we started again tomorrow

1. Write a one-page plan and a one-page set of rules.
2. Work in Claude Code inside the game folder, with saved versions from the first hour.
3. Use the Claude app beside it for research, pictures, music and sharing, and Blender for the birds and models.
4. Start a new conversation for each map or big feature.
5. Finish one valley and one bird, and get them smooth on the laptop, before adding anything else.
6. Save the heavy work for when the usage limit has just reset, and use the waiting days to fly, listen and write the next numbered list.

Anthropic's own advice on using less is in the [Claude Code guide to costs](https://code.claude.com/docs/en/costs) and the [Help Center page on usage limits](https://support.claude.com/en/articles/11647753).

## Where these facts come from

The working days were counted from the traces they left: chat records, saved versions, downloads, and the dates of files. A day spent only flying, thinking or talking would not show, so 22 is a careful estimate. The hours were counted the same way, joining traces less than about an hour apart, so they include time when the computer worked alone. The records don't say why each pause happened; that it was mostly the usage limit is Satbir's account.

Dates and figures come from the project's saved versions (kept since 18 December), file dates, the plans of 1, 3 and 6 December, the audit of 17 December and part of the working conversation. The days before 4 December left fewer records. That the work began with Opus 4.6 is Satbir's own account; the earliest surviving conversation record, from 4 December, shows Opus 5.5.

Sources and licences for everything in the game are in the [README](README.md) and in the game under Settings > Credits.
