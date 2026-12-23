#!/usr/bin/env node
// Starts the machine once inside v86 under Node, waits until Juice Shop
// answers, asks it for its first pages, and saves the state of the machine.
// The web page restores that state, so a visitor gets a running shop in
// seconds without waiting for the start.
//
// usage: node build-state.mjs <v86 dir> <fs.json> <image dir> [--no-save]
//   <v86 dir>    holds libv86.mjs, v86.wasm, seabios.bin and vgabios.bin
//   <image dir>  holds flat/ and receives state.bin.zst and info.json
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

const [v86Dir, fsJson, imageDir, ...flags] = process.argv.slice(2);
if(!imageDir) { console.error("usage: build-state.mjs <v86 dir> <fs.json> <image dir> [--no-save]"); process.exit(2); }
const SAVE = !flags.includes("--no-save");
const MEMORY_MB = Number(process.env.LAB_MEMORY_MB || 384);
const VGA_MEMORY_MB = 2;
const BOOT_TIMEOUT_S = Number(process.env.LAB_BOOT_TIMEOUT_S || 1800);
const APP_TIMEOUT_S = Number(process.env.LAB_APP_TIMEOUT_S || 3600);
// init_on_free=on: the kernel fills memory with zeros when it lets go of it. The saved state holds the whole
// memory of the machine, and zeros cost nothing in it; without this the state carries every file that was read once.
export const CMDLINE = "rw root=host9p console=ttyS0 systemd.hostname=juice-shop " +
    "mitigations=off init_on_free=on tsc=reliable nowatchdog loglevel=4 systemd.show_status=1 net.ifnames=0";

const { V86 } = await import(pathToFileURL(path.join(v86Dir, "libv86.mjs")).href);
const emulator = new V86({
    wasm_path: path.join(v86Dir, "v86.wasm"),
    bios: { url: path.join(v86Dir, "seabios.bin") },
    vga_bios: { url: path.join(v86Dir, "vgabios.bin") },
    memory_size: MEMORY_MB * 1024 * 1024,
    vga_memory_size: VGA_MEMORY_MB * 1024 * 1024,
    bzimage_initrd_from_filesystem: true,
    cmdline: CMDLINE,
    filesystem: {
        basefs: { url: fsJson },
        baseurl: path.join(imageDir, "flat") + "/",
    },
    virtio_console: true,
    screen_dummy: true,
    disable_speaker: true,
    autostart: true,
});

const started = Date.now();
const secs = () => ((Date.now() - started) / 1000).toFixed(0);
let control = "";      // everything printed on ttyS0 (kernel log, then the control shell)
let terminal = "";     // everything printed on hvc0 (the terminal of the page)
const decoder = new TextDecoder();
emulator.add_listener("serial0-output-byte", byte => {
    const c = String.fromCharCode(byte);
    control += c;
    if(process.env.LAB_VERBOSE) process.stdout.write(c);
});
emulator.add_listener("virtio-console0-output-bytes", bytes => { terminal += decoder.decode(bytes); });

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(get, needle, timeoutS, what) {
    const end = Date.now() + timeoutS * 1000;
    while(Date.now() < end) {
        if(get().includes(needle)) return;
        await sleep(250);
    }
    console.error("\n--- last control output ---\n" + control.slice(-3000));
    console.error("\n--- last terminal output ---\n" + terminal.slice(-1500));
    throw new Error("timed out after " + timeoutS + " s waiting for " + what);
}
let seq = 0;
// Runs a command in the root control shell on ttyS0 and returns what it printed.
async function root(cmd, timeoutS = 120) {
    const tag = "LABDONE" + (++seq);
    const from = control.length;
    emulator.serial0_send(cmd + "; echo " + tag + "=$?\n");
    await waitFor(() => control.slice(from), tag + "=", timeoutS, "control command: " + cmd);
    const out = control.slice(from);
    // Drop terminal escape codes so only the command's own text is left.
    return out.slice(0, out.indexOf(tag + "=")).replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "").replace(/\r/g, "").trim();
}
// Types into the terminal on hvc0 and waits for some text.
async function student(text, expect, timeoutS = 180) {
    const from = terminal.length;
    emulator.bus.send("virtio-console0-input-bytes", new TextEncoder().encode(text));
    if(expect) await waitFor(() => terminal.slice(from), expect, timeoutS, "terminal text: " + expect);
    return terminal.slice(from);
}
// One page of the shop, asked from inside the machine: the HTTP code and the time it took.
const fetched = (url, timeoutS = 900) => root(`curl -s -o /dev/null -m ${timeoutS} -w '%{http_code} %{size_download} bytes %{time_total} s' 'http://127.0.0.1:3000${url}'`, timeoutS + 30);

