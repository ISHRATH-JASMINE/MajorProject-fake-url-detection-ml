import json
from pathlib import Path
import unittest
from types import SimpleNamespace

import joblib
import numpy as np

from ml.main import ARTIFACTS_DIR, _predict_url, _predict_urls, app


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

    def predict_proba(self, features):
        self.prediction_calls += 1
        return np.tile(np.array([[0.7, 0.1, 0.1, 0.1]]), (features.shape[0], 1))


class FakeLabelEncoder:
    def inverse_transform(self, values):
        return np.array(["benign", "defacement", "malware", "phishing"])[values]


class FeatureParityTests(unittest.TestCase):
    def _state(self, lexical_names):
        vectorizer = FakeVectorizer()
        model = FakeModel()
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

    def test_batch_inference_transforms_and_predicts_non_trusted_urls_once(self):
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
            ["HTTPS://WWW.Example.net/a", "http://updates.example.net/download.exe"],
        )
        self.assertEqual(state.model.prediction_calls, 1)

    def test_prediction_includes_lexical_risk_signals(self):
        state, _ = self._state(["count_http"])
        trusted_url = "https://docs.python.org/3/library/urllib.parse.html"
        trusted = _predict_url(trusted_url, state).lexical_signals

        self.assertEqual(trusted.url_length, len(trusted_url))
        self.assertEqual(trusted.hostname_length, len("docs.python.org"))
        self.assertEqual(trusted.subdomain_count, 1)
        self.assertFalse(trusted.has_ip_address)
        self.assertTrue(trusted.trusted_domain_match)
        self.assertEqual(trusted.suspicious_keywords, [])

        suspicious_url = "https://secure-login.example.net/verify?account=123/index.php"
        suspicious = _predict_url(suspicious_url, state).lexical_signals
        self.assertEqual(suspicious.digit_count, 3)
        self.assertEqual(suspicious.special_char_count, 3)
        self.assertFalse(suspicious.trusted_domain_match)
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

        self.assertIn("/predict/batch", paths)
        self.assertIn("/predict-batch", paths)

    def test_trusted_domain_returns_benign_with_all_27_features_without_model_inference(self):
        metadata_path = Path(__file__).parents[1] / "ml_file" / "artifacts" / "metadata.json"
        lexical_names = json.loads(metadata_path.read_text(encoding="utf-8"))[
            "lexical_feature_names"
        ]
        state, vectorizer = self._state(lexical_names)

        urls = [
            "https://www.example.com/about",
            "https://docs.python.org/3/library/urllib.parse.html",
            "https://en.wikipedia.org/wiki/URL",
            "https://library.harvard.edu/",
            "https://www.usa.gov/",
            "http://thecanadianencyclopedia.com/index.cfm?PgNm=TCE&Params=A1ARTA0000148",
        ]
        for url in urls:
            with self.subTest(url=url):
                response = _predict_url(url, state)

                self.assertEqual(response.prediction, "benign")
                self.assertEqual(response.confidence, 100.0)
                self.assertEqual(response.probabilities["benign"], 100.0)
                self.assertEqual(len(response.extracted_features), 27)
        self.assertEqual(state.model.prediction_calls, 0)
        self.assertIsNone(vectorizer.inputs)

    def test_trusted_domain_matching_does_not_accept_parent_suffix_spoofs(self):
        state, vectorizer = self._state(["count_http"])

        response = _predict_url("https://python.org.attacker.test/docs", state)

        self.assertEqual(response.prediction, "benign")
        self.assertEqual(state.model.prediction_calls, 1)
        self.assertEqual(vectorizer.inputs, ["https://python.org.attacker.test/docs"])

    def test_suspicious_or_executable_trusted_paths_use_model_inference(self):
        lexical_names = ["count_http", "count_https", "count_www"]
        state, _ = self._state(lexical_names)

        for url in (
            "https://example.com/login",
            "https://example.com/download.exe",
            "https://docs.python.org/login",
            "https://www.usa.gov/download.exe",
            "https://thecanadianencyclopedia.com/login",
            "http://thecanadianencyclopedia.com/download.exe",
        ):
            with self.subTest(url=url):
                state, _ = self._state(lexical_names)
                response = _predict_url(url, state)
                self.assertEqual(response.prediction, "benign")
                self.assertEqual(state.model.prediction_calls, 1)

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
            ("benign", "https://example.com"),
            ("benign", "https://docs.python.org/3/library/urllib.parse.html"),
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
                self.assertEqual(response.prediction, expected_class)
                self.assertEqual(response.url, url)
                self.assertEqual(len(response.extracted_features), 27)


if __name__ == "__main__":
    unittest.main()
