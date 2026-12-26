"""Helpers shared by the plugin tests, which also run on Python 3.9 (the interpreter macOS ships)."""

from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from platforms import TempDir  # noqa: E402, F401
