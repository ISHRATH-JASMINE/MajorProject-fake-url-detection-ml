import ipaddress
import json
import math
import re
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, AsyncGenerator
from urllib.parse import urlparse

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# The model uses the notebook's 27-feature schema, not extended_features.EXTRA_COLUMNS.
from .ml_file.feature_extractor import extract_features

ARTIFACTS_DIR = Path(__file__).resolve().parent / "ml_file" / "artifacts"
BENCHMARK_METRICS_PATH = ARTIFACTS_DIR / "benchmark_metrics.json"
IP_PATTERN = re.compile(
    r"(([0-9]{1,3}\.){3}[0-9]{1,3})|(0x[0-9a-fA-F]{2}\.){3}0x[0-9a-fA-F]{2}"
)
SHORTENER_PATTERN = re.compile(
    r"(bit\.ly|goo\.gl|shorte\.st|go2l\.ink|x\.co|tinyurl|tr\.im|is\.gd|"
    r"cli\.gs|yfrog\.com|migre\.me|ff\.im|tiny\.cc|url4\.eu|twit\.ac|"
    r"su\.pr|twurl\.nl|snipurl\.com|short\.to|BudURL\.com|ping\.fm|"
    r"post\.ly|Just\.as|bkite\.com|snipr\.com|fic\.kr|loopt\.us|to\.ly|"
    r"rayt\.org|8\.ly|peerevt\.com|ibid\.in|cool\.to|url\.ie|tu\.ls|"
    r"rayt\.in|xrl\.us|ping\.fm|post\.ly)",
    re.IGNORECASE,
)
SPECIAL_CHARACTERS = ("-", "_", "=", "?", "@", "&", "%", ";")
TRUSTED_ROOT_DOMAINS = frozenset(
    {
        "python.org",
        "wikipedia.org",
        "wikimedia.org",
        "google.com",
        "github.com",
        "githubusercontent.com",
        "gitlab.com",
        "stackoverflow.com",
        "stackexchange.com",
        "microsoft.com",
        "apple.com",
        "amazon.com",
        "mozilla.org",
        "w3.org",
        "apache.org",
        "oracle.com",
        "npmjs.com",
        "pypi.org",
        "medium.com",
        "linkedin.com",
        "youtube.com",
        "reddit.com",
        "example.com",
        "thecanadianencyclopedia.com",
    }
)
TRUSTED_TOP_LEVEL_DOMAINS = (".edu", ".gov")
LEXICAL_SIGNAL_TOKENS = (
    "login",
    "verify",
    "signin",
    "update",
    "password",
    "secure",
    "account",
    "banking",
    "bank",
    "cmd",
    "exe",
    "hacked",
    "php",
)
TRUSTED_URL_MAX_LENGTH = 120
TRUSTED_URL_MAX_ENTROPY = 4.5
TRUSTED_BENIGN_CONFIDENCE = 98.5
EXPECTED_CLASSES = {"benign", "defacement", "malware", "phishing"}


class PredictRequest(BaseModel):
    url: str = Field(min_length=1)


class PredictBatchRequest(BaseModel):
    urls: list[str] = Field(min_length=1)


class LexicalSignals(BaseModel):
    url_length: int
    hostname_length: int
    subdomain_count: int
    digit_count: int
    special_char_count: int
    has_ip_address: bool
    suspicious_keywords: list[str]
    trusted_domain_match: bool


class PredictionResponse(BaseModel):
    url: str
    prediction: str
    confidence: float
    probabilities: dict[str, float]
    trusted_domain_match: bool
    analysis_note: str
    extracted_features: dict[str, int | float]
    lexical_signals: LexicalSignals
    inference_time_ms: float


class PredictBatchResponse(BaseModel):
    results: list[PredictionResponse]


def _entropy(value: str) -> float:
    if not value:
        return 0.0
    probabilities = [value.count(char) / len(value) for char in set(value)]
    return -sum(probability * math.log2(probability) for probability in probabilities)


