# json-api

A lightweight per-client JSON file storage REST API built with [Fastify 5](https://fastify.dev/) on Node.js 22. Each authenticated client gets an isolated storage namespace; files are persisted as plain JSON on the host filesystem.

## Features

- **Per-client isolation** — each `clientId` maps to its own directory under `DATA_ROOT`
- **HTTP Basic Auth** — credentials loaded from a single JSON file at startup
- **Timing-safe comparison** — secrets compared with `timingSafeEqual` to prevent timing attacks
- **Four CRUD endpoints** — GET / POST / PATCH / DELETE per named file
- **Swagger UI** — auto-generated OpenAPI docs available at `/docs`
- **Health check** — unauthenticated `/health` endpoint for probes
- **Docker-ready** — non-root user, `dumb-init`, named volume, and built-in `HEALTHCHECK`

## Requirements

- Node.js ≥ 22
- npm (comes with Node.js)

## Getting Started

### Local

```bash
# Install dependencies (frozen lockfile)
npm ci

# Provide credentials (see format below)
cp data/credentials.json /your/data/credentials.json

# Start the server
DATA_ROOT=/your/data npm start
```

The server listens on `http://0.0.0.0:3000` by default.

### Docker

```bash
# Build
docker build -t json-api .

# Run — mount a host directory for persistent storage
docker run -d \
  --name json-api \
  -p 3000:3000 \
  -v /your/data:/data \
  json-api
```

The container exposes port `3000` and mounts `/data` as a named volume.

## credentials.json

Place a JSON array of `{ clientId, clientSecret }` objects at `DATA_ROOT/credentials.json` (or set `CREDENTIALS_PATH` to override the path):

```json
[
  { "clientId": "alice", "clientSecret": "<strong-random-secret>" },
  { "clientId": "bob",   "clientSecret": "<strong-random-secret>" }
]
```

- `clientId` — used as both the Basic Auth username and the storage directory name; must match `[a-zA-Z0-9_-]+`
- `clientSecret` — Basic Auth password; use a sufficiently long random value

Credentials are read once at startup. Restart the server to pick up changes.

## API Reference

All endpoints (except `/health` and `/docs`) require HTTP Basic Auth:

```
Authorization: Basic base64(clientId:clientSecret)
```

Filenames must match `[a-zA-Z0-9_-]+`. Files are stored as `{DATA_ROOT}/{clientId}/{filename}.json`.

| Method   | Path          | Description                          | Body                                     | Success      |
| -------- | ------------- | ------------------------------------ | ---------------------------------------- | ------------ |
| `GET`    | `/:filename`  | Retrieve stored JSON                 | —                                        | `200` + JSON |
| `POST`   | `/:filename`  | Store (create or overwrite) JSON     | `{ "payload": <any JSON value> }`        | `201`        |
| `PATCH`  | `/:filename`  | Replace a single top-level field     | `{ "field": "<key>", "payload": <any> }` | `200` + JSON |
| `DELETE` | `/:filename`  | Delete stored JSON file              | —                                        | `204`        |
| `GET`    | `/health`     | Health check (no auth)               | —                                        | `200 { "status": "ok" }` |
| `GET`    | `/docs`       | Swagger UI (no auth)                 | —                                        | `200` HTML   |

### Error responses

All errors follow the shape `{ "error": "<title>", "message": "<detail>" }`.

| Status | Meaning                                          |
| ------ | ------------------------------------------------ |
| `400`  | Invalid `filename` or `clientId` characters      |
| `401`  | Missing or invalid Basic Auth credentials        |
| `404`  | File not found                                   |
| `422`  | Stored file contains invalid JSON (PATCH only)   |

### Examples

```bash
# Store
curl -u alice:secret -X POST http://localhost:3000/config \
  -H 'Content-Type: application/json' \
  -d '{"payload": {"theme": "dark", "lang": "en"}}'

# Retrieve
curl -u alice:secret http://localhost:3000/config

# Update a single field
curl -u alice:secret -X PATCH http://localhost:3000/config \
  -H 'Content-Type: application/json' \
  -d '{"field": "lang", "payload": "ko"}'

# Delete
curl -u alice:secret -X DELETE http://localhost:3000/config
```

## Environment Variables

| Variable           | Default                    | Description                                      |
| ------------------ | -------------------------- | ------------------------------------------------ |
| `PORT`             | `3000`                     | TCP port the server listens on                   |
| `HOST`             | `0.0.0.0`                  | Bind address                                     |
| `DATA_ROOT`        | `/data`                    | Root directory for per-client JSON storage       |
| `CREDENTIALS_PATH` | `{DATA_ROOT}/credentials.json` | Absolute path to the credentials file        |
