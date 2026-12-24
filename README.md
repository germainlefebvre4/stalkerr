<div align="center">
  <img src="./media/logo/stalkerr.svg" alt="Stalkerr Logo" style="width:250px;"/>

# Stalkerr

**Turn m3u playlists into source for Radarr and Sonarr**

Parse M3U playlists and download missing media items from Radarr and Sonarr via direct links.

</div>

## Features

- 📺 Parse M3U playlist files for movies and TV shows
- 📥 **M3U Download** - Download and archive M3U playlists from remote URLs with automatic rotation
- 🎬 **TMDB Integration** - Enrich media metadata with title, year, genres, posters, and more
- ⭐ **Ratings** - Rotten Tomatoes and IMDb (via an optional MDBList key) and TMDB scores in the track details panel — see [docs/RATINGS.md](docs/RATINGS.md)
- 🗄️ Store media information in PostgreSQL database
- 🔍 Filter playlist items based on configurable patterns
- 🌍 Multi-language support for TMDB metadata (English, French, Spanish, etc.)
- 🎯 Identify missing items from Radarr and Sonarr
- ⬇️ Download missing items via direct links
- 🚀 REST API for querying and managing media items
- 📊 Processing logs and statistics
- 🖥️ **Web Dashboard (IHM)** - Poster-based dashboard built with React 19 and Radix UI, with dark (default), light and system themes, to explore playlists, browse suggestions, monitor download progress, view processing logs, and execute folder-level media moves. Fully responsive on mobile.
- 🔗 **Radarr/Sonarr path reconciliation** - Automatic reconciliation of download destinations against Radarr/Sonarr root folders and monitored items
- 🏷️ Automatic quality/language tagging of downloaded filenames
- ⚠️ Dedicated downloads error tab with cancel, resync-path, and rename actions
- 🗂️ Playlist organised by processing day, as a list or a poster album, with every episode or one entry per series

## Architecture

