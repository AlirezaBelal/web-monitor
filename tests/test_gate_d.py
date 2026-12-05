import json
import tempfile
import threading
import unittest
from email.utils import formatdate
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

from web_monitor import MonitorConfig, MonitorError, SnapshotStore, WebMonitor


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        self.server.hits += 1
        status, headers, body = self.server.scenarios.pop(0)
        self.send_response(status)
        for key, value in headers.items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(body)


class ReliabilityTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.state = Path(folder.name) / "state.json"
        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        server.hits = 0
        server.scenarios = []
        self.server = server
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.config = MonitorConfig(
            f"http://127.0.0.1:{server.server_port}/", "main",
            state_file=str(self.state), max_attempts=3, backoff_seconds=0,
        )
        self.notifications = []

    def monitor(self):
        monitor = WebMonitor(self.config, notifier=lambda *event: self.notifications.append(event))
        self.addCleanup(monitor.close)
        return monitor

    def test_unknown_version_is_unchanged(self):
        data = json.dumps({"version": 999, "sha256": "a" * 64}).encode()
        self.state.write_bytes(data)
        with self.assertRaisesRegex(MonitorError, "version is unsupported"):
            self.monitor().check_once()
        self.assertEqual(self.state.read_bytes(), data)
        self.assertEqual(self.server.hits, 0)
        self.assertEqual(self.notifications, [])

    def test_retry_after_restarts_and_does_not_block_other_targets(self):
        self.server.scenarios.append((429, {"Retry-After": "60"}, b""))
        with self.assertRaisesRegex(MonitorError, "status 429"):
            self.monitor().check_once()
        with self.assertRaisesRegex(MonitorError, "deferred"):
            self.monitor().check_once()
        self.assertEqual(self.server.hits, 1)
        self.assertFalse(self.state.exists())
        self.assertEqual(self.notifications, [])

    def test_http_date_and_invalid_retry_after(self):
        with patch("web_monitor.time.time", return_value=6000):
            self.assertEqual(WebMonitor._retry_after_seconds(formatdate(6060, usegmt=True)), 60)
            self.assertEqual(WebMonitor._retry_after_seconds(formatdate(5999, usegmt=True)), 0)
        self.assertIsNone(WebMonitor._retry_after_seconds("-1"))
        self.assertGreater(WebMonitor._retry_after_seconds("9" * 5000), 86400)

    def test_incomplete_response_retries_without_early_commit(self):
        self.server.scenarios.extend([
            (200, {"Content-Length": "120"}, b"<main>short</main>"),
            (200, {}, b"<main>full</main>"),
        ])
        self.assertEqual(self.monitor().check_once().status, "baseline")
        self.assertEqual(self.server.hits, 2)
        self.assertEqual(self.notifications, [])

    def test_unsupported_mime(self):
        self.server.scenarios.append((200, {"Content-Type": "application/json"}, b"<main>x</main>"))
        with self.assertRaisesRegex(MonitorError, "media type"):
            self.monitor().check_once()
        self.assertFalse(self.state.exists())

    def test_invalid_length(self):
        self.server.scenarios.append((200, {"Content-Length": "invalid"}, b"<main>x</main>"))
        with self.assertRaisesRegex(MonitorError, "Content-Length"):
            self.monitor().check_once()
        self.assertFalse(self.state.exists())

    def test_independent_writer_lock(self):
        store = SnapshotStore(str(self.state))
        with store.transaction():
            with self.assertRaisesRegex(MonitorError, "acquire"):
                with SnapshotStore(str(self.state)).transaction():
                    self.fail("parallel writer acquired the lock")
        with store.transaction():
            store.save_digest("a" * 64)
        self.assertEqual(store.load_digest(), "a" * 64)
