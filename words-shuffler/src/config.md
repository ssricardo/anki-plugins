# Words Shuffler

Available on Anki's *Add-on Configuration* dialog (Tools > Add-ons > Words shuffler > Config).

## feedbackLineBreak

Controls the line break between a shuffled sentence and its correction (the feedback shown on _Show Answer_).

* `auto` *(default)* - the correction starts on a new line below the sentence when nothing follows it (the sentence ends its text or line); if the sentence is in the middle of a text, only a space is used and the correction stays on the same line;
* `true` or `"yes"` - always start the correction on a new line;
* `false` or `"no"` - never: just a space between the sentence and its correction.
