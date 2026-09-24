from pathlib import Path
from xml.sax.saxutils import escape
from reportlab.pdfgen import canvas
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, Flowable
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output' / 'pdf'
OUT.mkdir(parents=True, exist_ok=True)
FILE = OUT / 'Mushroom_Kit_Platform_Specification.pdf'
styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name='DocTitle', fontName='Helvetica-Bold', fontSize=25, leading=29, spaceAfter=16, textColor=colors.black))
styles.add(ParagraphStyle(name='SectionTitle', fontName='Helvetica-Bold', fontSize=19, leading=23, spaceAfter=13, textColor=colors.black))
styles.add(ParagraphStyle(name='Subhead', fontName='Helvetica-Bold', fontSize=11.5, leading=15, spaceBefore=13, spaceAfter=6, textColor=colors.black))
styles.add(ParagraphStyle(name='Copy', fontName='Helvetica', fontSize=10, leading=14.3, spaceAfter=8, textColor=colors.HexColor('#20262B')))
styles.add(ParagraphStyle(name='SmallCopy', parent=styles['Copy'], fontSize=8.8, leading=12, spaceAfter=6))
styles.add(ParagraphStyle(name='Cell', parent=styles['Copy'], fontSize=9, leading=12, spaceAfter=0))
styles.add(ParagraphStyle(name='CellHead', parent=styles['Cell'], fontName='Helvetica-Bold', textColor=colors.white))
styles.add(ParagraphStyle(name='CodeText', fontName='Courier', fontSize=8.2, leading=11, spaceAfter=8))
story=[]
W=A4[0]-100
def p(text, style='Copy'): story.append(Paragraph(text,styles[style]))
def h(text): p(text,'Subhead')
def page(title): story.append(PageBreak());p(title,'SectionTitle')
def step(n,title,body): p(f'<b>{n}. {title}</b> {body}')
def table(headers,rows,widths):
    data=[[Paragraph(escape(x),styles['CellHead']) for x in headers]]
    data += [[Paragraph(escape(str(x)),styles['Cell']) for x in row] for row in rows]
    t=Table(data,colWidths=[W*x for x in widths],repeatRows=1,hAlign='LEFT')
    t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#253E4B')),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,colors.HexColor('#F3F5F6')]),('GRID',(0,0),(-1,-1),.5,colors.HexColor('#D9D9D9')),('VALIGN',(0,0),(-1,-1),'MIDDLE'),('LEFTPADDING',(0,0),(-1,-1),9),('RIGHTPADDING',(0,0),(-1,-1),9),('TOPPADDING',(0,0),(-1,-1),8),('BOTTOMPADDING',(0,0),(-1,-1),8)]))
    story.append(t);story.append(Spacer(1,10))

