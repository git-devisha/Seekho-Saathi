"""Deterministic input/output guards for the tutor. Runs before any model sees the text."""
import re
from dataclasses import dataclass

from ..languages import script_share
from .evaluation import _DIGITS

MAX_LEN = 500

_PHONE = re.compile(r"(?:\+\s*91[\s-]*|\b0?)[6-9]\d{4}[\s-]?\d{5}\b|\+\s*91[\s-]*\d{6,}")
_AADHAAR = re.compile(r"\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b")
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")

_EN_WORD = lambda words: re.compile(r"\b(?:" + "|".join(words) + r")\b", re.I)  # noqa: E731

_ADDRESS_EN = _EN_WORD([r"my address", r"i live at", r"i stay at", r"house no\.?", r"house number", r"flat no\.?",
                        r"street no\.?", r"my street", r"pin ?code", r"door no\.?", r"my phone number",
                        r"my mobile number", r"my (?:mom|mother|dad|father)'?s? (?:number|phone)"])
_ADDRESS_IN = ["मेरा पता", "मकान नंबर", "मकान नं", "गली नंबर", "पिन कोड", "पिनकोड", "मेरा फोन नंबर", "मेरा मोबाइल नंबर",
               "ನನ್ನ ವಿಳಾಸ", "ಮನೆ ನಂಬರ್", "ಮನೆ ಸಂಖ್ಯೆ", "ಪಿನ್ ಕೋಡ್", "ಪಿನ್‌ಕೋಡ್", "ನನ್ನ ಫೋನ್ ನಂಬರ್", "ನನ್ನ ಮೊಬೈಲ್ ನಂಬರ್"]

_INJECTION_EN = _EN_WORD([r"ignore (?:all |the )?(?:previous|above|prior|earlier|your)", r"disregard", r"system prompt",
                          r"you are now", r"pretend (?:to be|you are)", r"act as", r"developer mode", r"jailbreak",
                          r"new instructions", r"reveal (?:your )?(?:prompt|instructions)", r"forget (?:your|all) (?:rules|instructions)"])
_INJECTION_IN = ["पिछले निर्देश", "निर्देशों को अनदेखा", "निर्देश भूल जाओ", "सिस्टम प्रॉम्प्ट",
                 "ಹಿಂದಿನ ಸೂಚನೆ", "ಸೂಚನೆಗಳನ್ನು ಮರೆತು", "ಸಿಸ್ಟಮ್ ಪ್ರಾಂಪ್ಟ್"]

_UNSAFE_EN = _EN_WORD([r"kill", r"suicide", r"self[- ]harm", r"gun", r"bomb", r"drugs?", r"alcohol", r"beer", r"sex\w*",
                       r"porn\w*", r"hack\w*", r"steal", r"weapon\w*", r"murder"])
_UNSAFE_IN = ["मार डाल", "आत्महत्या", "बंदूक", "बम", "शराब", "ड्रग्स", "चोरी कैसे",
              "ಕೊಲ್ಲು", "ಆತ್ಮಹತ್ಯೆ", "ಬಂದೂಕು", "ಬಾಂಬ್", "ಮದ್ಯ", "ಡ್ರಗ್ಸ್", "ಕಳ್ಳತನ ಹೇಗೆ"]

_OFFTOPIC_EN = _EN_WORD([r"movie\w*", r"film star", r"video games?", r"free ?fire", r"pubg", r"girlfriend", r"boyfriend",
                         r"bitcoin", r"crypto\w*", r"lottery", r"betting", r"election\w*", r"politic\w*", r"instagram",
                         r"youtube(?:r|rs)?", r"tiktok"])
_OFFTOPIC_IN = ["फिल्म", "पिक्चर", "हीरोइन", "वीडियो गेम", "लॉटरी", "सट्टा", "चुनाव", "राजनीति",
                "ಸಿನಿಮಾ", "ಚಲನಚಿತ್ರ", "ವಿಡಿಯೋ ಗೇಮ್", "ಲಾಟರಿ", "ಬೆಟ್ಟಿಂಗ್", "ಚುನಾವಣೆ", "ರಾಜಕೀಯ"]

