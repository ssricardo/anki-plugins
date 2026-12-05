var nextPositionMap = new Map();

function initTokenizer() {
    let items = [... document.querySelectorAll('.tk-container')];
    dragula(items, {
        direction: 'horizontal',
        revertOnSpill: true,
        ignoreInputTextSelection: false
    }).on('drop', function (el) {
        resetMarkerCurrent(el.parentElement);
    });

    items.forEach(container => {
        nextPositionMap.set(container.id, 0);
        container.querySelectorAll('li').forEach(e => {
            e.addEventListener("click", e => setNextItem(e, container));
        });
        resetMarkerCurrent(container);
    });
}

function setNextItem(elem, parent) {
    let nextPosition = nextPositionMap.get(parent.id);
    let curIndex = Array.from(parent.children).indexOf(elem.target);

    if (nextPosition < curIndex) {
        parent.children[nextPosition].before(elem.target);
    } else {
        parent.children[nextPosition].after(elem.target);
    }

    if (nextPosition < parent.childElementCount - 1) {
        nextPosition++;
        nextPositionMap.set(parent.id, nextPosition)
    }
    resetMarkerCurrent(parent);
}

function resetMarkerCurrent(parent) {
    let nextPosition = nextPositionMap.get(parent.id);
    $(parent.children).removeClass('current-pos');
    $(parent.children[nextPosition]).addClass('current-pos');
}

// ----------------------- Handling result ---------------------

/**
 * Produces, for each shuffled area, a JSON payload describing the user's
 * arrangement and whether each word is in the correct position:
 * { ref: 'f1', original: '...', words: [...], correct: [true|false, ...], allCorrect: true|false }
 */
function getResult() {
    let containers = [... document.querySelectorAll('.tk-container')];
    return containers.map(cn => _containerResult(cn));
}

function _containerResult(cn) {
    let ref = cn.id.replace('tkContainer-', '');
    let originalInput = document.getElementById('originalVal-' + ref);
    let originalTxt = (originalInput && originalInput.value) || '';
    let original = originalTxt.split(' ');
    let words = [... cn.querySelectorAll('li')].map(e => (e.innerText || '').trim());
    let correct = words.map((w, i) => i < original.length && w === original[i]);
    return JSON.stringify({
        ref: ref,
        original: originalTxt,
        words: words,
        correct: correct,
        allCorrect: words.length > 0 && correct.every(ok => ok)
    });
}

/**
 * Renders the feedback on Show Answer.
 * Whole sentence right: green with a check icon in the end;
 * otherwise: general orange, with misplaced words in bold red.
 *
 * Each payload is matched to its own area by the original sentence
 * (data-ws), so results are not shifted when the answer template shows
 * fields in a different order - or has extra areas absent from the
 * question side (those simply stay empty).
 */
function setFeedback(results) {
    let pending = (results || []).map(_parseResult).filter(d => d !== null);
    document.querySelectorAll(".tk-feedback").forEach(elem => {
        let data = _matchResult(elem, pending);
        if (data) {
            _renderFeedback(elem, data);
        }
    });
}

function _parseResult(raw) {
    try {
        return JSON.parse(raw);
    } catch (e) {
        return null;
    }
}

function _matchResult(elem, pending) {
    let key = elem.getAttribute('data-ws');
    if (key) {
        for (let i = 0; i < pending.length; i++) {
            if (pending[i].original === key) {
                return pending.splice(i, 1)[0];
            }
        }
        return null;    // no arrangement captured for this area
    }
    // markup without a data-ws key: legacy order-based matching
    return pending.length > 0 ? pending.shift() : null;
}

function _renderFeedback(elem, data) {
    let words = data.words || [];
    let parts = words.map((w, i) => data.correct[i]
        ? _escapeHtml(w)
        : '<span class="tk-wrong">' + _escapeHtml(w) + '</span>');
    elem.innerHTML = '(' + parts.join(' ') + ')';
    // toggle, not add: the same element may be re-rendered (e.g. flip back and
    // forth without a full reload) and a previous correct answer must not
    // leave a stale green class over an arrangement with errors
    elem.classList.toggle('tk-correct', !!data.allCorrect);
    if (data.allCorrect) {
        elem.insertAdjacentHTML('beforeend', ' <span class="tk-check">\u2713</span>');
    }
    // line break between the sentence and its correction (see config.md)
    elem.classList.toggle('tk-break', _wantLineBreak(elem));
}

/**
 * Placement of the correction relative to its sentence.
 * Global WS_FEEDBACK_BREAK is injected by the addon:
 * 'break' - always on a new line below the sentence;
 * 'space' - always on the same line;
 * 'auto' (default) - new line only when nothing (or only a block/line
 * separator) follows the sentence; mid-text it stays inline.
 */
function _wantLineBreak(elem) {
    let mode = (typeof WS_FEEDBACK_BREAK !== 'undefined')
        ? WS_FEEDBACK_BREAK : 'auto';
    if (mode === 'break') {
        return true;
    }
    if (mode === 'space') {
        return false;
    }
    return _needsLineBreak(elem);   // auto
}

function _needsLineBreak(elem) {
    let parent = elem.parentElement;
    if (!parent) {
        return true;    // not in the flow: treat as end of text
    }
    for (let node = elem.nextSibling; node; node = node.nextSibling) {
        if (node.nodeType === 3) {                      // text node
            if (node.textContent.trim() !== '') {
                return false;                           // content follows: same line
            }
        } else if (node.nodeType === 1) {               // element
            if (_isLineSeparator(node)) {
                return true;                            // line/section ended
            }
            if ((node.innerText || '').trim() !== '') {
                return false;                           // inline content follows
            }
        }
    }
    return true;    // nothing meaningful after the sentence
}

function _isLineSeparator(el) {
    if (el.tagName === 'BR' || el.tagName === 'HR') {
        return true;
    }
    if (typeof getComputedStyle === 'function') {
        let d = getComputedStyle(el).display;
        return d === 'block' || d === 'table' || d === 'list-item'
            || d === 'flex' || d === 'grid';
    }
    // fallback (e.g. minimal test DOM): common block-level tags
    return ['DIV', 'P', 'UL', 'OL', 'TABLE', 'BLOCKQUOTE', 'SECTION',
        'ARTICLE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6'].indexOf(el.tagName) >= 0;
}

function _escapeHtml(txt) {
    return String(txt)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

// Used only on test
function restoreOriginal() {
    document.querySelectorAll('.tkOriginalVal').forEach(element => {
        let ref = element.id.replace('originalVal-', '');
        let ulContainer = document.getElementById('tkContainer-' + ref);
        if (ulContainer != undefined) {
            ulContainer.style.display = 'none';
        }
        let textnode = document.createTextNode(element.value);
        element.parentElement.appendChild(textnode);
    })
    
}
