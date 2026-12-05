# -*- coding: utf-8 -*-
# Test code for the config module of words-shuffler addon
#
# This files is part of words-shuffler addon
# ------------------------------------------------

import sys
import os
sys.path.append(os.path.dirname(os.path.realpath(__file__)) + '/../src')

from config import ConfigService

DEFAULT_MODE = ConfigService.BREAK_AUTO


def test_default_when_key_missing():
    def missing(key):
        raise KeyError(key)
    ConfigService._f = missing
    assert ConfigService.getFeedbackBreakMode() == DEFAULT_MODE


def test_default_when_not_set():
    ConfigService._f = lambda key: None
    assert ConfigService.getFeedbackBreakMode() == DEFAULT_MODE


def test_auto_string():
    ConfigService._f = lambda key: 'auto'
    assert ConfigService.getFeedbackBreakMode() == ConfigService.BREAK_AUTO


def test_true_breaks():
    ConfigService._f = lambda key: True
    assert ConfigService.getFeedbackBreakMode() == ConfigService.BREAK_ALWAYS


def test_yes_breaks():
    ConfigService._f = lambda key: 'yes'
    assert ConfigService.getFeedbackBreakMode() == ConfigService.BREAK_ALWAYS


def test_true_string_breaks():
    ConfigService._f = lambda key: 'True'
    assert ConfigService.getFeedbackBreakMode() == ConfigService.BREAK_ALWAYS


def test_false_space():
    ConfigService._f = lambda key: False
    assert ConfigService.getFeedbackBreakMode() == ConfigService.BREAK_SPACE


def test_no_space():
    ConfigService._f = lambda key: ' No '
    assert ConfigService.getFeedbackBreakMode() == ConfigService.BREAK_SPACE


def test_false_string_space():
    ConfigService._f = lambda key: 'FALSE'
    assert ConfigService.getFeedbackBreakMode() == ConfigService.BREAK_SPACE


def test_invalid_value_falls_back_to_auto():
    ConfigService._f = lambda key: 42
    assert ConfigService.getFeedbackBreakMode() == DEFAULT_MODE


def test_unknown_string_falls_back_to_auto():
    ConfigService._f = lambda key: 'maybe'
    assert ConfigService.getFeedbackBreakMode() == DEFAULT_MODE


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
