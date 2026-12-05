let ifEnabled = true;
let shouldIgnoreCase = false;
let shouldIgnoreAccents = false;
let shouldIgnoreWhitespace = false;
let asianCharsEnabled = false;
var typedWords = [];

function checkFieldValue(reference, fieldIndex, event) {
    if (window.event.keyCode === 13) {
        pycmd("ans");
        return;
    }
    let field = $('#typeans' + fieldIndex);

    if (! ifEnabled) {
        updateTypedValue(fieldIndex);
        return;
    }

    let current = field.val();
    // console.log('Cur: ' + current + '; starts? ' + reference.startsWith(current));
    let previous = field.data('lastValue');

    if (suggestNextCharacter(field, current, reference, event)) {
        // The value was changed programmatically (hint): record it, refresh
        // the feedback and resize the box, as no 'input' event was fired
        current = field.val().trim();
        applyInstantFeedback(field, current, reference);
        updateTypedValue(fieldIndex);
        autoGrow.resize(field[0]);
        return;
    }

    current = current.trim();
    if (current == previous) {
        return;
    }

    applyInstantFeedback(field, current, reference);
    updateTypedValue(fieldIndex);
}

function applyInstantFeedback(field, current, reference) {
    cleanUpView(field);

    if (current == '' ) {
        field.data('lastValue', '');
        return;
    }

    if (shouldIgnoreCase) {
        current = current.toLowerCase();
        reference = reference.toLowerCase();
    }

    if (shouldIgnoreAccents) {
        current = current.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        reference = reference.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    }

    if (shouldIgnoreWhitespace) {
        // Same rule as the Python side (_format_field_result): collapse
        // consecutive spaces/tabs into one space before comparing (issue #142)
        current = current.replace(/[ \t]+/g, " ");
        reference = reference.replace(/[ \t]+/g, " ");
    }

    if (current == reference) {
        field.addClass('st-ok');
    } else {
        if (reference.startsWith(current)) {            
            field.addClass('st-incomplete');
        } else {
            field.addClass('st-error');
        }
    }
    field.data('lastValue', current);
}

function cleanUpView(field) {
    field.removeClass('st-ok');
    field.removeClass('st-incomplete');
    field.removeClass('st-error');
}

function suggestNextCharacter(field, current, reference, event) {
    if (field.hasClass('st-ok') || field.hasClass('st-error') || current.length >= reference.length) {
        return false;
    }

    // On macOS the hint is Command+Shift+H: macOS owns Command+Shift+/
    // (Command+Shift+?) for opening the Help menu, which swallowed the
    // first press of the old shortcut (issue #167)
    const hintRequested = (event.key === "?" && event.ctrlKey) ||
        (isMacOS() && event.metaKey && event.shiftKey && (event.key === 'h' || event.key === 'H'));

    if (!hintRequested) {
        return false;
    }

    let nextChar = reference.charAt(current.length);
    field.val(current + nextChar);
    return true;
}

function isMacOS() {
  return navigator.platform.toUpperCase().indexOf('MAC') >= 0;
}

// ------------- Verification ---------------
function cleanUpTypedWords() {
    typedWords = [];
}

function prepareTypedWords(numFields) {
    for (let i = 0; i < numFields; i++) {
        typedWords.push("");
    }
}

function updateTypedValue(position) {
    let content = $("#typeans" + position).val().trim();
    typedWords[position] = content;
}

// --------------- Options ------------------

function disableInstantFb() {
    ifEnabled = false;
}

function ignoreCaseOnFeedback() {
    shouldIgnoreCase = true;
}

function ignoreAccentsOnFeedback() {
    shouldIgnoreAccents = true;
}

function ignoreExtraWhitespaceOnFeedback() {
    shouldIgnoreWhitespace = true;
}

function enableAsianChars() {
    asianCharsEnabled = true;
}

// --------------- AutoGrow Input Box as you type ------------------

const autoGrow = (() => {
    // Created lazily on first use: document.body may not exist yet when this
    // script is loaded (e.g. from <head>), which would break the whole file
    let measurer = null;

    function measure(input, text) {
        if (!measurer) {
            measurer = document.createElement("span");
            measurer.style.position = "absolute";
            measurer.style.visibility = "hidden";
            measurer.style.whiteSpace = "pre";
            document.body.appendChild(measurer);
        }
        const style = window.getComputedStyle(input);
        measurer.style.font = style.font;
        measurer.textContent = text || "";
        return measurer.offsetWidth;
    }

    function resize(input) {
        // This width is set by a css class, e.g., ftb-lg, defined in handler.py
        const baseWidth = Number(input.dataset.baseWidth) || input.offsetWidth;

        // While the field is empty the placeholder (hint) is what gets
        // displayed, so keep it fully visible as well (issue #177)
        const content = input.value ? input.value : (input.placeholder || "");
        const contentWidth = measure(input, content);

        // Adjust input box width based on typed content
        if (contentWidth >= baseWidth) {
            input.style.maxWidth = contentWidth + "px";
            input.style.width = contentWidth + "px";
        } else {
            input.style.maxWidth = baseWidth + "px";
            input.style.width = baseWidth + "px";
        }
    }

    function attach(input) {
        input.dataset.baseWidth = input.offsetWidth;
        input.style.width = input.dataset.baseWidth + "px";

        // Pre-grow to fit the hint/placeholder, in case it is wider than the class width
        resize(input);

        input.addEventListener("input", () => resize(input));
    }

    return { attach: attach, resize: resize };
})();

// ------------------------------------

function focusOnFirst() {
    setTimeout(() => {
        try {
            $('#typeans0').focus();
        } catch (error) {
            console.warn(error);
        }        
    }, 300);   
}

function setUpFillBlankListener(expected, typeAnsIndex) {
    const input = document.getElementById(`typeans${typeAnsIndex}`);
    const eventType = (asianCharsEnabled) ? "input" : "keyup"
    input.addEventListener(eventType,
      (evt) => checkFieldValue(expected, typeAnsIndex, evt))

    autoGrow.attach(input);

    // add extra event for Enter key
    if (eventType === "input") {
        input.addEventListener("keyup", (evt) => {
            if (window.event.keyCode === 13) {
                pycmd("ans");
            }
        })
    }
}
