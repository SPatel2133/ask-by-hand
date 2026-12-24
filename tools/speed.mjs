// How long a first-time visitor on a slow phone connection waits, from opening the page until the wall has moved.
// The example's own 12 seconds of signing are cut to almost nothing, so this is waiting time only.
import { withPage } from "./browser.mjs";

const SLOW = { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 0.75e6 / 8 }; // Chrome's "slow 4G"
let bytes = 0;
const seconds = await withPage(async (page) => {
  const start = Date.now();
  await page.wait("document.querySelectorAll('.tile').length > 0", 60_000);
  await page.run("document.getElementById('open').click()");
  await page.wait("!document.getElementById('example').hidden && !document.getElementById('panel').hidden");
  await page.run("document.getElementById('example').click()");
  await page.wait("!document.getElementById('read').hidden", 120_000);
  return (Date.now() - start) / 1000;
}, {
  before: async (page) => {
    page.on("Network.loadingFinished", (e) => { bytes += e.encodedDataLength; });
    await page.recording("I messed up on my tax return. What do I do now?", { signing: 10, reading: 20, done: 30 });
    await page.send("Network.setBlockedURLs", { urls: ["*i.ytimg.com*"] }); // pictures come from YouTube at its own speed
    await page.send("Network.emulateNetworkConditions", SLOW);
  },
});
console.log(`seconds: ${seconds.toFixed(1)}   (${(bytes / 1e6).toFixed(2)} MB from this site)`);
