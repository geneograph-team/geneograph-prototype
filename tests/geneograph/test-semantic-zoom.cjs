'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('src/modules/geneograph/geneograph-scene.js', 'utf8');
const read = (a, b) => source.slice(source.indexOf(a), source.indexOf(b));
const jobs = [];
let decoded = [];
const context = vm.createContext({
    assert,
    Image: class { decode() { return new Promise(resolve => decoded.push(resolve)); } },
    createPortraitThumbnailCache: () => ({ subscribe(key, request, ready)
    {
        const job = { key, request, ready, released: false };
        jobs.push(job);
        return () => { job.released = true; };
    } }),
    portraitThumbnailTier: size => size > 100 ? 256 : 128,
    portraitThumbnailSource: photo => photo.src,
    resolveGeneographImageSource: () => ({ available: true, width: 800, height: 600,
        photo: { src: 'data:image/test', width: 800, height: 600 } }),
    geneoImageCropMetrics: (_node, _source, crop) => crop,
    geneoPersonAvatarModel: person => ({ embeddedPhoto: person, hasBoardPhoto: true, photoRegion: { x: .1 } }),
    normalizePersonPhotoCrop: () => null,
    geneoPersonCardEffectiveSettings: () => ({}), geneoPersonCardPhotoBaseSize: () => 128
});
vm.runInContext(read('const GENEO_PERSON_DETAIL_STAGES', 'function geneoDrawFallbackPerson')
    + read('function geneoBoardImagePreviewRequest', 'function geneoPresentSceneCards'), context);

const card = { type: 'person', width: 200, height: 100, personId: 'p' };
const stage = context.geneoObjectDetailStage;
assert.deepEqual([.08, .16, .25, .35, .50, .70, 1].map(scale => stage(card, scale)),
    ['marker', 'label', 'thumbnail', 'identity', 'compact', 'short', 'full']);
assert.equal(stage(card, .60, 'short'), 'short');
assert.equal(stage(card, .60, 'compact'), 'compact');
assert.equal(stage(card, .12, 'label'), 'label');
assert.equal(stage(card, .1, 'marker', false), 'full');
assert.equal(stage({ ...card, width: 400, height: 70 }, .7), 'compact');
assert.equal(stage({ ...card, type: 'drawing' }, .1), 'full');