class Paths(Flowable):
    def __init__(self,mode): Flowable.__init__(self);self.width=W;self.height=142 if mode=='architecture' else 92;self.mode=mode
    def draw(self):
        c=self.canv
        def box(x,y,w,title,detail):
            c.setFillColor(colors.HexColor('#F4F6F7'));c.setStrokeColor(colors.HexColor('#90A0A8'));c.roundRect(x,y,w,43,5,fill=1,stroke=1)
            c.setFillColor(colors.black);c.setFont('Helvetica-Bold',10);c.drawCentredString(x+w/2,y+26,title);c.setFont('Helvetica',8);c.drawCentredString(x+w/2,y+12,detail)
        def arrow(x1,y1,x2,y2,label='',label_y=None,both=False):
            c.setStrokeColor(colors.HexColor('#415B69'));c.setFillColor(colors.HexColor('#415B69'));c.setLineWidth(1.1);c.line(x1,y1,x2,y2)
            import math
            a=math.atan2(y2-y1,x2-x1);q=c.beginPath();q.moveTo(x2,y2);q.lineTo(x2-6*math.cos(a-.45),y2-6*math.sin(a-.45));q.lineTo(x2-6*math.cos(a+.45),y2-6*math.sin(a+.45));q.close();c.drawPath(q,fill=1,stroke=0)
            if both:
                q=c.beginPath();q.moveTo(x1,y1);q.lineTo(x1+6*math.cos(a-.45),y1+6*math.sin(a-.45));q.lineTo(x1+6*math.cos(a+.45),y1+6*math.sin(a+.45));q.close();c.drawPath(q,fill=1,stroke=0)
            if label:c.setFont('Helvetica',8);c.drawCentredString((x1+x2)/2,label_y if label_y is not None else y1+10,label)
        if self.mode=='architecture':
            box(0,82,140,'Hosted website','React files and Express API');box(W-140,82,140,'Admin browser','Website runs on the PC')
            arrow(141,103,W-141,103,'HTTPS website and account data',both=True)
            box(W-140,0,140,'ESP32 kit','Installed C++ firmware')
            arrow(W-70,81,W-70,45,both=True)
            c.setFont('Helvetica',8);c.drawRightString(W-80,61,'USB settings and acknowledgments')
            c.setFont('Helvetica',8.5);c.setFillColor(colors.black);c.drawString(0,36,'The browser can use the local USB port.');c.drawString(0,21,'The hosted server cannot reach that USB port.');c.drawString(0,6,'Wi-Fi details follow only the USB path.')
        else:
            bw=126;box(0,15,bw,'ESP32 kit','Wi-Fi and internet');box((W-bw)/2,15,bw,'HiveMQ Cloud','Message delivery');box(W-bw,15,bw,'Phone or computer','Open monitoring page')
            arrow(bw+2,36,(W-bw)/2-2,36);arrow((W+bw)/2+2,36,W-bw-2,36)
            c.setFont('Helvetica',8);c.drawCentredString(bw/2,1,'MQTT over TLS 8883');c.drawCentredString(W-bw/2,1,'Secure WebSocket 8884')
            c.setFont('Helvetica',8.5);c.drawString(0,76,'Live readings travel through HiveMQ directly to each subscribed browser.')

p('Mushroom Kit Platform Specification','DocTitle')
p('System architecture and operating behavior','Subhead')
p('Version 1.0  |  23 September 2026  |  For the project owner, kit administrator and technical implementer','SmallCopy')
p('The platform gives administrators and students one website for setting up and monitoring ESP32 mushroom kits. An administrator enters the destination Wi-Fi details privately in their browser while the kit is connected to their PC by USB. After setup, the powered kit sends readings over the internet and users monitor through the same website.')
p('<b>The admin does not need to disclose the Wi-Fi password to the project owner.</b> The current application sends it directly from the browser to the kit over USB. It is not sent to the web API or stored in the website database.')
h('What runs where')
table(['Component','Location','Responsibility'],[
('Website and API','Planned Render service','Serve the React interface; authenticate users; approve students; register kits; return authorized connection settings.'),
('SQLite database','Persistent storage on the web host','Store accounts, password hashes, approval state, kit assignments and baseline thresholds.'),
('HiveMQ broker','Separate HiveMQ Cloud service','Authenticate MQTT clients and deliver each kit\'s messages to permitted subscribers.'),
('Browser application','Admin PC or viewer device','Use local USB during setup; connect directly to HiveMQ for live cards and charts.'),
('Firmware','ESP32 flash memory','Remember settings, join Wi-Fi, connect to HiveMQ and publish sensor messages.')],[.24,.27,.49])
h('Current delivery state')
p('The React app, Express API, SQLite storage and USB protocol are implemented. A Render hosting template is prepared. The firmware compiles for a classic ESP32 dev module with 4 MB flash. Seven automated tests pass, including API access controls and serial handling.')
p('<b>The system is not yet a deployed sensor product.</b> A public URL and live broker setup are still pending. Board and sensor models are not yet identified; readSensors() currently generates simulated values. Physical USB provisioning, real sensor readings and end-to-end broker permissions still require validation.')

