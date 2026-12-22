import contextlib
import datetime as dt
import io
import json
import os
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parent.parent))
import refresh  # noqa: E402


class Fake(BaseHTTPRequestHandler):
    """Answers like Umami (self-hosted and cloud) and Plausible."""
    def reply(self, body, code=200):
        self.send_response(code)
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if self.path == "/api/auth/login":
            return self.reply({"token": "T"} if body["password"] == "pw" else {}, 200 if body["password"] == "pw" else 401)
        if self.path == "/api/v2/query" and self.headers["Authorization"] == "Bearer key":
            start, end = map(dt.date.fromisoformat, body["date_range"])
            assert (end - start).days == 29
            return self.reply({"results": [{"metrics": [70 if end == dt.date.today() else 50], "dimensions": []}]})
        self.reply({}, 401)

    def do_GET(self):
        if self.headers.get("Authorization") != "Bearer T" and self.headers.get("x-umami-api-key") != "key":
            return self.reply({}, 401)
        self.reply({"visitors": {"value": 7}} if "/stats" in self.path else {"data": [{"id": "1", "domain": "www.a.example"}, {"id": "2", "domain": "other.example"}]})

    def log_message(self, *args):
        pass


class Refresh(unittest.TestCase):
    def setUp(self):
        self.dir = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.server = HTTPServer(("127.0.0.1", 0), Fake)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.url = f"http://127.0.0.1:{self.server.server_port}"

    def run_it(self, config, speed=(True, 100), size=5, when=("2020-01-01", "2030-01-01"), look=("inn", ["menu"]), **env):
        (self.dir / "c.json").write_text(json.dumps(config) if isinstance(config, dict) else config)
        out = self.dir / "map-data.js"
        with mock.patch.multiple(refresh, response=lambda d: speed, pages=lambda d: size, dates=lambda d: when, home=lambda d: look), mock.patch.dict(os.environ, env), \
                mock.patch.object(sys, "argv", ["refresh.py", "--config", str(self.dir / "c.json"), "--out", str(out)]), contextlib.redirect_stdout(io.StringIO()):
            refresh.main()
        return refresh.load(out)

    def test_same_day_replaces_and_failed_lookups_keep_old_values(self):
        self.run_it({"domains": ["A.example"]})
        days = self.run_it({"domains": ["a.example"]}, size=None, when=(None, None))
        self.assertEqual(len(days), 1)
        self.assertEqual([days[0]["domains"]["a.example"][k] for k in ("pages", "created", "expires", "visitors")], [5, "2020-01-01", "2030-01-01", None])

    def test_a_land_stays_once_the_site_has_said_what_it_is(self):
        land = lambda days: days[-1]["domains"]["a.example"]["land"]
        config = {"domains": ["a.example"]}
        self.assertEqual(land(self.run_it(config, look=("farm", []))), "farm")  # only a guess, so it may change
        self.assertEqual(land(self.run_it(config, look=("inn", ["menu"]))), "inn")
        self.assertEqual(land(self.run_it(config, look=("market", ["shop"]))), "inn")
        self.assertEqual(land(self.run_it(config, look=(None, []))), "inn")

    def test_umami_and_plausible(self):
        both = {"domains": ["a.example", "b.example"]}
        for kind, env, want in [({"type": "umami", "url": self.url, "username": "u"}, {"UMAMI_PASSWORD": "pw"}, (7, 7)),
                                ({"type": "umami", "url": self.url}, {"UMAMI_API_KEY": "key"}, (7, 7)),
                                ({"type": "plausible", "url": self.url, "sites": ["a.example"]}, {"PLAUSIBLE_API_KEY": "key"}, (70, 50))]:
            with self.subTest(kind):
                row = self.run_it({**both, "analytics": kind}, **env)[-1]["domains"]
                self.assertEqual((row["a.example"]["visitors"], row["a.example"]["before"]), want)
                self.assertIsNone(row["b.example"]["visitors"])

    def test_failures_write_nothing(self):
        for config, more in [({"domains": ["a.example"], "analytics": {"type": "umami", "url": self.url, "username": "u"}}, {"UMAMI_PASSWORD": "bad"}),
                             ({"domains": ["a.example"]}, {"speed": (False, None)}), ({"domains": []}, {}), ("{", {}),
                             ({"domains": ["https://a.example/x"]}, {}), ({"domains": ["-oX.example"]}, {}), ({"domains": ["a.example", "www.a.example"]}, {}),
                             ({"domains": [{"domain": "a.example", "land": "moon"}]}, {}), ({"domains": ["a.example"], "analytics": {"type": "x"}}, {})]:
            with self.subTest(config), self.assertRaises(SystemExit) as stop:
                self.run_it(config, **more)
            self.assertIsInstance(stop.exception.code, str)
            self.assertFalse((self.dir / "map-data.js").exists())


if __name__ == "__main__":
    unittest.main()
