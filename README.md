# OWASP Juice Shop in a browser tab

OWASP Juice Shop is a web shop that was made insecure on purpose, as a target to practice on. This repository puts it in a browser tab: no install, no account, no virtual machine program, no Docker.

Open it here: https://cuny-devharsh.github.io/juice-shop-in-browser/

It is a target for the lab machines of [cyber-labs](https://github.com/CUNY-devharsh/cyber-labs). Open this page and the lab browser, or a Kali or Parrot machine, in tabs of one browser. They reach the shop over a private network that exists only between those tabs.

- The shop is Juice Shop 19.2.1 on Node.js 20, on a small 32-bit Debian 12. An emulator runs that machine inside the page.
- Node.js runs the shop without its just-in-time compiler (`--jitless`). Inside the emulator that is three to four times faster than with it, and it needs less memory. `machine/rootfs/etc/systemd/system/juice-shop.service` has the numbers.
- The shop does less work per request than the original (see below). In the lab browser its first page shows the products after about 9 seconds in Chrome on a two-core test computer, and after 6 to 7 seconds in Firefox and WebKit; before the changes it was more than 50.
- The page starts the machine from a saved moment, so the shop is running a few seconds after the download ends. The download is about 50 MB, and the files of the machine come one by one as it reads them.
- Every lab machine in the browser gets a number. Machine N has the address `10.0.0.N`. The shop listens on port 3000 of that address.
- Nothing is kept. Each time the page loads, the shop is back at its saved moment.
- An idle machine rests. An emulated machine costs processor time even when it does nothing, because its clock interrupts it 100 to 250 times a second. After 45 seconds without a key and without a network frame for it, the page stops the emulator and lets it run for a moment every four seconds (`docs/nap.js`). The first key or frame wakes it at once. Measured on the bee-box machine in December 2026: an idle tab used 33 % of one processor core awake and 6 % at rest. `?awake` in the address switches this off.

## Use it

1. Open the page. Wait until it says that the shop is running and names its address.
2. Press Open the shop in the lab browser. A new tab opens and shows the shop.
3. Practice. The score board and the challenges are the ones of Juice Shop.

From a Kali or Parrot tab in the same browser, use the address of the machine, for example `curl -I http://10.0.0.2:3000/` or `nmap -p 3000 10.0.0.2`.

The terminal on the page is a shell on the machine, signed in as the user `lab`, who may use `sudo`. `lab-info` says what runs. The log of the shop is `/var/log/juice-shop.log`.

## What it is not

- It is not on the internet, and it cannot reach the internet. The few challenges of Juice Shop that need the internet do not work.
- It is not fast. An emulator runs the machine inside the page, and the first page of the shop needs a while to load.
- It is not the newest Juice Shop. See the next section.
- It keeps nothing. Closing the tab erases solved challenges, accounts and every other change.

## Why Juice Shop 19 and not the newest

The emulator, v86, is a 32-bit PC. Juice Shop needs Node.js, and the last Node.js that is built for 32-bit Linux is the 20 series. The last Juice Shop series that runs on Node.js 20 is 19. The newer series need Node.js 22 or later.

Juice Shop publishes its releases for 64-bit computers. Two of its modules hold compiled code, and the build compiles those two again for 32-bit. It also adds one word to one file of Juice Shop, so that the shop agrees to start on a 32-bit processor, and changes one number in another, so that the shop does not keep the emulated processor busy when nobody is in it. Three more files get a few lines each, so that the shop does less work per request: it asked its database twenty questions at every request, which a real server does not feel and the emulated processor does. [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) lists all changes.

## The network between tabs

The lab machines of cyber-labs, parrot-in-browser, metasploitable-in-browser and the CTF Terminal send their Ethernet frames to each other on a BroadcastChannel of the browser. Each tab holds a machine number, and number N has the address `10.0.0.N`. The page gives the machine its address through a control line that the visitor does not see (`docs/vm.js`).

## How it is built

`machine/build.sh` does all of it. The workflow in `.github/workflows/pages.yml` runs it on GitHub.

1. `machine/Dockerfile` builds the system as a 32-bit container image: Debian 12 with its kernel, Node.js, Juice Shop, a service that starts the shop, and the files in `machine/rootfs/`. The build starts the shop once in the container and asks it for its version and its products, so a shop that does not work never reaches the machine.
2. `machine/tools/pack-rootfs.py` turns the files of the image into a file store that the emulator reads over HTTP.
3. `machine/build-state.mjs` starts the machine once in the emulator, under Node.js, waits until the shop answers, asks for the pages a visitor needs first, and saves the state of the machine.

## Tests

```
cd tools && npm ci && cd ..
bash machine/build.sh /tmp/site            # about 30 minutes, needs Docker
node tools/test/site.test.mjs /tmp/site
```

`tools/test/site.test.mjs` opens the built site in a browser beside the published CTF Terminal: the machine starts from its saved moment and takes its address, the terminal works, the CTF Terminal pings it, the lab browser opens the shop, lists and searches the products and gets the error of the sign-in form, and Start over works. Its head comment lists the steps.

## What was tested

On December 23, 2026 (UTC), the first published build (image `b3dfe0e16245d576`, Juice Shop 19.2.1, Node.js 20.20.2, saved moment 50.7 MB packed).

| Check | Result |
| --- | --- |
| The workflow on GitHub: build, `tools/test/site.test.mjs` in Chrome on the runner, publish | Passed at the first run, in 10 minutes 28 seconds |
| `tools/test/site.test.mjs` against the published site, in Chrome 159 on a Linux test computer with two cores | 20 of 20. The machine ran 4 seconds after the page opened and was on the network after 14 seconds. In the lab browser the page of the shop was there after 11 seconds and its products after 16 seconds |
| Rest and wake on the published site | 6 of 6: the machine rested, the page said so, a request of the lab browser to the resting machine was answered in 0.3 seconds, and the machine rested again afterwards |
| Before the changes in `machine/patches/lab-speed.js`, on a local build | The products were listed after 47 to 58 seconds. With the changes: 15 seconds in four runs |
| Processor use of the idle tab, on a local build | 41 % of one core with the machine awake, 11 % at rest |
| Memory of the tab, on a local build | 730 to 790 MB more than an empty browser |
| `tools/test/site.test.mjs` against the published site in Edge 159, Firefox and WebKit (the engine of Safari, in its build for Linux) | 20 of 20 in each. The products were listed after 19 seconds in Edge, 6 seconds in Firefox and 7 seconds in WebKit |
| With one page for a translated block (`smallBlocks()` in `docs/vm.js`, changed after the first build), on a local copy of the site in Chrome 159 | 20 of 20, twice. The page of the shop was there after 5 seconds and the products after 8 and 9 seconds, where they had needed 15 to 17 |
| The same against the published site, after the workflow had built it again (second run, 9 minutes 26 seconds), in Chrome 159 | 20 of 20. The machine ran 3.4 seconds after the page opened and was on the network after 11 seconds. The products were listed after 9 seconds |
| Safari itself on a Mac or a phone | Not tested |

Why Chrome and Edge were slower than Firefox and WebKit: the emulator translates the machine's code into WebAssembly, by default three pages of memory in one block, and Chrome and Edge run a new block slowly until they have optimized it. The page now asks the emulator for one page in a block. `?blocks=3` at the end of the address gives the old size.

The shop is slower than a real web site. Node.js runs without its compiler in this machine (`--jitless`), because the emulator runs the compiled code of Node.js much slower than its interpreter. A first page needs about 45 requests, each over a connection of its own.

## Files

| Path | What it is |
| --- | --- |
| `docs/index.html`, `docs/vm.js` | The page |
| `docs/nap.js` | Lets the idle machine rest |
| `machine/Dockerfile`, `machine/rootfs/` | The system of the machine |
| `machine/build.sh` | The whole build |
| `machine/tools/` | Packs the files of the system for the emulator |
| `machine/build-state.mjs` | Starts the machine once and saves its state |
| `tools/serve.mjs`, `tools/test/site.test.mjs` | The test server and the test |

The build puts the emulator into `docs/v86/`, the terminal into `docs/xterm/` and the image into `docs/image/`. Those are not in the repository.

## Credits

OWASP Juice Shop is made by Björn Kimminich and the OWASP Juice Shop contributors (https://owasp.org/www-project-juice-shop/). The emulator is v86 by Fabian Hemmer and its contributors. The full list, with the maker and the license of each piece, is in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## License

Copyright (C) 2026 Devharsh Trivedi

This program is free software; you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation; either version 2 of the License, or (at your option) any later version.

This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for more details.

The full text is in [LICENSE](LICENSE). The short name of this license is `GPL-2.0-or-later`.

This license covers the files written for this project. The published site also contains software by other people, under their own licenses. [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) lists it.

## How to cite

Press Cite this repository on the GitHub page of this repository. GitHub builds the citation from [CITATION.cff](CITATION.cff).

In plain text:

Devharsh Trivedi. OWASP Juice Shop in a browser tab. 2026. https://github.com/CUNY-devharsh/juice-shop-in-browser

This project is a course resource. It is not an official website of LaGuardia Community College or CUNY. It is an unofficial copy for teaching: the OWASP Foundation did not make this site and does not endorse it.