page('How the website relates to the kit code')
p('The website and the firmware are separate programs. The website runs in a browser; the compiled firmware runs on the ESP32. They communicate using agreed JSON messages and kit labels. The ESP32 does not download or execute the website code.')
story.append(Paths('architecture'));story.append(Spacer(1,9))
h('From source code to running software')
p('The source repository contains both programs. During website deployment, Vite builds the React files into dist. Express serves those files and the /api routes. During firmware preparation, the Arduino C++ sketch is compiled for the identified board and installed into that board over USB. Redeploying the website does not update firmware already installed on kits.')
table(['Source location','Purpose'],[
('src/main.jsx','Login, approvals, fleet view, configuration form and MQTT monitoring.'),
('src/serial.js and src/telemetry.js','USB framing and acknowledgments; incoming telemetry validation.'),
('server/app.js and server/index.js','API, access rules, SQLite initialization and hosted startup.'),
('firmware/MushroomKit/MushroomKit.ino','Firmware parser, NVS storage, Wi-Fi/TLS connection and publishing loop.'),
('render.yaml and firmware/platformio.ini','Hosted deployment settings and the ESP32 build target.')],[.46,.54])
h('Upstream template and universal firmware')
p('The sketch adapts UCM-COSMOS-Digital-Twins/MQTT-Arduino-Template at commit 07f151c9bd20f12dacb75ef2018adfd5618e61db. It retains the WiFiClientSecure and PubSubClient approach, replacing embedded secrets, insecure TLS and shared class topics with persistent provisioning and per-kit telemetry. The upstream MIT license is retained.')
p('One firmware build can serve many kits with the same supported board and sensor arrangement. Each kit receives its own settings later. Different ESP32 chip families or sensor wiring may require a different build. The current website does not install firmware or perform over-the-air firmware updates.')

page('How USB configuration is executed')
p('Before handoff, the implementer installs the correct firmware, registers each kit label and prepares its broker credentials. The administrator then uses the shared website in a supported desktop browser. A data-capable cable and browser USB permission are required.')
step(1,'Authorize the user.','The browser signs in to the API. An admin can select a registered kit; an approved student can configure only their assigned kit through the app. The API rechecks role, approval and assignment for protected requests.')
step(2,'Open the USB connection.','The user chooses Connect via USB and selects the device. Web Serial opens it at 115200 baud. Supported chooser filters include CP210x, CH340 and Espressif USB vendor IDs. The browser briefly allows the board to boot.')
step(3,'Collect the settings privately.','The admin selects the label and enters the Wi-Fi name, Wi-Fi password and thresholds. These form values remain in the browser until sent over USB. No destination Wi-Fi credentials are needed during website hosting setup.')
step(4,'Install the broker settings.','The browser calls GET /api/kits/:label/device-config over HTTPS. The server returns that kit\'s MQTT host, device username, device password, label and trusted CA certificate. The browser sends SET_MQTT over USB and waits for MQTT_SAVED.')
step(5,'Install the growing and Wi-Fi settings.','Only after that acknowledgment does the browser send SET_CONFIG. The firmware validates the values and saves them using Preferences.h in nonvolatile storage, so they survive normal power cycles.')
step(6,'Acknowledge and reconnect.','The firmware returns CONFIG_SAVED after the write succeeds, loads the saved values and reconnects Wi-Fi. The browser reports success and clears the Wi-Fi password field. Success confirms storage, not internet access or sensor operation.')
h('Example command shape')
p('The strings below are explanatory placeholders, not actual credentials. Each command is UTF-8 JSON followed by a newline.','SmallCopy')
p('{"cmd":"SET_CONFIG","ssid":"ADMIN_ENTERS_LOCALLY",<br/> "pass":"ADMIN_ENTERS_LOCALLY","label":"KIT_01",<br/> "co2":800,"humidity":85}','CodeText')
p('Success response: {"status":"CONFIG_SAVED"}','CodeText')
h('Validation and incomplete setup')
p('Labels allow 1-48 letters, digits, underscores or hyphens. CO2 must be an integer from 250 to 10000 ppm; humidity must be 1-100%. Wi-Fi SSIDs are 1-32 bytes; passwords are empty for open networks or 8-63 bytes. The firmware rejects malformed commands and oversized lines. The browser waits up to 15 seconds per acknowledgment and reports errors or disconnections.')
p('The two commands are separate writes. If broker settings save but Wi-Fi settings fail, the entire setup is not complete; correct the issue and repeat it. Confirm a new live reading before treating a kit as online.')

