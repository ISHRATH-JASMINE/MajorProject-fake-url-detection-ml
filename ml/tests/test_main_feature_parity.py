import unittest
from types import SimpleNamespace

import numpy as np

from ml.main import _predict_url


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

    def predict_proba(self, features):
        return np.array([[0.7, 0.1, 0.1, 0.1]])


class FakeLabelEncoder:
    def inverse_transform(self, values):
        return np.array(["benign", "defacement", "malware", "phishing"])[values]


class FeatureParityTests(unittest.TestCase):
    def test_inference_matches_training_url_normalization_and_case_counts(self):
        vectorizer = FakeVectorizer()
        lexical_names = ["count_http", "count_https", "count_www"]
        state = SimpleNamespace(
            lexical_feature_names=lexical_names,
            vectorizer=vectorizer,
            scaler_h=FakeScaler(),
            feature_names=lexical_names + [f"tfidf_{i}" for i in range(60)],
            model=FakeModel(),
            label_encoder=FakeLabelEncoder(),
        )

        response = _predict_url(" HTTPS://WWW.Example.com/a ", state)

        self.assertEqual(vectorizer.inputs, ["HTTPS://WWW.Example.com/a"])
        self.assertEqual(response.url, " HTTPS://WWW.Example.com/a ")
        self.assertEqual(
            response.extracted_features,
            {"count_http": 1, "count_https": 1, "count_www": 1},
        )


if __name__ == "__main__":
    unittest.main()
