# Words Shuffler

Available on Anki's *Add-on Configuration* dialog (Tools > Add-ons > Words shuffler > Config).

## feedbackLineBreak

Controls the line break between a sentence and its correction (the feedback shown on _Show Answer_):

* `auto` *(default)*: the correction starts on a new line below the sentence when nothing follows it (or the sentence ends its line/section); when the sentence is in the middle of a text, only a space is used and the correction stays on the same line;
* `true` (or `"yes"` / `"true"`): always a line break before the correction;
* `false` (or `"no"` / `"false"`): never - only a space between the sentence and its correction.
