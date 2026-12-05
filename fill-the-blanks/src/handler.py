# -*- coding: utf-8 -*-
# Class responsible for the processing
#
# This file is part of fill-the-blanks addon
# @author ricardo saturnino
# -------------------------------------------------------

import os
import re
import unicodedata
from typing import Optional

from bs4 import BeautifulSoup
import html

class AnkiInterface:
    """
        Decouples internal components from Anki, making it easier for unit testing
    """

    staticReviewer = None

    @staticmethod
    def strip_HTML(*args):
        raise NotImplementedError("Must be replaced")


currentLocation = os.path.dirname(os.path.realpath(__file__))


class FieldsContext:
    ignore_case = False
    ignore_accents = False
    ignore_whitespace = False
    currentFirst = None
    entry_number = 0
    answers: list = list()
    expected: list = list()


def addon_field_filter(field_text: str, field_name: str, filter_name: str, ctx) -> str:
    if filter_name != "fill-blanks":
        return field_text

    FieldsContext.entry_number = 0
    FieldsContext.answers.clear()
    FieldsContext.expected.clear()

    rev_card = ctx.card()
    body = BeautifulSoup(field_text, 'html.parser')
    typein_fields = _traverse_entries(body, rev_card)
    FieldsContext.entry_number = typein_fields

    if typein_fields > 0:
        FieldsContext.currentFirst = "typeans0"

    return str(body)


def _traverse_entries(body, rev_card) -> int:
    typein_fields = 0
    for idx, span in enumerate(body.find_all('span', 'cloze')):
        tag_ordinal = span['data-ordinal'] if span.has_attr('data-ordinal') else "-1"
        if tag_ordinal != str(rev_card.ord + 1):
            continue

        cloze_value = span['data-cloze'] if span.has_attr('data-cloze') else span.text
        remaining_text = span.text
        span.replace_with(_apply_typein_value(cloze_value, remaining_text, idx))
        typein_fields += 1
    return typein_fields


def _apply_typein_value(cloze_value: str, extra_text: Optional[str], field_idx: int) -> BeautifulSoup:
    clean_value = _clear_correct_value_as_reviewer(cloze_value)
    has_hint = extra_text and extra_text != cloze_value and extra_text != "[...]"
    hint = extra_text.removeprefix("[").removesuffix("]") if has_hint else ""

    _record_expected_reference(field_idx, clean_value)
    elements = _create_fill_elements(field_idx, clean_value, hint)

    return elements


def _record_expected_reference(field_idx: int, clean_value: str) -> None:
    """Keeps the exact reference the review screen (JS) compares against, so
    the answer side grades against the same value (issue #169).

    The browser reads `#ansval` through HTML attribute unescaping, so the
    stored reference goes through `html.unescape` to match what the JS sees."""
    expected = FieldsContext.expected
    if len(expected) <= field_idx:
        expected.extend([""] * (field_idx + 1 - len(expected)))
    expected[field_idx] = html.unescape(clean_value)


def _clear_correct_value_as_reviewer(text_beautiful_soup: str):
    """Mostly copy from original reviewer code *as plain text*"""

    # cor = self._mw.col.media.strip(valueAsBeautifulSoupText)      TODO
    cor: str = AnkiInterface.strip_HTML(text_beautiful_soup)
    cor = re.sub("(\n|<br ?/?>|</?div>)+", " ", cor)
    cor = cor.replace("&nbsp;", " ")
    cor = cor.replace("\xa0", " ")
    cor = cor.replace('"', '&quot;')

    # Remove zero-width space that might be used between double-colons as a
    # hack to support double-colon content within cloze deletion (prevent
    # hint split); users might add `&ZeroWidthSpace;` in HTML, which
    # BeautifulSoup interprets as unicode `\u200b`:
    cor = cor.replace("\u200b", "")
    cor = cor.strip()
    return cor


def _create_fill_elements(idx: int, text: str, hint: str = "") -> BeautifulSoup:
    hidden = BeautifulSoup("""<input type="hidden" id="ansval%d" value="%s" />""" % (idx, text), "html.parser")
    typein = BeautifulSoup("""<input type="text" id="typeans%d" placeholder="%s" class="ftb %s" />""" %
                           (idx, hint, _get_length_class(text, hint)), "html.parser")
    script = BeautifulSoup(
        """<script type="text/javascript">setUpFillBlankListener($('#ansval%d').val(), %d)</script>""" % (idx, idx),
        'html.parser')

    container_soup = BeautifulSoup("""<span class="ftb-container"></span>""", "html.parser")
    container = container_soup.span

    container.append(hidden)
    container.append(typein)
    container.append(script)

    return container


def _get_length_class(text: str, hint: str):
    hint_present = hint if hint else ""
    size = max(len(text), len(hint_present))
    if size <= 5:
        return "ftb-xs"
    elif size <= 10:
        return "ftb-sm"
    elif size <= 20:
        return "ftb-md"
    elif size <= 30:
        return "ftb-lg"
    else:
        return "ftb-xl"


def on_show_question():
    reviewer = AnkiInterface.staticReviewer
    web = reviewer.mw.web
    if FieldsContext.currentFirst:
        web.setFocus()
        web.eval("focusOnFirst();")
    if FieldsContext.entry_number > 0:
        web.eval("cleanUpTypedWords();")
        web.eval("prepareTypedWords(%d);" % FieldsContext.entry_number)


