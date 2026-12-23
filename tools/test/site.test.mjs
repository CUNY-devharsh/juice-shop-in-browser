/* Tests of the built site in a real browser.

   The site is served at one local address together with the published CTF Terminal of
   the same account, because the lab machines of one web address share a network.

   1. The CTF Terminal takes machine number 1. The Juice Shop page then starts from its
      saved moment as machine 2 and must take the address 10.0.0.2.
   2. The terminal of the page works, and the clock of the machine is set to now.
   3. The CTF Terminal pings the machine.
   4. The lab browser (a page of the CTF Terminal site) opens the shop: the products are
      listed, the search works, and the sign-in form answers a wrong password with its error.
   5. Start over.

   Run: node tools/test/site.test.mjs SITE_FOLDER
   or:  node tools/test/site.test.mjs https://cuny-devharsh.github.io/juice-shop-in-browser/
   BROWSER=firefox|webkit|msedge runs it in another browser.
   LAB_LOCAL_CTF=FOLDER takes the CTF Terminal from a folder of this computer, for a change that is not published yet. */
import { serve, launch } from "../serve.mjs";

const site = process.argv[2];
if (!site) { console.error("usage: node tools/test/site.test.mjs SITE_FOLDER, or the web address of the published site"); process.exit(2); }
const { origin, base, close } = /^https?:/.test(site) ? { origin: new URL(site).origin, base: site.endsWith("/") ? site : site + "/", close() {} } : await serve(site);
const browser = await launch();
const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
const t0 = Date.now(), at = () => `${String(Math.round((Date.now() - t0) / 1000)).padStart(4)} s`;
let passed = 0, failed = 0;
const check = (name, ok, detail = "") => { console.log(`${at()}  ${ok ? "ok  " : "FAIL"} ${name}${!ok && detail ? "\n        " + String(detail).replace(/\s+/g, " ").slice(0, 400) : ""}`); if (ok) passed++; else failed++; };
const note = (text) => console.log(`${at()}       ${text}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];

/* 1 */
const ctf = await context.newPage();
await ctf.goto(origin + "/ctf-terminal/");
await ctf.waitForFunction(() => window.ctf && window.ctf.ready, null, { timeout: 120000 });
const run = (line) => ctf.evaluate((s) => window.ctf.run(s, ""), line);
let r = await run("ip -br a | tail -1");
check("the CTF Terminal has machine number 1", /10\.0\.0\.1\/24/.test(r.out), r.out + r.err);

const shop = await context.newPage();
shop.on("pageerror", (e) => problems.push(String(e).slice(0, 200)));
let started = Date.now();
await shop.goto(base);
await shop.waitForFunction(() => window.labMachine && window.labMachine.isRunning(), null, { timeout: 300000, polling: 500 });
check("the machine runs from its saved moment", true);
note(`it ran ${Math.round((Date.now() - started) / 100) / 10} s after the page was opened`);
const network = async (seconds) => { const end = Date.now() + seconds * 1000; let n; while (Date.now() < end) { n = await shop.evaluate(() => window.labMachine.network()); if (n.state !== "waiting") break; await sleep(500); } return n; };
let n = await network(180);
check("it is machine 2 and has the address 10.0.0.2", n.state === "ready" && n.address === "10.0.0.2", JSON.stringify(n));
note(`it was on the network ${Math.round((Date.now() - started) / 100) / 10} s after the page was opened`);
check("the page names the address of the shop", (await shop.textContent("#net")).includes("http://10.0.0.2:3000/") && (await shop.textContent("#status-text")).includes("10.0.0.2"), await shop.textContent("#net"));
check("the button for the lab browser is ready", !(await shop.isDisabled("#btn-shop")) && (await shop.getAttribute("#web-link", "href")) === "/ctf-terminal/web/#10.0.0.2:3000/", await shop.getAttribute("#web-link", "href"));
check("the page fits a narrow window", await shop.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

/* 2 */
const termText = () => shop.evaluate(() => { const b = window.labMachine.terminal().buffer.active, out = []; for (let i = 0; i < b.length; i++) { const line = b.getLine(i); if (!line) continue; const s = line.translateToString(true); if (line.isWrapped && out.length) out[out.length - 1] += s; else out.push(s); } return out.join("\n"); });
await shop.evaluate(() => window.labMachine.type("lab-info; echo E''ND\n"));
{ const end = Date.now() + 120000; let text = ""; while (Date.now() < end) { text = await termText(); if (/^END$/m.test(text)) break; await sleep(500); }
  check("the terminal works: lab-info names the shop, its service and its address", /OWASP Juice Shop \d+\.\d+\.\d+ on Node\.js v20/.test(text) && /juice-shop\.service is active/.test(text) && text.includes("http://10.0.0.2:3000/"), text.slice(-600)); }
const clock = await shop.evaluate(() => window.labMachine.control("date +%s")).then((x) => Number(x.out)).catch(() => 0);
check("the clock of the machine was set to now", Math.abs(clock - Date.now() / 1000) < 120, `${Math.round(clock - Date.now() / 1000)} s off`);

/* 3 */
r = await run("ping -c 2 10.0.0.2");
check("the CTF Terminal pings the machine", /2 packets transmitted, 2 received/.test(r.out), r.out + r.err);

/* 4 */
const shell = await context.newPage();
await shell.addInitScript(() => { if (window === window.top) { window.ownErrors = []; addEventListener("error", (e) => window.ownErrors.push(String(e.message))); addEventListener("unhandledrejection", (e) => window.ownErrors.push(String(e.reason))); } });
started = Date.now();
await shell.goto(origin + "/ctf-terminal/web/#10.0.0.2:3000/");
const hasLabBrowser = await shell.waitForFunction(() => window.labBrowser && window.labBrowser.started, null, { timeout: 30000 }).then(() => true, () => false);
check("the lab browser of the CTF Terminal site is there", hasLabBrowser, "the published CTF Terminal has no lab browser yet: publish ctf-terminal first, or set LAB_LOCAL_CTF");
if (hasLabBrowser) {
    await shell.evaluate(() => window.labBrowser.started);
    const view = () => shell.frames().find((f) => f.parentFrame() === shell.mainFrame());
    const body = () => view().evaluate(() => document.body.innerText).catch(() => "");
    const waitText = async (re, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (re.test(await body())) return true; await sleep(700); } return false; };
    let ok = await waitText(/All Products/, 300000);
    check("the lab browser shows the shop", ok);
    note(`the page of the shop was there after ${Math.round((Date.now() - started) / 1000)} s`);
    check("it lists the machine as Juice Shop with a button for the shop", /Machine 2, Juice Shop \(10\.0\.0\.2\)Juice Shop/.test(await shell.textContent("#machines")), await shell.textContent("#machines"));
    ok = await waitText(/Apple Juice/, 300000);
    const cards = await view().locator("mat-card").count().catch(() => 0);
    check("the shop lists its products", ok && cards >= 10, `${cards} products`);
    note(`the products were listed after ${Math.round((Date.now() - started) / 1000)} s`);
    for (const label of ["Close Welcome Banner", "dismiss cookie message"]) await view().locator(`[aria-label="${label}"]`).click({ timeout: 8000 }).catch(() => {});
    await view().locator("#searchQuery").click({ timeout: 20000 }).catch(() => {});
    await view().locator("#searchQuery input").fill("apple").catch(() => {});
    await view().locator("#searchQuery input").press("Enter").catch(() => {});
    ok = await waitText(/Search Results - apple/, 120000);
    const found = await view().locator("mat-card").count().catch(() => 0);
    check("searching the shop works", ok && found >= 1 && found < cards, `${found} of ${cards}`);
    /* the sign-in form answers: the shop refuses a wrong password, and its error text arrives as the shop sent it */
    await shell.fill("#address", "10.0.0.2:3000/#/login"); await shell.click("#btn-go");
    await view().waitForSelector("#email", { timeout: 120000 }).catch(() => {});
    await view().fill("#email", "nobody@juice-sh.op").catch(() => {}); await view().fill("#password", "not-the-password").catch(() => {});
    await view().click("#loginButton").catch(() => {});
    ok = await waitText(/Invalid email or password/, 120000);
    const error = (await view().locator(".error").first().innerText().catch(() => "")).trim();
    check("the sign-in form of the shop answers with its own error text", ok && error === "Invalid email or password.", error);
    const counts = await shell.evaluate(() => window.labBrowser.counts);
    check("the requests of the lab browser got answers", counts.failed === 0, JSON.stringify(counts));
    check("the lab browser has no script errors of its own", (await shell.evaluate(() => window.ownErrors)).length === 0, (await shell.evaluate(() => window.ownErrors)).join(" | "));
}
await shell.close();

/* 5 */
started = Date.now();
await shop.bringToFront();
await shop.click("#btn-reset");
await sleep(1500);
await shop.waitForFunction(() => window.labMachine && window.labMachine.isRunning(), null, { timeout: 300000, polling: 500 });
n = await network(180);
check("Start over brings the machine back, on the network again", n.state === "ready" && n.address === "10.0.0.2", JSON.stringify(n));
r = await run("ping -c 2 10.0.0.2");
check("and the CTF Terminal pings it again", /2 packets transmitted, 2 received/.test(r.out), r.out + r.err);
check("no script errors on the page of the machine", problems.length === 0, problems.join(" ; "));

console.log(`\n${passed} passed, ${failed} failed, ${process.env.BROWSER || "chrome"}`);
await browser.close();
close();
process.exit(failed ? 1 : 0);
