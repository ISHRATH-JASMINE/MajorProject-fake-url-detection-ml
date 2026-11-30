"""URL feature extraction for MUDS (21 features, Table 6 of Li & Dib 2024)."""
import re
import ipaddress
from urllib.parse import urlparse

FEATURE_COLUMNS = [
    'use_of_ip', 'abnormal_url', 'count.', 'count-www', 'count@', 'count_dir',
    'count_embed_domian', 'short_url', 'count-https', 'count-http', 'count%',
    'count?', 'count-', 'count=', 'url_length', 'hostname_length', 'sus_url',
    'fd_length', 'tld_length', 'count-digits', 'count-letters',
]

SHORTENERS = {
    'bit.ly', 'goo.gl', 'shorte.st', 'go2l.ink', 'x.co', 'ow.ly', 't.co', 'tinyurl.com',
    'tr.im', 'is.gd', 'cli.gs', 'yfrog.com', 'migre.me', 'ff.im', 'tiny.cc', 'url4.eu',
    'twit.ac', 'su.pr', 'twurl.nl', 'snipurl.com', 'short.to', 'budurl.com', 'ping.fm',
    'post.ly', 'just.as', 'bkite.com', 'snipr.com', 'fic.kr', 'loopt.us', 'doiop.com',
    'to.ly', 'mply.st', 'ipper.ws', 'yep.it', 'starturl.com', 'recent.link',
}
_SCHEME   = re.compile(r'^[a-zA-Z][a-zA-Z0-9+.\-]*://')
_HEX_IP   = re.compile(r'^(?:0x[0-9a-f]{1,2}\.){3}0x[0-9a-f]{1,2}$', re.I)
_SUSPECT  = re.compile(r'paypal|login|signin|bank|account|update|free|bonus|ebay|isaton', re.I)


def _host_candidate(url):
    """Host part of a URL, also for scheme-less URLs (urlparse cannot handle those)."""
    s = _SCHEME.sub('', url, count=1)
    s = re.split(r'[/?#]', s, maxsplit=1)[0]
    s = s.rsplit('@', 1)[-1]
    if s.startswith('['):                       # [IPv6]:port
        return s[1:].split(']')[0]
    return s.split(':')[0]


def use_of_ip(url):
    host = _host_candidate(url)
    try:
        ipaddress.ip_address(host)
        return 1
    except ValueError:
        return 1 if _HEX_IP.match(host) else 0


def shortening_service(url):
    host = _host_candidate(url).lower()
    if host.startswith('www.'):
        host = host[4:]
    return 1 if host in SHORTENERS else 0


def extract_features(url):
    url = str(url)
    try:
        p = urlparse(url)
        hostname = p.hostname
        netloc, path = p.netloc, p.path
    except ValueError:                           # malformed URL (e.g. broken IPv6 bracket)
        hostname, netloc, path = None, '', ''

    parts = path.split('/')
    host = hostname or ''
    return {
        'use_of_ip'         : use_of_ip(url),
        # paper's definition: hostname was parsed AND appears in the URL string
        'abnormal_url'      : int(hostname is not None and re.search(re.escape(hostname), url, re.I) is not None),
        'count.'            : url.count('.'),
        'count-www'         : url.count('www'),
        'count@'            : url.count('@'),
        'count_dir'         : path.count('/'),
        'count_embed_domian': path.count('//'),
        'short_url'         : shortening_service(url),
        'count-https'       : url.count('https'),
        'count-http'        : url.count('http'),
        'count%'            : url.count('%'),
        'count?'            : url.count('?'),
        'count-'            : url.count('-'),
        'count='            : url.count('='),
        'url_length'        : len(url),
        'hostname_length'   : len(netloc),
        'sus_url'           : 1 if _SUSPECT.search(url) else 0,
        'fd_length'         : len(parts[1]) if len(parts) > 1 else 0,
        'tld_length'        : len(host.rsplit('.', 1)[-1]) if '.' in host else 0,
        'count-digits'      : sum(ch.isdigit() for ch in url),
        'count-letters'     : sum(ch.isalpha() for ch in url),
    }
