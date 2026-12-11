# Mycelium · ESP32 Mushroom Fleet

A React dashboard, Express/SQLite REST API, and Arduino firmware for classroom mushroom kits, featuring student approval, per-kit access control, Web Serial USB provisioning, and direct HiveMQ WebSocket monitoring.

---

## Local Setup & Production

Requires **Node.js 24+** (`node:sqlite`) and npm or pnpm (`pnpm install --frozen-lockfile` for pinned dependencies). On Windows without Node on `PATH`, run `powershell -File scripts/run.ps1 <install|dev|build|test|start>`.

```sh
npm install
node scripts/setup-env.js   # Generates .env with a random JWT secret
npm run dev                 # Frontend: http://localhost:5173 | API: [http://127.0.0.1:3001](http://127.0.0.1:3001)
```

* **Database & Auth:** SQLite persists at `data/mushroom.sqlite`. First boot seeds `admin@mushroom.edu` / `AdminPassword123!` (or use `ADMIN_EMAIL` / `ADMIN_PASSWORD` beforehand). Change the default password immediately—production refuses the default password, and all modes refuse the example JWT secret. Tokens expire in 2 hours (stored in `sessionStorage`), and password changes invalidate existing tokens.
* **Production (`npm test && npm run build && npm start`):** Serves `dist` and `/api` on port `3001` (binds to loopback unless `HOST` is set). Deploy behind an HTTPS reverse proxy with same-origin `/api` routing, `NODE_ENV=production`, and consistent SQLite/WAL backups. See [docs/IT-HANDOFF.md](docs/IT-HANDOFF.md).

---

## Classroom Workflow & Telemetry Rules

1. **Register kits:** Sign in as admin and register labels (e.g., `KIT_01`). Defaults: **CO₂ max 800 ppm**, **humidity min 85%**.
2. **Approve students:** Students self-register; admins approve accounts and assign a kit (multiple students can share a kit).
3. **Configure MQTT:** Add HiveMQ credentials (below) and restart the API.
4. **Provision hardware:** Flash firmware once. Admins or approved students open **USB provisioning** in a desktop Chromium browser (HTTPS or localhost), connect via data-capable USB (close Serial Monitor first), and enter 2.4 GHz Wi-Fi credentials. Wi-Fi credentials go directly over USB and are never sent to the server.
5. **Monitor:** View live data and an in-memory rolling buffer of the last 120 readings (no historical telemetry DB).

* **Alerts & Status:** Warnings trigger when **humidity < 85%** or **CO₂ > 800 ppm**, overriding incoming status strings. Kits show **Offline** after 20 seconds without fresh data (retained broker messages are ignored).
* **Mock Sensors:** Firmware currently outputs `mock: true` readings; replace `readSensors()` with your physical sensor driver before production use.

---

## HiveMQ Setup & Security

Copy `config/mqtt.example.json` to `config/mqtt.local.json` (gitignored), populate your cluster host, trusted PEM root CA, and per-kit credentials, and point `MQTT_CONFIG_PATH` to it. Ports: **8883** (device MQTT/TLS) and **8884** (`wss://HOST:8884/mqtt` for browsers).

Create separate credentials for **every** kit with strict topic permissions (**never use wildcards**):

| Credential | Permission | Exact Topic |
| :--- | :--- | :--- |
| `KIT_01` reader | Subscribe only | `telemetry/KIT_01/sensors` |
| `KIT_01` device | Publish only | `telemetry/KIT_01/sensors` |

* **Revocation:** Because students receive shared per-kit reader credentials in their browser, removing a student requires rotating that kit's reader password in HiveMQ and disconnecting active sessions.

---

## Firmware & USB Protocol

`firmware/MushroomKit/MushroomKit.ino` (adapted from [UCM-COSMOS-Digital-Twins/MQTT-Arduino-Template](https://github.com/UCM-COSMOS-Digital-Twins/MQTT-Arduino-Template), MIT license in `firmware/LICENSE.upstream`) publishes non-retained telemetry every 5 seconds and stores configuration atomically in NVS (`Preferences.h`).

* **Flashing:** Use Arduino IDE (**ESP32 by Espressif**, **PubSubClient 2.8**, **ArduinoJson 7.4.2**) or PlatformIO (`cd firmware && pio run --target upload`). For classic 4 MB `esp32dev` boards, you can flash the prebuilt merged image `artifacts/esp32dev/mushroom-kit-full.bin` at `0x0`. Enable USB CDC on boot for S2/S3/C3 targets.
* **Web Serial Protocol (115200 baud, newline-delimited JSON, 12 KB max):**
  1. `{"cmd":"SET_MQTT","label":"KIT_01","host":"...","user":"...","pass":"...","ca":"-----BEGIN CERTIFICATE-----..."}` -> `{"status":"MQTT_SAVED"}` (requires valid NTP time and matching label; no insecure TLS fallback).
  2. `{"cmd":"SET_CONFIG","ssid":"...","pass":"...","label":"KIT_01","co2":800,"humidity":85}` -> `{"status":"CONFIG_SAVED"}` (SSID: 1–32 B; pass: empty or 8–63 B; CO₂: 250–10,000; humidity: 1–100).
* *Note:* Development NVS is unencrypted; enable ESP32 flash encryption and secure boot if physical credential extraction is a concern. See [docs/verification.md](docs/verification.md).

---

## REST API

All endpoints except register/login require `Authorization: Bearer TOKEN` and re-check roles/assignments against SQLite on every request.

| Method | Route | Access & Purpose |
| :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public; creates pending student account |
| `POST` | `/api/auth/login` | Public; returns JWT + user profile |
| `GET` | `/api/auth/me` | Authenticated; current user info |
| `POST` | `/api/auth/password` | Authenticated; update password (`currentPassword`, `newPassword`) |
| `GET` | `/api/admin/users` | Admin; list users |
| `PATCH` | `/api/admin/users/:id/approve` | Admin; approve user & set `assigned_kit_label` |
| `GET / POST` | `/api/admin/kits` | Admin; list or register kits |
| `GET` | `/api/kits/:label` | Admin or assigned student; kit details |
| `GET` | `/api/kits/:label/mqtt` | Admin or assigned student; topic-scoped browser reader config |
| `GET` | `/api/kits/:label/device-config` | Admin or assigned student; USB device publish config |

*Testing:* `npm test` verifies auth, ACL isolation, validation, and USB protocol handling. For physical hardware and broker verification, follow `docs/acceptance.md`.
