# Third-party software

The files written for this project are under the GNU General Public License, version 2 or later. See [LICENSE](LICENSE).

The site this repository publishes also contains software by other people. This file names that software, who made it, and its license.

## What the site hands to a visitor

| Software | Used for | By | License | Source |
| --- | --- | --- | --- | --- |
| OWASP Juice Shop 19.2.1 (`juice-shop-19.2.1_node20_linux_x64.tgz`, SHA-256 `5ebba552a8e003ba28f312b6c496551fb3e424b63eb125fec4f4495e82a20930`) | The practice web shop | Björn Kimminich and the OWASP Juice Shop contributors | MIT | https://github.com/juice-shop/juice-shop |
| Node.js 20.20.2 for 32-bit Linux (`node-v20.20.2-linux-x86.tar.xz`, SHA-256 `6cc5fc8b4b71b02b8a3bae4ab55f40fb805f46627e53030c8b2cf2eb468f3e07`) | Runs Juice Shop | The Node.js contributors; built by the unofficial-builds project of Node.js | MIT, with the licenses of its parts in its LICENSE file | https://unofficial-builds.nodejs.org/ |
| Debian 12 (bookworm) for 32-bit PCs, with its 6.1 kernel | The system of the machine | The Debian project | Each package has its own license, most of them GPL, LGPL, BSD or MIT | https://www.debian.org/ |
| v86 0.5.476 | Emulator of the machine | The v86 contributors | BSD 2-Clause | https://github.com/copy/v86 |
| SeaBIOS and the VGA BIOS it builds (`seabios.bin`, `vgabios.bin`, taken from the v86 repository) | Firmware of the machine | The SeaBIOS project | LGPL version 3 | https://www.seabios.org/ |
| xterm.js 6.0.0 and its fit add-on 0.11.0 | The terminal of the page | The xterm.js authors | MIT | https://github.com/xtermjs/xterm.js |

The site serves the license texts beside the files: `v86/LICENSE-v86.txt`, `v86/LICENSE-bios.txt` and `xterm/LICENSE-xterm.txt`. Inside the machine, the license of Juice Shop is `/opt/juice-shop/LICENSE`, the license of Node.js is `/opt/node/LICENSE`, and Debian lists the license of each package in `/usr/share/doc/*/copyright`.

## What was changed in Juice Shop

Juice Shop is under the MIT license, which allows changes. This project keeps them as small as it can:

- The two modules of Juice Shop that hold compiled code, `sqlite3` and `libxmljs2`, are compiled again for a 32-bit processor from the sources inside the release. The release has them for 64-bit only.
- One word is added to one file, `build/package.json`: `ia32` in its list of processors. Juice Shop reads that list when it starts and stops on a processor that is not in it.
- One number is changed in one file, `build/routes/metrics.js`: Juice Shop counts its users, orders and solved challenges for its statistics page (`/metrics`) once a minute, not every 5 seconds. On the emulated processor the counting every 5 seconds kept a third of the processor busy with nobody in the shop.

- Three files get a few added lines each, so that the shop does less work per request on the emulated processor. What the shop offers, shows and accepts stays the same.
  - `build/routes/verify.js`: some challenges are solved by what a visitor writes into the shop. To notice that, Juice Shop asks its database twenty questions at every request, also at a request that only reads. Here it asks them on the first requests after the start and around every request that can change the database. A solved challenge is noticed at the same moment as before. As a safety net it also asks them when five minutes have passed without them.
  - `build/routes/languages.js`: the list of languages is worked out from about ninety translation files at every request. Here it is kept until a file in one of the two translation folders changes.
  - `build/routes/appConfiguration.js`: the configuration, which is fixed when the shop starts, is turned into text once and not at every request. The answer is the same, byte for byte.

`machine/Dockerfile` does the first three and says why. `machine/patches/lab-speed.js` does the last three and says why; the build then checks them against the running shop.

## Files of other projects in this repository

`machine/tools/fs2json.py` comes unchanged from the v86 project (BSD 2-Clause). The page and the build follow the design of the 32-bit Kali machine of [cyber-labs](https://github.com/CUNY-devharsh/cyber-labs), by the same author, under the GNU General Public License.

## Names

OWASP and Juice Shop are names of the OWASP Foundation. Node.js is a trademark of the OpenJS Foundation. Debian is a trademark of Software in the Public Interest. This is an unofficial copy for teaching. They did not make this site and do not endorse it.