page('How continuous monitoring works')
story.append(Paths('monitor'));story.append(Spacer(1,8))
step(1,'The kit starts independently.','At power-on, firmware loads saved settings and joins Wi-Fi. It synchronizes time for TLS certificate validation, then connects to HiveMQ on port 8883 using its device credential and trusted CA. The saved broker label must match the kit label.')
step(2,'The kit publishes readings.','While connected, it attempts a JSON publication every five seconds to telemetry/{kit_label}/sensors. The readSensors() adapter supplies values. It currently returns mock data and must be replaced for real measurements.')
step(3,'The viewer subscribes.','After website login, the browser requests the permitted kit\'s reader credentials from the API. mqtt.js connects directly to wss://HOST:8884/mqtt and subscribes to the exact kit topic. An admin fleet view opens connections for its displayed kits.')
step(4,'The display updates.','The browser checks the topic, label and numeric values, records the local receipt time and updates the metric cards and charts. The website API is not in the telemetry delivery path and does not record readings.')
h('Example telemetry')
p('{"label":"KIT_01","co2":750,"humidity":86,<br/> "co2_threshold":800,"humidity_threshold":85,<br/> "status":"OPTIMAL","mock":true}','CodeText')
table(['Behavior','Current implementation'],[
('Threshold warnings','CO2 above its maximum OR humidity below its minimum produces a warning. Defaults are 800 ppm and 85%. These are display thresholds, not actuator commands.'),
('Freshness indication','After receiving data, more than 20 seconds without a fresh message shows Offline while the broker connection remains open. Broker loss shows Disconnected; no first message shows Awaiting telemetry.'),
('Displayed history','Last 120 valid readings in the open view, about 10 minutes at the nominal rate. Leaving/reloading the view clears its history.'),
('Delivery behavior','QoS 0, non-retained publishing; the browser ignores retained packets. Missed readings are not replayed and there is no offline buffer.')],[.27,.73])
p('<b>Continuous monitoring means live updates while the kit and viewer are connected.</b> The kit can keep publishing with the admin PC off. Closing every dashboard does not stop publishing, but this implementation does not archive those unseen readings or send background alerts. Mobile browser suspension can interrupt reception.')

page('Settings storage and access boundaries')
table(['Information','Where it is kept','Operational meaning'],[
('Destination Wi-Fi name and password','Browser during setup; ESP32 NVS afterward','Passed directly over USB. Not sent to the API or stored in SQLite.'),
('Broker host, trusted CA and device credential','Server secret configuration; browser during setup; ESP32 NVS','The authorized provisioner receives the selected kit\'s device credential for installation.'),
('Broker reader credential','Server secret configuration; authorized viewer browser','Used for a direct MQTT subscription. HiveMQ must enforce its topic permissions.'),
('Users, assignments and kit baselines','SQLite on persistent hosted storage','Passwords are hashed. Roles, approvals and assignments control protected API access.'),
('Live readings and receipt times','Transient messages and browser memory','No application telemetry database or long-term chart history.')],[.26,.34,.40])
h('How saved settings take effect')
p('Preferences.h stores two JSON values in the mushroom NVS namespace: config holds wifi_ssid, wifi_pass, kit_label, co2_threshold and humidity_threshold; mqtt holds broker settings. Each object is saved as one value to avoid mixed fields within that object. The pair is not a single transaction.')
p('Registered database thresholds are provisioning baselines. Saving different thresholds over USB changes the device settings, not the database baseline. Live telemetry carries the device thresholds, which the browser uses to calculate warnings. No remote MQTT command changes settings in the current implementation.')
h('User access and credential limits')
p('Students register in a pending state. An admin approves them and assigns a kit. JWT login tokens expire after two hours; the API reads current user permissions from SQLite. Password changes invalidate prior API tokens. Multiple students can share one kit.')
p('HiveMQ permissions must allow each device credential to publish only to its own topic and each reader credential to subscribe only to that topic. Client-side topic selection alone does not enforce isolation. The current reader credentials are shared per kit: reassignment, sign-out or API token expiry does not itself revoke an already obtained broker credential or terminate an existing MQTT session. Removing old access requires credential rotation and broker session disconnection.')
p('The Wi-Fi privacy claim describes the current application data path. The browser and physically connected kit handle the password, and this firmware does not enable encrypted NVS. Physical USB access permits reconfiguration. Website login is not a firmware-level authorization mechanism.')

