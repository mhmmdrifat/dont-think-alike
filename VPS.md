# Host your own game

Run one Node.js process per game server. Each process keeps its own rooms in memory. Restarting it ends all active matches.

## Docker Compose

From the repository root on a machine with Docker and Compose v2, run the following commands.

```sh
docker compose config --quiet
docker compose up -d --build --wait
curl --fail http://127.0.0.1:3141/health
```

The health check returns `ok`. The [Compose configuration](compose.yaml) binds the game to loopback, runs it as the unprivileged Node user and disables both AI options. Set `GAME_PORT` if port 3141 is in use. Update the health check URL and proxy port to match.

## HTTPS and room invites

Point a hostname you control at the server. Route it through an HTTPS reverse proxy with WebSocket support. For Caddy running on the same host, replace the example hostname in this site block.

```caddyfile
game.example.com {
    reverse_proxy 127.0.0.1:3141
}
```

Preserve the original Host header so the QR invite matches the address players open. Check `/health` through the public hostname. Create a room, scan the QR code from a second device and play through a reveal. If you host a private event, restrict access to the group. Before a wider launch, limit incoming connections and requests at the proxy.

To update between games, pull the new code and rerun `docker compose up -d --build --wait`. Stop the game with `docker compose down`.

## Optional answer checks

Local dictionaries work on every supported host. Keep paid judging off on an unrestricted public demo.

### On a Mac

For an Apple Intelligence capable Mac with Foundation Models available in Swift, install the Node dependencies as described in the [README](README.md#run-multiplayer). Then build the local helper and start the server.

```sh
mkdir -p .runs
swiftc -parse-as-library DeviceJudge.swift -o .runs/relevance-judge
HOST=127.0.0.1 ENABLE_DEVICE_AI=true ENABLE_AI=false npm start
```

The helper runs on the host for multiplayer. Guest phones only need a browser.

### With OpenAI

For a trusted group, the Node server can send an open question and one unfamiliar answer to OpenAI for a paid check. Tell players to keep sensitive information out of their guesses. Known answers and closed questions stay local.

Set `ENABLE_AI=true`, `OPENAI_MODEL` and `OPENAI_API_KEY_FILE` in the server environment. The file should contain only the API key and live outside the repository. An injected `OPENAI_API_KEY` also works. The [example environment](.env.example) lists the options. The server reads process variables at startup.

For Docker, mount the key read-only as a secret and point `OPENAI_API_KEY_FILE` at the path inside the container. Override the disabled setting in a private Compose file. Keep credentials out of images, browser code and Git.

Both modes share a limit of 30 requests per minute and 300 per hour per server process. Those counters reset on restart. Monitor costs separately. If a request fails or a limit is reached, the game can still score answers it recognizes locally.
