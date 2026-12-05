// Smoke test for the feedback logic in src/resources/atokenizer.js
// It stubs the minimal DOM used by getResult()/setFeedback().
//
// Run with: node tests/js_feedback_test.js
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const code = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'resources', 'atokenizer.js'), 'utf8');

// ------------------------------ DOM stubs ---------------------------------

function makeLi(txt) {
    return {innerText: txt};
}

function makeContainer(id, words) {
    return {id: id, querySelectorAll: (sel) => sel === 'li' ? words.map(makeLi) : []};
}

function textNode(txt) {
    return {nodeType: 3, textContent: txt};
}

function elNode(tag, innerText, display) {
    return {nodeType: 1, tagName: tag, innerText: innerText || '', _display: display};
}

function makeFeedbackElem(attrs) {
    const elem = {innerHTML: '', classes: []};
    const classes = elem.classes;
    elem.classList = {
        add: (c) => { if (classes.indexOf(c) < 0) classes.push(c); },
        remove: (c) => {
            const i = classes.indexOf(c);
            if (i >= 0) classes.splice(i, 1);
        },
        toggle: (c, force) => {
            const has = classes.indexOf(c) >= 0;
            const want = force === undefined ? !has : !!force;
            if (want && !has) classes.push(c);
            if (!want && has) classes.splice(classes.indexOf(c), 1);
        }
    };
    // like the real DOM: innerHTML assignment replaces the content,
    // insertAdjacentHTML appends to it
    elem.insertAdjacentHTML = (pos, html) => { elem.innerHTML += html; };
    elem.getAttribute = (name) =>
        (attrs && name === 'data-ws') ? attrs['data-ws'] : null;
    return elem;
}

/** puts the feedback span into a parent, optionally with nodes after it */
function attachParent(elem, after) {
    const siblings = [elem].concat(after || []);
    for (let i = 0; i < siblings.length - 1; i++) {
        siblings[i].nextSibling = siblings[i + 1];
    }
    elem.parentElement = {children: siblings};
    return elem;
}

/** one shuffled area: container stub + original sentence */
function area(id, words, original) {
    return {node: makeContainer('tkContainer-' + id, words), original: original};
}

/**
 * Loads atokenizer.js over a stub DOM and runs getResult() + setFeedback().
 * areas: question side; specs: answer side (in template order), each
 * {ws: 'original sentence', after: [stub nodes]} (ws null = legacy markup,
 * no data-ws attribute). globals: optional extra sandbox globals, e.g.
 * {WS_FEEDBACK_BREAK: 'break'}.
 */
function runSandbox(areas, specs, globals) {
    const feedbacks = specs.map(spec =>
        attachParent(makeFeedbackElem(spec.ws == null ? null : {'data-ws': spec.ws}),
            spec.after));
    const byId = {};
    areas.forEach(a => {
        byId['originalVal-' + a.node.id.replace('tkContainer-', '')] = a.original;
    });
    const sandbox = Object.assign({
        document: {
            querySelectorAll: (sel) => {
                if (sel === '.tk-container') return areas.map(a => a.node);
                if (sel === '.tk-feedback') return feedbacks;
                return [];
            },
            getElementById: (id) =>
                Object.prototype.hasOwnProperty.call(byId, id)
                    ? {id: id, value: byId[id]} : null
        }
    }, globals || {});
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox);
    sandbox.setFeedback(sandbox.getResult());
    return {sandbox: sandbox, feedbacks: feedbacks};
}

let failures = 0;
function expect(name, condition, msg) {
    if (condition) {
        console.log('PASS  ' + name + (msg ? ' :: ' + msg : ''));
    } else {
        failures++;
        console.log('FAIL  ' + name + (msg ? ' :: ' + msg : ''));
    }
}

function hasBreak(fb) {
    return fb.classes.indexOf('tk-break') >= 0;
}

// --- all words in the correct order: green + check icon -------------------
let out = runSandbox(
    [area('f1', ['Ich', 'gehe', 'ins', 'Kino'], 'Ich gehe ins Kino')],
    [{ws: 'Ich gehe ins Kino'}]);
let fb = out.feedbacks[0];
expect('all-correct marked', fb.classes.indexOf('tk-correct') >= 0, JSON.stringify(fb.classes));
expect('all-correct renders check', fb.innerHTML.indexOf('tk-check') >= 0, fb.innerHTML);
expect('all-correct no wrong marks', fb.innerHTML.indexOf('tk-wrong') < 0, fb.innerHTML);
expect('all-correct keeps words', fb.innerHTML.indexOf('Ich gehe ins Kino') >= 0, fb.innerHTML);

// --- some words misplaced: orange general, bold red on wrong ones ---------
out = runSandbox(
    [area('f1', ['ins', 'gehe', 'Kino', 'Ich'], 'Ich gehe ins Kino')],
    [{ws: 'Ich gehe ins Kino'}]);
