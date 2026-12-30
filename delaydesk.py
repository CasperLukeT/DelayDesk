"""Start the optional DelayDesk services with Docker Compose."""

import argparse
import json
import os
import secrets
import subprocess
import sys
import tempfile
from functools import partial
from pathlib import Path

from api import ASSISTANT_MODEL

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / "web/public"


def docker(*args, capture=False):
    try:
        return subprocess.run(
            ["docker", *args], cwd=ROOT, check=True, stdout=subprocess.PIPE if capture else None,
        ).stdout
    except FileNotFoundError:
        raise RuntimeError("Docker is missing. Install Docker with Compose and start it first.") from None


def configure_database(config):
    if config["services"]["postgres"]["environment"]["POSTGRES_PASSWORD"]:
        return
    env = ROOT / ".env"
    custom_env = os.getenv("COMPOSE_ENV_FILES") or os.getenv("COMPOSE_DISABLE_ENV_FILE", "").lower() in {"1", "true"}
    if env.exists() or custom_env or "DELAYDESK_DB_PASSWORD" in os.environ:
        raise RuntimeError("Set DELAYDESK_DB_PASSWORD in your existing .env file or shell.")
    volume = config["volumes"]["warehouse_data"]["name"]
    names = docker("volume", "ls", "--filter", f"name={volume}", "--quiet", capture=True)
    if volume in names.decode().splitlines():
        raise RuntimeError("The database already exists. Restore its original DELAYDESK_DB_PASSWORD.")
    fd = os.open(env, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as file:
        file.write(f"DELAYDESK_DB_PASSWORD={secrets.token_hex(32)}\n")
    print("Created .env. Keep it private and retain it with your database.", flush=True)


def prepare_model(compose):
    compose("up", "--wait", "--wait-timeout", "90", "ollama")
    ollama = partial(compose, "exec", "-T", "ollama", "ollama")
    installed = ollama("list", capture=True).decode().splitlines()
    if ASSISTANT_MODEL not in {line.split()[0] for line in installed if line.strip()}:
        print(f"Downloading {ASSISTANT_MODEL} (about 2.5 GB).", flush=True)
        ollama("pull", ASSISTANT_MODEL)


def build_warehouse(compose, write):
    compose("run", "--rm", "--build", "-T", "warehouse")
    changed = {}
    for name in ("segments", "monitor"):
        report = compose(
            "run", "--rm", "--no-deps", "-T", "warehouse", "python", f"export_{name}.py",
            capture=True,
        )
        report = report.rstrip(b"\r\n") + b"\n"
        payload = json.loads(report)
        if not isinstance(payload, dict) or not payload:
            raise RuntimeError(f"Empty or invalid {name} report.")
        target = PUBLIC / f"{name}.json"
        if not target.is_file() or target.read_bytes() != report:
            changed[target] = report
    if not changed:
        print("Both dashboard reports match the warehouse.")
        return
    if not write:
        files = ", ".join(path.name for path in changed)
        raise RuntimeError(f"Reports differ ({files}). Run python delaydesk.py warehouse --write to refresh.")
    # Finish both exports before replacing any file. Keep the original UTF-8 bytes on Windows.
    with tempfile.TemporaryDirectory(dir=PUBLIC) as temp:
        for path, report in changed.items():
            (Path(temp) / path.name).write_bytes(report)
        for path in changed:
            (Path(temp) / path.name).replace(path)
            print(f"Updated web/public/{path.name}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="profile", required=True)
    warehouse = commands.add_parser("warehouse", help="Build the dbt models and compare both dashboard reports")
    warehouse.add_argument("--write", action="store_true", help="Replace dashboard reports that changed")
    commands.add_parser("search", help="Start semantic search with MiniLM and PostgreSQL")
    commands.add_parser("assistant", help="Start local Q&A with Ollama and Qwen (2.5 GB on first use)")
    args = parser.parse_args()
    compose = partial(docker, "compose", "--profile", args.profile)
    config = json.loads(compose("config", "--format", "json", capture=True))
    configure_database(config)
    if args.profile == "warehouse":
        build_warehouse(compose, args.write)
        print("Open SQL with docker compose --profile warehouse exec postgres psql -U delaydesk -d delaydesk")
        return
    if args.profile == "assistant":
        prepare_model(compose)
    compose("up", "--build", "--wait", "--wait-timeout", "180", args.profile)
    port = config["services"][args.profile]["ports"][0]["published"]
    page = "assistant" if args.profile == "assistant" else "playbook"
    print(f"Open http://127.0.0.1:{port}/#{page}")


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError:
        sys.exit("Docker could not complete the command. Check the message above and try again.")
    except (OSError, RuntimeError, ValueError) as error:
        sys.exit(str(error))
