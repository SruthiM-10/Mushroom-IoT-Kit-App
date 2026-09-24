# Verification results

Verified locally on 2026-09-22:

- Node.js 24.19.0: **7 automated tests passed** across API authorization, registration, assignment isolation, password rotation, input validation, serial framing/error/timeout handling, and telemetry validation.
- Vite production build: **passed**.
- PlatformIO `esp32dev`, Espressif32 6.12.0, ArduinoJson 7.4.2, PubSubClient 2.8: **compiled successfully**. Flash: 925,909 / 1,310,720 bytes; RAM: 46,344 / 327,680 bytes.
- Packaged full ESP32 image: `artifacts/esp32dev/mushroom-kit-full.bin`, flash at **0x0**, for a classic ESP32 dev module with 4 MB flash, DIO, 40 MHz flash frequency. No Wi-Fi or MQTT credentials are embedded.
- In-app Chromium browser: admin login, fleet empty state, USB form defaults/disabled submission, desktop and 390 px mobile layout checked. No browser console errors observed. Student and kit creation/approval/access flows were exercised through API integration tests.
- Dependencies installed with a frozen pnpm lockfile. esbuild's install script is explicitly allowed in `pnpm-workspace.yaml`.

Not hardware-verified: USB transmission to a physical ESP32, power-cycle persistence, real sensors, actual HiveMQ TLS connection and broker topic ACLs. See [acceptance.md](acceptance.md).
