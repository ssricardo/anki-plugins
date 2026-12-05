# Notes

**1.3** | 05/12/2026

* No more forced line breaks: `[[ws::]]` areas now flow inline with the surrounding text, on both question and answer sides (thanks @apexlegends4774-dev)
* Colored feedback on _Show Answer_ (thanks @Damaskox, @apexlegends4774-dev)
  * all words in the correct order: green text with a check icon in the end
  * otherwise: general orange, with each misplaced word highlighted in bold red
* Feedback is matched to its own sentence (by content, not by order), so answer templates that show fields in a different order - or extra shuffled areas absent from the question - no longer shift feedback onto the wrong sentence
* New `feedbackLineBreak` setting: `auto` (default - new line only when the sentence ends its text), `true`/`yes` (always a new line) or `false`/`no` (same line) between a sentence and its correction
* Original sentence is safely embedded (quotes in the text no longer break the hidden reference value)
* Fix passing results between review pages (proper JS string escaping)

**1.2** | 30/03/2021

* Avoid error on Note Editor view

**1.1** | 24/03/2021

* Add feedback on _Show Answer_
* Add ordering with _fast click_ option

**1.0** | 09/05/2020

* Initial release
  * Add word tokenizer and shuffler capabilities
  * Adds support for simple (plain) text