page('Deployment readiness and acceptance')
h('What must be prepared before handing over kits')
step(1,'Confirm the hardware.','Identify board and sensors, pin assignments and power requirements. Replace the mock adapter, build for the correct target and preflash each kit. Prove that actual sensor values reach telemetry.')
step(2,'Deploy the shared website.','Use the prepared Render service or a suitable equivalent. The template runs Node.js 24 with Express and the React build, and stores SQLite on a persistent disk. Configure server secrets and the initial admin account. The real HTTPS address is available only after deployment; localhost is not the shared address.')
step(3,'Prepare HiveMQ.','Install the cluster connection details and trusted CA in protected server configuration. Create separate device and reader credentials for every registered kit label, with exact topic permissions. Kit registration in the app does not create broker credentials automatically.')
step(4,'Arrange network compatibility.','The admin needs 2.4 GHz Wi-Fi with an ordinary password. Current firmware does not implement enterprise username/password Wi-Fi or captive portal login. Devices need internet, clock synchronization and outbound MQTT/TLS; viewers need HTTPS and secure MQTT WebSockets. The admin enters their Wi-Fi details privately at installation.')
h('Test one kit before distributing the fleet')
p('The admin configures a kit through the hosted website on their own PC, without sharing the Wi-Fi password. After CONFIG_SAVED, verify a fresh real reading. Move the kit to its regular power adapter and switch the PC off. Open the same website on a phone using mobile data and verify the correct kit continues to report.')
p('Then verify persistence after a kit reboot, warnings above the CO2 maximum and below the humidity minimum, and the stale/offline indication after power loss. Test a second student and kit to prove isolation at both the API and broker. Wrong Wi-Fi details should leave USB available for correction. Record actual hardware and firmware versions with the test results.')
h('Features outside the current implementation')
p('Stored overnight history, offline backfill, email/SMS/push alerts, automatic fan or humidifier control, browser firmware installation, over-the-air updates and automatic broker account creation are not implemented. These require separate development if needed. Cloud or Wi-Fi outages interrupt delivery; the firmware retries Wi-Fi at roughly 20-second intervals and MQTT at roughly 10-second intervals. The browser retries MQTT every five seconds.')
h('Implementation references')
p('Primary evidence: server/app.js, server/index.js, src/main.jsx, src/serial.js, src/telemetry.js, firmware/MushroomKit/MushroomKit.ino, firmware/platformio.ini and render.yaml. Verification and physical acceptance steps are in docs/verification.md and docs/acceptance.md. All behavior in this document refers to the current local implementation.','SmallCopy')
p('Supporting provider documentation: <link href="https://docs.hivemq.com/hivemq-cloud/authn-authz.html" color="#234F70">HiveMQ authentication and authorization</link>; <link href="https://render.com/docs/web-services" color="#234F70">Render web services</link>; <link href="https://developer.chrome.com/docs/capabilities/serial" color="#234F70">Chrome Web Serial</link>. These links explain the external services; they do not establish that this project is already deployed.','SmallCopy')

def footer(c,doc):
    c.saveState();c.setFillColor(colors.HexColor('#59636A'));c.setFont('Helvetica',8)
    c.drawString(50,31,'Mushroom Kit Platform Specification  |  Version 1.0')
    c.drawRightString(A4[0]-50,31,str(doc.page));c.restoreState()
doc=SimpleDocTemplate(str(FILE),pagesize=A4,rightMargin=50,leftMargin=50,topMargin=43,bottomMargin=48,title='Mushroom Kit Platform Specification',author='Mushroom Kit Project',subject='Hosting architecture USB configuration firmware and live monitoring')
doc.build(story,onFirstPage=footer,onLaterPages=footer)
print(FILE)
