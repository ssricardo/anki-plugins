# Fill the Blanks

* feedback-enabled:
    * Indicates whether *Instant Feedback* should be enabled
    * Acceptable values: true | false

* feedback-ignore-case:
    * When feedback is enabled, it indicates whether to be case sensitive (default) or not
    * Applies both to instant feedback (while typing) and to the answer-side check
    * Acceptable values: true | false
    
* feedback-ignore-accents:
    * When feedback is enabled, it indicates whether accents/umlauts (default)  shall be ignore or not
    * Applies both to instant feedback (while typing) and to the answer-side check
    * Acceptable values: true | false

* feedback-ignore-extra-whitespace:
    * When feedback is enabled, it indicates whether consecutive spaces/tabs (both in the typed answer and in the expected value) should be collapsed into a single space before comparing (strict by default)
    * Applies both to instant feedback (while typing) and to the answer-side check
    * Acceptable values: true | false
     
* experimental-asian-chars:
    * In test, for enabling feedback for Japanese, Chinese, Korean
    * Acceptable values: true | false

New integration is the default now:  
https://github.com/ssricardo/anki-plugins/wiki/Fill-the-blanks-Default-Integration