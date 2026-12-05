# Notes

**1.3** | 05/12/2026

* **Colored feedback on _Show Answer_** - whole sentence in the right order: shown in green with a check icon; otherwise: general orange, with misplaced words in **bold red** (thanks @Damaskox, @apexlegends4774-dev)
* **No more forced line breaks** - `[[ws::]]` areas now flow inline with the surrounding text, on both question and answer sides (thanks @apexlegends4774-dev)
* **New `feedbackLineBreak` option** (`auto` / `yes` / `no`) - controls the line break between a sentence and its correction; default (`auto`): new line only when the sentence ends its text
* Robustness fixes - quotes in sentences no longer break the comparison; feedback is always attached to its own sentence (even when the answer template shows fields in another order); results are passed safely between review pages

**1.2** | 30/03/2021

* Avoid error on Note Editor view

**1.1** | 24/03/2021

* Add feedback on _Show Answer_
* Add ordering with _fast click_ option

**1.0** | 09/05/2020

* Initial release
  * Add word tokenizer and shuffler capabilities
  * Adds support for simple (plain) text

