import asyncio
import json
from pathlib import Path
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch

import joblib
import numpy as np
from fastapi import HTTPException

from ml.main import (
    ARTIFACTS_DIR,
    _predict_url,
    _predict_urls,
    app,
    get_benchmark,
    health,
    lifespan,
)


class FakeSparseMatrix:
    def __init__(self, row_count):
        self.row_count = row_count

    def toarray(self):
        return np.zeros((self.row_count, 60))


class FakeVectorizer:
    def __init__(self):
        self.inputs = None

    def transform(self, urls):
        self.inputs = urls
        return FakeSparseMatrix(len(urls))


class FakeScaler:
    def transform(self, features):
        return features.to_numpy()


class FakeModel:
    classes_ = np.array([0, 1, 2, 3])
    prediction_calls = 0

    def __init__(self, probabilities=None):
        self.probabilities = np.array(
            probabilities or [[0.7, 0.1, 0.1, 0.1]]
        )

    def predict_proba(self, features):
        self.prediction_calls += 1
        return np.tile(self.probabilities, (features.shape[0], 1))


class FakeLabelEncoder:
    def inverse_transform(self, values):
        return np.array(["benign", "defacement", "malware", "phishing"])[values]


class FeatureParityTests(unittest.TestCase):
    def _state(self, lexical_names, model_probabilities=None):
        vectorizer = FakeVectorizer()
        model = FakeModel(model_probabilities)
        model.prediction_calls = 0
        state = SimpleNamespace(
            lexical_feature_names=lexical_names,
            vectorizer=vectorizer,
            scaler_h=FakeScaler(),
            feature_names=lexical_names + [f"tfidf_{i}" for i in range(60)],
            model=model,
            label_encoder=FakeLabelEncoder(),
        )
        return state, vectorizer

    def test_inference_preserves_scheme_and_www_for_model_features_and_vectorizer(self):
        lexical_names = ["count_http", "count_https", "count_www"]
        state, vectorizer = self._state(lexical_names)

        cases = [
            (
                " HTTPS://WWW.Example.net/a ",
                "HTTPS://WWW.Example.net/a",
                {"count_http": 1, "count_https": 1, "count_www": 1},
            ),
            (
                "http://www.example.net/a",
                "http://www.example.net/a",
                {"count_http": 1, "count_https": 0, "count_www": 1},
            ),
            (
                "https://example.net/a",
                "https://example.net/a",
                {"count_http": 1, "count_https": 1, "count_www": 0},
            ),
            (
                "www.example.net/a",
                "www.example.net/a",
                {"count_http": 0, "count_https": 0, "count_www": 1},
            ),
        ]

        for original_url, model_url, expected_features in cases:
            with self.subTest(original_url=original_url):
                response = _predict_url(original_url, state)

                self.assertEqual(vectorizer.inputs, [model_url])
                self.assertEqual(response.url, original_url)
                self.assertEqual(response.extracted_features, expected_features)

    def test_batch_inference_transforms_and_predicts_all_urls_once(self):
        lexical_names = ["count_http", "count_https", "count_www"]
        state, vectorizer = self._state(lexical_names)
        urls = [
            "https://docs.python.org/3/library/urllib.parse.html",
            " HTTPS://WWW.Example.net/a ",
            "http://updates.example.net/download.exe",
        ]

        responses = _predict_urls(urls, state)

        self.assertEqual([response.url for response in responses], urls)
        self.assertEqual([response.prediction for response in responses], ["benign"] * 3)
        self.assertEqual(
            vectorizer.inputs,
            [
                "https://docs.python.org/3/library/urllib.parse.html",
                "HTTPS://WWW.Example.net/a",
                "http://updates.example.net/download.exe",
            ],
        )
        self.assertEqual(state.model.prediction_calls, 1)
        self.assertTrue(responses[0].trusted_domain_match)
        self.assertEqual(
            responses[0].analysis_note,
            "Verified trusted domain with clean URL structure (hybrid allowlist + ML check passed).",
        )

    def test_prediction_includes_lexical_risk_signals(self):
        state, _ = self._state(["count_http"])
        trusted_url = "https://docs.python.org/3/library/urllib.parse.html"
        trusted_response = _predict_url(trusted_url, state)
        trusted = trusted_response.lexical_signals

        self.assertEqual(trusted.url_length, len(trusted_url))
        self.assertEqual(trusted.hostname_length, len("docs.python.org"))
        self.assertEqual(trusted.subdomain_count, 1)
        self.assertFalse(trusted.has_ip_address)
        self.assertTrue(trusted.trusted_domain_match)
        self.assertTrue(trusted_response.trusted_domain_match)
        self.assertEqual(
            trusted_response.analysis_note,
            "Verified trusted domain with clean URL structure (hybrid allowlist + ML check passed).",
        )
        self.assertEqual(trusted.suspicious_keywords, [])

        suspicious_url = "https://secure-login.example.net/verify?account=123/index.php"
        suspicious_response = _predict_url(suspicious_url, state)
        suspicious = suspicious_response.lexical_signals
        self.assertEqual(suspicious.digit_count, 3)
        self.assertEqual(suspicious.special_char_count, 3)
        self.assertFalse(suspicious.trusted_domain_match)
        self.assertFalse(suspicious_response.trusted_domain_match)
        self.assertIn("does not match the curated allowlist", suspicious_response.analysis_note)
        self.assertEqual(
            suspicious.suspicious_keywords,
            ["login", "verify", "secure", "account", "php"],
        )

        ip_signals = _predict_url(
            "http://192.168.1.10:8080/cmd.exe", state
        ).lexical_signals
        self.assertTrue(ip_signals.has_ip_address)
        self.assertEqual(ip_signals.subdomain_count, 0)
        self.assertEqual(ip_signals.suspicious_keywords, ["cmd", "exe"])

    def test_batch_endpoint_is_exposed_and_legacy_path_remains_available(self):
        paths = {route.path for route in app.routes}

        self.assertIn("/health", paths)
        self.assertIn("/benchmark", paths)
        self.assertIn("/predict/batch", paths)
        self.assertIn("/predict-batch", paths)

    def test_clean_trusted_domains_get_hybrid_override_after_model_inference(self):
        metadata_path = Path(__file__).parents[1] / "ml_file" / "artifacts" / "metadata.json"
        lexical_names = json.loads(metadata_path.read_text(encoding="utf-8"))[
            "lexical_feature_names"
        ]
        state, vectorizer = self._state(
            lexical_names,
            model_probabilities=[[0.05, 0.05, 0.1, 0.8]],
        )

        urls = [
            "https://www.google.com",
            "https://docs.python.org/3/",
        ]
        responses = _predict_urls(urls, state)
        for url, response in zip(urls, responses):
            with self.subTest(url=url):
                self.assertEqual(response.prediction, "benign")
                self.assertEqual(response.confidence, 98.5)
                self.assertEqual(response.probabilities["benign"], 98.5)
                self.assertAlmostEqual(sum(response.probabilities.values()), 100.0)
                self.assertEqual(
                    response.analysis_note,
                    "Verified trusted domain with clean URL structure (hybrid allowlist + ML check passed).",
                )
                self.assertEqual(len(response.extracted_features), 27)
                self.assertTrue(response.trusted_domain_match)
        self.assertEqual(state.model.prediction_calls, 1)
        self.assertEqual(
            vectorizer.inputs,
            urls,
        )

    def test_trusted_domain_matching_does_not_accept_parent_suffix_spoofs(self):
        state, vectorizer = self._state(["count_http"])

        response = _predict_url("https://python.org.attacker.test/docs", state)

        self.assertEqual(response.prediction, "benign")
        self.assertFalse(response.trusted_domain_match)
        self.assertEqual(state.model.prediction_calls, 1)
        self.assertEqual(vectorizer.inputs, ["https://python.org.attacker.test/docs"])

    def test_suspicious_or_executable_trusted_paths_use_model_inference(self):
        lexical_names = ["count_http", "count_https", "count_www"]
        warning_probabilities = [[0.05, 0.05, 0.1, 0.8]]

        for url in (
            "https://example.com/login",
            "https://example.com/download.exe",
            "https://docs.python.org/login",
            "https://www.google.com/signin",
            "https://docs.python.org/password",
            "https://www.google.com/bank",
            "https://docs.python.org/hacked",
            "https://user@example.com/clean",
            "https://docs.python.org/Ab3dE5fG7hJ9kL2mN4pQ6rT8",
            "https://docs.python.org/" + "a" * 100,
            "https://www.usa.gov/download.exe",
            "https://thecanadianencyclopedia.com/login",
            "http://thecanadianencyclopedia.com/download.exe",
        ):
            with self.subTest(url=url):
                state, _ = self._state(lexical_names, warning_probabilities)
                response = _predict_url(url, state)
                self.assertEqual(response.prediction, "phishing")
                self.assertEqual(response.confidence, 80.0)
                self.assertTrue(response.trusted_domain_match)
                self.assertEqual(
                    response.analysis_note,
                    "Trusted root domain, but suspicious URL path/tokens were flagged by the ML model.",
                )
                self.assertEqual(state.model.prediction_calls, 1)

    def test_health_returns_loaded_status(self):
        request = SimpleNamespace(
            app=SimpleNamespace(state=SimpleNamespace(model_loaded=True))
        )

        self.assertEqual(
            health(request),
            {"status": "ok", "model_loaded": True},
        )

    def test_health_returns_503_when_artifacts_are_missing(self):
        async def exercise_missing_artifacts():
            test_app = SimpleNamespace(state=SimpleNamespace())
            with tempfile.TemporaryDirectory() as temp_dir:
                with patch("ml.main.ARTIFACTS_DIR", Path(temp_dir)):
                    async with lifespan(test_app):
                        request = SimpleNamespace(app=test_app)
                        self.assertFalse(test_app.state.model_loaded)
                        with self.assertRaises(HTTPException) as error:
                            health(request)
                        self.assertEqual(error.exception.status_code, 503)

        asyncio.run(exercise_missing_artifacts())

    def test_benchmark_endpoint_serves_metrics_json_and_returns_503_when_missing(self):
        metrics = {"accuracy": 0.9, "class_labels": ["benign", "phishing", "malware", "defacement"]}
        with tempfile.TemporaryDirectory() as temp_dir:
            metrics_path = Path(temp_dir) / "benchmark_metrics.json"
            metrics_path.write_text(json.dumps(metrics), encoding="utf-8")
            with patch("ml.main.BENCHMARK_METRICS_PATH", metrics_path):
                self.assertEqual(get_benchmark(), metrics)

            with patch("ml.main.BENCHMARK_METRICS_PATH", metrics_path.with_name("missing.json")):
                with self.assertRaises(HTTPException) as error:
                    get_benchmark()
                self.assertEqual(error.exception.status_code, 503)

    def test_demo_sample_urls_predict_their_labeled_classes(self):
        metadata = json.loads((ARTIFACTS_DIR / "metadata.json").read_text(encoding="utf-8"))
        scaler = joblib.load(ARTIFACTS_DIR / "scaler_h.joblib")
        state = SimpleNamespace(
            lexical_feature_names=metadata["lexical_feature_names"],
            vectorizer=joblib.load(ARTIFACTS_DIR / "vectorizer.joblib"),
            scaler_h=scaler,
            label_encoder=joblib.load(ARTIFACTS_DIR / "le.joblib"),
            model=joblib.load(ARTIFACTS_DIR / "proposed_model_h.joblib"),
            feature_names=list(scaler.feature_names_in_),
        )
        samples = [
            ("benign", "https://www.google.com"),
            ("benign", "https://docs.python.org/3/"),
            ("benign", "https://example.com"),
            (None, "https://docs.python.org/login"),
            ("phishing", "https://secure-login.example.com/verify?account=demo"),
            ("phishing", "http://signin-account.example.net/verify/login.php"),
            ("malware", "https://updates.example.org/downloads/installer.exe"),
            ("malware", "http://download.example.net/files/setup.exe"),
            ("defacement", "http://www.kultspa.com.test/index.php"),
            ("defacement", "http://demo.example.org/index.php?option=com_user"),
        ]

        responses = _predict_urls([url for _, url in samples], state)

        for (expected_class, url), response in zip(samples, responses):
            with self.subTest(expected_class=expected_class):
                self.assertEqual(
                    response.prediction,
                    max(response.probabilities, key=response.probabilities.get),
                )
                if expected_class is not None:
                    self.assertEqual(response.prediction, expected_class)
                    if url in ("https://www.google.com", "https://docs.python.org/3/"):
                        self.assertEqual(response.confidence, 98.5)
                        self.assertEqual(
                            response.analysis_note,
                            "Verified trusted domain with clean URL structure (hybrid allowlist + ML check passed).",
                        )
                else:
                    self.assertTrue(response.trusted_domain_match)
                    if url == "https://docs.python.org/login":
                        self.assertEqual(
                            response.analysis_note,
                            "Trusted root domain, but suspicious URL path/tokens were flagged by the ML model.",
                        )
                self.assertEqual(response.url, url)
                self.assertEqual(len(response.extracted_features), 27)


if __name__ == "__main__":
    unittest.main()
