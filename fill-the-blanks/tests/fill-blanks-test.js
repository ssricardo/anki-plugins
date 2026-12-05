// Automated assertions for fill-blanks.js (issues #167, #173, #177, #169-parity).
// Zero dependencies: `node fill-the-blanks/tests/fill-blanks-test.js`
// Loads the REAL src/fill-blanks.js with mocked browser globals and checks behaviour.
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = path.join(__dirname, '..', 'src', 'fill-blanks.js');

// ---------------------------------------------------------------- mocks

function makeMeasurerStub() {
    // offsetWidth ~= 8px per char (same assumption as handler.py width classes)
    return {
        style: {},
        _text: '',
        set textContent(v) { this._text = v || ''; },
        get textContent() { return this._text; },
        get offsetWidth() { return this._text.length * 8; },
    };
}

class FakeInput {
    constructor(id, width = 120) {
        this.id = id;
        this.value = '';
        this.placeholder = '';
        this.dataset = {};
        this.style = {};
        this.offsetWidth = width;
        this._classes = new Set();
        this._data = {};
        this._listeners = {};
    }
    addEventListener(type, fn) {
        (this._listeners[type] = this._listeners[type] || []).push(fn);
    }
}

class FakeJQuery {
    constructor(el) {
        this[0] = el;
        this.length = 1;
        this._el = el;
    }
    val(v) {
        if (v === undefined) return this._el.value;
        this._el.value = v;
        return this;
    }
    data(k, v) {
        if (v === undefined) return this._el._data[k];
        this._el._data[k] = v;
        return this;
    }
    addClass(c) { this._el._classes.add(c); return this; }
    removeClass(c) { this._el._classes.delete(c); return this; }
    hasClass(c) { return this._el._classes.has(c); }
}

