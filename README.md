# Rollercoaster Park

**[Play Rollercoaster Park](https://abcdmku.github.io/rollercoaster-park/)** · [Download the game](https://github.com/abcdmku/rollercoaster-park/releases/latest/download/Rollercoaster-Park.zip) · [Watch the demo](https://github.com/abcdmku/rollercoaster-park/releases/latest/download/Rollercoaster-Park-Demo.mp4)

[![Rollercoaster Park with Firebolt and Sky Wheel above the midway](media/Rollercoaster-Park.png)](https://abcdmku.github.io/rollercoaster-park/)

Play in a browser with WebGL 2. For offline play, extract the release and open `dist/Rollercoaster-Park.html`. From a source checkout, run `npm ci` and `npm run build` first. The standalone file includes the models, sprites, code, fonts, music and sound effects and runs offline.

The starting park has seven operating rides. Select the red Firebolt track and choose **Ride in front**. Drag to look around, then press **Esc** to return. Try the Sky Wheel for a view of the whole plaza.

## Sound and weather

Click in the park or press a key to start audio. Open the red flag menu and click **Sound** to mute or restore it. The game remembers your choice. The 32 effects combine recordings generated with Sound and synthesized layers of wheel impacts, gears, motors and air. Interface clicks and alerts are synthesized in the browser.

**Red flag → Ride effects** adjusts ride machinery, air rushes and rider reactions from 0% to 150%. The default is 100%. Your browser remembers the level independently of music, weather, fountains, construction and interface sounds.

The carousel, Pirate Ship and Teacups each play their own original tune, also generated with Sound. Open any ride's **Operations** tab to choose a tune or turn it off. The nearest ride with music leads the mix, so tunes don't pile up. **Red flag → Ride music** mutes the tunes on your computer and leaves the ride effects on.

Stand beside the track to hear the wheels roar past in stereo. From the front seat, listen for the lift chain, the wind and the brakes as the train pulls in. Riders raise their hands and scream as their car tips over a big drop, from the front row to the back, then hold on again at the bottom. Timber coasters clatter, trains chuff and whistle, and flumes splash down. Pirate Ship and Star Pendulum whoosh through the bottom of each swing. Cloud Hopper goes quiet at the top before the riders scream on the way down. Ride music dips briefly to let nearby sounds through.

Watch the paths and water as rain sets in. Drops stop at roofs, the pavement shines and you hear splashes when you walk. Guests and friends stay visible until they are close enough to block your view.

## Walk as a guest

Press **X**, click **Walk** by the calendar, or choose **Red flag → Walk as a guest**. Pan to a neighbourhood first to start on a nearby path. To start beside a particular visitor, select them and choose **Walk from here**.

- **WASD** moves you along the paths. Hold **Shift** to run. Drag to look around, or press **C** for mouse look in a supported browser and click to release the pointer. For keyboard-only play, the up and down arrows move, left and right turn, and Page Up and Page Down tilt your view.
- **On touchscreens**, drag the lower-left stick to move and swipe elsewhere to look. Push beyond the edge of the stick to run.
- **M** opens the **Park guide**. Hover over a ride or food stand in the list, or focus it with **Tab**, to see your route on the illustrated map. Select a destination or a point on the map to walk there automatically. Look around on the way or steer to take over. Try the eastern path under the pond in **Copper Valley**.
- **E** uses the action shown at the back of a queue or near a food stand. You can also click or tap the action.
- **F** follows a nearby guest in first person. Press **F** again to take control at their location.
- **H** hides or shows the walking controls. **L** changes the light. You can keep walking while the park is paused with **Space**.
- **X** or **Exit walk** returns to your previous management view. **Esc** closes the guide or cancels a route first.

### Queue for a ride

Open **Park guide → Rides** and pick a ride or station. The guide leads you to the back of the line. Choose **Join queue** to walk forward with the other guests. The display shows your position, elapsed wait and fare. If you leave early, you walk to the back of the line. If the line is full, choose **Wait for space** to join once a place opens. **Leave line** or **Esc** cancels the wait for free. **Exit walk** also leaves the line.

You board the first available seat at that station and pay when you board. If the fare rises beyond the amount you accepted, you leave the queue without paying. Guests keep their outfits and sit in their assigned seats until they get off. Empty seats stay empty. When you follow a guest, you see the ride from their seat on their train. Multi-station lines let you travel across the park. **Esc** ends a ride early without refunding the fare. The **Ride in front** option in park management still gives a free preview.

### Buy food and drinks

You start with **$60** in your own wallet. Click the burger or cup by the wallet, or open **Park guide → Food & drinks**. Walk to a stand and press **E** or tap **Buy**. Burgers and ice cream satisfy hunger. Lemonade quenches thirst. The bars show how hungry and thirsty you are, so they empty after a purchase and rise each park day. The park records the sale, income and supply expense at the stand.

Leaving walk mode preserves your balance. To start a fresh $60 visit after spending money, choose **Park entrance** in the guide and use **New visit** at the gate. Saving stores your wallet and any active queue or ride. Press **X** after loading to return to an active visit. Starting a purchase or joining a queue resumes a paused solo or hosted park. When you join a multiplayer room, the host controls time and processes transactions for each player's separate wallet. Walkers share queue space and seats without adding to the attendance goal.

### Follow a particular guest

Select a visitor in the park or guest list and click **Follow in 1st person**. During a walk, use the people button or **Park guide → Guests** to choose by name and activity. The camera eases from your current view into the guest's eyes, even while the park is paused. It follows their route, waits in their line, rides their train and continues from the exit. Enable reduced motion on your device to skip the transition. Drag to look around. The wallet and need bars show that guest's values. Following leaves their choices and your own budget alone. **Stop following**, **Esc** or **F** returns control to you. **Follow on map** pans and zooms to the guest, then tracks them from above.

## Explore the park in 3D

Use **V** to switch between the isometric building view and a perspective camera centered on the same spot. Hold **Alt** and drag upward to lower the camera toward the horizon. Drag sideways to orbit, scroll to move closer and press **Home** to reset. **L** cycles through daylight, sunset and night, even from a ride or while paused.

The camera and sun/moon buttons sit beside the calendar on wider screens. **Red flag → View options** has the same controls on small screens. Your lighting and camera are local to this session. They do not affect the simulation or other players. Cutaway uses bright lighting so the underground layout stays legible.

Desktop play starts in **Fine pixels**. On a 1920 × 1080 display with hardware acceleration, each park pixel covers a 2 × 2 square in both the overhead and first-person views. Small windows use finer steps, and the software renderer uses larger steps to keep the park responsive. The colour shading follows the models as the camera moves. Menus stay at screen resolution.

Open the eye menu and choose **Art style** to switch to **Classic** for full-resolution outlines, **Smooth** for softer edges or **Pixels** for chunky 256-colour first-person views. Phones start in Pixels, upright or on their side, and use the same palette with finer pixels overhead. Saved art preferences take priority.

The mouse wheel eases toward the point under the pointer. **Q** and **E** turn the park a quarter turn. Enable reduced motion on your device to make both changes immediate. Middle-button and Alt drags always follow the pointer directly.

For a night tour, try **Signal Bay**. Watch the lighthouse beam cross the water, follow the steam trains or board the Sky Wheel. Pause to compare the same view under all three skies.

**Ride income and costs.** Green numbers rise over a ride when guests pay to board. Guests boarding together share a total. Shop numbers show the sale after stock costs. Red numbers show costs, including construction, servicing and each open attraction's daily share of monthly upkeep. The park rounds the combined daily bill once. These amounts stay hidden in first person, on rides and in unlimited-funds parks. Toggle **Show ride income and costs** in **View options** to hide them on the map too.

**View options → Performance** works independently of art style. **Auto** starts at up to 2560 × 1440 on desktop GPUs, reduces detail when frames run slow and restores it after a sustained recovery. Software rendering starts with a 768 × 432 pixel budget. **Fast** limits the 3D view to 1280 × 720 or less, keeps fixed scenery shadows and skips reflections, antialiasing and glow. **Full detail** locks in the highest budget and full tree models. You can turn off **Water reflections** separately. The game remembers your choices on this device.

## Run the railway at Signal Bay

Choose **Red flag → New park → Signal Bay**, then open **Rides & shops → Junction Line**. Three trains circle the bay on five protected sections. Station 2 is 3 m underground. Click its row to reveal the platform and lift shafts. Press **U** to bring the surface back.

Open **Block signals** to see the trains move around the line. The strip runs from the first station back to itself. Numbers mark the front cars. Green means the section ahead is free and red means another train still occupies it. A train can occupy two sections while its rear car clears a signal. Select a signal to find it on the map. Click a train to ride in front, then click the train number at the bottom to switch seats between trains.

## Ride through Copper Valley

Use **Red flag → New park → Copper Valley** to try a two-station Mini Railway. Open **Rides & shops → Cavern Express**, then choose **Ride in front**. The train passes beneath the park and stops on the opposite side. Press **Esc**, then **U** to see the rails and the pedestrian tunnel beneath the eastern pond. The goal is 300 guests within 90 days.

## Walk and ride with friends

Press **P** or tap **Friends** while walking. Choose **Host this park** and give your friends the six-character code. To play from other computers or phones, [start the included LAN server](#play-on-several-devices) first. Two tabs in the same browser profile can also play together offline.

- Choose **Walk with friends** or **Back to walk**. Each walker wears a coloured cap and a name tag. The dots on the park guide match the players' colours. Open **Friends** to chat, **Meet** on a path near another walker or **Follow** them through the park. Steer to take over again.
- At the back of a ride’s queue choose **Ride together**. You can use **M** to find the specific ride and station. The invitation shows the fare per person. Friends choose **Join & walk** to head there automatically. If you stop on the way, **Go to gate** restarts the walk.
- When everyone you want has accepted, choose **Queue together**. The group waits for everyone to arrive and for enough space in the same line. The host controls the clock. The first train with enough room reserves seats for the group. Friends walk through the gate one at a time and pay as they board. You can leave the line for free until then.
- Use **Look at** to turn to your seatmate and **Look ahead** to turn back. Larger groups ride in pairs where seats are available. If the group has an odd number of people, the last person rides without a seatmate. Everyone who stays aboard gets off at the same stop.

A room can have one open invitation at a time. It expires after three minutes. Groups are limited to eight players and the capacity of the line and train. You can still use **E** to queue on your own when you haven't joined a group. File saves keep only your own visit. Walking positions and invitations are temporary.

## Build together

The GitHub Pages version supports solo play and rooms between tabs in one browser profile. For friends on separate devices, use the bundled LAN server described below.

Press **P** or open **Red flag → Multiplayer**. Enter a name and select **Host this park**. In another tab of the same browser profile, open the same game, press **P**, enter the six-character code and choose **Join**. Browser privacy settings can restrict local file communication. In that case use the network option.

### Play on several devices

1. Extract the entire Rollercoaster Park archive on one computer with Node.js 22.12 or newer. Run `node server.js` in the extracted directory. The archive includes the built game and the WebSocket library. If you are developing from a source checkout, run `npm ci` and `npm run multiplayer` to build and serve your changes.
2. On that computer, open the localhost address printed by the command. Open the game from this server on every device. Other computers or phones on the same local network should use the printed network address. The default port is 4175.
3. Choose or load a park in the host browser before creating a room. Share the code with the other players. Leave both the command and host browser running during play. Press Ctrl + C in the terminal to stop the server.

Each room supports the host and up to seven friends. Everyone has a separate camera, tools and cutaway setting. Click the player count to see who's connected and send messages. Everyone can build, hire staff, change ride settings and spend the shared budget. The host controls time. There is one shared unfinished circuit. A conflicting change can be refused and resynced. Check the updated park and retry that action. Another player's build clears local construction undo history.

**Keep copy and leave** continues the shared park offline. **Leave and return to my park** restores your previous park. Save or export a copy to keep it after closing your browser. Rooms are temporary and the relay stores no saves. Use only with trusted players on a private network. The LAN relay uses unencrypted HTTP and WebSocket connections. The room code is an invitation and anyone who joins can edit the park. There are no public servers or accounts.

## Explore Juniper Pier

Use **Red flag → New park → Juniper Pier** to open the waterfront park. Take the front seat on Foam Falls or Redwood Run, fly with Cloud Racers, try the Star Pendulum or board Vista Tower for a panoramic view. Your goal is to run three different custom track systems at once within 90 days. The pier starts with two. One way to finish is to build a miniature railway on the open land near the entrance and connect it to the promenade.

## Build your first coaster

1. Click the red flag in the upper left, choose **New park**, then **Meadow Park** for open land and unlimited funds. Save your current park first if you want to come back to it.
2. Click the red coaster car at the top right or press **2**. Choose **Steel Coaster**. On a crowded map, **Find open land** will move the camera to a suitable area.
3. Pick a station length from three to six tiles. Press **R** to turn the platform. Click level ground with space along the sides for gates. The arrow shows where the train will leave.
4. Choose a straight or turn, slope and bank. A yellow section previews the next piece. Red indicates a problem, with the reason shown in the window. Choose **Build**, press **Enter** or click on the map to lay a piece at the displayed price. **Back** refunds the last section and puts it back in the preview.
5. For a first circuit, try two **Chain lift** sections, one steep descent and a **Loop**. Choose **Return to station** to review a proposed route and its cost. Accept it or cancel and build the return yourself. The last rail must join the station at the same height and heading. If the search finds no short route, extend or adjust the track.
6. Select **Place gates**. Click two different highlighted tiles beside the station, first for the green entrance and then for the red exit. **Auto-place gates & queue** can lay the first queue tile for $18 when there’s space.
7. Paint at least **one separate Queue path tile** beside the entrance. Connect the back of the line and the exit to regular footpaths that lead to the park gate. **Ride controls** shows what’s missing at each station.
8. Select **Test** for a closed test run. You can ride in front during a test. Check the **Operations** tab for results, then choose **Open** to admit guests.

For a quick start, select any track system and click the design under **Ready to build**. Press **R** to rotate, then click level ground. The entire circuit is priced before placement. Press **Back** to change its final sections or **Place gates** to finish.

| System | Starter layout | Track options |
| --- | --- | --- |
| Steel Coaster | Skyline Loop | Launch, loop, brakes, banking and lift hills |
| Wooden Coaster | Timber Ridge | Trestles, lift hills, banked curves and brakes |
| Log Flume | Echo Falls | Water channels, conveyor lifts and splash drops |
| Mini Railway | Pioneer Express or Cavern Express | Locomotive and coaches, gentle grades and brakes |

**Keep draft** leaves your track on the map. Return to **Rides** to resume. Saving the park also saves the unfinished coaster. Only one custom track can be under construction at a time.

To change an existing custom coaster, select **Closed**, then **Edit track**. Use **Back** to work from the return end, rebuild the circuit and select **Finish changes**. Gates that still fit are retained. Use **Colour** to rename the ride, then **Save track layout** on the **Ride** tab to reuse it under **Rides → Saved**. The library keeps the 15 most recent names in this browser. Saving under the same name replaces a layout.

## Run more than one train

1. In the track builder choose **Block brake** on a level straight. A regular brake slows a vehicle. A block brake protects the following section and can hold a train until the last car ahead clears the section.
2. Each station and each block brake starts a section. Two trains require at least three sections. Leave more than one full train length between signals. One section must remain available for dispatch. The maximum is six vehicles, subject to spacing and section count.
3. On a finished custom circuit, choose **Closed → Edit track → Edit block brakes**. Click a marked straight or cycle through the positions. The editor shows the price and train limit before and after a change. Choose **Fit brake** or **Remove**, then **Done → Finish changes**. The editor reduces the train count if the new layout requires it.
4. While the ride is closed, use **Operations → Trains** to change the number of trains and **Cars** to change their length. Flumes use individual boats. Firebolt and Forest Flyer have fixed signal locations when multiple trains run. Custom steel, wooden, railway and flume designs use the stations and brakes you place.
5. Run **Test**, then **Open**. Each train has its own boarding time, passenger list and signal holds. Minimum load, maximum wait, speed and lap settings apply across the fleet. Testing finishes once every train has covered the required distance. A red signal always takes priority over a dispatch timer.

For a ready-made route, select **Junction Line** in any custom track family. It includes three block brakes, two stations and three vehicles. You can reuse your own layouts with **Save track layout**.

## Add stations and tunnels

**Surface stations.** While laying custom track, return to 0 m over level, dry land. Pick **Station 2**, check the preview and build. Repeat for up to six stations on one continuous circuit. Each platform needs its own entrance, queue and exit. The numbered buttons switch platforms and the gate tool moves on once both gates are placed. **Auto-place gates & queue** works across the route. For a ready-made example, choose **Rides → Mini Railway → Cavern Express**.

**Underground stations.** Before placing your first station, use the **Platform** control to pick a depth from 3 to 8 m. The price includes excavation and lift access. For a later station, descend in **Tunnel** mode to at least 3 m and select the next numbered station. Follow the preview and leave at least 2.7 m of cover throughout the station hall. You can mix surface and underground stops or run the whole circuit underground. The return must still match the depth and direction of the first platform.

Choose dry tiles beside the platform for entrance and exit lifts. Connect both lift buildings to your surface paths. If a level footpath tunnel already runs beside the station at the same depth, you can put a gate directly on it. For a 3 m platform, eight steps down from level ground reach 3.04 m. Slopes cannot serve as gates.

Guests pick a nearby station with space in its queue, pay when they board and get off at the next stop. Dispatch settings apply at each stop. Click the station rows in the ride window to find each platform and check the queue. A closed test runs the whole circuit. Multi-station service replaces the lap count.

**Track tunnels.** Turn on **Tunnel**, build downhill, run level and climb back up. The arrow and price include the next section. Tracks can go up to 8 m below the starting ground level. Leave room for both portals. You can place buildings or paths above fully covered rails. Exit Tunnel mode on the surface to stop paying the excavation charge.

**Walking tunnels.** Under **Paths → Build forward**, start on a connected path and select **Tunnel → Down**. Build at least three descending tiles, switch to **Level**, then climb as many tiles as you descended and finish level. One path can occupy each map tile. A level section at least three steps underground can pass under a building. The game checks clearance against ride tunnels.

**Cutaway.** Press **U** to hide the surface and reveal buried routes. The small squares mark surface paths. You can toggle the view independently of excavation. Switch back to the surface to work with scenery, shops and flat rides.

## Paths and landscapes

- Select **Paths** and drag to paint. Every ride, including a flat ride or an underground station, needs at least one **Queue path** tile beyond its entrance. Each additional tile holds three guests. Guests enter at the striped posts and leave through the red exit. Keep through traffic on ordinary paths and use **Boardwalk** over water.
- Removing the last queue tile or cutting off the exit closes the ride. In older parks, select a closed ride and use **Edit gates** or **Build queue** to repair its connections, then choose **Open**. Existing buildings and paths stay in place when you load a save.
- The scenery catalogue includes a lighthouse, beach hut and sailboat. Sailboats need a level three-by-three patch of water.
- To build a bridge, select **Build forward** and start on a connected path. Choose a direction, **Up** and **Build**. Continue **Level**, then **Down** and **Level** to meet the ground. A ramp connects at its ends. Use a level tile before turning.
- Select **Terrain** and adjust the brush size from one to seven tiles. Choose **Drag to shape**, then drag up or down to preview a change in height. Release to commit. Other tools paint water, sand or grass.
- Hold **Shift** while dragging to pan during construction. Drag the window title bar to uncover a building site.

## Manage the park

Click the balance for finances, the guest count to inspect visitors or the star to see the park objective. Use the red flag for park management, saves, sound and controls. Click the eye on the top toolbar for the grid, art style and performance options.

- **Rollercoaster Park** challenges you to reach 400 guests and a 4.5 star rating by the end of year one.
- **Lakewood** starts small. Earn $20,000 in sales by the end of year one.
- **Meadow Park** has unlimited funds and no deadline.

You can keep playing after a challenge ends. A day takes 24 seconds at normal speed. Each month has 30 days. Wages, upkeep and interest accrue daily.

### Ride operations

Close an attraction, open **Operations**, then set the speed and number of laps or cycles. You can also change the number of cars on coasters and trains. **Colour** lets you repaint the track and vehicles separately. Run a test to see duration and, on tracks, peak speed. The chart plots relative elevation and speed over one lap.

Choose how full the vehicle should be before dispatch. The maximum wait sets a time limit on loading. Increasing speed can shorten the wait, increase nausea and accelerate wear. Set an inspection interval and hire a mechanic to keep the ride in service. The clipboard lists attractions by status, queue, customer count or revenue.

### Guests and staff

**Red flag → Guest survey** groups guests by thoughts or activity. Select a guest to inspect their budget, hunger, thirst, energy, nausea and purchases. Give tired visitors benches and picnic tables along the paths. A stocked shop pays for supplies as it makes sales.

Open **Staff** and hire a custodian, mechanic or entertainer. Select an employee, choose **Set patrol area**, select a size and click the map. The employee chooses jobs inside the assigned square and may walk outside it to reach a destination. **Entire park** clears the assignment.

### Scenarios, research and marketing

- **Red flag → New park → Create your own scenario** lets you choose a map, cash grant, deadline and objective. Choose between access to every ride and unlocking the six new attractions through research. Existing rides on the starting map remain available.
- **Research** lets you fund one project at a time. Changing the project keeps its progress. The next unfinished project starts automatically. Park upgrades improve maintenance, kitchen costs or walking speed.
- **Marketing** offers posters, radio, discounted admission, ride vouchers and meal vouchers. Pick a duration and, for a voucher, an open destination. The park pays up front. Campaign reports count arrivals during the offer and voucher redemptions.

## Controls

| Action | Input |
| --- | --- |
| Pan | Right drag, WASD, arrow keys or park map |
| Orbit and tilt | Middle drag or Alt + drag |
| Rotate by a quarter turn | Q / E |
| Zoom | Wheel, pinch or + / - |
| Isometric or perspective | V |
| Enter or leave guest walk | X |
| Walk, run, look around | WASD, Shift, drag or C |
| Park guide, join a queue or buy, follow a guest, hide controls on foot | M, E, F, H |
| Day, sunset or night | L |
| Reset view | Home |
| Select, rides, shops, paths | 1, 2, 3, 4 |
| Scenery, terrain, staff, remove | 5, 6, 7, 8 |
| Rotate a blueprint | R |
| Build next section or accept a return | Enter |
| Back up during construction | Backspace |
| Pause or resume | Space |
| Toggle park map | M |
| Cutaway view | U |
| Multiplayer and chat | P |
| Research, finances, guests | J, F, G |
| Undo construction | Ctrl + Z or Cmd + Z |
| Save locally | Ctrl + S or Cmd + S |
| Close a window or exit a ride | Esc |

**Save park** and **Load park** use the quick-save slot. **Saved parks and autosave** offers three additional manual slots and a separate optional autosave every three simulated days. The game does not automatically load a saved park on startup. Save manually before leaving.

Rollercoaster Park can read saves, blueprints and settings from earlier versions at the same browser origin. It keeps your custom park names and leaves the original data intact. Some browsers isolate storage by offline filename. If an older park is missing, open the old file, choose **Export file** and use **Import file** in the new build.

Use **Export file** to keep an independent copy or move a park between browsers. Load the JSON using **Import file**. Browser storage is local to the browser and can be limited or unavailable for offline files. The separate track library stays in the browser.

## Development

Install dependencies with `npm ci`, then run `npm run dev`. Use `npm run build` to create a static site and the self-contained HTML file. Run `npm test` for simulation, construction, walking and save checks. To run the browser checks, install Chromium with `npx playwright install chromium` and run `npm run playtest`.

After a build, `npm run benchmark` measures frame times, draw calls and triangles for a 1920 × 1080 park overview, a pan and a walking view in Chromium. Add `--motion` to test diagonal dragging, wheel zoom, orbit and walking along a path. Use `npm run benchmark -- --low-power` for Fast mode or `npm run benchmark -- --software --motion --samples=64` for a synchronized SwiftShader test. Compare runs on the same machine with other graphics applications idle. Run `node checks/simulation.js` to measure simulation CPU time separately.

Run `npm run benchmark -- --modes=entry,zoom,orbit,turn,step` to include the first press of **X** after loading. The entry test measures the first completed guest frame and the next frame intervals. The motion tests report the 95th and 99th percentiles, the longest frame and the number of frames over 50 ms. Check the render dimensions in the output when comparing different art styles.

The construction windows use a pre-rendered thumbnail sheet. Run `node scripts/catalogue.mjs` after changing catalogue entries or their models and include the regenerated `src/catalogue.png` with the change.

Every push to `main` runs the tests, builds the app and publishes `dist` to GitHub Pages. The WebSocket server runs separately. To check the deployed game, run `node checks/weather.js https://abcdmku.github.io/rollercoaster-park/` and `node checks/riders.js https://abcdmku.github.io/rollercoaster-park/`.

To record the 36-second demo, install Chromium with `npx playwright install chromium`, make FFmpeg available on your path and run `npm run demo`. This regenerates the cover and `Rollercoaster-Park-Demo.mp4`. The recording captures 60 frames per second at 1280 × 720 with a fixed simulation clock and extra samples per pixel. Each of its 12 shots records in its own browser, five at a time by default. The phone shot plays the touchscreen version in a second browser and draws a phone around it. Set `LANES` to change that. For a quick contact sheet, run `node scripts/record.mjs --preview`, followed by shot numbers to check only those. After a full recording, `node scripts/record.mjs 3 9` films new takes of those shots and keeps the rest. Its original soundtrack was generated with Sound and is only used in the video.

The project uses Three.js and Jersey 10. Their licenses are included with the build. The included ws library is distributed under its MIT license in `node_modules/ws/LICENSE`. The game models are generated from original geometry and its toolbar sprites are drawn on a pixel grid.

Rollercoaster Park is an original park simulator with its own track pieces, scenarios and save format. It has no OpenRCT2 park, object or plugin compatibility. Train motion, queues, management and ride ratings are simplified. A circuit supports up to six trains or boats and up to six stations. Lifts connect the gate and platform directly, with no separate elevator wait. The train limit depends on block count and clearance. The browser checks exercise the standalone game, two tabs and separate browser sessions using the relay on a temporary loopback port.
