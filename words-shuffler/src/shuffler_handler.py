# -*- coding: utf-8 -*-
# Class responsible for the processing
#
# This file is part of words-shuffler addon
# @author ricardo saturnino
# -------------------------------------------------------

import os
import re
import random

currentLocation = os.path.dirname(os.path.realpath(__file__))


class ShufflerHandler:
    _currentFirst = None
    _currentIndex = 0

    # Inline markup: must not force a line break on the surrounding text (issue #176)
    CONTAINER_TEMPLATE = (
        '<input type="hidden" id="originalVal-%s" class="tkOriginalVal" value="%s" />'
        '<ul id="tkContainer-%s" class="tk-container">%s</ul>'
    )

    RE_TOKENS_TEXT = re.compile(r"\[\[ws::(.+?)]]", re.DOTALL)

    def getTokenizerAreas(self, txt: str):
        return ShufflerHandler.RE_TOKENS_TEXT.search(txt)

    def tokenizeItem(self, tkArea: str):
        if not tkArea:
            return ''

        def item(i):
            return """<li class="item tk-item">%s</li>""" % i
        parts = list(map(item, tkArea.split(' ')))
        random.shuffle(parts)

        self._currentIndex += 1
        items = ' '.join(parts)
        curField = 'f' + str(self._currentIndex)
        # quotes are escaped so the hidden value (used as reference on feedback)
        # never breaks the attribute; the browser decodes it back
        return ShufflerHandler.CONTAINER_TEMPLATE % (
            curField, tkArea.replace('"', '&quot;'), curField, items)

    def process(self, inputTxt: str):
        tkAreas = self.getTokenizerAreas(inputTxt)
        if not tkAreas:
            return inputTxt
        self._currentIndex = 0

        return re.sub(ShufflerHandler.RE_TOKENS_TEXT, lambda a: self.tokenizeItem(a.group(1)), inputTxt)

    def extractCleanText(self, inputTxt: str):
        tkAreas = self.getTokenizerAreas(inputTxt)
        if not tkAreas:
            return inputTxt
        self._currentIndex = 0

        fieldsResult = re.sub(ShufflerHandler.RE_TOKENS_TEXT, lambda a: self._formatResponse(a.group(1)), inputTxt)
        return fieldsResult

    def _formatResponse(self, value: str) -> str:
        # inline element: no new line is forced after the sentence (issue #176)
        # data-ws identifies which shuffled area the feedback belongs to, so a
        # result is never attached to the wrong sentence when the answer
        # template renders fields in another order (or shows extra areas)
        return '%s <span class="tk-feedback" data-ws="%s"></span>' % (
            value, value.replace('&', '&amp;').replace('<', '&lt;')
            .replace('>', '&gt;').replace('"', '&quot;'))
