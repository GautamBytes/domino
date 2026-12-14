# DOMINO V5

An operations simulator. Choose a business, break its workflow and compare two ways to finish the same shift.

[Open DOMINO](https://domino-holiday-lab.netlify.app/) · [Watch the 30-second tour](https://domino-holiday-lab.netlify.app/?tour=1) · [Watch the 3:54 narrated demo](https://drive.google.com/file/d/1Ju2CKBvv8k952GHMYteCigsMm7aBUyfT/view?usp=sharing) · [GitHub Repository](https://github.com/GautamBytes/domino)

The tour follows the actual simulated shift. Scrub across six chapters, pause or take over the drill. A completed improvement unlocks a personalized PNG certificate. Certificate names stay in the browser. Projections, mismatched comparisons and tied dispatch counts do not receive an award.

## Start locally

Use Node 22 and npm. The local preview runs on [port 4175](http://127.0.0.1:4175/), the development server on 5175 and the isolated browser suite on 45589.

```sh
npm ci
npm run build
npm run preview
```

The preview and development server use local storage and local inference only. Building the optional Mac helper requires the macOS 26 SDK and Swift. On compatible Macs with Apple Intelligence enabled, the preview detects the system model and offers **Generate on Mac** and **Interpret on Mac**. The app runs with the rule-based builder and optimization engine everywhere else. The optional helper uses standard input, runs on demand and never evaluates generated code.

## First shift

1. Turn on sound using the speaker in the header. It starts muted.
2. Choose **Play the rescue drill**. A thermal printer has jammed at 15:14. You have until 16:00 to load the truck.
3. At the 15:18 split, activate a backup printer. Watch the two queues. The clocks and orders stay synchronized.
4. Let both trucks leave for the dispatch story. **Instant analysis** shows projections early. **See finish** advances the clock.
5. Pick **Replay this order** to follow the mittens. Use **See its journey** to inspect queue times.
6. Open **Operations Advisor**. Try “Improve profit without hiring for ₹5,000”. Change **Edit costs**, inspect the tested alternatives and select **Race this plan**.

Try **AI Scenario** with “Pizza shop with three chefs, two ovens, six riders and 150 orders” or “Online store with five employees, two packing stations, one van and 200 daily orders. Demand triples.” The latter models 600 orders. Daily demand is compressed into the shift’s arrival window. Vehicles represent dispatch lanes.

For an explicit workflow use `Studio: Receive > Print | Engrave > Inspect > Dispatch, 75 orders`. The two middle routes merge before dispatch. Edit station names, positions, route weights and connections in **Floor editor**. Movement affects drawing positions. Station times and capacities determine throughput. Workflows allow two to eight stations.

The local builder recognizes common phrases and uses editable estimates where details are missing. The on-device model can suggest a workshop outside the templates. Check its suggestions before relying on them. Explicit station routes and known business capacities take precedence. Currency changes relabel assumptions without exchange-rate conversion.

## Controls

- Drag the timeline to rewind. Use Space to pause, arrow keys to move a minute, B to branch and Escape to close a panel.
- Stack up to 12 incidents with a maximum of 25,000 orders. Under **Customize**, choose event duration and a machine or staff target. Power outages freeze powered service and conveyors. Staff reassignment takes effect at the chosen time. The walk animation illustrates that decision without charging additional transit time.
- The floor displays samples from long queues. The engine counts every parcel. Use the parcel search to locate a particular order.
- Branching again retains decisions made before the new split. The advisor compares eligible single interventions. Above 3,000 orders it limits the search to the busiest station and system-wide changes.
- The financial model charges labor, overtime, equipment and late fees. Late orders earn no sales. Lost sales appear as a reference, separate from costs. Profit excludes expenses outside this model. All rates are editable examples.

## Verification

```sh
npm test
npx playwright install chromium
npm run build
npm run test:e2e
```

The browser suite uses its own server and storage. The Apple Intelligence test runs if the local helper is available. Run the preview once to build the helper on a new Mac. Tests and recordings use fictional input only.

## Sharing and cloud boundaries

A local link works on this Mac while its preview is running. Local storage retains the last 100 shares in .domino-v5-local-db.json. A saved comparison includes names, products, station settings, incident history, costs, chosen interventions and outcomes. Avoid confidential data. Anyone with a working link can view the saved comparison. There is no public listing of runs.

The public site uses Netlify Functions for database-backed sharing, workflow generation and opt-in advisor interpretation and highlights. Preset station capacities and explicitly supplied quantities take precedence over model estimates. An explicit route using arrows runs through the deterministic builder. Generated suggestions can vary. Inspect the workflow and its station names before running it. The optional on-device helper is local only.

Production verification is separate from the offline suite. The scripts in scripts/verify-live.mjs and scripts/verify-tour.mjs target the existing public project. The live verifier makes inference requests and saves a synthetic opt-in comparison. Run those scripts only when authorized to exercise the hosted services.