# --------------------------------- Handle answer ----------------------------------------

def handle_answer(answer: str, card, phase: str) -> str:
    if phase != "reviewAnswer":
        return answer

    field_ctx = None if FieldsContext.entry_number == 0 else FieldsContext
    if not field_ctx:
        return answer

    soup = BeautifulSoup(answer, 'html.parser')
    span_list = soup.find_all('span', 'cloze')
    if not span_list:
        return answer

    # Pairs each recorded typed answer with its back-side span (issue #172):
    # spans without a recorded answer (other fields, extra template parts)
    # stay untouched, instead of cancelling the styling of the whole card
    for input_idx, span_idx in _pair_answers_with_spans(span_list):
        given = field_ctx.answers[input_idx]
        expected = _expected_reference_for(input_idx, span_list[span_idx])
        span_list[span_idx].replace_with(_format_field_result(given, expected))

    return str(soup)


def _pair_answers_with_spans(span_list) -> list:
    """Index pairs (input, span): each recorded answer claims one back-side
    span. A span is claimed only when its content matches the recorded
    reference (whitespace-insensitive), so extra spans from other fields or
    templates never steal a grade; document order breaks ties. A missing
    reference (degenerate contexts) falls back to the first unclaimed span."""
    claimed = set()
    pairs = []
    span_keys = [_pairing_key(span.get_text()) for span in span_list]

    for input_idx in range(len(FieldsContext.answers)):
        expected = FieldsContext.expected[input_idx] \
            if input_idx < len(FieldsContext.expected) else None

        span_idx = -1
        if expected is not None:
            expected_key = _pairing_key(expected)
            for candidate in range(len(span_list)):
                if candidate not in claimed and span_keys[candidate] == expected_key:
                    span_idx = candidate
                    break
        if span_idx < 0 and expected is None:
            for candidate in range(len(span_list)):
                if candidate not in claimed:
                    span_idx = candidate
                    break
        if span_idx < 0:
            continue

        claimed.add(span_idx)
        pairs.append((input_idx, span_idx))
    return pairs


def _pairing_key(text: str) -> str:
    """Whitespace-insensitive form of a cloze's text, used only to locate the
    matching back-side span (issue #172); grading still uses the stored
    reference, never this key."""
    return re.sub(r"\s+", " ", text.replace("\u200b", "")).strip()


def _expected_reference_for(idx: int, span) -> str:
    """Prefers the cleaned reference stored when the question was rendered -
    the same one the JS instant feedback compares against (issue #169).
    Falls back to the rendered span text when the context is incomplete."""
    expected = FieldsContext.expected
    if idx < len(expected):
        return expected[idx]
    return span.get_text()


def _format_field_result(given: str, expected: str) -> BeautifulSoup:
    given = given.strip()
    expected = expected.strip()

    # Mirrors the JS-side comparison (fill-blanks.js / applyInstantFeedback):
    # optional case folding, then optional accent stripping, then optional
    # whitespace collapsing, one equality check
    given_comparison = given
    expected_comparison = expected
    if FieldsContext.ignore_case:
        given_comparison = given_comparison.lower()
        expected_comparison = expected_comparison.lower()
    if FieldsContext.ignore_accents:
        given_comparison = _strip_accents(given_comparison)
        expected_comparison = _strip_accents(expected_comparison)
    if FieldsContext.ignore_whitespace:
        given_comparison = _collapse_extra_whitespace(given_comparison)
        expected_comparison = _collapse_extra_whitespace(expected_comparison)

    if given_comparison == expected_comparison:
        return BeautifulSoup("<span class='cloze st-ok'>%s</span>" % html.escape(expected), "html.parser")

    return BeautifulSoup("<del class='cloze st-error' title='Typed: %s'>%s</del><ins class='cloze st-expected'>%s</ins>" %
                         (html.escape(given), html.escape(given), html.escape(expected)),
                         "html.parser")


def _strip_accents(text: str) -> str:
    """NFD decomposition with combining marks (U+0300-U+036F) removed,
    without recomposition - same as the normalization on the JS side."""
    return "".join(
        ch for ch in unicodedata.normalize("NFD", text)
        if not ("\u0300" <= ch <= "\u036f"))


def _collapse_extra_whitespace(text: str) -> str:
    """Collapses consecutive spaces/tabs into a single space, for comparison
    only - same rule as the JS side (issue #142)."""
    return re.sub(r"[ \t]+", " ", text)


def getTypedAnswer(_old):
    reviewer = AnkiInterface.staticReviewer
    if FieldsContext.entry_number > 0:
        reviewer.web.evalWithCallback("typedWords ? typedWords : []", _onFillBlankAnswer)
    return _old(reviewer)


def _onFillBlankAnswer(val) -> None:
    reviewer = AnkiInterface.staticReviewer
    if FieldsContext.entry_number > 0:
        FieldsContext.answers = val
    reviewer._showAnswer()


def cleanup_context(reviewer, card, ease):
    FieldsContext.entry_number = 0
    FieldsContext.answers.clear()
    FieldsContext.expected.clear()

