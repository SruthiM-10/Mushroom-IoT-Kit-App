# Class access

Students no longer register accounts or wait for approval.

## Administrator setup

1. Open https://mushroom-fleet.onrender.com/ and choose **Administrator sign in**.
2. In **Kits overview → Class access**, enter a class name and click **Create class code**.
3. Copy the code when it appears. Share it only with that class.
4. Under **Assign kits to classes**, choose a class for each kit.

Each kit belongs to one class. Unassigned kits are visible only to administrators. Existing kits initially have no class assigned, so assign them before sharing a code.

## Student use

1. Open the same website on a computer or mobile phone.
2. Enter the class code.
3. Choose a kit number from the class list.

All holders of the code can view all kits in that class. Students cannot configure devices, see broker credentials, or change class assignments. Sessions last two hours; enter the code again afterward.

**Replace code** invalidates the previous code and current class sessions. Save the new code when shown; codes are stored as keyed hashes and cannot be retrieved later.

## Technical behavior

The existing SQLite database is migrated automatically with a classes table and nullable kits.class_id column. Existing administrator accounts, kit settings, and firmware remain intact. Legacy student records are preserved but registration and student password login are disabled.

Class sessions are signed JWTs with a class-specific identity and version. Every metadata/list/stream request checks current class membership in the database. The server checks live stream access before every reading and every five-second heartbeat. Reassignment or code replacement ends unauthorized streams.

The ESP32 continues publishing to its existing HiveMQ topic. Render now relays live readings to authenticated browsers using HTTPS server-sent events, with one MQTT connection per actively viewed kit. Reader credentials stay on Render. The broker connection uses TLS on port 8883 with certificate validation; existing per-kit reader permissions still apply. No additional student broker accounts are needed.

History remains the latest 120 readings in the open browser view; this change does not add long-term storage. Server restart or network loss reconnects the stream automatically. Classes cannot access device provisioning; administrators continue using USB provisioning.

Validation: node --test tests/*.test.js; npm run build. Tests cover cross-class denials, unassigned kits, administrator restrictions, credential non-disclosure, code replacement, and live stream revocation after reassignment.
