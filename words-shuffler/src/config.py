# -*- coding: utf-8 -*-
# Handles Configuration reading, saving and the integration with the config UI
# Contains model, service and view controller for Config
#
# This files is part of words-shuffler addon
# @author ricardo saturnino
# -------------------------------------------------------

# from .core import Feedback

import os
import json
import re
import shutil

currentLocation = os.path.dirname(os.path.realpath(__file__))


# ---------------------------------- Model ------------------------------

class ConfigKey:

    BLA = 'no-config'
    FEEDBACK_BREAK = 'feedbackLineBreak'

# ------------------------------ Service class --------------------------

DEFAULT_CONFIG = {
    ConfigKey.FEEDBACK_BREAK: 'auto'
}

class ConfigService:
    """
        Responsible for reading and storing configurations
    """
    
    @staticmethod
    def _f(key):
        raise NotImplementedError()

    @classmethod
    def read(clz, key: str, expectedType):
        try:
            value = clz._f(key)
            if not isinstance(value, expectedType):
                raise TypeError()
        except Exception as e:
            # print(e)
            value = None

        return value if (value is not None) else DEFAULT_CONFIG[key]

    # ----- Line break between a sentence and its correction --------------
    # see config.md

    BREAK_AUTO = 'auto'
    BREAK_ALWAYS = 'break'
    BREAK_SPACE = 'space'

    _BREAK_WORDS = ('yes', 'true', 'always', 'break')
    _SPACE_WORDS = ('no', 'false', 'space', 'inline')

    @classmethod
    def normalizeBreakMode(clz, raw) -> str:
        """'auto' | true / 'yes' | false / 'no' (case-insensitive)"""
        if raw is True:
            return clz.BREAK_ALWAYS
        if raw is False:
            return clz.BREAK_SPACE
        if isinstance(raw, str):
            val = raw.strip().lower()
            if val in clz._BREAK_WORDS:
                return clz.BREAK_ALWAYS
            if val in clz._SPACE_WORDS:
                return clz.BREAK_SPACE
        return clz.BREAK_AUTO

    @classmethod
    def getFeedbackBreakMode(clz) -> str:
        return clz.normalizeBreakMode(
            clz.read(ConfigKey.FEEDBACK_BREAK, (str, bool)))


# -----------------------------------------------------------------------------
# global instances
