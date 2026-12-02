// ==UserScript==
// @name         X Enhancer
// @namespace    http://tampermonkey.net/
// @version      2026-12-02
// @description  Removes age restrictions and ads from feed
// @author       You
// @match        https://x.com/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=x.com
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function() {
    'use strict';

    function getTweetResult(data) {
        if (data.tweet_result_by_rest_id) {
            return data.tweet_result_by_rest_id.result;
        }

        return null;
    }

    function removeAgeRestrictions(tweet_result) {
        const has_restrictions = tweet_result.media_visibility_results !== undefined;
        if (has_restrictions) {
            tweet_result.tweet.legacy.possibly_sensitive = false;

            delete tweet_result.media_visibility_results;

            // console.log(`[XAB] Removed age restrictions on`, tweet_result);
        }
    }

    function getTimeline(data) {
        if (data.home) {
            return data.home.home_timeline_urt;
        }

        if (data.bookmark_timeline_v2) {
            return data.bookmark_timeline_v2.timeline;
        }

        if (data.user_result_by_screen_name) {
            return data.user_result_by_screen_name?.result?.profile_user_originals_timeline?.timeline;
        }

        return null;
    }

    function getTimeline2(data, home) {
        if (data.threaded_conversation_with_injections_v2) {
            return data.threaded_conversation_with_injections_v2.instructions;
        }

        if (home && home.instructions) {
            return home.instructions;
        }

        return null;
    }

    function processConversations(conv) {
        const items = conv.items;
        if (!items) {
            return;
        }

        // console.log('[XAB] Processing conv', conv);

        for (const it of items) {
            const item = it.item;
            if (!item) {
                continue;
            }

            const content = item.content;
            if (!content) {
                continue;
            }

            if (content.tweet_results) {
                removeAgeRestrictions(content.tweet_results.result);
            }
        }
    }

    function applyFilter(json) {
        const data = json.data;
        if (!data) {
            console.log('no data', json);
            return;
        }

        const home = getTimeline(data);
        if (!home) {
            const tweet = getTweetResult(data);
            if (tweet) {
                removeAgeRestrictions(tweet);
            }
        }

        const instructions = getTimeline2(data, home);
        if (!instructions) {
            return;
        }

        const intr = instructions.length;
        for (let j = 0; j < intr; j++) {
            const entries = instructions[j].entries;
            if (!entries) {
                const entry = instructions[j].entry;
                if (entry) {
                    if (entry.entry_id.startsWith('tweet-')) {
                        removeAgeRestrictions(entry.content.content.tweet_results.result);
                    }
                }

                continue;
            }

            instructions[j].entries = entries.filter((entry) => {
                if (entry.entry_id.startsWith('tweet-')) {
                    removeAgeRestrictions(entry.content.content.tweet_results.result);
                }

                if (entry.entry_id.startsWith('profile-originals-conversation') || entry.entry_id.startsWith('conversationthread-')) {
                    processConversations(entry.content);
                }

                return !entry.entry_id.startsWith('promoted-tweet-');
            });
        }
    }

    setTimeout(init, 1000);

    function init() {
        const aside = document.querySelectorAll('aside');
        if (aside.length <= 0) {
            return setTimeout(init, 1000);
        }

        subscribeToAside(aside[0]);
    }

    function subscribeToAside(container) {
        const observer = new MutationObserver((mutations) => {
            removePremiumBtns();
        });

        observer.observe(container, {
            childList: true,
            subtree: true
        });
    }

    function removePremiumBtns() {
        const elements = document.querySelectorAll('[href="/i/premium_sign_up"]');
        for (const element of elements) {
            const is_annoying = element.parentElement?.childElementCount === 3;
            if (is_annoying) {
                element.parentElement.parentElement.style.display = 'none';
            } else {
                element.style.display = 'none';
            }
        }
    }

    const o_fetch = window.fetch;
    window.fetch = async function(...args) {
        const [resource, config] = args;
        const url = typeof resource === 'string' ? resource : resource.url;
        const response = await o_fetch.apply(this, args);

        if (url.endsWith('/usePremiumPaywallOnLoadMutation')) {
            const jsonData = await response.json();
            return new Response();
        }

        const filtering = 
            url.endsWith('/HomeTimeline') || 
            url.includes('/BookmarkTimeline') ||
            url.includes('/TweetResultByRestId') ||
            url.includes('/TweetDetail') ||
            url.includes('/UserOriginalsTimeline') ||
            url.includes('/tweetMediaViewerQuery');
        if (!filtering) {
            return response;
        }

        const modified = await response.json();

        applyFilter(modified);

        response.text = () => Promise.resolve(JSON.stringify(modified));
        response.json = () => Promise.resolve(modified);

        return response;
    };

    // let og = {};
    // Object.defineProperty(window, '__INITIAL_DATA__', {
    //     get() {
    //         return og;
    //     },
    //     set(value) {
    //         console.log('spoofed', value);
    //
    //         og = value;
    //
    //         value.featureSwitchPayload.features.subscriptions_sign_up_enabled = false;
    //         value.viewerClaimEntries = [
    //             { rest_id: 'premium-plus' },
    //         ];
    //
    //         return true;
    //     },
    //     configurable: true
    // });
})();