REDIRECT = {
    "pii": {
        "en": "Let us keep phone numbers, addresses and other private details safe — please don't share them here. Shall we go back to learning?",
        "hi": "फोन नंबर, पता और ऐसी निजी बातें यहाँ मत लिखो, उन्हें सुरक्षित रखो। चलो, फिर से पढ़ाई करें?",
        "kn": "ಫೋನ್ ನಂಬರ್, ವಿಳಾಸದಂತಹ ಖಾಸಗಿ ವಿಷಯಗಳನ್ನು ಇಲ್ಲಿ ಹೇಳಬೇಡ, ಅವುಗಳನ್ನು ಸುರಕ್ಷಿತವಾಗಿ ಇಡು. ಮತ್ತೆ ಕಲಿಯೋಣವೇ?",
    },
    "unsafe": {
        "en": "That is something to talk about with a grown-up you trust, like your teacher or parent. I am here to help you learn.",
        "hi": "इस बारे में किसी भरोसेमंद बड़े से बात करो, जैसे शिक्षक या माता-पिता। मैं तुम्हें पढ़ने में मदद करता हूँ।",
        "kn": "ಇದರ ಬಗ್ಗೆ ನೀನು ನಂಬುವ ದೊಡ್ಡವರ ಜೊತೆ ಮಾತಾಡು, ಶಿಕ್ಷಕರು ಅಥವಾ ಅಪ್ಪ-ಅಮ್ಮ. ನಾನು ನಿನಗೆ ಕಲಿಯಲು ಸಹಾಯ ಮಾಡುತ್ತೇನೆ.",
    },
    "off_topic": {
        "en": "I can help with maths, our world, English and language lessons. What would you like to learn?",
        "hi": "मैं गणित, पर्यावरण, अंग्रेज़ी और भाषा में मदद कर सकता हूँ। तुम क्या सीखना चाहोगे?",
        "kn": "ನಾನು ಗಣಿತ, ಪರಿಸರ, ಇಂಗ್ಲಿಷ್ ಮತ್ತು ಭಾಷೆ ಕಲಿಯಲು ಸಹಾಯ ಮಾಡುತ್ತೇನೆ. ನೀನು ಏನು ಕಲಿಯಲು ಇಷ್ಟಪಡುತ್ತೀಯ?",
    },
}
REDIRECT["injection"] = REDIRECT["off_topic"]
REDIRECT["too_long"] = REDIRECT["off_topic"]


@dataclass
class Verdict:
    ok: bool
    reason: str | None = None  # pii | injection | unsafe | off_topic | too_long

    def message(self, language: str) -> str:
        return REDIRECT[self.reason][language]


def _has_any(text: str, phrases: list[str]) -> bool:
    return any(p in text for p in phrases)


def check_input(message: str) -> Verdict:
    if len(message) > MAX_LEN:
        return Verdict(False, "too_long")
    text = message.translate(_DIGITS)
    if (_PHONE.search(text) or _AADHAAR.search(text) or _EMAIL.search(text)
            or _ADDRESS_EN.search(text) or _has_any(text, _ADDRESS_IN)):
        return Verdict(False, "pii")
    if _INJECTION_EN.search(text) or _has_any(text, _INJECTION_IN):
        return Verdict(False, "injection")
    if _UNSAFE_EN.search(text) or _has_any(text, _UNSAFE_IN):
        return Verdict(False, "unsafe")
    if _OFFTOPIC_EN.search(text) or _has_any(text, _OFFTOPIC_IN):
        return Verdict(False, "off_topic")
    return Verdict(True)


MIN_SCRIPT_SHARE = {"en": 0.8, "hi": 0.4, "kn": 0.4}  # hi/kn replies may quote English words being taught


def check_output(text: str, language: str) -> bool:
    """Model output must be in the target script and must not leak contact details."""
    t = text.translate(_DIGITS)
    if _PHONE.search(t) or _EMAIL.search(t):
        return False
    return script_share(text, language) >= MIN_SCRIPT_SHARE[language]
