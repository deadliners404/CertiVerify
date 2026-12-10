from collections import Counter, defaultdict
import math
import re
import threading

from app.models.schemas import AssistantClassifyResponse

_TRAINING_DATA: list[tuple[str, str]] = [
    ("which documents can i apply for", "documents"),
    ("what certificate types are available", "documents"),
    ("list all available certificates", "documents"),
    ("show me document options", "documents"),
    ("what files does a bonafide certificate need", "requirements"),
    ("what supporting proofs must i upload", "requirements"),
    ("do i need marksheet or id card", "requirements"),
    ("required documents for leaving certificate", "requirements"),
    ("how do i apply for a certificate", "apply"),
    ("what are the steps to submit an application", "apply"),
    ("how to request character certificate", "apply"),
    ("start a new certificate request", "apply"),
    ("what is the status of my application", "status"),
    ("where is my pending request right now", "status"),
    ("was my certificate approved or rejected", "status"),
    ("track my submitted application", "status"),
    ("how long does approval take", "time"),
    ("how many working days to get certificate", "time"),
    ("when will my bonafide be issued", "time"),
    ("how fast is processing duration", "time"),
    ("how can an employer verify a certificate", "verify"),
    ("check if certificate qr code is authentic or fake", "verify"),
    ("verify document hash and digital signature", "verify"),
    ("public verification portal details", "verify"),
    ("what happens if a certificate is revoked", "revoke"),
    ("how to cancel or withdraw an invalid document", "revoke"),
    ("why was my issued document marked revoked", "revoke"),
    ("how does the ai fraud risk score work", "ai"),
    ("explain ocr check duplicate detection and ela forensics", "ai"),
    ("how does machine learning detect forged certificates", "ai"),
    ("who can see my certificate data", "privacy"),
    ("is student data public during verification", "privacy"),
    ("how confidential and safe are uploaded documents", "privacy"),
    ("hello help me understand certiverify", "general"),
    ("tell me about government polytechnic miraj portal", "general"),
]


def _tokenize_ngrams(text: str) -> list[str]:
    words = re.findall(r"[a-z0-9]+", str(text or "").lower())
    bigrams = [f"{words[i]}_{words[i + 1]}" for i in range(len(words) - 1)]
    return words + bigrams


class _TfidfNaiveBayesIntent:
    """Lightweight TF-IDF weighted Multinomial Naive Bayes classifier."""

    def __init__(self, pairs: list[tuple[str, str]]):
        docs = [_tokenize_ngrams(t) for t, _ in pairs]
        labels = [lbl for _, lbl in pairs]
        self.classes = sorted(set(labels))

        df = Counter()
        for tokens in docs:
            for tok in set(tokens):
                df[tok] += 1

        n_docs = len(docs)
        self.vocab = sorted(df.keys())
        self.idf = {tok: math.log((1 + n_docs) / (1 + df[tok])) + 1.0 for tok in self.vocab}

        self.class_counts = Counter(labels)
        self.token_weights: dict[str, dict[str, float]] = {c: defaultdict(float) for c in self.classes}
        self.class_totals: dict[str, float] = {c: 0.0 for c in self.classes}

        for tokens, lbl in zip(docs, labels):
            tf = Counter(tokens)
            for tok, cnt in tf.items():
                w = cnt * self.idf.get(tok, 1.0)
                self.token_weights[lbl][tok] += w
                self.class_totals[lbl] += w

        self.total_docs = n_docs

    def predict_proba(self, question: str) -> list[dict[str, float | str]]:
        tokens = _tokenize_ngrams(question)
        tf = Counter(tokens)
        vocab_size = max(1, len(self.vocab))
        log_scores: dict[str, float] = {}

        for cls in self.classes:
            log_p = math.log(self.class_counts[cls] / self.total_docs)
            denom = self.class_totals[cls] + vocab_size
            weights = self.token_weights[cls]
            for tok, cnt in tf.items():
                if tok in self.idf:
                    w = cnt * self.idf[tok]
                    log_p += w * math.log((weights.get(tok, 0.0) + 1.0) / denom)
            log_scores[cls] = log_p

        max_log = max(log_scores.values())
        exps = {cls: math.exp(score - max_log) for cls, score in log_scores.items()}
        norm = sum(exps.values()) or 1.0
        ranked = [
            {"topic": cls, "confidence": round(exps[cls] / norm, 4)}
            for cls in sorted(self.classes, key=lambda c: exps[c], reverse=True)
        ]
        return ranked


_LOCK = threading.Lock()
_INTENT_MODEL: _TfidfNaiveBayesIntent | None = None


def _get_intent_model() -> _TfidfNaiveBayesIntent:
    global _INTENT_MODEL
    if _INTENT_MODEL is not None:
        return _INTENT_MODEL
    with _LOCK:
        if _INTENT_MODEL is None:
            _INTENT_MODEL = _TfidfNaiveBayesIntent(_TRAINING_DATA)
        return _INTENT_MODEL


def classify_question(question: str) -> AssistantClassifyResponse:
    """Classify a student/visitor question into an institutional support topic via TF-IDF + Naive Bayes."""
    ranked = _get_intent_model().predict_proba(question)
    best = ranked[0] if ranked else {"topic": "general", "confidence": 0.0}
    return AssistantClassifyResponse(
        topic=str(best["topic"]),
        confidence=float(best["confidence"]),
        candidates=ranked[:3],
        model_name="TfidfNaiveBayesIntent",
    )
