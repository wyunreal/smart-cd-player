# IR Remote Client

The `IrRemoteClient` interacts with the IR remote hardware (ESP32) through the
cd-manager server. The browser never talks to the device directly: the server
resolves the device, serializes requests and proxies them.

## Features

-   **Live command discovery**: `GET /api/remote/commands` reads the device
    command list on every request. There is no server-side cache and no stale
    fallback.
-   **Non-cacheable command emission**: `POST /api/remote/command` sends a
    sequence with a `requestId`. Commands have side effects and are never
    served from a cache.
-   **Per-device serialization**: all operations against one device run one at
    a time, with short timeouts. This is a queue, not a cache.
-   **No legacy fallback**: the current client always uses the live endpoints.
    The old `/api/proxy-remote` route remains only for old clients during
    migration.

## Configuration

The client is configured via `PlayerDefinition`:

-   `irCommandsUrl`: URL of the device command list.
    Example: `http://smartcdplayer.local/commands`
-   `irSendCommandUrl`: URL used to emit commands.
    Example: `http://smartcdplayer.local/remote`
-   `irDeviceName`: name of the IR device inside the remote controller
    (e.g. `SonyChanger`). If omitted, it is derived from the `device` query
    parameter of `irSendCommandUrl`.
-   `remoteDeviceId` (optional): stable id from the device registry. When set,
    the server can resolve the current address without relying on the hostname.

The device returns commands in the form `<deviceName><commandId>`:

```json
{
  "status": "success",
  "commands": ["SonyChanger0", "SonyChanger1", "SonyChanger7"]
}
```

The client filters by `irDeviceName` and parses the numeric command id.

## Usage

```typescript
const client = createIrRemoteClient(definition);
await client.init();

if (client.isCommandSupported(PlayerCommand.Play)) {
  await client.sendOrder([
    { command: PlayerCommand.Play, delayAfterMs: 0 },
    { command: PlayerCommand.NextTrack, delayAfterMs: 1000 },
  ]);
}
```

`sendOrder` sends the whole sequence in one `POST`. The server applies the
delays and sends each command to the device sequentially.

## Command-list cache

The device command list is cached **in memory** for **one hour**, keyed by the
remote endpoint (or stable device id) and device name. The cache lives only in
the current browser session: a page refresh discards it and the client reads
`/commands` again. While the entry is fresh, sending a command does not read
`/commands` again: it validates the sequence against the cached list and posts
only `/remote`.

If the entry is missing, expired or cleared, the client fetches `/commands`
again before emitting anything. `/remote` itself is never cached: every
emission is a `POST` with a unique `requestId` and `no-store` headers.

## Master power across chained players

The power button is a master switch. The players are daisy-chained at the audio
level, so every active player must be on for sound to reach the streamer.
Before sending anything, the UI reads `/display` again and inspects the `mode`
of every active player:

-   `stopped`, `playing` and `paused` mean the player is on.
-   `off` means the player is off.

The action is:

-   **All on**: send `PowerSwitch` to every active player, turning them all off.
-   **At least one off**: send `PowerSwitch` only to the players that are off.
    When every player is off this turns them all on.

If `/display` returns an error, a missing reading, a `starting` or `stale`
reading, or an active player has no stream ID, no IR command is sent. The UI
opens a dialog listing the players whose state could not be read. The same
applies when a target player has no IR client available.

The logic iterates the active player definitions instead of assuming a fixed
player count, so it works with the current two players and with three.

## Troubleshooting

### The command buttons stay disabled

`init()` returns false when there is no valid cache and the device does not
respond with a live command list. Check:

-   `GET /api/remote/commands?url=...` from the browser/server.
-   The device `/commands` endpoint.
-   `irDeviceName` exactly matches the prefix stored on the device.
-   The device is online. A cache entry younger than one hour is used without
    contacting the device; after that, or after a page refresh, the device must
    respond again.

### Commands fail with `DEVICE_UNREACHABLE` / `DEVICE_TIMEOUT`

The manager could not reach the device. Check that the device is powered and on
the same network. There is no circuit breaker: the next command will try again
immediately.

### The old `.local` hostname does not resolve

The server sends a fresh mDNS query on every request. Avahi/D-Bus are no longer
required for the command path. If mDNS is blocked, use the device registry
(Phase 1) or configure a reachable address.

### Mixed content

The browser always calls same-origin `/api/remote/*` routes over HTTPS; the
server performs the HTTP request to the local device. There is no browser
mixed-content request.
