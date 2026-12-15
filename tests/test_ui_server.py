"""Tests for CandyAI Studio local server (ui/server.py & ui/ai_client.py)."""

import json
import shutil
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from unittest import mock

import sys

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))
if str(REPO_ROOT / "ui") not in sys.path:
    sys.path.insert(0, str(REPO_ROOT / "ui"))

import ai_client
import server as ui_server


class PathSecurityTests(unittest.TestCase):
    def test_blocks_sensitive_and_traversal_paths(self):
        self.assertIsNone(ui_server.resolve_safe_path(".env"))
        self.assertIsNone(ui_server.resolve_safe_path("../.env"))
        self.assertIsNone(ui_server.resolve_safe_path("cv/../../.env"))
        self.assertIsNone(ui_server.resolve_safe_path("CLAUDE.md"))

    def test_allows_expected_asset_and_document_paths(self):
        logo = ui_server.resolve_safe_path("assets/candyai_logo.jpg")
        self.assertIsNotNone(logo)
        self.assertTrue(logo.is_file())


class SlugAndFrontmatterTests(unittest.TestCase):
    def test_archive_slug_single_path_component(self):
        self.assertEqual(
            ui_server.archive_slug("Novo Nordisk A/S", "AI Engineer (ML)"),
            "novo_nordisk_as_ai_engineer_ml",
        )

    def test_split_frontmatter_preserves_header(self):
        fm, body = ui_server.split_frontmatter("---\nframework_version: 1.1.1\n---\n\n# Title\n")
        self.assertIn("framework_version: 1.1.1", fm)
        self.assertTrue(body.startswith("\n# Title"))


class AiClientTests(unittest.TestCase):
    def test_mask_secret_hides_middle(self):
        self.assertEqual(ai_client.mask_secret(""), "")
        self.assertEqual(ai_client.mask_secret("short"), "****")
        self.assertEqual(ai_client.mask_secret("sk-ant-1234567890"), "sk-a...7890")

    def test_env_roundtrip(self):
        tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, tmp, ignore_errors=True)
        env_path = tmp / ".env"
        with mock.patch.object(ai_client, "ENV_PATH", env_path):
            ai_client.save_env_updates({"CANDYAI_PROVIDER": "gemini", "GEMINI_API_KEY": "AIzaSecret1234"})
            parsed = ai_client.read_env_file(env_path)
            self.assertEqual(parsed["CANDYAI_PROVIDER"], "gemini")
            self.assertEqual(parsed["GEMINI_API_KEY"], "AIzaSecret1234")


class HttpServerIntegrationTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, ignore_errors=True)
        self.tracker = self.tmp / "job_search_tracker.csv"
        self.seen = self.tmp / "job_scraper" / "seen_jobs.json"
        self.patchers = [
            mock.patch.object(ui_server, "TRACKER_PATH", self.tracker),
            mock.patch.object(ui_server, "SEEN_JOBS_PATH", self.seen),
        ]
        for p in self.patchers:
            p.start()
            self.addCleanup(p.stop)

        self.srv = ui_server.create_server("127.0.0.1", 0)
        self.port = self.srv.server_address[1]
        self.thread = threading.Thread(target=self.srv.serve_forever, daemon=True)
        self.thread.start()
        self.addCleanup(self.srv.server_close)
        self.addCleanup(self.srv.shutdown)

    def _req(self, path: str, payload: dict | None = None) -> tuple[int, dict]:
        url = f"http://127.0.0.1:{self.port}{path}"
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        headers = {"Content-Type": "application/json"} if data is not None else {}
        req = urllib.request.Request(url, data=data, headers=headers, method="POST" if data is not None else "GET")
        try:
            with urllib.request.urlopen(req, timeout=5) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            return exc.code, json.loads(exc.read().decode("utf-8"))

    def test_health_and_portals_endpoints(self):
        status, health = self._req("/api/health")
        self.assertEqual(status, 200)
        self.assertEqual(health["status"], "ok")
        self.assertIn("tools", health)

        status, portals = self._req("/api/portals")
        self.assertEqual(status, 200)
        names = [p["name"] for p in portals["portals"]]
        self.assertIn("freehire-search", names)
        self.assertIn("linkedin-search", names)

    def test_tracker_upsert_writes_14_column_csv(self):
        status, res = self._req(
            "/api/tracker",
            {"company": "Acme AI", "role": "ML Engineer", "status": "drafted", "fit_rating": "88"},
        )
        self.assertEqual(status, 200)
        self.assertEqual(res["row"]["company"], "Acme AI")

        header = self.tracker.read_text(encoding="utf-8").splitlines()[0].split(",")
        self.assertEqual(header, ui_server.TRACKER_COLUMNS)

        # Updating open row keeps single row
        self._req(
            "/api/tracker",
            {"company": "Acme AI", "role": "ML Engineer", "status": "applied", "fit_rating": "88"},
        )
        status, listed = self._req("/api/tracker")
        self.assertEqual(status, 200)
        self.assertEqual(len(listed["rows"]), 1)
        self.assertEqual(listed["rows"][0]["status"], "applied")

    def test_file_endpoint_blocks_env(self):
        url = f"http://127.0.0.1:{self.port}/api/file?path=.env"
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            urllib.request.urlopen(url, timeout=5)
        try:
            self.assertEqual(ctx.exception.code, 404)
        finally:
            ctx.exception.close()


if __name__ == "__main__":
    unittest.main()
