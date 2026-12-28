import ssl
import unittest
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from src.ssl_utils import get_ssl_context


class SslUtilsTest(unittest.TestCase):
    def test_ssl_context_enforces_certificate_verification(self):
        ctx = get_ssl_context()
        self.assertEqual(ctx.verify_mode, ssl.CERT_REQUIRED)
        self.assertTrue(ctx.check_hostname)

    def test_server_does_not_bypass_global_tls_verification(self):
        server_source = (Path(__file__).resolve().parents[1] / "server.py").read_text(encoding="utf-8")
        self.assertNotIn("_create_unverified_context", server_source)


if __name__ == "__main__":
    unittest.main()
