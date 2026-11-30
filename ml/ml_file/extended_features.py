"""Extra lexical URL features and token analyser for the proposed MUDS model."""

import re
import math
from collections import Counter

EXTRA_COLUMNS = [
    "url_entropy",
    "host_entropy",
    "digit_ratio",
    "upper_ratio",
    "special_chars",
    "count_slash",
    "count_underscore",
    "count_colon",
    "count_amp",
    "count_tilde",
    "query_length",
    "host_dots",
    "has_port",
    "longest_token",
    "longest_digit_run",
    "n_tokens",
    "has_index_php",
    "has_option_com",
    "has_exe_ext",
    "host_len_raw",
    "has_scheme",
]

_SCHEME = re.compile(r"^[a-zA-Z][a-zA-Z0-9+.-]*://")
_EXE = re.compile(r"\.(exe|zip|rar|apk|bin)\b", re.IGNORECASE)


def _entropy(s):
    """Calculate Shannon entropy for a string."""
    if not s:
        return 0.0

    counts = Counter(s)
    n = len(s)

    return -sum(
        (count / n) * math.log2(count / n)
        for count in counts.values()
    )


def extra_features(url):
    """Extract 21 lexical features from a URL."""
    url = str(url)

    # Remove scheme before extracting the host-like portion.
    without_scheme = _SCHEME.sub("", url, count=1)
    host = re.split(r"[/?#]", without_scheme, maxsplit=1)[0]

    n = max(len(url), 1)
    tokens = re.split(r"[^A-Za-z0-9]+", url)
    digit_runs = re.findall(r"\d+", url)
    query = url.split("?", 1)[1] if "?" in url else ""

    return [
        _entropy(url),
        _entropy(host),
        sum(c.isdigit() for c in url) / n,
        sum(c.isupper() for c in url) / n,
        sum(not c.isalnum() for c in url),
        url.count("/"),
        url.count("_"),
        url.count(":"),
        url.count("&"),
        url.count("~"),
        len(query),
        host.count("."),
        int(bool(re.search(r":\d+", host))),
        max((len(token) for token in tokens), default=0),
        max((len(run) for run in digit_runs), default=0),
        len(tokens),
        int("index.php" in url.lower()),
        int("option=com_" in url.lower()),
        int(bool(_EXE.search(url))),
        len(host),
        int(bool(_SCHEME.match(url))),
    ]


def url_tokens(url):
    """Return URL tokens and adjacent token bigrams."""
    tokens = [
        word
        for word in re.split(r"[^a-z0-9]+", str(url).lower())
        if word
    ]

    bigrams = [
        first + "_" + second
        for first, second in zip(tokens, tokens[1:])
    ]

    return tokens + bigrams
