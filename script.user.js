// ==UserScript==
// @name         X Feed AdBlocker
// @namespace    http://tampermonkey.net/
// @version      2026-12-01
// @description  try to take over the world!
// @author       You
// @match        https://x.com/home
// @icon         https://www.google.com/s2/favicons?sz=64&domain=x.com
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function() {
    'use strict';

    // data.home.home_timeline_urt.instructions.entries[0].entry_id
    // "promoted-tweet-"

    function applyFilter(json) {
        const data = json.data;
        if (!data) {
            // console.log(`[XAD] data is not found`, json);
            return;
        }

        const home = data.home?.home_timeline_urt;
        if (!home) {
            // console.log(`[XAD] home is not found`, json);
            return;
        }

        const instructions = home.instructions;
        if (!instructions) {
            // console.log(`[XAD] instructions is not found`, json);
            return;
        }

        const intr = instructions.length;
        for (let j = 0; j < intr; j++) {
            const entries = instructions[j].entries;
            const len = entries.length;
            for (let i = 0; i < entries.length; i++) {
                const entry = entries[i];
                if (!entry.entry_id.startsWith('promoted-tweet-')) {
                    continue;
                }

                entries.splice(i, 1);
                i--;
            }

            console.log(`[XAB] ad blocked: ${len - entries.length}`);
        }
    }

    const o_fetch = window.fetch;

    window.fetch = async function(...args) {
        const [resource, config] = args;
        const url = typeof resource === 'string' ? resource : resource.url;
        const filtering = url.endsWith('/HomeTimeline');
        if (!filtering) {
            return o_fetch.apply(this, args);
        }

        const response = await o_fetch.apply(this, args);
        const modified = await response.clone().json();

        applyFilter(modified);

        response.text = () => Promise.resolve(JSON.stringify(modified));
        response.json = () => Promise.resolve(modified);

        return response;
    };
})();
