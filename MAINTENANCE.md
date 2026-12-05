# Maintenance

Keep each state directory private and assign one state path per configured target. A sibling lock serializes the read, notification and digest commit for each state path. Do not remove lock or Retry-After files while a process is active. When restarting or invoking `--once` independently, retain the same state directory. A missing or changed monitoring identity is a new target for deferral purposes. Restore from a known valid backup or investigate manually if a future state version is encountered. Version 1 and the unversioned legacy shape are understood. A valid legacy digest without a matching identity follows the existing re-baseline policy.

HTTP 429 and 503 with a future Retry-After defer that target. The process records the deferral before moving to the next target and uses monotonic time during its lifetime. Restart protection uses wall-clock time and requires a writable state directory and a reliable host clock. A transport attempt uses the configured timeout, and the target retry budget is twice the timeout. The CLI allocates an aggregate 300-second network budget per cycle in equal target slices, further bounded by each target timeout. The deadline is checked between streaming reads. DNS, individual blocked calls, parsing and notification transport cannot be described as satisfying a hard deadline. Targets remain sequential.

The first successful result creates a baseline. Observe exit codes and error messages independently of state. A failed notification preserves the old digest. When delivery succeeds and committing state fails, delivery may repeat. Polling can miss changes that revert between observations.

See the [setup guide](docs/setup.html) and the [deployment reference](README.md) for Docker, systemd, and controlled Loopback examples. For keyboard diagnostics use actual Tab and Shift+Tab on the target operating system. Preserve the existing master Ruleset and add the proposed browser and Pages checks only after they run on the Draft PR.


## Compatibility and retained decisions

The default `WebMonitor/4.0` User-Agent is a historical transport identifier.
It does not represent a previous release. Config keys, output statuses and
notification backends retain their published formats. State schema version 1
remains valid; future versions are rejected without rewriting them.

The site ships static assets only. Preserve relative routes and legacy anchors,
no external browser connections, readable visible status text, and a distinct
label for simulated work. Preserve text rendering via DOM text sinks and test
pending simulation cancellation and notification-before-commit semantics.
