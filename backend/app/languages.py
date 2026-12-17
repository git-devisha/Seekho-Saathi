LANGUAGES = {
    "en": {"code": "en", "name": "English", "native_name": "English", "stt_locale": "en-IN", "tts_locale": "en-IN", "script": "Latin"},
    "hi": {"code": "hi", "name": "Hindi", "native_name": "हिन्दी", "stt_locale": "hi-IN", "tts_locale": "hi-IN", "script": "Devanagari"},
    "kn": {"code": "kn", "name": "Kannada", "native_name": "ಕನ್ನಡ", "stt_locale": "kn-IN", "tts_locale": "kn-IN", "script": "Kannada"},
}
CODES = tuple(LANGUAGES)
DEFAULT = "en"

# Unicode block ranges, used to check a reply is in the right script.
SCRIPT_RANGES = {"Devanagari": (0x0900, 0x097F), "Kannada": (0x0C80, 0x0CFF)}


def script_share(text: str, lang: str) -> float:
    """Fraction of letters in `text` that belong to `lang`'s script."""
    letters = [c for c in text if c.isalpha()]
    if not letters:
        return 0.0
    script = LANGUAGES[lang]["script"]
    if script == "Latin":
        ok = sum(1 for c in letters if c.isascii())
    else:
        lo, hi = SCRIPT_RANGES[script]
        ok = sum(1 for c in letters if lo <= ord(c) <= hi)
    return ok / len(letters)