fb = out.feedbacks[0];
expect('with-errors not marked correct', fb.classes.indexOf('tk-correct') < 0, JSON.stringify(fb.classes));
expect('with-errors no check', fb.innerHTML.indexOf('tk-check') < 0, fb.innerHTML);
// 'gehe' (index 1) is the only word in the right position
expect('with-errors 3 red words', fb.innerHTML.split('tk-wrong').length - 1 === 3, fb.innerHTML);
expect('with-errors red word', fb.innerHTML.indexOf('<span class="tk-wrong">ins</span>') >= 0, fb.innerHTML);
expect('with-errors keeps right word plain', fb.innerHTML.indexOf('>gehe<') < 0, fb.innerHTML);

// --- duplicated words: position-wise comparison ----------------------------
out = runSandbox(
    [area('f1', ['the', 'cat', 'and', 'the', 'dog'], 'the cat and the dog')],
    [{ws: 'the cat and the dog'}]);
expect('duplicates all correct', out.feedbacks[0].classes.indexOf('tk-correct') >= 0,
    out.feedbacks[0].innerHTML);

out = runSandbox(
    [area('f1', ['the', 'cat', 'and', 'dog', 'the'], 'the cat and the dog')],
    [{ws: 'the cat and the dog'}]);
fb = out.feedbacks[0];
expect('duplicates swapped not correct', fb.classes.indexOf('tk-correct') < 0, fb.innerHTML);
expect('duplicates swapped 2 red', fb.innerHTML.split('tk-wrong').length - 1 === 2, fb.innerHTML);

// --- answer template shows areas in another order than the question -------
// (question: Alpha then Beta; answer: Beta rendered before Alpha)
out = runSandbox(
    [
        area('f1', ['Alpha', 'sentence', 'one'], 'Alpha sentence one'),
        area('f2', ['Beta', 'two', 'sentence'], 'Beta sentence two')
    ],
    [{ws: 'Beta sentence two'}, {ws: 'Alpha sentence one'}]);
let betaFb = out.feedbacks[0];
let alphaFb = out.feedbacks[1];
expect('reordered Beta keeps own errors', betaFb.innerHTML.split('tk-wrong').length - 1 === 2,
    betaFb.innerHTML);
expect('reordered Beta not correct', betaFb.classes.indexOf('tk-correct') < 0, betaFb.innerHTML);
expect('reordered Alpha stays correct', alphaFb.classes.indexOf('tk-correct') >= 0, alphaFb.innerHTML);
expect('reordered Alpha check icon', alphaFb.innerHTML.indexOf('tk-check') >= 0, alphaFb.innerHTML);

// --- an answer-only area must not steal the result of another area --------
out = runSandbox(
    [area('f1', ['Alpha', 'sentence', 'one'], 'Alpha sentence one')],
    [{ws: 'Only shown on the answer side'}, {ws: 'Alpha sentence one'}]);
expect('answer-only left empty', out.feedbacks[0].innerHTML === '' && out.feedbacks[0].classes.length === 0,
    JSON.stringify({html: out.feedbacks[0].innerHTML, classes: out.feedbacks[0].classes}));
expect('answer-only no steal', out.feedbacks[1].classes.indexOf('tk-correct') >= 0,
    out.feedbacks[1].innerHTML);

// --- legacy markup without data-ws: keeps order-based matching ------------
out = runSandbox(
    [
        area('f1', ['Alpha', 'sentence', 'one'], 'Alpha sentence one'),
        area('f2', ['Beta', 'two', 'sentence'], 'Beta sentence two')
    ],
    [{ws: null}, {ws: null}]);
expect('legacy order first', out.feedbacks[0].innerHTML.indexOf('Alpha sentence one') >= 0
    && out.feedbacks[0].classes.indexOf('tk-correct') >= 0, out.feedbacks[0].innerHTML);
expect('legacy order second', out.feedbacks[1].innerHTML.split('tk-wrong').length - 1 === 2,
    out.feedbacks[1].innerHTML);

// --- line break, auto (default): depends on what follows the sentence ----
out = runSandbox(
    [area('f1', ['Alpha', 'sentence', 'one'], 'Alpha sentence one')],
    [{ws: 'Alpha sentence one'}]);                       // nothing after
expect('auto end-of-text breaks', hasBreak(out.feedbacks[0]), JSON.stringify(out.feedbacks[0].classes));

out = runSandbox(
    [area('f1', ['Alpha', 'sentence', 'one'], 'Alpha sentence one')],
    [{ws: 'Alpha sentence one', after: [textNode(' more words follow')]}]);
expect('auto mid-text stays inline', !hasBreak(out.feedbacks[0]), JSON.stringify(out.feedbacks[0].classes));

out = runSandbox(
    [area('f1', ['Alpha', 'sentence', 'one'], 'Alpha sentence one')],
    [{ws: 'Alpha sentence one', after: [elNode('BR'), textNode('next field')]}]);