Stalkerr bridges an IPTV/M3U playlist to Radarr/Sonarr: it figures out what those tools are still missing and downloads it straight from the M3U source over HTTP (no torrents involved, despite the repo's home). The diagrams below give the shape of the system before you dive into setup.

![Stalkerr Overview](./docs/images/stalkerr-overview.png)

For more information about architecture implementation, you can read the page [ARCHITECTURE.md](./docs/ARCHITECTURE.md).

## Quick Start

### Option 1: Docker (Recommended)

The fastest way to get started:

```bash
# Clone and start
git clone https://github.com/glefebvre/stalkerr.git
cd stalkerr
cp .env.example .env
docker-compose up -d

# Verify
curl http://localhost:8080/health
```

For detailed Docker deployment instructions, see:
- [Docker Quick Start](DOCKER-QUICKSTART.md) - Get running in 5 minutes
- [Docker Deployment Guide](docs/DOCKER-DEPLOYMENT.md) - Complete deployment guide

**Scheduled Execution**: enable the `cron` profile (`docker-compose --profile stalkerr --profile cron up -d`) for an opt-in Ofelia sidecar that runs `m3u-download`/`process`/`download` on the same default cadence as the Helm chart's `CronJob` resources below. See [Docker Quick Start](DOCKER-QUICKSTART.md#next-steps) for the full recipe, including a lower-privilege host-crontab alternative.

### Option 2: Kubernetes (Helm)

A Helm chart is available under [charts/stalkerr](charts/stalkerr) for deploying Stalkerr to a Kubernetes cluster, including a `CronJob` for scheduled processing. See [charts/stalkerr/README.md](charts/stalkerr/README.md) for values and installation instructions.

### Option 3: Build from Source

### Prerequisites

- Go 1.25 or higher
- PostgreSQL 12 or higher
- M3U playlist file

### Installation

```bash
# Clone the repository
git clone https://github.com/glefebvre/stalkerr.git
cd stalkerr

# Install dependencies
go mod download

# Build the application
make build
```

### Configuration

1. Copy the example configuration:
```bash
cp config.yml.example config.yml
```

2. Edit `config.yml` with your settings:
```yaml
database:
  host: localhost
  port: 5432
  user: stalkerr
  password: your_password
  dbname: stalkerr

m3u:
  update_interval: 3600
  sources:
    - name: default
      file_path: /path/to/playlist.m3u

tmdb:
  enabled: true
  api_key: your_tmdb_api_key  # Get from https://www.themoviedb.org/settings/api
  language: en-US  # Language for metadata (en-US, fr-FR, es-ES, etc.)

mdblist:
  api_key: ""  # Optional: enables Rotten Tomatoes and IMDb scores (https://mdblist.com)

api:
  port: 8080
```

Or use environment variables (`m3u.sources` is config-file only - see [docs/M3U-DOWNLOAD.md](docs/M3U-DOWNLOAD.md)):
```bash
export STALKEER_DATABASE_USER=stalkeer
export STALKEER_DATABASE_PASSWORD=your_password
export STALKEER_DATABASE_DBNAME=stalkeer
```

Values saved from the settings page of the application are stored in the database and take precedence over the file/environment values. This applies to the API server and to every command-line job (`download`, `process`, `m3u`, ...). The database connection itself (`database.*`) always comes from the file/environment. If the database is unreachable, `cleanup`, `config` and the `m3u` commands log a warning and fall back to file/environment values; the other commands exit with an error.

### Running

```bash
# Process an M3U playlist file and store to database
./bin/stalkeer process /path/to/playlist.m3u

# Process with TMDB enrichment in French
./bin/stalkeer process /path/to/playlist.m3u --tmdb-language fr-FR

# Process without TMDB enrichment (faster)
./bin/stalkeer process /path/to/playlist.m3u --skip-tmdb

# Process with limit
./bin/stalkeer process /path/to/playlist.m3u --limit 100

# Force re-processing of existing entries
./bin/stalkeer process /path/to/playlist.m3u --force

# Dry-run analysis without database changes
./bin/stalkeer dryrun /path/to/playlist.m3u --limit 100

# Start the REST API server
./bin/stalkeer server --port 8080

# Run database migrations
./bin/stalkeer migrate

# Resume incomplete or failed downloads
./bin/stalkeer resume-downloads

# Resume downloads with options
./bin/stalkeer resume-downloads --limit 10 --parallel 5 --verbose

# Preview what would be resumed (dry-run)
./bin/stalkeer resume-downloads --dry-run

# Download missing movies/episodes from Radarr and Sonarr
./bin/stalkeer download --limit 20

# Preview matches without downloading
./bin/stalkeer download --dry-run

# Check version
./bin/stalkeer version

# Get help
./bin/stalkeer --help
./bin/stalkeer process --help
```

### CLI Commands

#### m3u-download

Download M3U playlist from a remote URL and save it to the configured file path:

```bash
stalkeer m3u-download [flags]

Flags:
      --url string     M3U playlist URL (overrides config)
      --no-archive     skip creating archive copy
```

The m3u-download command:
- Downloads M3U playlist from the configured URL or --url flag
- Validates M3U format before saving
- Saves to each configured source's effective file path atomically
- Creates a timestamped archive copy (unless --no-archive)
- Automatically rotates old archives based on retention settings

Example usage:
```bash
# Download using configured URL
stalkeer m3u-download

# Download from specific URL
stalkeer m3u-download --url https://example.com/playlist.m3u

# Download without creating archive
stalkeer m3u-download --no-archive
```

#### m3u-list-archives

List all archived M3U playlist files with timestamps and sizes:

```bash
stalkeer m3u-list-archives
```

Example output:
```
Archived M3U files (./m3u_playlist):

Filename                                 Size         Modified
--------------------------------------------------------------------------------
playlist_20260203_230154.054749.m3u      40.96 MB     2026-02-03 23:01:54
playlist_20260203_225902.373353.m3u      40.96 MB     2026-02-03 22:59:02
playlist_20260202_120000.000000.m3u      40.95 MB     2026-02-02 12:00:00

Total: 3 archived files
```

#### m3u-cleanup-archives

Manually trigger rotation of M3U archive files:

```bash
stalkeer m3u-cleanup-archives [flags]

Flags:
      --retention int   number of archives to keep (default: use config value)
```

Example usage:
```bash
# Clean up using configured retention count
stalkeer m3u-cleanup-archives

# Keep only the 3 most recent archives
stalkeer m3u-cleanup-archives --retention 3
```

#### process

Process an M3U playlist file, classify content, enrich with TMDB metadata, and store entries in the database:

```bash
stalkeer process [m3u file] [flags]

Flags:
      --force              re-process existing entries
      --limit int          maximum number of items to process (0 = no limit)
      --batch-size int     batch size for database inserts (default 100)
      --progress int       show progress every N entries (default 1000)
      --skip-tmdb          skip TMDB metadata enrichment
      --tmdb-language      TMDB API language (e.g., 'en-US', 'fr-FR')
```

Example output:
```
=== Processing Complete ===
Total lines in file:  1000
Successfully processed: 985
Duplicates skipped:   5
Filtered out:         8
Errors:               2

Content breakdown:
  Movies:        742
  TV Shows:      231
  Channels:      0
  Uncategorized: 12

TMDB Enrichment:
  Matched:       891
  Not found:     76
  Errors:        6
  Match rate:    92.1%

Processing time: 1.2s
```

#### resume-downloads

Resume incomplete or failed downloads that were interrupted:

```bash
stalkeer resume-downloads [flags]

Flags:
      --dry-run             preview downloads without executing
      --limit int           maximum number of downloads to process (0 = no limit)
      --parallel int        number of concurrent downloads (default 3)
      --max-retries int     maximum retry attempts (default 5)
      --clean-stale-locks   clean up stale download locks before resuming (default true)
  -v, --verbose             verbose output
      --service string      filter by service type: all, radarr, sonarr (default "all")
```

The resume-downloads command identifies and resumes downloads that:
- Were interrupted by application shutdown or crashes
- Failed due to temporary network issues
- Are in pending, downloading, paused, or failed states
- Haven't exceeded the maximum retry limit

Example usage:
```bash
# Resume all incomplete downloads
stalkeer resume-downloads

# Preview what would be resumed
stalkeer resume-downloads --dry-run --verbose

# Resume up to 10 downloads with 5 concurrent workers
stalkeer resume-downloads --limit 10 --parallel 5

# Resume only failed Radarr downloads
stalkeer resume-downloads --service radarr
```

#### download

Unified command that downloads missing movies (Radarr) and TV episodes (Sonarr) by matching against the M3U playlist. This command replaces the removed `radarr` and `sonarr` commands. Resuming incomplete downloads and tier-2 upgrades are now handled automatically by the scheduler (see `downloads.force_tier_probability` in the config) instead of dedicated `--resume`/`--force` flags:

```bash
stalkeer download [flags]

Flags:
      --dry-run      preview planned streams without downloading
      --limit int    maximum number of work units (movies/series) to consider (0 = no limit)
      --parallel int number of concurrent worker streams
  -v, --verbose      verbose output
```

#### cleanup

Clean up orphaned temp download files:

```bash
stalkeer cleanup [flags]

Flags:
      --dry-run             preview cleanup without deleting files
      --retention-hours int delete temp files older than this many hours (default 24)
```

#### config

Validate and display the current configuration:

```bash
stalkeer config [flags]

Flags:
      --show-secrets   reveal password fields
```

#### db-prune

Prune expired M3U stream URLs and orphaned metadata:

```bash
stalkeer db-prune [flags]

Flags:
      --dry-run   simulate pruning and display metrics without deleting
      --hard      force delete downloaded and downloading stream records
```

#### enrich-tvdb

Backfill missing TVDB IDs on Movie and TVShow records:

```bash
stalkeer enrich-tvdb [flags]

Flags:
      --dry-run     preview records that would be updated without writing to database
      --limit int   maximum number of records to process (0 = no limit)
  -v, --verbose     verbose output
```

#### reset

Surgically reset a specific movie or TV show stream state by ID:

```bash
stalkeer reset movie --id 42
stalkeer reset tvshow --id 17
```

#### dryrun

Analyze M3U playlist file without making database changes:

```bash
stalkeer dryrun [m3u file] [flags]

Flags:
      --limit int   maximum number of items to analyze (default 100)
```

#### server

Start the REST API server:

```bash
stalkeer server [flags]

Flags:
  -p, --port int       port to run the server on (default 8080)
  -a, --address string address to bind the server to (default "0.0.0.0")
```

#### migrate

Run database migrations:

```bash
stalkeer migrate
```

### Using Docker Compose

```bash
# Start PostgreSQL
docker-compose up -d postgres

# Run the application
./bin/stalkeer process
```

## Development

### Project Structure

```
stalkerr/
├── cmd/                    # CLI commands (process, download, resume-downloads,
│                           # cleanup, config, db-prune, enrich-tvdb, reset, server, ...)
├── frontend/               # React 19 + Radix UI Frontend Web Dashboard
├── internal/               # Private application code
│   ├── api/               # REST API handlers
│   ├── classifier/        # Content classification (movie/TV/channel)
│   ├── config/            # Configuration management
│   ├── database/          # Database connection and migrations
│   ├── downloader/        # Download engine (resume, tiers, path reconciliation)
│   ├── external/          # Radarr/Sonarr/TMDB/TVDB API clients
│   ├── filter/            # Include/exclude pattern filtering
│   ├── logger/            # Modular application/database logging
│   ├── matcher/           # Playlist-to-Radarr/Sonarr matching
│   ├── models/            # Data models
│   ├── parser/            # M3U parser
│   ├── processor/         # M3U processing pipeline
│   ├── scheduler/         # Download scheduler (tier selection, cron)
│   └── testutil/          # Test helpers and fixtures
├── charts/stalkerr/        # Helm chart for Kubernetes deployment
├── docs/                  # Documentation
├── .github/               # GitHub workflows and templates
├── config.yml.example     # Example configuration
├── docker-compose.yml     # Docker services
├── Makefile              # Build automation
└── README.md             # This file
```

### Building

```bash
# Build the binary
make build

# Run tests
make test

# Generate coverage report
make coverage

# Format code
make fmt

# Run linters
make lint

# Clean build artifacts
make clean
```

### Running Tests

```bash
# Run all tests
go test ./...

# Run tests with coverage
go test -cover ./...

# Run tests with race detection
go test -race ./...
```

See [docs/TESTING.md](docs/TESTING.md) for detailed testing documentation.

### Development Setup

To quickly run and develop both the Go backend API and the React 19 Frontend Web Dashboard locally, use the following commands:

#### 1. Prerequisites

Ensure you have the following installed on your machine:
- **Go** 1.25 or higher
- **Node.js** 22 or higher (with `npm`)
- **Docker** and **Docker Compose** (for the database and profile dependencies)

#### 2. Local Database & Dependencies
Start the PostgreSQL container and any other necessary development profile dependencies:
```bash
make docker-up
```

#### 3. Frontend Installation
Install the React dashboard dependencies in the `/frontend` directory:
```bash
make front-install
```

#### 4. Run Both Servers Concurrently
Start the local development server unifing both Go API on port `8080` and Vite Frontend on port `5173`:
```bash
make dev
```
*   **Web Dashboard (IHM)**: Available at [http://localhost:5173](http://localhost:5173)
*   **API v1 Server**: Available at [http://localhost:8080](http://localhost:8080)

To use a different frontend port, override `FRONTEND_PORT` (e.g. `make dev FRONTEND_PORT=3000`). Vite uses strict port mode: if the port is already in use, it fails instead of falling back to the next free port.

*Note:* Vite is preconfigured to automatically proxy all REST API requests on `/api/v1/*` directly to port `8080` to avoid CORS issues.

### Design system

The dashboard's visual system (tokens, components, rules) is documented in [DESIGN.md](DESIGN.md); the tokens themselves live in `frontend/src/variables.css`. Run these from `frontend/`:

```bash
npm test                          # vitest, includes the colour-literal guard (src/designTokens.guard.test.ts)
npm run lint                      # eslint, zero warnings allowed
npm run build                     # tsc + vite build
node scripts/check-contrast.mjs   # WCAG AA (4.5:1) check of every token pair, dark and light
```

### Isolated instance per git worktree

To validate several features in parallel with `git worktree`, each worktree can run its own complete instance (dedicated PostgreSQL + Go API + Vite dev server), in the background, without touching the other worktrees or the standard `make dev` stack:

```bash
make wt-up                                # dynamic API and frontend ports
make wt-up FRONT_PORT=3000                # pin the frontend port (alias: FRONTEND_PORT=3000), API stays dynamic
make wt-up API_PORT=8080                  # pin the API port, frontend stays dynamic
make wt-up FRONT_PORT=3000 API_PORT=8080  # pin both
make wt-status                            # URLs, database port, health of each component (+ the next useful command)
make wt-down                              # stop everything and DESTROY the database and its data
```

Day-to-day actions on a running instance (the database and its data are never touched by the restarts):

```bash
make wt-restart-api                       # rebuild + restart only the API (same ports)
make wt-restart-front                     # restart only the Vite dev server
make wt-restart                           # both
make wt-stop                              # stop API, frontend and database but KEEP the data
make wt-start                             # resume it (also revives a component that died); `make wt-up` does the same
make wt-logs                              # follow the API and frontend logs (WT_FOLLOW=0 to just print)
make wt-logs-api | wt-logs-front | wt-logs-db   # a single component
make wt-seed                              # empty the seeded tables and replay the seed
make wt-psql                              # psql shell in this worktree's database
make wt-psql SQL="select count(*) from download_info"   # one query
make wt-open                              # open the frontend in the browser
```

*   Without a pin, ports are picked deterministically from the worktree path (range 20000-29999): the same worktree gets the same ports whenever they are free. A pinned port that is busy makes the command fail; it is never silently replaced.
*   The database is a dedicated container (`docker-compose.wt.yml`, loopback-only dynamic host port), seeded with `scripts/seed-test-data.sql` on every `wt-up`. Use `make wt-up WT_SEED=0` to skip the seed.
*   **`make wt-down` destroys the instance data**: the next `wt-up` starts from a fresh, re-seeded database. Use `make wt-stop` / `make wt-start` to pause an instance without losing its data. The Docker-assigned database port may change on resume; the API is relaunched with the new one automatically.
*   `wt-up` stays detached and idempotent, so scripts and agents can rely on it; the other actions are likewise non-interactive (except `wt-psql` without `SQL=`).
*   No `config.yml` is needed or generated: the backend is configured only through environment variables, so no secret is copied between worktrees.
*   Runtime state (ports, PIDs, logs) lives in the git-ignored `.wt/` directory. `wt-down` works even if it was deleted.
*   Prerequisites: Docker with the `docker compose` v2 plugin, `go`, `node`/`npm`, `curl`. Frontend dependencies are installed (`npm ci`) on first use.
*   If a worktree is deleted without running `wt-down`, remove its leftovers manually: `docker compose ls` (projects named `stalkeer-wt-*`), then `docker compose -p <project> down -v`.
*   `scripts/wt-smoke.sh` runs an end-to-end check of these behaviors in the current worktree.

For advanced settings, see [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for detailed development setup instructions.

## API Documentation

The REST API provides endpoints for managing processed M3U items, movies, TV shows, filters, and downloads.

### Health Check

```bash
GET /health         # Container and Kubernetes probes
GET /api/v1/health  # Same check, used by the web dashboard
```

### Items (processed M3U entries)

```bash
GET  /api/v1/items                    # List all processed items
GET  /api/v1/items/grouped            # List items grouped by title
GET  /api/v1/items/:id                # Get item by ID
PUT  /api/v1/items/:id                # Update item
POST /api/v1/items/search             # Search items
POST /api/v1/items/:id/override       # Manually override an item's match
POST /api/v1/items/:id/force-download # Force (re-)download an item (202 = queued; the transfer runs at the next scheduled `download` run, and re-forcing a cancelled occurrence reactivates it)
```

Each entry of `GET /api/v1/items/grouped` also carries `item_count` and `state_counts` (items per pipeline state, zero entries omitted). They cover the same items as `season_start`/`season_end`: the group's latest processing run, or its whole history when no run is attributed, after the active filters.

```json
{ "type": "tvshow", "title": "Stranger Things", "season_start": 4, "season_end": 4,
  "item_count": 9, "state_counts": { "downloaded": 8, "failed": 1 } }
```

### Movies

```bash
GET  /api/v1/movies             # List all movies
GET  /api/v1/movies/:id         # Get movie by ID
POST /api/v1/movies/:id/move    # Move a movie's folder
POST /api/v1/movies/:id/reset   # Reset a movie's stream state
```

### TV Shows

```bash
GET  /api/v1/tvshows            # List all TV shows
GET  /api/v1/tvshows/:id        # Get TV show by ID
POST /api/v1/tvshows/:id/move   # Move a TV show's folder
POST /api/v1/tvshows/:id/reset  # Reset a TV show's stream state
```

### Radarr / Sonarr

```bash
GET /api/v1/radarr/movies                  # List Radarr-monitored movies
GET /api/v1/radarr/movies/:id/matches       # Get playlist matches for a Radarr movie
GET /api/v1/sonarr/series                   # List Sonarr-monitored series (with tvdb_id)
GET /api/v1/sonarr/series/:id/episodes      # Get episodes for a Sonarr series
GET /api/v1/radarr-sonarr/stats             # Radarr/Sonarr reconciliation stats
GET /api/v1/posters/series/:tvdbId          # Redirect to a series' TMDB poster (404 if none)
```

### Filters

```bash
GET    /api/v1/filters            # List filters
POST   /api/v1/filters            # Create a filter
PATCH  /api/v1/filters/:id        # Update a filter
DELETE /api/v1/filters/:id        # Delete a filter
DELETE /api/v1/filters/runtime    # Clear runtime-only filters
```

### Downloads

```bash
GET  /api/v1/downloads                     # List downloads (enriched)
GET  /api/v1/downloads/simple              # List downloads (simple)
POST /api/v1/downloads/:id/rename          # Rename a download
POST /api/v1/downloads/:id/resync-path     # Resync a download's destination path
POST /api/v1/downloads/:id/cancel          # Cancel a download
```

### Dry Run, Stats & Logs

```bash
POST /api/v1/dryrun            # Execute a dry-run analysis
GET  /api/v1/stats             # Get processing statistics
GET  /api/v1/processing-logs   # List processing logs
GET  /api/v1/config/paths      # Get configured download paths
```

### TMDB Proxy

```bash
GET /api/v1/tmdb/search   # Proxy a TMDB search query
```

### Item Ratings

```bash
GET /api/v1/items/:id/ratings   # TMDB, IMDb + Rotten Tomatoes Tomatometer/Popcornmeter scores of the item's movie or series
GET /api/v1/ratings/:media_type/:tmdb_id   # Same, for a movie or tv title with no playlist item
```

## Configuration

### Database Configuration

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `database.host` | string | `localhost` | PostgreSQL host |
| `database.port` | int | `5432` | PostgreSQL port |
| `database.user` | string | - | Database user (required) |
| `database.password` | string | - | Database password |
| `database.dbname` | string | - | Database name (required) |
| `database.sslmode` | string | `disable` | SSL mode |

### M3U Configuration

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `m3u.sources` | list | - | List of M3U sources (required, non-empty); see [docs/M3U-DOWNLOAD.md](docs/M3U-DOWNLOAD.md) |
| `m3u.update_interval` | int | `3600` | Update interval in seconds |

### Logging Configuration

Stalkerr supports modular logging with independent control for application and database logging:

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `logging.format` | string | `json` | Log output format (`json` or `text`) |
| `logging.app.level` | string | `info` | Application log level (`debug`, `info`, `warn`, `error`) |
| `logging.database.level` | string | `info` | Database log level (`debug`, `info`, `warn`, `error`) |
| `logging.level` | string | `info` | Legacy fallback log level (deprecated) |

**Formats:**
- `json`: Structured JSON logs (recommended for production)
- `text`: Human-readable text logs (useful for development)

**Example:**
```yaml
logging:
  format: json  # or text
  app:
    level: info
  database:
    level: warn  # Less verbose for DB queries
```

For more details, see [docs/LOGGING.md](docs/LOGGING.md).

### API Configuration

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `api.port` | int | `8080` | API server port |

### Filter Configuration

File-based filters applied to `group_title` and `tvg_name` fields (can be overridden by runtime filters via the `/api/v1/filters` endpoints):

| Field | Type | Description |
|-------|------|-------------|
| `filter.group_title.include_patterns` | []string | Regex patterns a group title must match |
| `filter.group_title.exclude_patterns` | []string | Regex patterns that exclude a group title |
| `filter.tvg_name.include_patterns` | []string | Regex patterns a channel/stream name must match |
| `filter.tvg_name.exclude_patterns` | []string | Regex patterns that exclude a channel/stream name |

### TMDB Configuration

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `tmdb.enabled` | bool | `true` | Enable TMDB metadata enrichment |
| `tmdb.api_key` | string | - | TMDB API key |
| `tmdb.language` | string | `en-US` | Language for TMDB metadata |
| `tmdb.requests_per_second` | float | `4.0` | Max TMDB API requests per second (0 disables rate limiting) |
| `tmdb.ratings_backfill_max_titles` | int | `2000` | Max titles whose TMDB score is pre-fetched at the end of each `process` run (feeds the Suggestions page) |
| `tmdb.ratings_backfill_budget` | duration | `10m` | Max time the TMDB score pre-fetch may take per `process` run |

### Suggestions Configuration

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `suggestions.max_results` | int | `100` | Number of best-ranked titles the Suggestions page can show (applied after the Radarr/Sonarr library exclusion; env: `STALKEER_SUGGESTIONS_MAX_RESULTS`). Can be changed from the Configuration page and applies without a restart |
| `suggestions.discovery_window` | int | `300` | Number of best-ranked titles the "Discoveries" mode draws its weekly selection from (raised to `suggestions.max_results` if lower; env: `STALKEER_SUGGESTIONS_DISCOVERY_WINDOW`) |

The Suggestions page can also dismiss a title ("Not interested", reversible from the dismissed titles view), switch between the strict "Best" ranking and the weekly "Discoveries" selection, and filter by genre and decade. These use `GET /api/v1/suggestions` (`mode`, `genre`, `decade` parameters, `facets` field) and `/api/v1/suggestions/dismissals`; details and `curl` examples in [docs/RATINGS.md](docs/RATINGS.md#renewing-the-list-dismissals-discoveries-and-filters).

### MDBList Configuration (optional)

Enables the Rotten Tomatoes scores in the track details panel. Without a key only the TMDB score is shown. Free tier: 1,000 requests/day; scores are cached for 72 hours. For personal, self-hosted use with your own key. Details: [docs/RATINGS.md](docs/RATINGS.md).

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `mdblist.api_key` | string | - | MDBList API key (env: `MDBLIST_API_KEY`). Sensitive; can be changed from the Configuration page and applies without a restart |

### Radarr / Sonarr Configuration

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `radarr.enabled` | bool | `false` | Enable Radarr integration |
| `radarr.url` | string | - | Radarr base URL |
| `radarr.api_key` | string | - | Radarr API key |
| `radarr.sync_interval` | int | `3600` | Sync interval in seconds |
| `radarr.quality_profile_id` | int | `1` | Radarr quality profile ID |
| `sonarr.enabled` | bool | `false` | Enable Sonarr integration |
| `sonarr.url` | string | - | Sonarr base URL |
| `sonarr.api_key` | string | - | Sonarr API key |
| `sonarr.sync_interval` | int | `3600` | Sync interval in seconds |
| `sonarr.quality_profile_id` | int | `1` | Sonarr quality profile ID |

**Availability probe.** While the API server runs, it sends `GET <url>/ping` to each service that has a URL and an API key, at startup and then every 30 seconds, even when nobody is using the application (expect these requests in Radarr's and Sonarr's access logs). A service is considered down when the probe cannot connect, gets no answer within 5 seconds, or gets a 5xx status.

The screens do not call a service considered down: the Radarr and Sonarr listings, item details and monitoring stats answer at once as they do when it is unreachable, and Suggestions reports its library as `unavailable` (a library read less than 10 minutes ago is still used). Forced download, path resync, duplicate handling, the connectivity test, the system status check and the command-line jobs call the service as usual. An outage is only known from the next probe, and a recovered service is used again from the next successful one.

### Seerr Link (optional)

Adds an "Open in Seerr" action, shown as the Seerr logo, to the header of every panel that presents a movie or TV show with a known TMDB id. It opens the title's page in Seerr (`/movie/<tmdb id>` or `/tv/<tmdb id>`). Stalkeer never calls Seerr and needs no API key; requesting the title is done in Seerr.

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `seerr.external_url` | string | - | Address of Seerr as your browser reaches it, with `http://` or `https://` (env: `STALKEER_SEERR_EXTERNAL_URL` or `SEERR_EXTERNAL_URL`). Can be changed from the Configuration page and applies without a restart. Empty hides the action |

The address must work from the phone or desktop browser: a container or cluster service name gives a dead link.

**Titles the playlist does not hold.** For a Radarr or Sonarr title with no playlist match, the TMDB id shown in the panel comes from a TMDB lookup. The action is therefore missing when TMDB is disabled or does not answer in time, even though Radarr or Sonarr knows the id.

**iOS home screen.** A web page cannot choose the default browser or open another installed web app. When Stalkeer is installed on an iOS home screen, Seerr opens in the in-app browser view, where you may have to sign in again.

### Downloads Configuration

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `downloads.movies_path` | string | `./data/downloads/movies` | Fallback path when Radarr's `movie.Path` is empty |
| `downloads.tvshows_path` | string | `./data/downloads/tvshows` | Fallback path when Sonarr's `series.Path` is empty |
| `downloads.temp_dir` | string | OS temp dir | Directory for in-progress downloads |
| `downloads.max_parallel` | int | `3` | Number of concurrent downloads |
| `downloads.timeout` | int | `600` | Download timeout in seconds |
| `downloads.retry_attempts` | int | `3` | HTTP sub-retry attempts within a single download attempt |
| `downloads.resume_enabled` | bool | `true` | Enable resumable downloads |
| `downloads.progress_interval_mb` | int | `10` | Persist progress every N megabytes |
| `downloads.progress_interval_seconds` | int | `30` | Persist progress every N seconds |
| `downloads.lock_timeout_minutes` | int | `5` | Consider a download lock stale after this many minutes |
| `downloads.max_retry_attempts` | int | `5` | Max full download attempts before an occurrence is permanently skipped |
| `downloads.force_tier_probability` | float | `0.1` | Chance (0-1) that the `download` command scheduler draws an already-downloaded/upgrade candidate instead of new content |

## Environment Variables

Most configuration options can be overridden with environment variables using the `STALKEER_` prefix:

- `STALKEER_DATABASE_HOST`
- `STALKEER_DATABASE_PORT`
- `STALKEER_DATABASE_USER`
- `STALKEER_DATABASE_PASSWORD`
- `STALKEER_DATABASE_DBNAME`
- `STALKEER_LOGGING_LEVEL`
- `STALKEER_API_PORT`

`m3u.sources` is the exception: it's a structured list and is config-file only, with no environment variable equivalent (see [docs/M3U-DOWNLOAD.md](docs/M3U-DOWNLOAD.md)).

Or use a PostgreSQL connection string:
```bash
export DATABASE_URL="postgres://user:password@localhost:5432/stalkerr"
```

## Contributing

Contributions are welcome! Please read our contributing guidelines (coming soon) before submitting pull requests.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Commit / PR title format

This repository only allows squash merges, so a pull request's title becomes its commit message on `main`. That title **must** follow the [Conventional Commits](https://www.conventionalcommits.org/) format (see [`.github/skills/git-commit/SKILL.md`](.github/skills/git-commit/SKILL.md) for the full type list and examples) - CI ([`commitlint.yml`](.github/workflows/commitlint.yml)) enforces this on every pull request, and the format drives automatic semantic-version bumps and changelog generation via [release-please](https://github.com/googleapis/release-please).

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Acknowledgments

- [GORM](https://gorm.io/) - ORM library for Go
- [Gin](https://gin-gonic.com/) - HTTP web framework
- [Cobra](https://github.com/spf13/cobra) - CLI framework
- [Viper](https://github.com/spf13/viper) - Configuration management

## Support

- 📖 [Documentation](docs/)
- 🐛 [Issue Tracker](https://github.com/glefebvre/stalkerr/issues)
- 💬 [Discussions](https://github.com/glefebvre/stalkerr/discussions)
