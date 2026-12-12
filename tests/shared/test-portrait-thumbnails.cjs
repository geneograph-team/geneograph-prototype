'use strict';

// Bounded previews for portraits and canvas photos: source limit and job admission.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../..');
let urls = 0;
const context = vm.createContext({
    URL: { createObjectURL: () => `blob:${++urls}`, revokeObjectURL() {} },
    window: { devicePixelRatio: 1 }
});
vm.runInContext(fs.readFileSync(path.join(root, 'src/shared/portrait-thumbnails.js'), 'utf8')
    + '\nthis.limits = portraitThumbnailLimits;', context);
const { limits } = context;
const settle = () => new Promise(resolve => setImmediate(resolve));

async function testLargeSourcesDecodeOneAtATime()
{
    assert.ok(limits.sourcePixels >= 100e6, 'photos up to 100 megapixels are accepted');
    const running = new Map();
    const cache = context.createPortraitThumbnailCache(request => new Promise(resolve =>
        running.set(request.name, () => resolve({ blob: { size: 10 }, bytes: 10 }))));
    const ready = [];
    for (const [name, sourcePixels] of [['large-1', 24e6], ['large-2', 48e6], ['small', 1e6]])
        cache.subscribe(name, { name, sourcePixels }, url => ready.push([name, Boolean(url)]));
    await settle();
    assert.deepEqual([...running.keys()], ['large-1', 'small'], 'a second large source waits; a small one does not');
    running.get('small')();
    await settle();
    assert.equal(running.has('large-2'), false, 'a free slot still does not admit a second large source');
    running.get('large-1')();
    await settle();
    running.get('large-2')();
    await settle();
    assert.deepEqual(ready, [['small', true], ['large-1', true], ['large-2', true]]);
    cache.dispose();
}

(async () =>
{
    await testLargeSourcesDecodeOneAtATime();
    console.log('Portrait thumbnail checks passed.');
})();
