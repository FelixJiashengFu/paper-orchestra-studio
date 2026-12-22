"""Read-only desktop preflight using the same model rules as paper_writing_cli.

No login, ping, provider request or generation. Return stable reasons, never
environment values, model references or exception strings, to the desktop.
"""
from __future__ import annotations

import argparse
import contextlib
import io
import json
import os
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def check(models: list[str]) -> dict:
    from utils.agent_cli_utils import AGENT_CLIS, find_cli
    from utils.llm_backend_utils import credential_problems, has_any_llm_credentials
    from utils.providers import CLI_KIND, get_provider, host_agent, host_agent_strict

    requested_auto = os.getenv("PO_HOST_AGENT", "").strip().lower() == "auto"
    name = host_agent()
    host = get_provider(name) if name else None
    subscription = bool(host and host.kind == CLI_KIND)
    result = {
        "status": "configured",
        "agent": (name if name in AGENT_CLIS else "custom") if subscription else "",
        "strict": subscription and host_agent_strict(),
        "autoFallback": requested_auto and not subscription,
    }
    if name and not subscription:
        result["status"] = "unknownAgent"
    elif subscription and not find_cli(name):
        result["status"] = "missingCli"
    elif all(m.strip().lower() in ("", "auto") for m in models) and not has_any_llm_credentials():
        result["status"] = "noProvider"
    else:
        issues = credential_problems(models)
        if issues:
            result["status"] = "missingCli" if any("CLI is not installed" in s for s in issues) else "credentials"
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", action="append")
    args = parser.parse_args()
    try:
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            report = check(args.model or ["auto"])
    except ImportError:
        report = {"status": "dependencies"}
    except (ValueError, RuntimeError, OSError, KeyError):
        report = {"status": "configuration"}
    print(json.dumps(report, ensure_ascii=True))


if __name__ == "__main__":
    main()