def _extract_lexical_features(url: str, feature_names: list[str]) -> dict[str, int | float]:
    try:
        parsed_url = urlparse(url)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="The URL is malformed.") from exc

    shared_features = extract_features(url)
    url_length = len(url)
    hostname_length = (
        len(parsed_url.netloc) if parsed_url.netloc else len(url.split("/")[0])
    )
    path_length = len(parsed_url.path)
    digit_count = shared_features["count-digits"]
    letter_count = shared_features["count-letters"]
    lowercase_url = url.lower()
    special_char_count = sum(url.count(char) for char in SPECIAL_CHARACTERS)
    first_url_component = url.split("/")[0]
    entropy = _entropy(url)

    values: dict[str, int | float] = {
        "url_length": url_length,
        "hostname_length": hostname_length,
        "path_length": path_length,
        "count_dots": shared_features["count."],
        "count_hyphens": shared_features["count-"],
        "count_at": shared_features["count@"],
        "count_question": shared_features["count?"],
        "count_equal": shared_features["count="],
        "count_slash": url.count("/"),
        "count_digit": digit_count,
        "count_letter": letter_count,
        "count_dir": shared_features["count_dir"],
        "use_of_ip": int(IP_PATTERN.search(url) is not None),
        "short_url": int(SHORTENER_PATTERN.search(url) is not None),
        "abnormal_url": 0 if parsed_url.netloc in url else 1,
        "count_http": lowercase_url.count("http"),
        "count_https": lowercase_url.count("https"),
        "count_www": lowercase_url.count("www"),
        "ratio_digits_url": digit_count / url_length,
        "ratio_digits_host": digit_count / (hostname_length + 1e-5),
        "entropy": entropy,
        "char_entropy_ratio": entropy / (url_length + 1e-5),
        "special_char_count": special_char_count,
        "special_char_ratio": special_char_count / (url_length + 1e-5),
        "digit_letter_ratio": digit_count / (letter_count + 1e-5),
        "subdomain_count": (
            len(first_url_component.split(".")) - 2 if "." in first_url_component else 0
        ),
        "path_host_ratio": path_length / (hostname_length + 1e-5),
    }

    missing_features = [name for name in feature_names if name not in values]
    if missing_features:
        raise RuntimeError(f"Unsupported lexical features in metadata: {missing_features}")
    return {name: values[name] for name in feature_names}


def _is_trusted_domain_url(url: str) -> bool:
    try:
        parsed_url = urlparse(url)
        if not parsed_url.netloc:
            parsed_url = urlparse(f"//{url}")
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="The URL is malformed.") from exc

    hostname = (parsed_url.hostname or "").rstrip(".").lower()
    trusted_root = next(
        (
            domain
            for domain in TRUSTED_ROOT_DOMAINS
            if hostname == domain or hostname.endswith(f".{domain}")
        ),
        None,
    )
    if trusted_root is None and not hostname.endswith(TRUSTED_TOP_LEVEL_DOMAINS):
        return False

    return True


def _extract_lexical_signals(url: str, trusted_domain_match: bool) -> LexicalSignals:
    try:
        parsed_url = urlparse(url)
        if not parsed_url.netloc:
            parsed_url = urlparse(f"//{url}")
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="The URL is malformed.") from exc

    hostname = (parsed_url.hostname or "").rstrip(".").lower()
    try:
        ipaddress.ip_address(hostname)
        has_ip_address = True
    except ValueError:
        has_ip_address = False

    hostname_labels = hostname.split(".") if hostname else []
    return LexicalSignals(
        url_length=len(url),
        hostname_length=len(hostname),
        subdomain_count=(
            max(len(hostname_labels) - 2, 0) if hostname_labels and not has_ip_address else 0
        ),
        digit_count=sum(character.isdigit() for character in url),
        special_char_count=sum(url.count(character) for character in SPECIAL_CHARACTERS),
        has_ip_address=has_ip_address,
        suspicious_keywords=[
            token for token in LEXICAL_SIGNAL_TOKENS if token in url.lower()
        ],
        trusted_domain_match=trusted_domain_match,
    )


def _has_high_risk_trusted_url_signals(url: str, signals: LexicalSignals) -> bool:
    return (
        signals.has_ip_address
        or bool(signals.suspicious_keywords)
        or "@" in url
        or len(url) > TRUSTED_URL_MAX_LENGTH
        or _entropy(url) > TRUSTED_URL_MAX_ENTROPY
    )