async function run()
{
    const media = { setAttribute() {}, removeAttribute() {} };
    const image = { isConnected: true, closest: () => media, removeAttribute() { delete this.src; } };
    const people = new Map([['p', { src: 'data:image/test', width: 800, height: 800 }]]);
    const scene = { cards: new Map([['card', { querySelector: () => image }]]), personById: people };
    const demand = [{ key: 'card', node: card }];
    const update = scale => context.geneoUpdateScenePortraits(scene, demand, scale);
    const resolve = async (job, url) =>
    {
        job.ready(url);
        decoded.shift()();
        await Promise.resolve();
    };
    update(.6);
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].request.region.x, .1);
    await resolve(jobs[0], 'blob:small');
    assert.equal(image.src, 'blob:small');
    update(1.5);
    assert.equal(image.src, 'blob:small');
    update(.6);
    assert.equal(jobs.length, 2, 'reversal keeps the current compatible derivative');
    assert.ok(jobs[1].released);
    await resolve(jobs[1], 'blob:stale');
    assert.equal(image.src, 'blob:small');
    update(1.5);
    await resolve(jobs[2], 'blob:large');
    assert.ok(jobs[0].released);
    scene.detailByNode = new Map([['card', 'label']]);
    update(.2);
    assert.equal(scene.portraitLeases.size, 0);
    assert.ok(jobs[2].released);
    assert.equal(image.src, undefined);
    const imageCard = { type: 'image', width: 700, height: 350, imageCrop: { zoom: 2, x: .1, y: -.2 } };
    let published, requests = 0;
    const target = { publish(value) { published = value.src; }, clear() { published = null; } };
    scene.canvasCards = new Set(['image-card']);
    scene._pixi = { cardViews: new Map([['image-card', { portrait: target }]]) };
    scene.frame = { request() { requests++; } };
    const boardImageDemand = [{ key: 'image-card', node: imageCard }];
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    const imageJob = jobs.at(-1);
    assert.equal(imageJob.request.aspect, 2);
    assert.equal(imageJob.request.tier, 1024);
    assert.equal(imageJob.request.crop.zoom, 2);
    assert.equal(imageJob.request.crop.centerX, .6);
    assert.equal(imageJob.request.crop.centerY, .3);
    await resolve(imageJob, 'blob:board-image');
    assert.equal(published, 'blob:board-image');
    assert.equal(requests, 1, 'a decoded derivative requests publication after the initial scene pass');
    const beforeResize = jobs.length;
    context.geneoPointerState = { kind: 'resize', nodeId: 'image-card' };
    imageCard.width = 1200;
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    assert.equal(jobs.length, beforeResize, 'pointer resize keeps the existing derivative');
    assert.equal(published, 'blob:board-image');
    context.geneoPointerState = null;
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    const upgrade = jobs.at(-1);
    assert.equal(jobs.length, beforeResize + 1);
    assert.equal(upgrade.request.tier, 2048);
    assert.equal(imageJob.released, false, 'the current lease survives until the resized derivative is ready');
    await resolve(upgrade, 'blob:resized-board-image');
    assert.equal(imageJob.released, true);
    assert.equal(published, 'blob:resized-board-image');

    // Replacing a ready image with a failing source clears stale texture and marks failed Pixi state;
    // changing the source again clears failed state and allows recovery.
    let currentSource = 'data:image/bad-replacement';
    context.resolveGeneographImageSource = () => ({
        available: true, width: 800, height: 600,
        photo: { src: currentSource, width: 800, height: 600 }
    });
    imageCard.imageRef = { scope: 'board', id: 'asset-bad' };
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    const badJob = jobs.at(-1);
    badJob.ready(null);
    assert.equal(published, null, 'failed source replacement clears stale texture');
    assert.equal(scene.imageMediaState.get('image-card')?.status, 'failed', 'failed replacement sets failed media state');
    assert.equal(scene.imageMediaState.get('image-card')?.reason, 'decode-failed');

    // Same unchanged bad source stays failed; updated source clears failed state for retry
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    assert.equal(scene.imageMediaState.get('image-card')?.status, 'failed', 'unchanged bad source stays failed');
    currentSource = 'data:image/recovered';
    imageCard.imageRef = { scope: 'board', id: 'asset-good' };
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    assert.equal(scene.imageMediaState.get('image-card')?.status, 'pending', 'changed image source clears failed state and resumes preparation');

    context.geneoUpdateScenePortraits(scene, [], 1);
    assert.equal(upgrade.released, true);
    assert.equal(published, null);
    assert.equal(imageJob.released, true);

    // Verify mediaPreviewLocalSource rejects opaque file:// sources and preserves blob/data/same-origin http(s)
    const mediaPreviewSrc = fs.readFileSync('src/shared/media-previews.js', 'utf8');
    const mpEnd = mediaPreviewSrc.indexOf('function mediaPreviewInlineWithinBudget');
    const mpCtx = vm.createContext({
        URL,
        document: { baseURI: 'http://127.0.0.1:8000/index.html' },
        location: { protocol: 'http:', origin: 'http://127.0.0.1:8000' }
    });
    vm.runInContext(mediaPreviewSrc.slice(0, mpEnd), mpCtx);
    assert.equal(mpCtx.mediaPreviewLocalSource('blob:http://127.0.0.1:8000/abc'), 'blob:http://127.0.0.1:8000/abc');
    assert.equal(mpCtx.mediaPreviewLocalSource('data:image/png;base64,AA=='), 'data:image/png;base64,AA==');
    assert.equal(mpCtx.mediaPreviewLocalSource('./assets/photos/silver-portrait.jpg'), 'http://127.0.0.1:8000/assets/photos/silver-portrait.jpg');
    assert.equal(mpCtx.mediaPreviewLocalSource('https://example.org/other.jpg'), '');
    const fileMpCtx = vm.createContext({
        URL,
        document: { baseURI: 'file:///E:/Geneograph/bin/index.html' },
        location: { protocol: 'file:', origin: 'null' }
    });
    vm.runInContext(mediaPreviewSrc.slice(0, mpEnd), fileMpCtx);
    assert.equal(fileMpCtx.mediaPreviewLocalSource('./assets/photos/silver-portrait.jpg'), '');

    console.log('Geneograph semantic detail, portrait reversals, image crop derivatives, and lease cleanup passed.');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
