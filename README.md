# <img src="assets/signal-ledger.svg" width="40" height="40" alt=""> <bdi dir="rtl">رصدبان</bdi> | <bdi dir="ltr">Signal Ledger</bdi>

[![CI](https://github.com/AlirezaBelal/web-monitor/actions/workflows/ci.yml/badge.svg)](https://github.com/AlirezaBelal/web-monitor/actions/workflows/ci.yml)

Run this Python service on your computer or server to watch selected content on pages you are authorized to monitor. Follow changes to documentation, notices, or other static HTML without keeping a copy of the page.

- Configure multiple independent targets and CSS selectors. Compare selected text or HTML using SHA-256 digests.
- Get console, optional desktop, Webhook, or Telegram notifications. A successful first observation records a baseline silently.
- Use bounded retries and backoff. A valid Retry-After on HTTP 429 or 503 defers that target without holding up later targets.
- Run in Python 3.10–3.14, Docker, or systemd. The optional health report records local status without scraped content.

## Quick start

Download the source from [GitHub Releases](https://github.com/AlirezaBelal/web-monitor/releases) or clone the repository. Open a terminal in the source directory.

**Windows PowerShell**

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe scripts/create_loopback.py
.\.venv\Scripts\python.exe -m http.server 8000 --bind 127.0.0.1 --directory signal-ledger-demo/demo
```

**Linux and macOS**

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python scripts/create_loopback.py
python -m http.server 8000 --bind 127.0.0.1 --directory signal-ledger-demo/demo
```

The exercise creates a new `signal-ledger-demo` directory and leaves existing files intact. If it already exists, use a fresh checkout directory for a new exercise.

In a second terminal at the repository root, activate the same environment on Linux/macOS or substitute `.venv\Scripts\python.exe` for `python` on Windows.

```sh
python main.py --config signal-ledger-demo/config.json --validate-config
python main.py --config signal-ledger-demo/config.json --once
```

Validation checks configuration offline. The first run prints `baseline`. A second run prints `unchanged`. Edit the content inside `<main>` in the generated page and run again to see `changed` and a console notification. For continuous polling, omit `--once` and use Ctrl+C to stop.

## Configuration and deployment

Start with [the example JSON](config.example.json). Set an authorized target URL, CSS selector, comparison mode, and notification settings for each target.

| Topic | Guide |
| --- | --- |
| Multiple targets, CSS selection, text and HTML modes, retries | [Configuration](docs/operations.md#multi-target-configuration) |
| Console, Desktop, Webhook, Telegram | [Notification backends](docs/operations.md#notification-backends) |
| Isolated configuration and persistent state in a container | [Docker deployment](docs/operations.md#docker-deployment) |
| Restricted service account, environment secrets, safe shutdown | [systemd deployment](docs/operations.md#systemd-deployment) |
| Health, limits, and responsible operation | [Operating reference](docs/operations.md) · [Maintenance](MAINTENANCE.md) |

Keep configuration and secrets private. Redirects are rejected and HTTPS certificate verification stays enabled. Polling can miss changes that revert between observations. An alert can be repeated after a successful send followed by a failed state commit. Pages requiring JavaScript rendering or login are outside the supported scope. See [privacy](PRIVACY.md) and [security](SECURITY.md).

MIT-licensed. Created by Alireza Belal. [Project introduction](https://alirezabelal.github.io/work/lab/web-monitor/) · [MIT License](LICENSE)