try {
    console.log("starting the machine, this takes a few minutes ...");
    await waitFor(() => control, "LAB_CONTROL_READY", BOOT_TIMEOUT_S, "the control shell");
    console.log(`control shell up after ${secs()} s`);
    const kernel = await root("uname -r");
    console.log("kernel:  Linux " + kernel + " " + await root("uname -m"));
    const system = await root(". /etc/os-release; echo $PRETTY_NAME");
    console.log("system:  " + system + ", " + await root("dpkg --print-architecture"));
    console.log("node:    " + await root("/opt/node/bin/node -p 'process.version + \" \" + process.arch'", 600));

    // Juice Shop needs a long time for its first start on an emulated processor.
    console.log("waiting for Juice Shop to answer on port 3000 ...");
    const end = Date.now() + APP_TIMEOUT_S * 1000;
    let version = "";
    for(;;) {
        version = await root("curl -s -m 20 http://127.0.0.1:3000/rest/admin/application-version", 60);
        if(/"version"/.test(version)) break;
        const state = await root("systemctl is-active juice-shop.service; tail -n 2 /var/log/juice-shop.log | cut -c1-160");
        if(process.env.LAB_VERBOSE || Date.now() - started > 0) console.log(`  ${secs()} s: ${state.replace(/\n/g, " | ")}`);
        if(/^failed/.test(state)) throw new Error("the service of Juice Shop failed:\n" + await root("tail -n 30 /var/log/juice-shop.log"));
        if(Date.now() > end) throw new Error("Juice Shop did not answer in " + APP_TIMEOUT_S + " s:\n" + await root("tail -n 30 /var/log/juice-shop.log"));
        await sleep(20000);
    }
    console.log(`Juice Shop answers after ${secs()} s: ${version}`);
    console.log("state:   " + await root("systemctl is-system-running --wait", 900));
    console.log("failed:  " + ((await root("systemctl --failed --no-legend --plain | cut -d' ' -f1 | tr '\\n' ' '")) || "none"));
    console.log("memory:  " + await root("free -m | awk '/Mem:/{print $2\" MB total, \"$3\" MB used\"}'"));

    // The terminal of the page: wait for the first prompt, then use it once.
    await waitFor(() => terminal, "$", 600, "the prompt on hvc0");
    const who = await student("echo I am $(whoami) on $(tty)\n", "I am lab on /dev/hvc0");
    console.log("terminal: " + (who.replace(/\r/g, "").split("\n").filter(l => l.startsWith("I am")).pop() || "answered"));

    // The pages a visitor asks for first, twice: the second time shows the speed a visitor gets.
    const first = ["/", "/main.js", "/styles.css", "/polyfills.js", "/rest/admin/application-configuration",
        "/api/Challenges/?name=Score%20Board", "/rest/products/search?q=", "/api/Quantitys/", "/rest/languages", "/assets/i18n/en.json",
        "/rest/user/whoami", "/assets/public/images/JuiceShop_Logo.png", "/assets/public/images/products/apple_juice.jpg", "/socket.io/?EIO=4&transport=polling"];
    for(const round of [1, 2, 3]) for(const url of first) {
        const got = await fetched(url);
        if(round === 3 || /^(000|5)/.test(got)) console.log(`  ${round === 1 ? "first" : round === 2 ? "second" : "third"} ${url}: ${got}`);
    }
    const products = await root("curl -s -m 120 'http://127.0.0.1:3000/rest/products/search?q=' | grep -o '\"name\"' | wc -l", 150);
    console.log("products: " + products);
    if(!(Number(products) > 10)) throw new Error("the shop does not list its products");

    if(SAVE) {
        await root("lab-info >/dev/null 2>&1; su lab -c 'lab-info' >/dev/null 2>&1; true", 300);
        await student("clear\n", null);
        await sleep(3000);
        // The memory of the machine also holds every file it has read since its start. Most of them were needed
        // once, for the start of the shop. Letting them go makes the saved state much smaller. The pages a visitor
        // asks for first are then read once more, so that those stay in memory.
        await root("dmesg -n 1; journalctl --rotate --vacuum-size=1M >/dev/null 2>&1; sync; echo 3 > /proc/sys/vm/drop_caches; true", 300);
        for(const url of first) await fetched(url);
        // The page puts the machine on the network right after it restores this state. A rehearsal of that keeps
        // the programs and the driver of the network card in memory, so the page does not wait for the web site.
        await root("modprobe ne2k_pci 2>/dev/null; udevadm settle -t 10 2>/dev/null; I=$(ls /sys/class/net | grep -v '^lo$' | head -n 1); " +
            "[ -n \"$I\" ] && { ip addr add 10.0.0.250/24 dev \"$I\"; ip link set \"$I\" up; ip route show table local >/dev/null; ip addr flush dev \"$I\"; ip link set \"$I\" down; }; " +
            "sysctl -q -w net.ipv4.conf.all.arp_notify=1; seq 1 2 >/dev/null; grep -c . /etc/hosts >/dev/null; date >/dev/null; curl --version >/dev/null; modprobe -r ne2k_pci 2>/dev/null; true", 300);
        await root("lab-info >/dev/null 2>&1; true", 120);
        console.log("memory:  " + await root("free -m | awk '/Mem:/{print $2\" MB total, \"$3\" MB used, \"$6\" MB of files kept\"}'"));
        await sleep(4000);
        const state = new Uint8Array(await emulator.save_state());
        const out = path.join(imageDir, "state.bin");
        fs.writeFileSync(out, state);
        execFileSync("zstd", ["-19", "-T0", "-f", "--rm", out, "-o", out + ".zst"], { stdio: "inherit" });
        const packed = fs.readFileSync(out + ".zst");
        console.log(`state:   ${(state.length / 1048576).toFixed(0)} MB raw, ${(packed.length / 1048576).toFixed(1)} MB compressed`);
        if(packed.length > 95 * 1048576) throw new Error("the state is larger than 95 MB: GitHub accepts no file over 100 MB");
        // The page reads this file first. The id changes with every build.
        fs.writeFileSync(path.join(imageDir, "info.json"), JSON.stringify({
            id: createHash("sha256").update(packed).digest("hex").slice(0, 16),
            built: new Date().toISOString().slice(0, 10),
            system: system + ", 32-bit",
            kernel: kernel,
            application: "OWASP Juice Shop " + (version.match(/"version":"([^"]+)"/) || [0, "?"])[1],
            node: await root("/opt/node/bin/node --version"),
            memory_mb: MEMORY_MB,
            vga_memory_mb: VGA_MEMORY_MB,
            state: "state.bin.zst",
            state_bytes: packed.length,
        }, null, 1) + "\n");
    }
    console.log(`done in ${secs()} s`);
    await emulator.destroy();
    process.exit(0);
}
catch(e) {
    console.error("FAILED: " + e.message);
    process.exit(1);
}
