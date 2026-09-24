# Mycelium · ESP32 Mushroom Fleet

**Setting up kits for an administrator? Start with [the simple guide](START-HERE.md).** It explains what is still missing, which website to use, and the exact USB handoff. The instructions below are the developer reference. No public website has been deployed yet.

A React dashboard, Express REST API backed by SQLite, and universal Arduino firmware for classroom mushroom kits. Includes student approval, per-kit access control, USB configuration, and direct HiveMQ WebSocket monitoring.

## Run locally

Requires Node.js **24+** (uses built-in `node:sqlite`) and npm or pnpm.

On this Windows workspace, `powershell -File scripts/run.ps1 start` uses the installed Codex Node runtime if Node is not on PATH. The launcher also accepts `install`, `dev`, `build`, and `test`. The current local preview is at **http://127.0.0.1:3001**.

```sh
npm install
node scripts/setup-env.js
npm run dev
```

The setup script creates `.env` with a random JWT secret and preserves existing settings. Open **http://localhost:5173**. The API listens on 127.0.0.1:3001; Vite proxies `/api`. SQLite persists in `data/mushroom.sqlite`. `pnpm-lock.yaml` pins the dependency tree; use `pnpm install --frozen-lockfile` for reproducible installations.

The first start seeds `admin@mushroom.edu` / `AdminPassword123!`. Change it in **Account settings**, or set `ADMIN_EMAIL` and `ADMIN_PASSWORD` before the first start. Environment changes do not reset an existing account. Password changes invalidate prior JWTs. Production startup refuses the default admin password and all startups refuse the example JWT secret.

```sh
npm test
npm run build
npm start
```

The production server serves `dist` and `/api` together at the configured port (default 3001). Put it behind an HTTPS reverse proxy, preserve same-origin API requests, configure unique secrets, set `NODE_ENV=production`, and back up the SQLite database consistently (including WAL state; use SQLite backup tooling). The API binds to loopback unless `HOST` is set. Hosted setup and the optional Render template are explained in [the IT handoff](docs/IT-HANDOFF.md). Tokens expire in two hours and are stored in session storage; sign-out clears the browser token. The app polls approval/assignment changes every 15 seconds and the admin list every 20 seconds.

## Classroom workflow

The administrator enters the destination Wi-Fi name and password privately in their browser while the kit is connected to their PC over USB. You do not need to collect those credentials for hosting, broker setup, or firmware preparation. The app sends them directly over USB, not to its server or database. Pre-register kit labels and prepare their broker credentials before handing kits to the administrator.

1. Sign in as admin and register `KIT_01`. Defaults: CO₂ maximum 800 ppm, humidity minimum 85%.
2. Students register themselves. The admin chooses a registered kit and approves each account. Multiple students may share a kit.
3. Set up HiveMQ credentials as described below and restart the API.
4. Install firmware on an ESP32 once. Admins or assigned, approved students open **USB provisioning**, connect the board, enter its 2.4 GHz Wi-Fi details, and flash configuration.
5. Open the student grow room or click a fleet card for live readings and the last 120 readings collected while the view is open. No telemetry history database is included.

Humidity is a **minimum**: below 85% warns. CO₂ is a **maximum**: above 800 ppm warns. The example payload with humidity 84 is therefore a warning regardless of an incoming `OPTIMAL` string. Offline means no fresh reading for 20 seconds; retained broker readings are ignored to avoid reporting stale data as live. Firmware currently emits clearly marked **mock data**. Replace `readSensors()` with your physical sensor adapter before relying on readings.

## HiveMQ setup and authorization

Copy `config/mqtt.example.json` to `config/mqtt.local.json` (gitignored). Fill in the actual cluster hostname, PEM root CA trusted by your cluster, and credentials for every registered kit. Set `MQTT_CONFIG_PATH` to that file. The server reads it on startup. Do not commit this file. Device and browser credentials must be distinct.

For **each** kit, create these broker permissions and bind the corresponding credentials:

| Credential      | Action         | Exact topic                |
| --------------- | -------------- | -------------------------- |
| `KIT_01` reader | Subscribe only | `telemetry/KIT_01/sensors` |
| `KIT_01` device | Publish only   | `telemetry/KIT_01/sensors` |

Repeat for other labels. **Do not use wildcard/default all-topic permissions.** Browser-side topic selection alone cannot enforce isolation. A student can inspect credentials delivered to their browser and use a different client. The server returns only the current assigned kit's reader and device credentials, but HiveMQ must enforce their topic scopes. The selected HiveMQ plan must support the required custom permissions. With shared per-kit reader credentials, reassignment prevents future API retrieval but does not revoke an already obtained credential: rotate the old kit reader credential and disconnect its active broker sessions when removing a student's access. For immediate individual revocation, provision per-user credentials through HiveMQ's management API; this implementation uses manually managed per-kit credentials.

