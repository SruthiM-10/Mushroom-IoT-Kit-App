# Hardware and broker acceptance checks

- Build and flash for the exact ESP32 board. With no network configuration, expect `READY` and responsive USB commands.
- Connect from Chrome/Edge over localhost or HTTPS. Wrong browser or cable should show a useful connection error, never configuration success.
- Send malformed, fragmented, and oversized serial input. Verify the next valid command is accepted. Invalid ranges must not modify saved configuration.
- Install the actual broker CA and device credentials. Send SET_CONFIG; only CONFIG_SAVED should trigger browser success. Disconnect during write and verify an error. An acknowledgment timeout is not success.
- Power-cycle after saving and verify automatic Wi-Fi/MQTT reconnect with the same label and thresholds. Connect to a wrong SSID and verify USB remains available for correction.
- Verify certificate validation succeeds with the broker CA and fails with an unrelated CA. Never enable setInsecure(). Ensure NTP is reachable.
- Verify messages every five seconds on only the assigned topic; confirm mock:true until live sensors are integrated.
- At HiveMQ, use KIT_01 reader credentials to attempt subscribing to KIT_02 and wildcard telemetry/#; both must fail. The reader must not publish. KIT_01 device must not publish KIT_02 or subscribe to any topic.
- Login as pending student; API and UI must deny provisioning and monitoring. Approve and assign; verify the waiting state refreshes and the exact kit appears.
- Unplug a running kit. After 20 seconds without fresh readings the fleet should show Offline. A retained old reading must not mark the kit live.
- Raise CO2 above its threshold or lower humidity below its threshold; both should visibly warn. Restore readings to targets and verify recovery.
- Test two approved students assigned to different kits in separate browser sessions. Reassign one, rotate affected credentials, disconnect old MQTT sessions, and verify old access is denied at the broker.
- Check keyboard navigation and mobile layout; chart values remain available in readable metric cards. Change the seeded admin password and confirm its old JWT no longer works.
