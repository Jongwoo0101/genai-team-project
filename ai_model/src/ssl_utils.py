from __future__ import annotations

import os
import ssl
from typing import Optional


def get_ca_bundle_path() -> Optional[str]:
    """Return the certifi CA bundle path when installed."""
    try:
        import certifi

        return certifi.where()
    except ImportError:
        return None


def get_ssl_context() -> ssl.SSLContext:
    """Create a verified TLS SSLContext backed by certifi when available."""
    cafile = get_ca_bundle_path()
    if cafile:
        return ssl.create_default_context(cafile=cafile)
    return ssl.create_default_context()


def configure_ca_bundle() -> Optional[str]:
    """Configure standard CA bundle env vars using certifi without disabling TLS verification."""
    cafile = get_ca_bundle_path()
    if cafile:
        os.environ.setdefault("SSL_CERT_FILE", cafile)
        os.environ.setdefault("REQUESTS_CA_BUNDLE", cafile)
    return cafile
