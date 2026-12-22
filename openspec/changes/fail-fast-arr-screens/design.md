# Design

## Context

See proposal.md - Why. Current state:

- One circuit breaker per service lives on `Server` and is passed to every client. It opens after 5 consecutive failures and stays open 60 s, so several users pay a full timeout before it helps, and the half-open trial is paid by a user request again.
- Live calls made to render a screen: the Radarr movie list and movie detail, the Sonarr series list and episode detail, the combined stats (Radarr then Sonarr, sequentially), and the suggestions library snapshot.
- Locally observed failure: the TCP connection is established, the catalogue call never completes, and `/ping` answers 500 in about 35 ms. A shorter connect timeout would not help in that case.
- `/ping` returning 200 on a healthy instance is **verified** (2026-12-22, disposable `lscr.io/linuxserver` containers with no volume, both local instances still answering 500):

  | Instance | `GET <base>/ping` | `GET /ping` outside the URL base |
  |---|---|---|
  | Radarr, no URL base | 200 `{"status":"OK"}` | - |
  | Radarr, URL base `/radarr` | 200 `{"status":"OK"}` | 307 to `/radarr/ping` |
  | Sonarr, no URL base | 200 `{"status":"OK"}` | - |
  | Sonarr, URL base `/sonarr` | 200 `{"status":"OK"}` | 307 to `/sonarr/ping` |

## Goals / Non-Goals

**Goals:**

- Once an outage has been probed, no screen request waits on the down service.
- No change to what a healthy instance sees apart from the probe, and no change to API payloads.

**Non-Goals:**

- Shortening any timeout, including the connect timeout.
- Running the two stats queries in parallel.
- Serving an expired library snapshot.
- Changing breaker thresholds, or letting the probe open, close or reset a breaker.
- Gating user actions, the system status check, the connectivity test or the `download` command.

## Decisions

### 1. A dedicated probe, separate from the circuit breaker

A small monitor in `internal/api`, owned by `Server`, holds per service: the URL and key fingerprint it probed, and whether that probe failed. The two services are probed in independent goroutines, settings being re-read from `settings.Effective()` at each tick.

*Alternatives:* lowering the breaker threshold and probing from half-open was rejected: a user request still discovers the outage, a single slow catalogue would also block user actions, and a request cancelled by navigating away currently counts as a failure. Refreshing only the suggestions snapshot in the background was rejected because it leaves the monitoring screens waiting.

### 2. `/ping` with a 5 s budget, and fail open

Each client gets a `Ping` method that sends `GET /ping` under the configured base URL, without the API key (the endpoint needs none, and a redirect would forward it to another host), without retry and without going through `Execute`. A transport error, a timeout or a 5xx is a failure; any other status is a success, so an authenticating proxy or an unexpected 404 never hides a working service.

*Alternative:* reusing `SystemStatus` (`/api/v3/system/status`) was rejected: it goes through the breaker, needs valid credentials and is heavier.

### 3. Gate at the call sites, not in the HTTP client

The six screen paths ask the monitor before building their upstream call, after the "not configured" check. Gating in `httpclient` would also block user actions and the CLI.

A gated handler returns the existing `radarr_unreachable` / `sonarr_unreachable` error (or stats section error) and logs a distinct "marked down by availability probe" cause.

### 4. The suggestions gate sits after the snapshot lookup

`arrServiceLibrary.load` asks the monitor only when it is about to fetch. A still-valid snapshot keeps being used. A skipped read returns `unavailable` **without being stored**, so the 30 s failure memory does not delay recovery.

### 5. Started by `Run`, stopped by `Shutdown`

`NewServer` creates the monitor but does not start it, so existing tests send no probe and see an unknown state, which behaves as "up". Interval and budget are package variables that tests can replace; they are not user settings.

## Risks / Trade-offs

- [Outage not yet probed] Requests made in the first 30 to 35 s of an outage still wait as today. -> Accepted.
- [`/ping` healthy but API stuck] The probe sees nothing and behaviour is as today, breaker included. -> Accepted.
- [Loaded instance answers `/ping` in more than 5 s] Its screens report it unreachable until the next probe, although a 30 s catalogue call might have succeeded. -> Accepted for a trivial endpoint; if seen in practice, require two consecutive failures.
- [Breaker opens less often] Screens no longer feed it failures for a down service, so user actions and the status page wait their own budget (10 s and 5 s) more often than today. -> Accepted; both are explicit and bounded.
- [Breaker still open after recovery] A screen can keep getting an immediate error for up to 60 s after the probe succeeds again, as today.
- [Access logs] Radarr and Sonarr receive one `/ping` every 30 s. -> Documented.
- [Suggestions read already in flight] A request arriving while a library read is running waits for it on the snapshot lock, up to 10 s, even if the probe has just marked the service down. -> Accepted; the read started before the outage was known.
- [Redirect to an unreachable target] A `/ping` redirected to a host that cannot be reached counts as down, although the instance answered. -> Accepted; real calls follow redirects too.
