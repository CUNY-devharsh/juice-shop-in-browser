/* Three small changes to the built Juice Shop, for the emulated processor of the browser machine.

   On a real server one database question takes a fraction of a millisecond, and Juice Shop asks them
   freely. In the browser machine the processor is about a hundred times slower, and the same habits
   made every small answer take a second and the first page of the shop take almost a minute.

   What the shop does, which pages it has and which challenges it offers stays the same. Each change
   replaces one piece of text that must be in the file exactly once; if a later Juice Shop reads
   differently, this script stops the build and says which piece it missed.

   Use: node lab-speed.js /opt/juice-shop */
"use strict";
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root) throw new Error("say where Juice Shop is: node lab-speed.js /opt/juice-shop");

function change(file, pieces) {
    const where = path.join(root, file);
    let text = fs.readFileSync(where, "utf8");
    if (text.includes("lab-in-browser:")) throw new Error(file + " was changed before");
    for (const [from, to] of pieces) {
        const found = text.split(from).length - 1;
        if (found !== 1) throw new Error(`${file}: expected this text once, found it ${found} times:\n${from}`);
        text = text.replace(from, () => to);
    }
    fs.writeFileSync(where, text);
    console.log("changed", file);
}

/* 1. Some challenges are solved by what a visitor writes into the shop (a feedback, a complaint, a
      changed product). To notice that, Juice Shop asks the database twenty questions at every single
      request, also for a request that only reads. Here it asks where the answer can be new: on the
      first two requests after the start, and around every request that can change the database (when
      it arrives, and on the two requests after it is answered). A challenge is noticed at the same
      moment as before. As a safety net the questions are also asked when five minutes have passed
      without them; then they wait twenty seconds, so that they do not slow a page that is loading. */
change("build/routes/verify.js", [[
    `const databaseRelatedChallenges = () => (req, res, next) => {
    if (challengeUtils.notSolved(datacache_1.challenges.changeProductChallenge) && datacache_1.products.osaft) {`,
    `/* lab-in-browser: see machine/patches/lab-speed.js */
let labChecksDue = 2;
let labChecksAt = 0;
let labChecksLater = null;
const databaseRelatedChallenges = () => (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
        labChecksDue = 2;
        res.on('finish', () => { labChecksDue = 2; });
    }
    if (labChecksDue > 0) {
        labChecksDue--;
        labDatabaseChecks();
    }
    else if (labChecksLater === null && Date.now() - labChecksAt >= 300000) {
        labChecksLater = setTimeout(() => {
            labChecksLater = null;
            labDatabaseChecks();
        }, 20000);
    }
    next();
};
function labDatabaseChecks() {
    labChecksAt = Date.now();
    if (process.env.LAB_CHECKS_LOG) {
        console.log('lab: database checks');
    }
    if (challengeUtils.notSolved(datacache_1.challenges.changeProductChallenge) && datacache_1.products.osaft) {`
], [
    `    if (challengeUtils.notSolved(datacache_1.challenges.leakedApiKeyChallenge)) {
        leakedApiKeyChallenge();
    }
    next();
};
exports.databaseRelatedChallenges = databaseRelatedChallenges;`,
    `    if (challengeUtils.notSolved(datacache_1.challenges.leakedApiKeyChallenge)) {
        leakedApiKeyChallenge();
    }
}
exports.databaseRelatedChallenges = databaseRelatedChallenges;`
]]);

/* 2. The list of languages is worked out from about ninety translation files, which are read and
      compared with the English ones at every request. Here the list is kept until a file in one of the
      two translation folders changes (the shop itself adds new texts to them now and then). If the
      folders cannot be watched, nothing is kept and the shop works as before. */
change("build/routes/languages.js", [[
    `function getLanguageList() {
    return async (req, res, next) => {
        try {
            const languages = [];`,
    `/* lab-in-browser: see machine/patches/lab-speed.js */
let labLanguages = null;
let labLanguagesChanges = 0;
let labLanguagesWatch = null; // null: not tried yet, true: watching, false: cannot watch, so nothing is kept
function labLanguagesKept() {
    if (labLanguagesWatch === null) {
        const changed = () => {
            labLanguages = null;
            labLanguagesChanges++;
        };
        try {
            for (const dir of ['i18n', 'frontend/dist/frontend/assets/i18n']) {
                require('node:fs').watch(dir, changed).on('error', () => {
                    labLanguagesWatch = false;
                    changed();
                });
            }
            labLanguagesWatch = true;
        }
        catch (e) {
            labLanguagesWatch = false;
        }
    }
    return labLanguagesWatch === true ? labLanguages : null;
}
function getLanguageList() {
    return async (req, res, next) => {
        try {
            const labKept = labLanguagesKept();
            if (labKept !== null) {
                res.status(200).json(labKept);
                return;
            }
            const labChanges = labLanguagesChanges;
            const languages = [];`
], [
    `            res.status(200).json(languages);`,
    `            if (labLanguagesWatch === true && labChanges === labLanguagesChanges) {
                labLanguages = languages;
            }
            res.status(200).json(languages);`
]]);

/* 3. The page of the shop asks for the configuration six times while it opens. The configuration is
      fixed when the shop starts, so its text is written once and sent again. */
change("build/routes/appConfiguration.js", [[
    `function retrieveAppConfiguration() {
    return (_req, res) => {
        res.json({ config: config_1.default });
    };
}`,
    `/* lab-in-browser: see machine/patches/lab-speed.js */
let labConfiguration = null;
function retrieveAppConfiguration() {
    return (_req, res) => {
        if (labConfiguration === null) {
            labConfiguration = JSON.stringify({ config: config_1.default });
        }
        res.set('Content-Type', 'application/json; charset=utf-8');
        res.send(labConfiguration);
    };
}`
]]);
