# Universal input lab review

Open [the lab](http://127.0.0.1:4321/creative-lab/universal/) on the local preview. Transform replaces the current artwork. Pin for comparison keeps one row in memory. Change the source, palette or seed to compare. Add to Fusion accepts up to four measured inputs, including repeated kinds. The six composed moods are separate controls. Clear lab drops both rows. Inspect example shows only public fixtures. A user's uploaded file never becomes an image or audio element.

## Browser check

Run `npm run build`, then `npm run preview -- --host 127.0.0.1 --port 4321`. In another terminal use `CHROME_CHANNEL=chrome node tools/lab-ui.mjs` for a system Chrome or omit the variable for Playwright's Chromium. The default output folder is `test-results/lab-ui`. The script checks the skip link and keyboard focus, all three canvases, layout width, pinning, adding an image to a poem, changing a role, seed and palette, removing a source, submitting a local text, downloading the generated Flow PNG and clearing both rows. It checks page errors and external page requests.

All three viewport checks passed in local headless Chrome 159.0.8154.58 against the production build on loopback, unthrottled, one successful sample per viewport. Each downloaded a 1600 × 2000 Flow image. No page errors or off-origin page requests were observed during successful runs. The phone-sized run emulated touch and reduced motion. No physical phone was tested.

| Viewport | LCP (ms) | Initial CLS | Whole session CLS | Longest interaction (ms) | Longest task (ms) |
|---|---:|---:|---:|---:|---:|
| 1440 × 900 | 1376 | 0 | 0.0175 | 56 | 110 |
| 820 × 1180 | 572 | 0.0070 | 0.0070 | 56 | 97 |
| 390 × 844 | 72 | 0 | 0.0282 | 56 | 96 |

The script uses PerformanceObserver, standard layout-shift session windows and the largest Event Timing duration with an interaction ID across a short scripted sequence as a lab INP estimate. It excludes events under the browser's 16 ms reporting floor. These are local observations. LCP can precede all three canvases becoming ready by seconds. A task over 50 ms can still stall the page. The first tablet run recorded 0.449 CLS. Reserving all three image slots and rendering readings before the pixels reduced that shift. The first combined run after the fix timed out waiting 30 seconds for a mobile download. A separate retry also timed out waiting for the initial previews despite the status showing three renders. The isolated mobile run passed after switching to timer polling and increasing the timeout to 90 seconds. The final combined run above then passed all three sizes, each with a 1,781,519-byte PNG. The cause of the intermittent timeouts is unconfirmed.

## Visual and originality review

At 1440 × 900, the shared baseline and equal poster sizes support checking differences. At 820 × 1180, the controls split into two columns and the long seed wraps. At 390 × 844, each poster occupies a separate row with a named save button. The mobile layout loses simultaneous comparison, especially for pinned rows. On the opening poem, Flow's warm swirls hold together, Echo has thin upper lines with a large gap and Matter's blue form has an abrupt waist. This review covers the lab interface. See the main report for the corpus critique.

**Clear in checked scope.** The originality inventory ran against `src`, the built lab HTML, Apollo JPEG and piano WAV using `references/README.md` and `docs/visual-references.md` as the available reference corpus. No exact file or text overlap appeared in the new lab. Historical matches were the two reference documents themselves. Shared number tokens include 999, a deliberately extreme sensor value in the CSV versus an artwork edition count in the reference notes. There is no corresponding wording, brand or offer. The static comparison table and native controls do not use the reference video's described choreography. No video ships on this page. The source image and recording credits are in [architecture](../architecture.md). The lab uses existing Geist and Newsreader assets. Taste copy lint reported zero failures and warnings on the initial built page. The Impeccable binary was not downloaded.

The reference archive contains no original video frames or founder screenshots. Visual identity, footage and animation comparisons against those missing materials remain unverified. A public release would need a fresh visual audit.
