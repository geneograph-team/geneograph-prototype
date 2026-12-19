'use strict';

// Drag-to-pan in the full PDF viewer (#1062): the nearest scrolling ancestor moves with a
// primary mouse drag, within its bounds, and every way a drag ends releases the pointer.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../../src/modules/archive/archive-documents.js'), 'utf8');
const start = source.indexOf('function archiveDocumentScrollParent(');
const end = source.indexOf('async function archiveDocumentRenderPdf(');
assert.ok(start >= 0 && end > start, 'the pan helpers sit just before the PDF renderer');

const renderer = source.slice(end, source.indexOf('\nasync function openArchiveDocumentViewer('));
assert.match(renderer, /const pan = preview \? null : archiveDocumentBindPdfPan\(stage\);/, 'compact previews do not pan');
assert.match(renderer, /const dispose = \(\) => \{[^}]*pan\?\.dispose\(\);/, 'closing the viewer ends a drag');

const css = fs.readFileSync(path.join(__dirname, '../../src/modules/archive/archive-documents.css'), 'utf8');
assert.match(css, /\.archive-document-pdf-stage\.is-pannable \{[^}]*cursor: grab;/);
assert.match(css, /\.archive-document-pdf-stage\.is-panning \{[^}]*cursor: grabbing;/);

const classList = () => {
    const names = new Set();
    return { names, add: name => names.add(name), remove: name => names.delete(name),
        contains: name => names.has(name), toggle: (name, on) => (on ? names.add(name) : names.delete(name), on) };
};
// A scroll box clamps like the browser does.
const box = ({ overflow, scrollWidth, scrollHeight, clientWidth = 400, clientHeight = 300, parentElement = null }) => {
    const element = { overflow, scrollWidth, scrollHeight, clientWidth, clientHeight, parentElement, _left: 0, _top: 0 };
    Object.defineProperty(element, 'scrollLeft', { get() { return this._left; },
        set(value) { this._left = Math.max(0, Math.min(value, this.scrollWidth - this.clientWidth)); } });
    Object.defineProperty(element, 'scrollTop', { get() { return this._top; },
        set(value) { this._top = Math.max(0, Math.min(value, this.scrollHeight - this.clientHeight)); } });
    return element;
};
const body = { parentElement: null };
const context = vm.createContext({
    document: { body },
    getComputedStyle: element => ({ overflowX: element.overflow || 'visible', overflowY: element.overflow || 'visible' })
});
vm.runInContext(source.slice(start, end) + ';this.bind = archiveDocumentBindPdfPan;', context);

const makeStage = parentElement => {
    const listeners = {};
    const captured = new Set();
    return { parentElement, classList: classList(), captured, listeners,
        addEventListener(type, handler) { listeners[type] = handler; },
        removeEventListener(type, handler) { if (listeners[type] === handler) delete listeners[type]; },
        setPointerCapture(id) { captured.add(id); },
        hasPointerCapture: id => captured.has(id),
        releasePointerCapture(id) { captured.delete(id); },
        fire(type, event = {}) {
            const full = { pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: 0, clientY: 0,
                defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...event };
            listeners[type]?.(full);
            return full;
        } };
};

// Archive viewer: the document body scrolls.
{
    const host = box({ overflow: 'auto', scrollWidth: 1000, scrollHeight: 900, parentElement: body });
    const stage = makeStage(host);
    const pan = context.bind(stage);
    pan.update();
    assert.ok(stage.classList.contains('is-pannable'), 'a page larger than its box shows the grab cursor');
    stage.fire('pointerdown', { clientX: 300, clientY: 200 });
    assert.ok(stage.classList.contains('is-panning'));
    assert.ok(stage.captured.has(1), 'the drag captures the pointer');
    const move = stage.fire('pointermove', { clientX: 200, clientY: 150 });
    assert.ok(move.defaultPrevented);
    assert.equal(host.scrollLeft, 100, 'dragging left scrolls right');
    assert.equal(host.scrollTop, 50, 'dragging up scrolls down');
    stage.fire('pointermove', { clientX: -2000, clientY: -2000 });
    assert.equal(host.scrollLeft, 600, 'horizontal scroll stays within bounds');
    assert.equal(host.scrollTop, 600, 'vertical scroll stays within bounds');
    stage.fire('pointerup');
    assert.ok(!stage.classList.contains('is-panning'));
    assert.equal(stage.captured.size, 0, 'release frees the pointer');
    stage.fire('pointermove', { clientX: 900, clientY: 900 });
    assert.equal(host.scrollLeft, 600, 'moving after release does not pan');

    // Other buttons, modified clicks, touch and pen are left alone.
    for (const event of [{ button: 1 }, { button: 2 }, { ctrlKey: true }, { shiftKey: true }, { pointerType: 'touch' }, { pointerType: 'pen' }]) {
        stage.fire('pointerdown', event);
        assert.ok(!stage.classList.contains('is-panning'), JSON.stringify(event));
    }

    // Cancel, a lost capture and a release outside the window each end the drag.
    for (const ending of [() => stage.fire('pointercancel'), () => stage.fire('lostpointercapture'),
        () => stage.fire('pointermove', { buttons: 0 })]) {
        stage.fire('pointerdown');
        assert.ok(stage.classList.contains('is-panning'));
        ending();
        assert.ok(!stage.classList.contains('is-panning'));
        assert.equal(stage.captured.size, 0);
    }
    // Another pointer does not end or move this drag.
    stage.fire('pointerdown', { clientX: 0, clientY: 0 });
    const before = host.scrollLeft;
    stage.fire('pointermove', { pointerId: 2, clientX: 300 });
    stage.fire('pointerup', { pointerId: 2 });
    assert.equal(host.scrollLeft, before);
    assert.ok(stage.classList.contains('is-panning'));

    // Closing the viewer mid-drag releases the pointer and removes every listener.
    pan.dispose();
    assert.ok(!stage.classList.contains('is-panning') && !stage.classList.contains('is-pannable'));
    assert.equal(stage.captured.size, 0);
    assert.deepEqual(Object.keys(stage.listeners), []);
}

// Record viewer: the document body does not scroll (#754); the dialog body does.
{
    const dialogBody = box({ overflow: 'auto', scrollWidth: 400, scrollHeight: 1200, parentElement: body });
    const host = box({ overflow: 'visible', scrollWidth: 400, scrollHeight: 1200, parentElement: dialogBody });
    const stage = makeStage(host);
    const pan = context.bind(stage);
    stage.listeners.pointerenter();
    assert.ok(stage.classList.contains('is-pannable'));
    stage.fire('pointerdown', { clientY: 250 });
    stage.fire('pointermove', { clientY: 50 });
    assert.equal(dialogBody.scrollTop, 200, 'the dialog body scrolls');
    assert.equal(dialogBody.scrollLeft, 0);
    stage.fire('pointerup');
    pan.dispose();
}

// A page that fits needs no pan: no grab cursor and a press does nothing.
{
    const host = box({ overflow: 'auto', scrollWidth: 400, scrollHeight: 300, parentElement: body });
    const stage = makeStage(host);
    const pan = context.bind(stage);
    pan.update();
    assert.ok(!stage.classList.contains('is-pannable'));
    stage.fire('pointerdown');
    assert.ok(!stage.classList.contains('is-panning'));
    assert.equal(stage.captured.size, 0);
    pan.dispose();
}

console.log('PDF drag-to-pan checks passed');
