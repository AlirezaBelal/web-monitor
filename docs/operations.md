# Operating رصدبان | Signal Ledger

[Quick start](../README.md#quick-start) · [Maintenance](../MAINTENANCE.md) · [Privacy](../PRIVACY.md)

## Multi-target configuration

`config.example.json` demonstrates the current format:

```json
{
  "check_interval_seconds": 300,
  "request_timeout_seconds": 10,
  "max_attempts": 3,
  "backoff_seconds": 1,
  "health_file": ".webmonitor/health.json",
  "user_agent": "WebMonitor/4.0",
  "targets": [
    {
      "name": "homepage",
      "target_url": "http://127.0.0.1:8000/",
      "css_selector": "main",
      "comparison_mode": "text",
      "notification": {
        "backend": "console",
        "title": "WebMonitor change detected",
        "message": "Homepage content changed."
      }
    }
  ]
}
```

At most **64 targets** are allowed per process. JSON configuration input is
limited to **1 MiB**, and each persisted digest state file to **16 KiB**;
oversized files fail with controlled errors rather than being fully loaded.

Each multi-target entry requires a unique safe `name`. If `state_file` is omitted, Web Monitor derives `.webmonitor/<name>.json`. State and health output paths, including their `.tmp` write paths, must not overlap each other or the configuration file.
Relative paths are resolved from the working directory. Run only one process per state directory.

The legacy single-target format remains supported.

### Comparison modes

`text` compares normalized visible text inside selected elements. It is useful when markup changes are irrelevant.

`html` compares the selected HTML fragment and can detect link or attribute changes even when visible text remains identical.

## Retry and failure isolation

`max_attempts` is limited to 1â€“10. Between transient failures, Web Monitor waits:

```text
backoff_seconds Ã— 2^(attempt - 1)
```

Transient network errors and HTTP `429`, `500`, `502`, `503`, and `504` are retried. Non-retryable HTTP failures such as `404` stop immediately. **Page redirects are deliberately not followed**: if the target returns HTTP 3xx, configure its final HTTP(S) URL explicitly instead. This prevents an authorized URL from silently redirecting the monitor to an unexpected host or private-network resource.

In multi-target mode, a failed target is reported as an error while the remaining targets continue to run. `--once` exits with status `1` if any target check or configured health write fails.

## Notification backends

Notification messages contain only configured target names/titles/messages. Web Monitor does not include monitored URLs or scraped content in Webhook or Telegram payloads.

### Console

Default:

```json
"notification": {
  "backend": "console",
  "title": "WebMonitor change detected",
  "message": "Content changed."
}
```

### Desktop

Install the optional dependency:

```bash
python -m pip install -r requirements-desktop.txt
```

Then configure `"backend": "desktop"` or use the backward-compatible CLI override:

```bash
python main.py --config config.json --desktop-notifications
```

### Generic Webhook

Store the real Webhook URL in an environment variable, not in tracked JSON:

```json
"notification": {
  "backend": "webhook",
  "webhook_url_env": "WEBMONITOR_WEBHOOK_URL",
  "title": "WebMonitor change detected",
  "message": "Documentation changed."
}
```

Webhook JSON payload:

```json
{
  "event": "webmonitor.change",
  "target": "docs",
  "title": "WebMonitor change detected",
  "message": "Documentation changed."
}
```

The Webhook URL itself is never written to state or health output.

### Telegram

Configure environment-variable names only:

```json
"notification": {
  "backend": "telegram",
  "telegram_token_env": "WEBMONITOR_TELEGRAM_BOT_TOKEN",
  "telegram_chat_id_env": "WEBMONITOR_TELEGRAM_CHAT_ID",
  "title": "WebMonitor change detected",
  "message": "Homepage changed."
}
```

Set the real bot token and chat ID only in the runtime environment or a protected environment file. Delivery errors intentionally avoid printing the Telegram API URL because the token is embedded in that URL.

### Alert delivery semantics

On a detected change, Web Monitor sends the alert **before** committing the new digest. Only HTTP **2xx** responses count as successful Webhook delivery; Webhook and Telegram notifications do **not** follow redirects. Telegram must also return an API acknowledgement with `"ok": true`. If delivery fails, the old digest remains active and the same change is retried on the next check.

This favors at-least-once notification delivery: a rare failure after the remote alert succeeds but before local state persistence can produce a duplicate alert, but a transient notification outage does not silently lose the change.

## Health and metrics output

Set `health_file` at the top level to write one atomic JSON snapshot after every monitoring cycle.

Example:

```json
{
  "version": 1,
  "generated_at": "2026-08-26T08:30:00Z",
  "healthy": true,
  "targets_total": 2,
  "checks_succeeded": 2,
  "checks_failed": 0,
  "status_counts": {
    "baseline": 0,
    "unchanged": 1,
    "changed": 1,
    "error": 0
  },
  "targets": [
    {
      "name": "homepage",
      "status": "unchanged",
      "matched_elements": 1
    },
    {
      "name": "docs",
      "status": "changed",
      "matched_elements": 1
    }
  ]
}
```

The health file intentionally excludes target URLs, selectors, scraped content, notification secrets, and Webhook destinations. It can be consumed by a supervisor, sidecar, local agent, or external health check.

## Docker deployment

Build:

```bash
docker build -t webmonitor .
```

The image runs as a non-root user. Container loopback addresses refer to the container itself. To monitor a service on another machine or the host, configure the authorized address reachable from the container. A container-oriented example is provided at `deploy/config.container.example.json`, using `/data` for mutable state and health output.

Example:

```bash
docker run --rm \
  --env-file ./webmonitor.env \
  -v "$PWD/deploy/config.container.example.json:/config/config.json:ro" \
  -v webmonitor-data:/data \
  webmonitor
```

Keep the real `webmonitor.env` outside source control. The tracked `deploy/webmonitor.env.example` contains variable names only.

Validation without network access:

```bash
docker run --rm --network none \
  -v "$PWD/deploy/config.container.example.json:/config/config.json:ro" \
  webmonitor --config /config/config.json --validate-config
```

## systemd deployment

Tracked deployment assets:

```text
deploy/
â”œâ”€â”€ webmonitor.service
â”œâ”€â”€ config.systemd.example.json
â”œâ”€â”€ config.container.example.json
â””â”€â”€ webmonitor.env.example
```

A typical Linux installation uses:

- application code in `/opt/webmonitor`
- configuration in `/etc/webmonitor/config.json`
- secrets in `/etc/webmonitor/webmonitor.env`
- state and health output in `/var/lib/webmonitor`

Create the dedicated `webmonitor` user/group and install dependencies into
`/opt/webmonitor/.venv` before enabling the unit. Protect the real environment file
with mode `0600`; systemd reads it before dropping privileges.

The service runs as a dedicated `webmonitor` user, uses `StateDirectory=webmonitor`, restarts on failure, applies a restrictive umask, and enables several systemd sandboxing controls.

After adapting the example files:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now webmonitor
sudo systemctl status webmonitor
```

Stop a running instance with `sudo systemctl stop webmonitor`.

Do not place real notification credentials in the unit file or tracked repository files.

## State privacy

A target state file contains only identifiers shaped like:

```json
{
  "version": 1,
  "monitor_key": "<sha256>",
  "sha256": "<sha256>"
}
```

`monitor_key` identifies the combination of target URL, CSS selector, and comparison mode without storing those values directly.

If an old state file does not include a monitor identity, or if the monitored definition changes, Web Monitor safely creates a new baseline instead of generating a potentially false alert.

## Testing

Run the complete test suite:

```bash
python -m unittest discover -s tests -v
```

The tests cover:

- configuration validation
- single- and multi-target configuration
- target/state isolation
- baseline, unchanged, and changed behavior
- text and HTML comparison
- retry/backoff and non-retryable failures
- selector failures
- privacy-safe HTTP errors
- failed-notification state preservation
- Webhook payload behavior
- Telegram failure secrecy
- privacy-safe health snapshots
- real CLI subprocess execution against a local HTTP server
- real local Webhook delivery
- partial target failure behavior

No CI test depends on a third-party monitored website or a real notification credential.

## Continuous Integration

GitHub Actions verifies Python **3.10 through 3.14** and checks:

- dependency installation and consistency
- source compilation
- unit tests
- localhost CLI end-to-end tests
- tracked configuration validation without network access
- core dependency vulnerabilities with `pip-audit`
- optional desktop dependency vulnerabilities with `pip-audit`
- Docker image build
- non-root container execution
- container configuration validation

Workflow repository permissions are read-only, and checkout credentials are not persisted.

## Security and responsible operation

- monitor only pages you are authorized to access
- choose a polling interval consistent with the target site's terms and acceptable-use policies
- do not commit authenticated URLs, cookies, tokens, Webhook URLs, Telegram credentials, or authorization headers
- use environment variables or protected environment files for notification secrets
- keep local `config.json`, `.env` files, and `.webmonitor/` state outside source control
- prefer HTTPS Webhook destinations outside local development
- use explicit CSS selectors to minimize unnecessary processing
- protect `/etc/webmonitor/webmonitor.env` with restrictive filesystem permissions

See [SECURITY.md](../SECURITY.md) for reporting and deployment guidance.

## Current scope and limitations

Web Monitor remains intentionally focused:

- static HTTP/HTML fetching with `requests`
- no JavaScript rendering or browser automation
- no built-in login/session workflow
- one polling interval per process
- sequential target checks
- no distributed scheduler or queue
- no historical content archive
- no hosted dashboard
- health output is a local JSON snapshot, not a Prometheus server
- Webhook/Telegram notifications are synchronous and retried by the next monitoring cycle if delivery fails

These are explicit product boundaries rather than capabilities claimed by the current implementation.

## HTTP response resource boundary

`max_response_bytes` defaults to `2000000` (allowed: `1024`â€“`50000000`). Both the
declared Content-Length and observed streamed body are checked. Requests decompresses
compressed bodies before the observed-byte check. This bounds retained body data,
not total process memory: decoding, decompression, HTML parsing, and hashing need
additional memory. It is not a sandbox for hostile endpoints.

Responses are closed on success, HTTP rejection, size rejection, and body-read
failure. Unknown or non-text charsets fail that target with a controlled error;
other targets continue. Connect/read timeouts and soft streaming budgets apply. DNS, individual blocked calls, parsing and notification transport can exceed a soft budget. Valid Retry-After headers on 429 and 503 defer the affected target, including across restart when its local state is retained.

### Notification response boundaries

Webhook acknowledgements use the HTTP status without buffering the response body.
Telegram acknowledgements are streamed with a 16 KiB decompressed body limit and
must contain a JSON object with `"ok": true`. All notification responses are closed,
including rejected responses and body-read failures. Owned HTTP sessions are closed
on normal CLI exit, Ctrl+C, and partial monitor initialization failure; injected
sessions remain the caller's responsibility. Notification failures retain the old
digest and retry on the next check, rather than retrying delivery in the same cycle.