expect('auto after <br> breaks', hasBreak(out.feedbacks[0]), JSON.stringify(out.feedbacks[0].classes));

out = runSandbox(
    [area('f1', ['Alpha', 'sentence', 'one'], 'Alpha sentence one')],
    [{ws: 'Alpha sentence one', after: [elNode('DIV', 'next section')]}]);
expect('auto after block breaks', hasBreak(out.feedbacks[0]), JSON.stringify(out.feedbacks[0].classes));

out = runSandbox(
    [area('f1', ['Alpha', 'sentence', 'one'], 'Alpha sentence one')],
    [{ws: 'Alpha sentence one', after: [elNode('B', 'bold words')]}]);
expect('auto inline element stays inline', !hasBreak(out.feedbacks[0]), JSON.stringify(out.feedbacks[0].classes));

out = runSandbox(
    [area('f1', ['Alpha', 'sentence', 'one'], 'Alpha sentence one')],
    [{ws: 'Alpha sentence one', after: [textNode('   ')]}]);
expect('auto whitespace-only breaks', hasBreak(out.feedbacks[0]), JSON.stringify(out.feedbacks[0].classes));

// same rules through the real getComputedStyle path
out = runSandbox(
    [area('f1', ['Alpha', 'sentence', 'one'], 'Alpha sentence one')],
    [{ws: 'Alpha sentence one', after: [elNode('SPAN', 'inline-block words', 'inline-block')]}],
    {getComputedStyle: (el) => ({display: el._display})});
expect('computed inline-block stays inline', !hasBreak(out.feedbacks[0]), JSON.stringify(out.feedbacks[0].classes));

out = runSandbox(
    [area('f1', ['Alpha', 'sentence', 'one'], 'Alpha sentence one')],
    [{ws: 'Alpha sentence one', after: [elNode('SPAN', 'block words', 'block')]}],
    {getComputedStyle: (el) => ({display: el._display})});
expect('computed block breaks', hasBreak(out.feedbacks[0]), JSON.stringify(out.feedbacks[0].classes));

// --- line break, forced modes ----------------------------------------------
out = runSandbox(
    [area('f1', ['Alpha', 'sentence', 'one'], 'Alpha sentence one')],
    [{ws: 'Alpha sentence one', after: [textNode(' text follows')]}],
    {WS_FEEDBACK_BREAK: 'break'});
expect('mode break always', hasBreak(out.feedbacks[0]), JSON.stringify(out.feedbacks[0].classes));

out = runSandbox(
    [area('f1', ['Alpha', 'sentence', 'one'], 'Alpha sentence one')],
    [{ws: 'Alpha sentence one'}],
    {WS_FEEDBACK_BREAK: 'space'});
expect('mode space always', !hasBreak(out.feedbacks[0]), JSON.stringify(out.feedbacks[0].classes));

// --- re-render on the same element: no stale state -------------------------
const reWords = ['Ich', 'gehe', 'ins', 'Kino'];      // starts in the correct order
out = runSandbox(
    [area('f1', reWords, 'Ich gehe ins Kino')],
    [{ws: 'Ich gehe ins Kino'}]);
fb = out.feedbacks[0];
expect('re-render first correct', fb.classes.indexOf('tk-correct') >= 0, fb.innerHTML);

reWords[0] = 'Kino'; reWords[3] = 'Ich';             // same element, now with errors
out.sandbox.setFeedback(out.sandbox.getResult());
expect('re-render stale class removed', fb.classes.indexOf('tk-correct') < 0, JSON.stringify(fb.classes));
expect('re-render no stale check', fb.innerHTML.indexOf('tk-check') < 0, fb.innerHTML);
expect('re-render break kept', hasBreak(fb), JSON.stringify(fb.classes));
expect('re-render replaced content',
    fb.innerHTML === '(<span class="tk-wrong">Kino</span> gehe ins <span class="tk-wrong">Ich</span>)',
    fb.innerHTML);

// --- html-ish content is escaped when rendered -----------------------------
out = runSandbox(
    [area('f1', ['a', '<', 'b'], 'a < b')],
    [{ws: 'a < b'}]);
fb = out.feedbacks[0];
expect('escapes markup', fb.innerHTML.indexOf('&lt;') >= 0, fb.innerHTML);
expect('escaped still correct', fb.classes.indexOf('tk-correct') >= 0, fb.innerHTML);

// --- no containers: nothing rendered, no crash ------------------------------
out = runSandbox([], [{ws: 'whatever'}]);
expect('no containers empty result', out.sandbox.getResult().length === 0, '[]');
expect('no containers feedback untouched',
    out.feedbacks[0].innerHTML === '' && out.feedbacks[0].classes.length === 0,
    JSON.stringify({html: out.feedbacks[0].innerHTML, classes: out.feedbacks[0].classes}));

console.log('\n' + failures + ' failure(s)');
process.exit(failures ? 1 : 0);
