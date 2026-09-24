# From today to a working mushroom kit

**The admin enters the Wi-Fi details privately on their own PC, with the kit connected by USB. You do not collect their Wi-Fi password.**

The current website sends those details directly from the browser to the kit over USB. It does not send them to the website server or store them in the website database. The kit stores them so it can reconnect after a power cycle.

There are two separate jobs: prepare the product once, then let the admin configure each kit. Follow the steps below in order.

## Step 1 — You: send photos of the hardware

Send clear photos of:

- The ESP32 board, with its printed model visible.
- Each sensor, with any model numbers visible.
- The wiring between the sensors and the board.

You do not need to identify the parts yourself. We need these photos to choose the correct firmware and replace the demonstration readings with actual measurements. Do not install the current binary on an unidentified board.

**No school Wi-Fi details are needed for this step.**

## Step 2 — You: open the hosting account

You have chosen a hosted website, so you do not need a school server.

Create or sign in to your account at https://dashboard.render.com/ and tell me when you reach the dashboard. Stop there for now. Do not enter technical settings or purchase a plan yet. We will review the hosting cost before creating the service.

**Render is where the website is hosted. The admin and students will not need Render accounts.**

## Step 3 — We prepare the shared website and messaging service

With your account access and approval of any costs, I will help you:

1. Put the app online using the prepared hosting configuration.
2. Set up HiveMQ, the service that delivers kit readings to the website.
3. Prepare each kit label and its messaging connection details.
4. Create the administrator's website account.
5. Record the actual website address supplied by the host.

You may need to create/sign in to the messaging account yourself. I will guide that separately. These service accounts are separate from the school's Wi-Fi credentials.

**There is no shared website address yet.** The earlier `http://127.0.0.1:3001` is only a local preview. Do not give it to the admin as the shared website.

Once published, record the real address here:

**Our mushroom website: ________________________________________**

Admins and students will use this same address. They will not use the HiveMQ documentation page, HiveMQ console, or Render dashboard for everyday operation.

## Step 4 — We prepare and test the kits before delivery

After identifying the hardware, I will help you install the correct firmware and verify the actual sensors. You will need to physically connect a kit to your computer for installation and testing.

Test one kit first using a network you control. This does not require the admin's network name or password. The admin will replace the test network settings later over USB.

For each kit, prepare:

- Correct firmware already installed.
- A printed label, such as `KIT_01`, already registered on the website.
- Messaging credentials already prepared for that exact label.
- A data-capable USB cable and a suitable power supply.

The website's USB configuration tool saves settings into installed firmware. It does not install firmware on a blank board. Preparing labels and messaging credentials beforehand keeps those technical steps out of the admin's routine.

## Step 5 — You: take the prepared kits to the admin

Bring:

- The prepared, labelled kits.
- The USB data cables and power supplies.
- The actual website address.
- The admin's website sign-in details, delivered privately.

**Do not ask the admin to send you their Wi-Fi password.**

Ask only that they have a compatible network available: 2.4 GHz Wi-Fi with a normal Wi-Fi password. The current firmware does not support a browser sign-in page or a university username-and-password Wi-Fi login. If necessary, the admin can arrange an appropriate IoT network with their IT team without sharing the password with you.

Say this:

> “Please open this website in Chrome or Edge on your PC and sign in. Plug in a kit, select its label, and enter your Wi-Fi details yourself. The settings go directly to the kit over USB; you do not need to give us the password.”

## Step 6 — Admin: privately configure each kit

For each kit, the admin performs these steps:

1. Open the shared website in desktop Chrome or Edge and sign in.
2. Plug the kit into that PC with the USB data cable.
3. Open **USB provisioning** and click **Connect via USB**.
4. Choose the kit's USB port in the browser popup.
5. Select the label printed on the kit, for example `KIT_01`.
6. Enter the Wi-Fi name and password themselves. Use the network where the kit will operate.
7. Leave CO₂ at **800** and humidity at **85** as the starting targets.
8. Click **Flash Configuration to Kit**. That button means **save these settings to the kit**.
9. Wait for **Configuration saved**, then open **Fleet overview** and click the kit to check for live readings. Saving settings alone does not prove that Wi-Fi has connected.
10. Disconnect the kit from the PC and connect it to its regular power supply. Check that readings resume.

The admin keeps the password private throughout this process. If they want privacy while typing, you can step away. Repeat for the other kits.

## Step 7 — Admin and students: monitor from the same website

1. Each student opens the shared website and creates an account.
2. The admin opens **Student access**, selects that student's kit, and clicks **Approve**.
3. The student signs in on a computer, tablet, or phone to see their kit. The admin can view the whole fleet.

The kit needs power, Wi-Fi, and internet. The person monitoring needs internet. They do not have to be on the same network, and the admin's PC can be switched off.

Use a desktop PC for USB setup. Phones can be used for monitoring. Repeat USB configuration only if settings need to change, such as moving to another Wi-Fi network.

## Final check before distributing the fleet

With one real kit configured by the admin:

- Power it independently, with the admin PC switched off.
- Open the shared website on a phone using mobile data.
- Confirm current, real readings appear for the correct kit, without a simulated-data notice.

Do this successfully before distributing the remaining kits. The current charts collect readings while the page is open; stored overnight history is not implemented.

## What you need to do right now

**Send the hardware photos, and create/sign in to your Render account. Nothing involving the admin's Wi-Fi is required now.**
