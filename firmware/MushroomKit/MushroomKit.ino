// Adapted from UCM-COSMOS-Digital-Twins/MQTT-Arduino-Template (MIT).
// Universal firmware: all network credentials arrive over USB, never in source.
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <Preferences.h>
#include <ArduinoJson.h>
#include <time.h>
#include <math.h>

Preferences prefs;
WiFiClientSecure tls;
PubSubClient mqtt(tls);
String ssid, wifiPass, kitLabel, brokerLabel, brokerHost, brokerUser, brokerPass, caCert;
String serialLine;
int co2Threshold = 800;
float humidityThreshold = 85;
unsigned long lastWiFi = 0, lastMqtt = 0, lastPublish = 0, lastSerial = 0;
bool droppingLine = false, wifiStarted = false;
const size_t MAX_LINE = 12000;
struct SensorReading { float co2; float humidity; bool mock; };

void status(const char* value) { JsonDocument d; d["status"] = value; serializeJson(d, Serial); Serial.println(); }
void fail(const char* error) { JsonDocument d; d["status"] = "ERROR"; d["error"] = error; serializeJson(d, Serial); Serial.println(); }
bool validLabel(const String& s) {
  if (s.length() < 1 || s.length() > 48) return false;
  for (size_t i = 0; i < s.length(); i++) if (!isalnum((unsigned char)s[i]) && s[i] != '_' && s[i] != '-') return false;
  return true;
}
bool validHost(const String& s) {
  if (s.isEmpty() || s.length() > 253) return false;
  for (size_t i=0;i<s.length();i++) if(!isalnum((unsigned char)s[i]) && s[i]!='.' && s[i]!='-') return false;
  return true;
}
void loadConfig() {
  // Each logical configuration is one NVS value, avoiding partial multi-key writes.
  JsonDocument d;
  if (!deserializeJson(d, prefs.getString("config", "{}"))) {
    ssid = d["wifi_ssid"] | ""; wifiPass = d["wifi_pass"] | ""; kitLabel = d["kit_label"] | "";
    co2Threshold = d["co2_threshold"] | 800; humidityThreshold = d["humidity_threshold"] | 85.0f;
  }
  JsonDocument b;
  if (!deserializeJson(b, prefs.getString("mqtt", "{}"))) {
    brokerLabel = b["label"] | ""; brokerHost = b["host"] | ""; brokerUser = b["user"] | ""; brokerPass = b["pass"] | ""; caCert = b["ca"] | "";
  }
}
void configureTransport() {
  mqtt.disconnect(); tls.stop();
  if (!caCert.isEmpty()) tls.setCACert(caCert.c_str());
  mqtt.setServer(brokerHost.c_str(), 8883);
  tls.setHandshakeTimeout(3);
  mqtt.setSocketTimeout(3);
  mqtt.setBufferSize(1024);
  lastMqtt = millis() - 10000;
}
void handleLine(const String& line) {
  JsonDocument d;
  if (deserializeJson(d, line)) { fail("INVALID_JSON"); return; }
  const String cmd = d["cmd"] | "";
  if (cmd == "SET_CONFIG") {
    String s = d["ssid"] | "", p = d["pass"] | "", l = d["label"] | "";
    float h = d["humidity"] | -1.0f;
    int c = d["co2"] | -1;
    if (!d["ssid"].is<String>() || !d["pass"].is<String>() || !d["label"].is<String>() || !d["co2"].is<int>() || !d["humidity"].is<float>() || !validLabel(l) || s.length() < 1 || s.length() > 32 || p.length() > 63 || (p.length() > 0 && p.length() < 8) || c < 250 || c > 10000 || !isfinite(h) || h < 1 || h > 100) { fail("INVALID_CONFIG"); return; }
    JsonDocument n;
    n["wifi_ssid"]=s; n["wifi_pass"]=p; n["kit_label"]=l; n["co2_threshold"]=c; n["humidity_threshold"]=h;
    String saved; serializeJson(n,saved);
    if (prefs.putString("config", saved) == 0) { fail("NVS_WRITE_FAILED"); return; }
    status("CONFIG_SAVED"); Serial.flush();
    loadConfig(); configureTransport();
    WiFi.disconnect(); wifiStarted = false;
  } else if (cmd == "SET_MQTT") {
    String host = d["host"] | "", user = d["user"] | "", pass = d["pass"] | "", ca = d["ca"] | "", l = d["label"] | "";
    if (!validLabel(l) || !validHost(host) || user.isEmpty() || user.length() > 128 || pass.isEmpty() || pass.length() > 256 || ca.length() > 7000 || !ca.startsWith("-----BEGIN CERTIFICATE-----") || ca.indexOf("-----END CERTIFICATE-----") < 0) { fail("INVALID_MQTT_CONFIG"); return; }
    JsonDocument n; n["label"]=l; n["host"]=host; n["user"]=user; n["pass"]=pass; n["ca"]=ca;
    String saved; serializeJson(n,saved);
    if (prefs.putString("mqtt",saved)==0) { fail("NVS_WRITE_FAILED"); return; }
    // Drop the old connection before applying the new broker identity.
    mqtt.disconnect(); tls.stop(); loadConfig(); configureTransport();
    status("MQTT_SAVED");
  } else { fail("UNKNOWN_COMMAND"); }
}
void readSerial() {
  while (Serial.available()) {
    char c = Serial.read(); lastSerial = millis();
    if (c == '\n') {
      if (droppingLine) fail("LINE_TOO_LONG"); else if (!serialLine.isEmpty()) handleLine(serialLine);
      serialLine = ""; droppingLine = false;
    } else if (c != '\r' && !droppingLine) {
      if (serialLine.length() >= MAX_LINE) { droppingLine = true; serialLine = ""; } else serialLine += c;
    }
  }
  if ((!serialLine.isEmpty() || droppingLine) && millis() - lastSerial > 5000) { serialLine=""; droppingLine=false; fail("INCOMPLETE_COMMAND"); }
}
SensorReading readSensors() {
  // Replace this adapter with calibrated hardware readings. No sensor model was specified.
  float phase = millis() / 30000.0f;
  return {750 + 90 * sinf(phase), 86 + 3 * cosf(phase), true};
}
void setup() {
  Serial.setRxBufferSize(16384);
  Serial.begin(115200);
  serialLine.reserve(MAX_LINE);
  if (!prefs.begin("mushroom", false)) { fail("NVS_OPEN_FAILED"); return; }
  loadConfig();
  WiFi.mode(WIFI_STA); WiFi.persistent(false);
  configureTransport();
  configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  status("READY");
}
void loop() {
  readSerial();
  unsigned long now = millis();
  if (ssid.isEmpty() || !validLabel(kitLabel)) { delay(2); return; }
  if (WiFi.status() != WL_CONNECTED) {
    if (!wifiStarted || now - lastWiFi >= 20000) { WiFi.begin(ssid.c_str(), wifiPass.c_str()); wifiStarted=true; lastWiFi=now; }
    delay(2); return;
  }
  // Correct clock and trusted CA are mandatory; never use setInsecure().
  if (brokerHost.isEmpty() || caCert.isEmpty() || brokerLabel != kitLabel || time(nullptr) < 1700000000) { delay(2); return; }
  if (!mqtt.connected() && now - lastMqtt >= 10000 && serialLine.isEmpty()) {
    lastMqtt = now;
    String id = "mushroom-" + String((uint32_t)(ESP.getEfuseMac() >> 32), HEX) + String((uint32_t)ESP.getEfuseMac(), HEX);
    mqtt.connect(id.c_str(), brokerUser.c_str(), brokerPass.c_str());
  }
  mqtt.loop();
  if (mqtt.connected() && now - lastPublish >= 5000) {
    lastPublish = now; SensorReading reading = readSensors();
    if (!isfinite(reading.co2) || !isfinite(reading.humidity)) return;
    JsonDocument d;
    d["label"] = kitLabel; d["co2"] = (int)reading.co2; d["humidity"] = roundf(reading.humidity*10)/10;
    d["co2_threshold"] = co2Threshold; d["humidity_threshold"] = humidityThreshold;
    d["status"] = reading.co2 > co2Threshold || reading.humidity < humidityThreshold ? "WARNING" : "OPTIMAL";
    d["mock"] = reading.mock;
    char payload[512]; serializeJson(d,payload,sizeof(payload));
    String topic = "telemetry/" + kitLabel + "/sensors";
    mqtt.publish(topic.c_str(),payload,false);
  }
  delay(2);
}
