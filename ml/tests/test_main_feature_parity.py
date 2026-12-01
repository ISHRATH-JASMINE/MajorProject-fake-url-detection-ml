import json
from pathlib import Path
import unittest
from types import SimpleNamespace

import joblib
import numpy as np

from ml.main import ARTIFACTS_DIR, _predict_url


class FakeSparseMatrix:
    def toarray(self):
        return np.zeros((1, 60))


class FakeVectorizer:
    def __init__(self):
        self.inputs = None

    def transform(self, urls):
        self.inputs = urls
        return FakeSparseMatrix()


class FakeScaler:
    def transform(self, features):
        return features.to_numpy()


class FakeModel:
    classes_ = np.array([0, 1, 2, 3])
    prediction_calls = 0

    def predict_proba(self, features):
        self.prediction_calls += 1
        return np.array([[0.7, 0.1, 0.1, 0.1]])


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

    def test_trusted_domain_returns_benign_with_all_27_features_without_model_inference(self):
        metadata_path = Path(__file__).parents[1] / "ml_file" / "artifacts" / "metadata.json"
        lexical_names = json.loads(metadata_path.read_text(encoding="utf-8"))[
            "lexical_feature_names"
        ]
        state, vectorizer = self._state(lexical_names)

        response = _predict_url("https://www.example.com/about", state)

        self.assertEqual(response.prediction, "benign")
        self.assertEqual(response.confidence, 100.0)
        self.assertEqual(response.probabilities["benign"], 100.0)
        self.assertEqual(len(response.extracted_features), 27)
        self.assertEqual(state.model.prediction_calls, 0)
        self.assertIsNone(vectorizer.inputs)

    def test_suspicious_or_executable_trusted_paths_use_model_inference(self):
        lexical_names = ["count_http", "count_https", "count_www"]
        state, _ = self._state(lexical_names)

        for url in (
            "https://example.com/login",
            "https://example.com/download.exe",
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
        samples = {
            "benign": "https://example.com",
            "phishing": "https://secure-login.example.com/verify?account=demo",
            "malware": "https://updates.example.org/downloads/installer.exe",
            "defacement": "http://www.kultspa.com.test/index.php",
        }

        for expected_class, url in samples.items():
            with self.subTest(expected_class=expected_class):
                response = _predict_url(url, state)
                self.assertEqual(response.prediction, expected_class)
                self.assertEqual(len(response.extracted_features), 27)


if __name__ == "__main__":
    unittest.main()
