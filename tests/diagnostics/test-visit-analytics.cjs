'use strict';

// The Cloudflare Web Analytics loader counts page loads on the hosted demo
// origin only, after startup, and never when the address or referrer carries
// a query string or fragment that could hold user data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'src/core/analytics.js'), 'utf8');

function run(href, { referrer = '' } = {})
{
    const url = new URL(href);
    const appended = [];
    const listeners = [];
    const document = {
        referrer,
        head: { append: element => appended.push(element) },
        createElement: tag =>
        {
            const attributes = {};
            return { tag, attributes, setAttribute: (name, value) => { attributes[name] = value; } };
        },
        addEventListener: (type, listener, options) => listeners.push({ type, listener, options })
    };
    vm.runInNewContext(source, { URL, JSON, document, location: url });

    // Nothing loads while the deferred scripts are still running.
    assert.equal(appended.length, 0, href);
    assert.equal(listeners.length, 1, href);
    assert.equal(listeners[0].type, 'DOMContentLoaded');
    assert.equal(listeners[0].options?.once, true);
    listeners[0].listener();
    return appended;
}

// The hosted demo entry counts one page load with the beacon token and spa: false.
for (const href of ['https://demo.geneograph.com/', 'https://demo.geneograph.com/index.html'])
{
    const [script, ...rest] = run(href);
    assert.equal(rest.length, 0);
    assert.equal(script.tag, 'script');
    assert.equal(script.src, 'https://static.cloudflareinsights.com/beacon.min.js');
    assert.equal(script.async, true);
    assert.equal(script.referrerPolicy, 'origin');
    assert.deepEqual(JSON.parse(script.attributes['data-cf-beacon']), { token: '541d195b6737412b938942ad6b8ab8ec', spa: false });
}

// Landing and search-engine referrers without parameters are counted.
for (const referrer of ['https://geneograph.com/', 'https://geneograph.com/ru/about/', 'https://www.google.com/'])
{
    assert.equal(run('https://demo.geneograph.com/', { referrer }).length, 1, referrer);
}

// Other hosts, local and test builds never load the beacon.
for (const href of [
    'https://geneograph-team.github.io/geneograph-prototype/',
    'http://demo.geneograph.com/',
    'https://demo.geneograph.com:8443/',
    'https://www.demo.geneograph.com/',
    'http://127.0.0.1:8000/',
    'http://localhost:8000/',
    'file:///E:/geneograph-prototype/bin/index.html'
])
{
    assert.equal(run(href).length, 0, href);
}

// A remaining query string (including ?lang= that was not removed), a fragment
// or another path is never sent.
for (const href of [
    'https://demo.geneograph.com/?lang=ru',
    'https://demo.geneograph.com/?lang=xx',
    'https://demo.geneograph.com/?q=Whiskerfield',
    'https://demo.geneograph.com/#person',
    'https://demo.geneograph.com/other.html',
    'https://demo.geneograph.com/vendor/'
])
{
    assert.equal(run(href).length, 0, href);
}

// Referrers that carry parameters, credentials or other schemes are not sent.
for (const referrer of [
    'https://geneograph.com/?utm_source=mail',
    'https://geneograph.com/legal/#privacy',
    'https://user:secret@example.com/',
    'file:///C:/Users/notes.html',
    'not a url'
])
{
    assert.equal(run('https://demo.geneograph.com/', { referrer }).length, 0, referrer);
}

console.log('Visit analytics loader checks passed.');