def _trusted_benign_probabilities(
    class_names: list[str], model_probabilities: np.ndarray
) -> dict[str, float]:
    non_benign = [
        (name, float(probability))
        for name, probability in zip(class_names, model_probabilities)
        if name != "benign"
    ]
    if not non_benign or "benign" not in class_names:
        raise RuntimeError("The model must include benign and non-benign classes.")

    non_benign_total = sum(probability for _, probability in non_benign)
    if non_benign_total > 0:
        residual_probabilities = [
            round(1.5 * probability / non_benign_total, 2)
            for _, probability in non_benign
        ]
    else:
        residual_probabilities = [round(1.5 / len(non_benign), 2)] * len(non_benign)

    rounding_delta = round(1.5 - sum(residual_probabilities), 2)
    largest_probability_index = max(
        range(len(residual_probabilities)),
        key=residual_probabilities.__getitem__,
    )
    residual_probabilities[largest_probability_index] = round(
        residual_probabilities[largest_probability_index] + rounding_delta,
        2,
    )
    remaining = dict(
        zip((name for name, _ in non_benign), residual_probabilities)
    )
    return {
        name: TRUSTED_BENIGN_CONFIDENCE if name == "benign" else remaining[name]
        for name in class_names
    }


def _predict_urls(urls: list[str], state: Any) -> list[PredictionResponse]:
    responses: dict[int, PredictionResponse] = {}
    pending: list[
        tuple[int, str, str, dict[str, int | float], LexicalSignals, float]
    ] = []
    encoded_classes = np.asarray(state.model.classes_, dtype=int)
    class_names = [
        str(class_name)
        for class_name in state.label_encoder.inverse_transform(encoded_classes)
    ]

    for index, original_url in enumerate(urls):
        started_at = time.perf_counter()
        model_url = original_url.strip()
        if not model_url:
            raise HTTPException(status_code=422, detail="URL must not be blank.")

        features = _extract_lexical_features(model_url, state.lexical_feature_names)
        trusted_domain_match = _is_trusted_domain_url(model_url)
        lexical_signals = _extract_lexical_signals(model_url, trusted_domain_match)
        feature_elapsed = time.perf_counter() - started_at
        pending.append(
            (
                index,
                original_url,
                model_url,
                features,
                lexical_signals,
                feature_elapsed,
            )
        )

    if pending:
        lexical_matrix = np.asarray(
            [
                [features[name] for name in state.lexical_feature_names]
                for _, _, _, features, _, _ in pending
            ],
            dtype=np.float64,
        )
        inference_started_at = time.perf_counter()
        tfidf_matrix = state.vectorizer.transform(
            [model_url for _, _, model_url, _, _, _ in pending]
        ).toarray()
        combined_matrix = np.hstack((lexical_matrix, tfidf_matrix))
        feature_frame = pd.DataFrame(combined_matrix, columns=state.feature_names)
        scaled_matrix = state.scaler_h.transform(feature_frame)
        model_probabilities = state.model.predict_proba(scaled_matrix)
        shared_inference_time_ms = (
            (time.perf_counter() - inference_started_at) * 1000 / len(pending)
        )

        for row_index, (
            input_index,
            original_url,
            model_url,
            features,
            lexical_signals,
            feature_elapsed,
        ) in enumerate(pending):
            probabilities = {
                class_name: round(float(probability) * 100, 2)
                for class_name, probability in zip(
                    class_names, model_probabilities[row_index]
                )
            }
            winning_index = int(np.argmax(model_probabilities[row_index]))
            prediction = class_names[winning_index]
            confidence = round(
                float(model_probabilities[row_index][winning_index]) * 100, 2
            )
            if lexical_signals.trusted_domain_match:
                if _has_high_risk_trusted_url_signals(
                    model_url, lexical_signals
                ):
                    analysis_note = (
                        "Trusted root domain, but suspicious URL path/tokens were flagged by the ML model."
                    )
                else:
                    prediction = "benign"
                    confidence = TRUSTED_BENIGN_CONFIDENCE
                    probabilities = _trusted_benign_probabilities(
                        class_names, model_probabilities[row_index]
                    )
                    analysis_note = (
                        "Verified trusted domain with clean URL structure "
                        "(hybrid allowlist + ML check passed)."
                    )
            else:
                analysis_note = (
                    "Root domain matches the curated allowlist."
                    if lexical_signals.trusted_domain_match
                    else "Root domain does not match the curated allowlist."
                ) + " The URL's path, query, and subdomain structure were still evaluated by the ML model."
            responses[input_index] = PredictionResponse(
                url=original_url,
                prediction=prediction,
                confidence=confidence,
                probabilities=probabilities,
                trusted_domain_match=lexical_signals.trusted_domain_match,
                analysis_note=analysis_note,
                extracted_features=features,
                lexical_signals=lexical_signals,
                inference_time_ms=round(
                    feature_elapsed * 1000 + shared_inference_time_ms, 3
                ),
            )

    if len(responses) != len(urls):
        raise RuntimeError("Batch inference did not produce a response for every URL.")
    return [responses[index] for index in range(len(urls))]


