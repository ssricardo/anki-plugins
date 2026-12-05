# -*- coding: utf-8 -*-
# Related to shuffler handler
# Test code for words-shuffler addon modules
#
# This files is part of words-shuffler addon
# @author ricardo saturnino
# ------------------------------------------------

import sys
import os
sys.path.append(os.path.dirname(os.path.realpath(__file__)) + '/../src')

from shuffler_handler import ShufflerHandler

tested = ShufflerHandler()


def test_noArea():
    res = tested.getTokenizerAreas("""
                <span class="content">
                SELECT .., <span class=cloze>...</span>  Option.
                </span>
            """)

    assert not res


def test_has_area():
    res = tested.getTokenizerAreas("""
        <span class="content">
        [[ws::SELECT name, surname FROM people]]  Option.
        </span>
    """)

    assert res


def test_item_simple():
    res = tested.tokenizeItem('This is a simple phrase with 0 special chars')
    assert res is not None
    assert 'tk-item' in res
    assert 'tk-container' in res
    assert 'tkOriginalVal' in res


def test_item_is_inline():
    # the shuffled area must not force line breaks (issue #176)
    res = tested.tokenizeItem('This is a simple phrase')
    assert '\n' not in res
    assert '<div' not in res


def test_item_with_special():
    res = tested.tokenizeItem('This is a &phrase/ \\with . $ ]]chars')
    assert res is not None
    assert 'tk-item' in res
    assert 'chars' in res


def test_item_escapes_original_value():
    # quotes must not break the hidden value (reference for the feedback)
    res = tested.tokenizeItem('She said "hello"')
    assert 'value="She said &quot;hello&quot;"' in res


# TODO: support tag in the text and ignore its spaces
def test_item_with_tag():
    # tags are not really supported yet: their parts are split as plain words
    res = tested.tokenizeItem('This is a <span style="some"> &phrase with chars</span>')
    assert res is not None
    assert 'tk-item' in res
    assert '<span' in res
    assert 'style="some">' in res


def test_process():
    res = tested.process("""
        Normal sentence, no spliting.
        [[ws::This is a simple phrase with 0 special]]
        
        Number 2:
        [[ws::One more phrase. Alles gut?]]
    """)
    print(res)
    assert 'tkContainer-f1' in res
    assert 'tkContainer-f2' in res
    assert 'originalVal-f1' in res
    assert 'originalVal-f2' in res


def test_extract_clean_text():
    res = tested.extractCleanText(
        'Start [[ws::some words here]] end [[ws::other part]]')
    assert '[[ws::' not in res
    assert res.count('tk-feedback') == 2


def test_feedback_is_inline():
    # issue #176: no new line / block element after the answer text
    res = tested.extractCleanText('Start [[ws::some words]] end')
    assert '<span class="tk-feedback" data-ws="some words"></span>' in res
    assert '<div' not in res


def test_feedback_after_clean_text():
    res = tested._formatResponse('some words')
    assert res == 'some words <span class="tk-feedback" data-ws="some words"></span>'


def test_feedback_key_is_escaped():
    # data-ws must survive quotes / markup chars to keep matching valid
    res = tested._formatResponse('She said "hello" & <bye>')
    assert 'data-ws="She said &quot;hello&quot; &amp; &lt;bye&gt;"' in res


if __name__ == '__main__':
    _failures = 0
    for _name, _fn in sorted(list(globals().items())):
        if _name.startswith('test_') and callable(_fn):
            try:
                _fn()
                print('PASS  {}'.format(_name))
            except AssertionError as err:
                _failures += 1
                print('FAIL  {} {}'.format(_name, err))
    print('\n{} failure(s)'.format(_failures))
    sys.exit(1 if _failures else 0)