See the official [HiveMQ authorization documentation](https://docs.hivemq.com/hivemq-cloud/authn-authz.html) and [Cloud connection guide](https://docs.hivemq.com/hivemq-cloud/quick-start-guide.html). Devices use MQTT/TLS **8883** with certificate validation; browsers use **wss://HOST:8884/mqtt**. No broker administrator credentials are sent to browsers. Authorized provisioners receive the assigned device's publish credential to install over USB. No external accounts or broker credentials are created automatically.

## Firmware and upstream integration

`firmware/MushroomKit/MushroomKit.ino` adapts the WiFi → WiFiClientSecure → PubSubClient architecture from [UCM-COSMOS-Digital-Twins/MQTT-Arduino-Template](https://github.com/UCM-COSMOS-Digital-Twins/MQTT-Arduino-Template), inspected at commit `07f151c9bd20f12dacb75ef2018adfd5618e61db`. The upstream MIT license is preserved in `firmware/LICENSE.upstream`. Replaces `secrets.h`, insecure TLS, blocking retry loops, shared `class/#` topics, and button publishing with NVS provisioning and periodic kit telemetry. It is an adapted standalone sketch, not an upstream submodule.

Arduino IDE: install **ESP32 by Espressif**, **PubSubClient 2.8**, and **ArduinoJson 7.4.2**; open the sketch and select your ESP32 board. Or install PlatformIO and run:

```sh
cd firmware
pio run
pio run --target upload
pio device monitor
```

The supplied PlatformIO target is the classic `esp32dev`; select the matching board environment for S2/S3/C3 boards, and enable USB CDC on boot where required. A binary is universal across kits using the same board target, not across incompatible ESP32 chip architectures. Use a data-capable USB cable and close Serial Monitor before browser provisioning.

A compiled full image is available locally at `artifacts/esp32dev/mushroom-kit-full.bin`. For a matching **classic ESP32, 4 MB flash** board, write this merged image at **0x0** using esptool or an ESP32 flashing tool. The image includes the bootloader, partition table, and application. Do not flash it to S2/S3/C3 boards. Build outputs are gitignored and can be regenerated through PlatformIO. See [verification results](docs/verification.md).

Web Serial requires a secure context (HTTPS or localhost) and a compatible desktop Chromium browser. USB chooser filters: CP210x `0x10c4`, CH340 `0x1a86`, Espressif `0x303a`; baud rate **115200**. The tool writes **configuration**, not the firmware binary.

### USB protocol

Newline-delimited UTF-8 JSON. The parser handles fragmented input, limits messages to 12,000 bytes, drops oversized lines, rejects invalid fields, and clears incomplete lines after five seconds. Wi-Fi connection failures leave USB provisioning available. MQTT handshakes may briefly block the main loop; reconnect attempts are spaced ten seconds apart, socket/handshake timeouts are three seconds, and serial RX buffering is increased.

```json
{
  "cmd": "SET_CONFIG",
  "ssid": "LabWiFi",
  "pass": "your-password",
  "label": "KIT_01",
  "co2": 800,
  "humidity": 85
}
```

Response: `{"status":"CONFIG_SAVED"}` only after NVS write succeeds, then Wi-Fi reconnects. Wi-Fi SSIDs are 1–32 bytes, passwords are empty for open networks or 8–63 bytes; labels match `[A-Za-z0-9_-]{1,48}`. CO₂ ranges 250–10000 ppm, humidity 1–100%. The browser transmits the broker command first:

```json
{
  "cmd": "SET_MQTT",
  "label": "KIT_01",
  "host": "your-cluster.hivemq.cloud",
  "user": "kit01-device",
  "pass": "your-device-password",
  "ca": "-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----\n"
}
```

Response: `{"status":"MQTT_SAVED"}`. The trusted CA is required; there is no insecure fallback. NTP time must be available for certificate validation. Broker label must match kit label before publishing. Both configuration objects are stored as atomic NVS JSON values using `Preferences.h`: `config` contains `wifi_ssid`, `wifi_pass`, `kit_label`, `co2_threshold`, and `humidity_threshold`; `mqtt` contains broker settings. This avoids mixed partial configuration from a power loss between individual field writes. NVS is not encrypted by this development firmware; physical USB access permits reconfiguration. Use ESP32 flash/NVS encryption and secure boot if the deployment requires protection against physical credential extraction.

Every five seconds, the device publishes non-retained JSON to `telemetry/{kit_label}/sensors`, including required sensor/threshold/status fields plus `mock:true`. Firmware does not actuate fans or humidifiers. Registered database thresholds are provisioning baselines; changing values over USB changes device thresholds shown by telemetry, not the database baseline.

## API

All routes except registration/login require `Authorization: Bearer TOKEN`. Role and assignment are read fresh from SQLite for every request.

| Method     | Route                            | Access                                     |
| ---------- | -------------------------------- | ------------------------------------------ |
| POST       | `/api/auth/register`             | Public; student only, pending              |
| POST       | `/api/auth/login`                | Public; JWT + user                         |
| GET        | `/api/auth/me`                   | Authenticated                              |
| POST       | `/api/auth/password`             | Authenticated; currentPassword/newPassword |
| GET        | `/api/admin/users`               | Admin                                      |
| PATCH      | `/api/admin/users/:id/approve`   | Admin; assigned_kit_label                  |
| POST / GET | `/api/admin/kits`                | Admin                                      |
| GET        | `/api/kits/:label`               | Admin or approved assigned student         |
| GET        | `/api/kits/:label/mqtt`          | Same; topic-scoped reader configuration    |
| GET        | `/api/kits/:label/device-config` | Same; USB broker configuration             |

Tests cover privilege escalation attempts, pending-user denial, foreign-kit denial, credential isolation, unknown kits, duplicate emails/labels, threshold validation, password invalidation, fragmented USB acknowledgments, errors/timeouts, and telemetry validation. Hardware USB behavior, NVS persistence, real sensor measurements, and HiveMQ ACL enforcement require the physical board and configured broker; use `docs/acceptance.md` for those checks.