function createSandbox({ platform = 'MacIntel', bodyAvailableAtLoad = false } = {}) {
    const elements = {};
    const measurer = makeMeasurerStub();

    const bodyStub = {
        children: [],
        appendChild(el) { this.children.push(el); return el; },
    };

    const documentStub = {
        // Simulate <head>-load crash scenario: body may not exist yet.
        body: bodyAvailableAtLoad ? bodyStub : null,
        createElement(tag) {
            if (tag === 'span') return measurer;
            return { style: {} };
        },
        getElementById(id) { return elements[id] || null; },
    };

    const windowStub = {
        event: { keyCode: 0 },
        getComputedStyle() { return { font: '16px Arial' }; },
    };

    const navigatorStub = { platform };

    function $(selector) {
        const id = String(selector).replace(/^#/, '');
        if (!elements[id]) elements[id] = new FakeInput(id);
        return new FakeJQuery(elements[id]);
    }

    const sandbox = {
        console,
        document: documentStub,
        window: windowStub,
        navigator: navigatorStub,
        pycmd: () => {},
        $,
        __elements: elements,
        __measurer: measurer,
        __bodyStub: bodyStub,
    };
    sandbox.globalThis = sandbox;
    return sandbox;
}

function loadSource(sandbox) {
    const code = fs.readFileSync(SRC, 'utf8');
    const exportLine = `;globalThis.__FTB__ = {
        checkFieldValue, applyInstantFeedback, cleanUpView, suggestNextCharacter,
        isMacOS, cleanUpTypedWords, prepareTypedWords, updateTypedValue,
        autoGrow, setUpFillBlankListener,
        get typedWords() { return typedWords; },
        setFlag(k, v) {
            if (k === 'ifEnabled') ifEnabled = v;
            if (k === 'shouldIgnoreCase') shouldIgnoreCase = v;
            if (k === 'shouldIgnoreAccents') shouldIgnoreAccents = v;
            if (k === 'asianCharsEnabled') asianCharsEnabled = v;
        },
        getFlag(k) {
            if (k === 'ifEnabled') return ifEnabled;
            if (k === 'shouldIgnoreCase') return shouldIgnoreCase;
            if (k === 'shouldIgnoreAccents') return shouldIgnoreAccents;
            if (k === 'asianCharsEnabled') return asianCharsEnabled;
            return undefined;
        }
    };`;
    const ctx = vm.createContext(sandbox);
    vm.runInContext(code + exportLine, ctx, { filename: 'fill-blanks.js' });
    return ctx.__FTB__;
}

function freshField(FTB, sandbox, id, width = 120) {
    const el = new FakeInput(id, width);
    sandbox.__elements[id] = el;
    const $field = sandbox.$(`#${id}`);
    return { el, $field };
}

// ---------------------------------------------------------------- runner

let passed = 0;
let failed = 0;
const failures = [];

function assert(cond, name, extra = '') {
    if (cond) {
        passed++;
        console.log(`  ok - ${name}`);
    } else {
        failed++;
        failures.push(name);
        console.log(`  NOT OK - ${name}${extra ? ' :: ' + extra : ''}`);
    }
}

function freshFTB(opts) {
    const sandbox = createSandbox(opts);
    const FTB = loadSource(sandbox);
    return { FTB, sandbox };
}

// ---------------------------------------------------------------- suites

function testInstantFeedback() {
    console.log('# instant feedback (incl. #169 parity: case/accent order)');
    const { FTB, sandbox } = freshFTB();

    let { $field } = freshField(FTB, sandbox, 'typeans0');
    FTB.applyInstantFeedback($field, 'brazil', 'brazil');
    assert($field.hasClass('st-ok'), 'exact match -> st-ok');

    ({ $field } = freshField(FTB, sandbox, 'typeans1'));
    FTB.applyInstantFeedback($field, 'bra', 'brazil');
    assert($field.hasClass('st-incomplete'), 'prefix -> st-incomplete');

    ({ $field } = freshField(FTB, sandbox, 'typeans2'));
    FTB.applyInstantFeedback($field, 'xyz', 'brazil');
    assert($field.hasClass('st-error'), 'wrong -> st-error');

    ({ $field } = freshField(FTB, sandbox, 'typeans3'));
    $field.addClass('st-error');
    FTB.applyInstantFeedback($field, '', 'brazil');
    assert(!$field.hasClass('st-error') && !$field.hasClass('st-ok') && $field.data('lastValue') === '',
        'clearing removes classes and records empty');

    // ignore-case off by default
    ({ $field } = freshField(FTB, sandbox, 'typeans4'));
    FTB.applyInstantFeedback($field, 'milano', 'Milano');
    assert($field.hasClass('st-error'), 'case differs -> st-error by default');
    FTB.setFlag('shouldIgnoreCase', true);
    ({ $field } = freshField(FTB, sandbox, 'typeans5'));
    FTB.applyInstantFeedback($field, 'milano', 'Milano');
    assert($field.hasClass('st-ok'), 'ignore-case -> st-ok');
    FTB.setFlag('shouldIgnoreCase', false);

    // ignore-accents
    ({ $field } = freshField(FTB, sandbox, 'typeans6'));
    FTB.applyInstantFeedback($field, 'Milano', 'Milàno');
    assert($field.hasClass('st-error'), 'accent differs -> st-error by default');
    FTB.setFlag('shouldIgnoreAccents', true);
    ({ $field } = freshField(FTB, sandbox, 'typeans7'));
    FTB.applyInstantFeedback($field, 'Milano', 'Milàno');
    assert($field.hasClass('st-ok'), 'ignore-accents -> st-ok');
    FTB.setFlag('shouldIgnoreAccents', false);

    // combined, same order as Python side (case first, then accents)
    FTB.setFlag('shouldIgnoreCase', true);
    FTB.setFlag('shouldIgnoreAccents', true);
    ({ $field } = freshField(FTB, sandbox, 'typeans8'));
    FTB.applyInstantFeedback($field, 'MILANO', 'milàno');
    assert($field.hasClass('st-ok'), 'ignore-case+accents -> st-ok');
    FTB.setFlag('shouldIgnoreCase', false);
    FTB.setFlag('shouldIgnoreAccents', false);
}

function testHintShortcut() {
    console.log('# hint shortcut (issue #167)');
    const { FTB, sandbox } = freshFTB({ platform: 'MacIntel' });

    let { $field } = freshField(FTB, sandbox, 'typeans0');
    $field.val('br');
    const macHint = FTB.suggestNextCharacter($field, 'br', 'brazil',
        { key: 'h', metaKey: true, shiftKey: true });
    assert(macHint === true && $field.val() === 'bra', 'Cmd+Shift+H fills next char');

    ({ $field } = freshField(FTB, sandbox, 'typeans1'));
    $field.val('br');
    const macHintUpper = FTB.suggestNextCharacter($field, 'br', 'brazil',
        { key: 'H', metaKey: true, shiftKey: true });
    assert(macHintUpper === true && $field.val() === 'bra', 'Cmd+Shift+H (upper H) also works');

    ({ $field } = freshField(FTB, sandbox, 'typeans2'));
    $field.val('br');
    const oldMac = FTB.suggestNextCharacter($field, 'br', 'brazil',
        { key: '/', metaKey: true, shiftKey: true });
    assert(oldMac === false && $field.val() === 'br', 'old Cmd+Shift+/ no longer triggers');

    ({ $field } = freshField(FTB, sandbox, 'typeans3'));
    $field.val('br');
    const ctrlHint = FTB.suggestNextCharacter($field, 'br', 'brazil',
        { key: '?', ctrlKey: true });
    assert(ctrlHint === true && $field.val() === 'bra', 'Ctrl+? still works cross-platform');

    // guards: already ok / error / complete
    ({ $field } = freshField(FTB, sandbox, 'typeans4'));
    $field.val('brazil');
    $field.addClass('st-ok');
    assert(FTB.suggestNextCharacter($field, 'brazil', 'brazil',
        { key: '?', ctrlKey: true }) === false, 'no hint when already st-ok');

    ({ $field } = freshField(FTB, sandbox, 'typeans5'));
    $field.val('x');
    $field.addClass('st-error');
    assert(FTB.suggestNextCharacter($field, 'x', 'brazil',
        { key: '?', ctrlKey: true }) === false, 'no hint when st-error');

    ({ $field } = freshField(FTB, sandbox, 'typeans6'));
    $field.val('brazil');
    assert(FTB.suggestNextCharacter($field, 'brazil', 'brazil',
        { key: '?', ctrlKey: true }) === false, 'no hint when field complete');

    // non-Mac: Cmd+Shift+H must not fire
    const win = freshFTB({ platform: 'Win32' });
    const wf = freshField(win.FTB, win.sandbox, 'typeans0');
    wf.$field.val('br');
    assert(win.FTB.suggestNextCharacter(wf.$field, 'br', 'brazil',
        { key: 'h', metaKey: true, shiftKey: true }) === false,
        'Cmd+Shift+H only on macOS');
}

function testHintRecordsAnswer() {
    console.log('# hint records typed answer + feedback + resize (issue #167 follow-up)');
    const { FTB, sandbox } = freshFTB({ platform: 'MacIntel' });

    const { el } = freshField(FTB, sandbox, 'typeans10', 120);
    el.value = 'br';
    FTB.prepareTypedWords(11);

    let resized = null;
    const origResize = FTB.autoGrow.resize;
    FTB.autoGrow.resize = (input) => { resized = input; };

    sandbox.window.event = { keyCode: 0 }; // not Enter
    FTB.checkFieldValue('brazil', 10, { key: 'h', metaKey: true, shiftKey: true });

    assert(el.value === 'bra', 'hint char appended to field value');
    assert(FTB.typedWords[10] === 'bra', 'typedWords records hinted value');
    const $f = sandbox.$('#typeans10');
    assert($f.hasClass('st-incomplete'), 'instant feedback refreshed after hint');
    assert(resized === el, 'input box resized after hint');

    FTB.autoGrow.resize = origResize;

    // clearing records empty (not stale previous value)
    el.value = '';
    FTB.checkFieldValue('brazil', 10, { key: 'Backspace' });
    assert(FTB.typedWords[10] === '', 'clearing records empty answer');
}

function testAutoGrow() {
    console.log('# autoGrow (issues #173, #177)');
    // 1. script must load even when document.body is missing (head-load crash)
    let loaded = false;
    try {
        freshFTB({ bodyAvailableAtLoad: false });
        loaded = true;
    } catch (e) {
        loaded = false;
    }
    assert(loaded, 'loads with document.body == null (lazy measurer)');

    const { FTB, sandbox } = freshFTB({ bodyAvailableAtLoad: false });
    // body becomes available later (as the browser parses on)
    sandbox.document.body = sandbox.__bodyStub;

    // 2. pre-grow to fit long hint/placeholder (#177)
    const { el } = freshField(FTB, sandbox, 'typeans20', 150);
    el.placeholder = '__ shoes and __ coat';
    el.value = '';
    FTB.autoGrow.attach(el);
    const grownWidth = parseInt(el.style.width, 10);
    assert(grownWidth > 150,
        'pre-grows to fit long placeholder', `width=${el.style.width}`);
    assert(typeof FTB.autoGrow.resize === 'function', 'autoGrow exposes resize()');

    // 3. grows while typing, shrinks back (#173)
    const t2 = freshField(FTB, sandbox, 'typeans21', 100);
    t2.el.value = 'a'.repeat(40); // 40 chars * 8px = 320px content
    FTB.autoGrow.resize(t2.el);
    assert(parseInt(t2.el.style.width, 10) >= 300,
        'grows when typed text exceeds base width', `width=${t2.el.style.width}`);
    t2.el.value = 'ab';
    FTB.autoGrow.resize(t2.el);
    assert(parseInt(t2.el.style.width, 10) === 100,
        'shrinks back to base width when text is short');

    // 4. empty value falls back to placeholder measurement
    const t3 = freshField(FTB, sandbox, 'typeans22', 200);
    t3.el.placeholder = 'short';
    t3.el.value = '';
    FTB.autoGrow.resize(t3.el);
    assert(parseInt(t3.el.style.width, 10) === 200,
        'short placeholder keeps base width');
}

function testListenerWiring() {
    console.log('# setUpFillBlankListener wiring');
    const { FTB, sandbox } = freshFTB();
    sandbox.document.body = sandbox.__bodyStub;
    const { el } = freshField(FTB, sandbox, 'typeans30', 120);
    el.placeholder = '';
    FTB.setUpFillBlankListener('brazil', 30);
    const types = Object.keys(el._listeners);
    assert(types.includes('keyup') || types.includes('input'),
        'listener attached for typing', `got [${types}]`);
    assert(el.dataset.baseWidth !== undefined, 'baseWidth stored on attach');
}

// ---------------------------------------------------------------- main

testInstantFeedback();
testHintShortcut();
testHintRecordsAnswer();
testAutoGrow();
testListenerWiring();

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
    console.log('Failing: ' + failures.join('; '));
    process.exit(1);
}