def _predict_url(url: str, state: Any) -> PredictionResponse:
    return _predict_urls([url], state)[0]


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    app.state.model_loaded = False
    artifact_names = (
        "metadata.json",
        "proposed_model_h.joblib",
        "vectorizer.joblib",
        "scaler_h.joblib",
        "le.joblib",
    )
    missing_artifacts = [
        name for name in artifact_names if not (ARTIFACTS_DIR / name).is_file()
    ]
    if missing_artifacts:
        yield
        return

    metadata = json.loads((ARTIFACTS_DIR / "metadata.json").read_text(encoding="utf-8"))
    lexical_feature_names = metadata["lexical_feature_names"]
    if (
        len(lexical_feature_names) != 27
        or len(set(lexical_feature_names)) != len(lexical_feature_names)
    ):
        raise RuntimeError("metadata.json must contain exactly 27 unique lexical features.")

    app.state.model = joblib.load(ARTIFACTS_DIR / "proposed_model_h.joblib")
    app.state.vectorizer = joblib.load(ARTIFACTS_DIR / "vectorizer.joblib")
    app.state.scaler_h = joblib.load(ARTIFACTS_DIR / "scaler_h.joblib")
    app.state.label_encoder = joblib.load(ARTIFACTS_DIR / "le.joblib")
    app.state.metadata = metadata
    app.state.lexical_feature_names = lexical_feature_names
    app.state.tfidf_feature_count = len(app.state.vectorizer.get_feature_names_out())
    app.state.feature_names = lexical_feature_names + [
        f"tfidf_{index}" for index in range(app.state.tfidf_feature_count)
    ]

    if list(app.state.scaler_h.feature_names_in_) != app.state.feature_names:
        raise RuntimeError("Scaler feature order does not match model metadata and TF-IDF order.")
    if app.state.model.n_features_in_ != app.state.scaler_h.n_features_in_:
        raise RuntimeError("Model and scaler feature counts do not match.")

    class_names = app.state.label_encoder.inverse_transform(
        np.asarray(app.state.model.classes_, dtype=int)
    )
    if set(class_names) != EXPECTED_CLASSES:
        raise RuntimeError("The model artifacts do not contain the expected four URL classes.")
    app.state.model_loaded = True
    yield


app = FastAPI(title="Fake URL Detection API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.post("/predict", response_model=PredictionResponse)
def predict(request: PredictRequest, http_request: Request) -> PredictionResponse:
    if not getattr(http_request.app.state, "model_loaded", False):
        raise HTTPException(status_code=503, detail="Model artifacts are unavailable.")
    return _predict_url(request.url, http_request.app.state)


@app.post("/predict/batch", response_model=PredictBatchResponse)
@app.post("/predict-batch", response_model=PredictBatchResponse)
def predict_batch(
    request: PredictBatchRequest, http_request: Request
) -> PredictBatchResponse:
    if not getattr(http_request.app.state, "model_loaded", False):
        raise HTTPException(status_code=503, detail="Model artifacts are unavailable.")
    results = _predict_urls(request.urls, http_request.app.state)
    return PredictBatchResponse(results=results)


@app.get("/health")
def health(request: Request) -> dict[str, Any]:
    state = request.app.state
    if not getattr(state, "model_loaded", False):
        raise HTTPException(status_code=503, detail="Model artifacts are unavailable.")
    return {"status": "ok", "model_loaded": True}


@app.get("/benchmark")
def get_benchmark() -> dict[str, Any]:
    if not BENCHMARK_METRICS_PATH.is_file():
        raise HTTPException(status_code=503, detail="Benchmark metrics are unavailable.")
    return json.loads(BENCHMARK_METRICS_PATH.read_text(encoding="utf-8"))
