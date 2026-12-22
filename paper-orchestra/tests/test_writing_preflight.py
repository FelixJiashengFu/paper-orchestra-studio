"""Only local configuration is inspected. No CLI execution or model requests."""
from __future__ import annotations

import json
import os
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))

from fake_llm_server import IsolatedEnv
from tools.check_writing import check


class PreflightTests(unittest.TestCase):
    def setUp(self):
        self.env = IsolatedEnv(["PO_HOST_AGENT", "PO_HOST_AGENT_STRICT", "PO_HOST_PLATFORM", "PO_AUTO_MODEL"])
        self.env.__enter__()
        self.addCleanup(self.env.__exit__, None, None, None)

    def test_missing_key_and_explicit_local_model(self):
        self.assertEqual(check(["auto"])["status"], "noProvider")
        self.assertEqual(check(["openai:gpt-4.1"])["status"], "credentials")
        self.assertEqual(check(["ollama:local-model"])["status"], "configured")

    def test_installed_cli_does_not_need_a_key_or_execute_during_review(self):
        os.environ["PO_HOST_AGENT"] = "codex"
        with patch("utils.agent_cli_utils.find_cli", return_value="test"), \
             patch("utils.llm_backend_utils.find_cli", return_value="test"), \
             patch("subprocess.run", side_effect=AssertionError):
            result = check(["auto"])
        self.assertEqual(result, {"status":"configured", "agent":"codex","strict":True,"autoFallback":False})
        with patch("utils.agent_cli_utils.find_cli", return_value=""):
            self.assertEqual(check(["auto"])["status"], "missingCli")

    def test_auto_with_no_cli_reports_billing_fallback_and_no_literal_key(self):
        secret = "sk-test-not-a-credential"
        os.environ.update(PO_HOST_AGENT="auto", OPENAI_API_KEY=secret)
        with patch("utils.providers._auto_host_agent", return_value=""), \
             patch("subprocess.run", side_effect=AssertionError):
            result = check(["openai:gpt-4.1"])
        self.assertTrue(result["autoFallback"])
        self.assertEqual(result["status"], "configured")
        self.assertNotIn(secret, json.dumps(result))

    def test_unknown_agent_value_is_not_echoed(self):
        os.environ["PO_HOST_AGENT"] = "unknown-provider-do-not-echo"
        result = check(["auto"])
        self.assertEqual(result["status"], "unknownAgent")
        self.assertNotIn(os.environ["PO_HOST_AGENT"], json.dumps(result))
