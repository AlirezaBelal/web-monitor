import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from web_monitor import MonitorError, SnapshotStore


class FinalStateTests(unittest.TestCase):
    def test_second_process_is_excluded(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "state.json"
            store = SnapshotStore(str(path))
            probe = """import sys
from web_monitor import MonitorError, SnapshotStore
try:
    with SnapshotStore(sys.argv[1]).transaction():
        pass
except MonitorError:
    raise SystemExit(2)
"""
            with store.transaction():
                result = subprocess.run([sys.executable, "-c", probe, str(path)], check=False)
                self.assertEqual(result.returncode, 2)
            subprocess.run([sys.executable, "-c", probe, str(path)], check=True)

    def test_redirected_parent_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory).resolve()
            target = root / "target"
            target.mkdir()
            redirect = root / "redirect"
            try:
                redirect.symlink_to(target, target_is_directory=True)
            except OSError as error:
                self.skipTest(f"Environment disallows creating a test symlink: {error.winerror if os.name == 'nt' else error.errno}")
            store = SnapshotStore(str(redirect / "state.json"))
            with self.assertRaisesRegex(MonitorError, "must not redirect"):
                with store.transaction():
                    self.fail("A redirected state directory was accepted")
            self.assertEqual(list(target.iterdir()), [])
