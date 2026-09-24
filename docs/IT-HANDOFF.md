# One-time preparation for the mushroom kit program

This page is for the technical person preparing the service, not the everyday kit administrator. The deliverable is a working HTTPS URL and preflashed kits. Give the kit administrator `START-HERE.md` afterward.

**Do not collect the administrator's Wi-Fi password.** The administrator enters it privately in the website on their own PC while the kit is connected over USB. The current implementation sends Wi-Fi settings directly to the kit through Web Serial, not through the server or database. Hosting and HiveMQ setup do not require the school's Wi-Fi credentials. Use a separate network you control for pre-delivery testing.

## Website hosting

Run the React build and Express API together. Node.js 24+ and persistent SQLite storage are required. Keep one server instance for this SQLite deployment. Terminate HTTPS at the hosting provider or an appropriately configured reverse proxy.

An optional `render.yaml` is included for [Render](https://render.com/docs/web-services). It uses a **paid** service with a persistent disk; do not apply it without the account owner's approval of the cost. Render assigns the actual `onrender.com` address and provides HTTPS. A custom domain is optional. [Persistent disks require a paid service](https://render.com/docs/disks).

For that route:

1. Put this project in an owner-approved Git repository. Do not upload `.env`, `data`, `config/mqtt.local.json`, `.tools`, `.platformio`, `node_modules`, or other ignored files.
2. In Render, create a Blueprint from that repository using `render.yaml`.
3. Supply a real `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` (at least 12 characters; avoid the example password). Put the actual broker configuration described below into the secret `MQTT_CONFIG_JSON` variable. The template generates `JWT_SECRET` and configures persistent storage.
4. Review and authorize the paid service/disk before deploying. No Render service has been created by preparing this template.
5. Verify the deployment is healthy and sign in at the exact HTTPS URL shown by Render.

For a school-managed host: install dependencies with the lockfile, build with `pnpm run build`, and start `node server/index.js`. Configure `NODE_ENV=production`, `JWT_SECRET`, the seed admin account, and `DATABASE_PATH` on durable storage. `HOST` defaults to `127.0.0.1`; set it appropriately for the host. `TRUST_PROXY_HOPS=1` is only appropriate when requests pass through exactly one trusted reverse proxy. Restrict direct backend access in that arrangement. `/api/health` verifies the process and database, not kit connectivity. Set up database backups. Admin environment values only seed the initial account; they do not reset existing passwords.

## Messaging service

HiveMQ is the delivery service for readings; it is not the student/admin website.

1. Create or use an owner-approved HiveMQ Cloud cluster with the required per-topic permissions.
2. Prepare two credentials per kit: a device credential that can publish only to `telemetry/KIT_01/sensors`, and a reader credential that can subscribe only to that topic. Repeat for each exact kit label. Avoid default wildcard permissions.
3. Obtain the correct PEM root CA for the cluster's TLS certificate chain. Do not disable TLS validation.
4. Fill the structure in `config/mqtt.example.json` with real values. Put the resulting JSON into the host's secret `MQTT_CONFIG_JSON` setting, or into a protected file referenced by `MQTT_CONFIG_PATH`. JSON takes precedence if both are set. Never put these credentials in Git.
5. Restart/redeploy after changes. Verify at the broker that a KIT_01 credential cannot access KIT_02. Follow the credential rotation/reassignment limitations documented in `README.md`.

See [HiveMQ authentication and permissions](https://docs.hivemq.com/hivemq-cloud/authn-authz.html). The app does not automatically create these credentials when an admin registers a kit.

## Network and hardware

- Confirm the actual ESP32 chip/board and sensor models, pins, and power requirements before flashing. The existing image targets a classic ESP32 dev module with 4 MB flash, not all ESP32 variants.
- Replace the mock `readSensors()` adapter with the actual sensor drivers and set `mock=false` only for real measurements. Compile and test the resulting firmware.
- Preflash all kits and attach labels before handoff. The website currently configures installed firmware; it does not install firmware on blank boards.
- Register the kit labels in the app and prepare their messaging credentials before handoff, so routine USB setup does not require the kit administrator to manage broker accounts.
- Ask the admin/IT team to have a 2.4 GHz IoT Wi-Fi network available with ordinary SSID/password authentication and no captive login page. They retain the credentials and enter them privately during USB setup. Current firmware does not implement enterprise Wi-Fi authentication.
- Allow devices outbound MQTT/TLS on TCP 8883 and clock synchronization. Allow browsers secure MQTT WebSockets on TCP 8884 and the app's HTTPS website on TCP 443.
- Confirm desktop Chrome/Edge and the board's USB serial driver work on the admin PC. [Web Serial is available on supported desktop Chrome platforms](https://developer.chrome.com/docs/capabilities/serial).

## Ready-to-hand-over test

Complete `docs/acceptance.md` for a real kit, including topic isolation, reboot persistence, warnings, and loss of connectivity. Then power the kit independently and verify its real readings from a phone on mobile data while the admin PC is off.

Give the administrator only:

- The actual HTTPS website address and their account details through a private channel.
- Prepared, labelled kits and data-capable USB cables.
- The simple `START-HERE.md` checklist. The administrator supplies their own Wi-Fi settings privately during USB configuration; these are not part of the delivery package.

Do not describe the service as live until the actual deployment and remote test pass.
