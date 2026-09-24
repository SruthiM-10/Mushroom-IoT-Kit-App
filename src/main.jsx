import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import mqtt from "mqtt";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  CartesianGrid,
} from "recharts";
import { KitSerial } from "./serial";
import { parseTelemetry } from "./telemetry";
import "./style.css";

let token = sessionStorage.getItem("mushroom-token");
async function api(url, options = {}) {
  const response = await fetch("/api" + url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 401 && url !== "/auth/login")
      window.dispatchEvent(new Event("session-expired"));
    throw new Error(data.error || "Request failed");
  }
  return data;
}
const post = (url, body, method = "POST") =>
  api(url, { method, body: JSON.stringify(body) });
function Field({ label, children, ...props }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children || <input {...props} />}
    </label>
  );
}
function Alert({ message }) {
  return message ? (
    <div role="alert" className="alert">
      {message}
    </div>
  ) : null;
}
function App() {
  const [user, setUser] = useState(null),
    [loading, setLoading] = useState(!!token),
    [page, setPage] = useState("overview");
  const logout = () => {
    token = null;
    sessionStorage.removeItem("mushroom-token");
    setUser(null);
    setPage("overview");
  };
  useEffect(() => {
    if (token)
      api("/auth/me")
        .then(setUser)
        .catch(logout)
        .finally(() => setLoading(false));
    window.addEventListener("session-expired", logout);
    return () => window.removeEventListener("session-expired", logout);
  }, []);
  useEffect(() => {
    if (!user || user.role === "admin") return;
    const id = setInterval(
      () =>
        api("/auth/me")
          .then(setUser)
          .catch(() => {}),
      15000,
    );
    return () => clearInterval(id);
  }, [user?.id]);
  if (loading)
    return (
      <main className="auth">
        <p role="status">Opening your grow room…</p>
      </main>
    );
  if (!user)
    return (
      <Auth
        onLogin={(u) => {
          setUser(u);
          setPage("overview");
        }}
      />
    );
  const approved = user.role === "admin" || user.is_approved;
  return (
    <div className="layout">
      <aside>
        <a className="brand" href="#" onClick={(e) => e.preventDefault()}>
          <span className="brandmark">m</span> mycelium
          <span className="branddot">.</span>
        </a>
        <p className="workspace">CULTIVATION WORKSPACE</p>
        <nav aria-label="Main navigation">
          <button
            className={page === "overview" ? "active" : ""}
            onClick={() => setPage("overview")}
          >
            ◉{" "}
            <span>
              {user.role === "admin" ? "Fleet overview" : "My grow room"}
            </span>
          </button>
          {approved && (
            <button
              className={page === "provision" ? "active" : ""}
              onClick={() => setPage("provision")}
            >
              ⌁ <span>USB provisioning</span>
            </button>
          )}
          <button
            className={page === "account" ? "active" : ""}
            onClick={() => setPage("account")}
          >
            ◎ <span>Account settings</span>
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className="avatar">{user.name[0].toUpperCase()}</div>
          <div>
            <strong>{user.name}</strong>
            <small>
              {user.role === "admin" ? "Administrator" : "Student grower"}
            </small>
          </div>
          <button className="logout" onClick={logout}>
            Sign out
          </button>
        </div>
      </aside>
      <main className="content">
        <header className="topbar">
          <span>UCM · DIGITAL TWINS LAB</span>
          <span className="pill">
            {user.role === "admin" ? "Admin workspace" : "Student workspace"}
          </span>
        </header>
        {page === "account" ? (
          <Account logout={logout} />
        ) : !approved ? (
          <section className="empty panel">
            <div className="empty-icon">◷</div>
            <h1>A little time to take root.</h1>
            <p>Your account is awaiting Admin approval.</p>
            <p>
              Your administrator will assign a kit. This page checks
              automatically.
            </p>
            <button onClick={() => api("/auth/me").then(setUser)}>
              Check approval status
            </button>
          </section>
        ) : page === "provision" ? (
          <Provision user={user} />
        ) : user.role === "admin" ? (
          <Admin />
        ) : (
          <>
            <Heading
              eyebrow="YOUR CONNECTED CULTIVATION KIT"
              title="Your grow room."
              description="A closer look at the conditions helping your mushrooms thrive."
            />
            {user.assigned_kit_label ? (
              <Monitor
                key={user.assigned_kit_label}
                label={user.assigned_kit_label}
              />
            ) : (
              <Alert message="No kit assigned. Contact your administrator." />
            )}
          </>
        )}
      </main>
    </div>
  );
}
function Heading({ eyebrow, title, description, children }) {
  return (
    <div className="heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children}
    </div>
  );
}
function Auth({ onLogin }) {
  const [register, setRegister] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const b = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (register) {
        await post("/auth/register", b);
        setRegister(false);
        setNotice("Account created. Sign in to check your approval status.");
      } else {
        const d = await post("/auth/login", b);
        token = d.token;
        sessionStorage.setItem("mushroom-token", token);
        onLogin(d.user);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth">
      <section className="auth-story">
        <div className="brand">
          <span className="brandmark">m</span> mycelium.
        </div>
        <div>
          <p className="eyebrow">SMALL KITS. LIVING SYSTEMS.</p>
          <h1>
            Good things
            <br />
            grow together.
          </h1>
          <p>
            Your mushroom cultivation lab, connected.
            <br />
            Observe, learn, and grow with every reading.
          </p>
          <div className="mushroom-art" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
        </div>
        <small>UCM · COSMOS DIGITAL TWINS</small>
      </section>
      <section className="auth-form">
        <p className="eyebrow">WELCOME TO THE GROW ROOM</p>
        <h2>{register ? "Start your growing journey." : "Welcome back."}</h2>
        <p>
          {register
            ? "Create a student account. Your administrator will assign your kit."
            : "Sign in to care for your connected kits."}
        </p>
        <Alert message={error} />
        {notice && (
          <p role="status" className="success">
            {notice}
          </p>
        )}
        <form onSubmit={submit}>
          {register && (
            <Field
              label="Full name"
              name="name"
              autoComplete="name"
              maxLength={100}
              required
            />
          )}
          <Field
            label="Email address"
            name="email"
            type="email"
            autoComplete="username"
            required
          />
          <Field
            label="Password"
            name="password"
            type="password"
            autoComplete={register ? "new-password" : "current-password"}
            minLength={register ? 12 : undefined}
            maxLength={72}
            required
          />
          {register && <small>Use at least 12 characters.</small>}
          <button className="primary" disabled={busy}>
            {busy
              ? "Please wait…"
              : register
                ? "Create student account"
                : "Sign in →"}
          </button>
        </form>
        <button
          className="text-button"
          onClick={() => {
            setRegister(!register);
            setError("");
            setNotice("");
          }}
        >
          {register
            ? "Already registered? Sign in"
            : "New here? Create a student account"}
        </button>
      </section>
    </main>
  );
}
function Account({ logout }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <>
      <Heading
        eyebrow="YOUR ACCOUNT"
        title="Account settings."
        description="Change your password. You’ll sign in again afterward."
      />
      <form
        className="panel narrow"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await post(
              "/auth/password",
              Object.fromEntries(new FormData(e.currentTarget)),
            );
            logout();
          } catch (e) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Alert message={error} />
        <Field
          label="Current password"
          type="password"
          name="currentPassword"
          autoComplete="current-password"
          required
        />
        <Field
          label="New password (12–72 characters)"
          type="password"
          name="newPassword"
          minLength={12}
          maxLength={72}
          autoComplete="new-password"
          required
        />
        <button className="primary" disabled={busy}>
          Change password
        </button>
      </form>
    </>
  );
}
function Admin() {
  const [kits, setKits] = useState([]),
    [users, setUsers] = useState([]),
    [error, setError] = useState(""),
    [create, setCreate] = useState(false),
    [selected, setSelected] = useState(""),
    [busy, setBusy] = useState(false);
  async function refresh() {
    try {
      const [k, u] = await Promise.all([
        api("/admin/kits"),
        api("/admin/users"),
      ]);
      setKits(k);
      setUsers(u);
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 20000);
    return () => clearInterval(id);
  }, []);
  const pending = users.filter((u) => !u.is_approved).length;
  return (
    <>
      <Heading
        eyebrow="THE BIG PICTURE"
        title="A little care. A lot of growth."
        description="Manage your kits, welcome your growers, and keep your lab connected."
      >
        <button className="primary" onClick={() => setCreate(!create)}>
          + Register a kit
        </button>
      </Heading>
      <Alert message={error} />
      <div className="stats">
        <div>
          <span>Registered kits</span>
          <strong>{String(kits.length).padStart(2, "0")}</strong>
          <small>Your connected growing community</small>
        </div>
        <div>
          <span>Approved growers</span>
          <strong>{String(users.length - pending).padStart(2, "0")}</strong>
          <small>Assigned and ready to grow</small>
        </div>
        <div>
          <span>Awaiting approval</span>
          <strong>
            {String(pending).padStart(2, "0")}
            <i className="status-dot amber" />
          </strong>
          <small>A new journey starts with you</small>
        </div>
      </div>
      {create && (
        <form
          className="panel inline-form"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              const b = Object.fromEntries(new FormData(e.currentTarget));
              await post("/admin/kits", {
                ...b,
                co2_threshold: Number(b.co2_threshold),
                humidity_threshold: Number(b.humidity_threshold),
              });
              setCreate(false);
              await refresh();
            } catch (e) {
              setError(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field
            label="Kit label"
            name="kit_label"
            placeholder="KIT_01"
            pattern="[A-Za-z0-9_-]{1,48}"
            required
          />
          <Field
            label="CO₂ maximum (ppm)"
            type="number"
            name="co2_threshold"
            min={250}
            max={10000}
            defaultValue={800}
            required
          />
          <Field
            label="Humidity minimum (%)"
            type="number"
            step="0.1"
            name="humidity_threshold"
            min={1}
            max={100}
            defaultValue={85}
            required
          />
          <button className="primary" disabled={busy}>
            Register
          </button>
        </form>
      )}
      <div className="section-title">
        <h2>
          Your kit fleet <span className="count">{kits.length}</span>
        </h2>
        <span className="muted">Pink oyster · Pleurotus djamor</span>
      </div>
      {!kits.length ? (
        <div className="panel empty">
          <h3>Make room for your first kit.</h3>
          <p>
            Register a label, then provision its Wi-Fi and thresholds over USB.
          </p>
        </div>
      ) : (
        <div className="fleet-grid">
          {kits.map((k) => (
            <FleetCard
              key={k.id}
              kit={k}
              onClick={() =>
                setSelected(selected === k.kit_label ? "" : k.kit_label)
              }
            />
          ))}
        </div>
      )}
      {selected && (
        <section className="panel">
          <button className="text-button" onClick={() => setSelected("")}>
            Close kit details ×
          </button>
          <Monitor key={selected} label={selected} />
        </section>
      )}
      <div className="section-title">
        <h2>
          Student access <span className="count">{users.length}</span>
        </h2>
        <span className="muted">Approve and assign a growing space</span>
      </div>
      <section className="panel table-wrap">
        <table>
          <caption className="sr-only">
            Student approvals and kit assignments
          </caption>
          <thead>
            <tr>
              <th>Student</th>
              <th>Access</th>
              <th>Assigned kit</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <StudentRow
                key={u.id}
                user={u}
                kits={kits}
                refresh={refresh}
                onError={setError}
              />
            ))}
            {!users.length && (
              <tr>
                <td colSpan={4} className="empty">
                  New student registrations will appear here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
      <p className="footer-note">Growing knowledge, one kit at a time.</p>
    </>
  );
}
function StudentRow({ user, kits, refresh, onError }) {
  const [assigned, setAssigned] = useState(user.assigned_kit_label || ""),
    [busy, setBusy] = useState(false);
  return (
    <tr>
      <td>
        <strong>{user.name}</strong>
        <small>{user.email}</small>
      </td>
      <td>
        <span className={"badge " + (user.is_approved ? "green" : "amber")}>
          {user.is_approved ? "Approved" : "Pending approval"}
        </span>
      </td>
      <td>
        <select
          aria-label={`Assign kit to ${user.name}`}
          value={assigned}
          onChange={(e) => setAssigned(e.target.value)}
        >
          <option value="">Select a kit</option>
          {kits.map((k) => (
            <option key={k.id}>{k.kit_label}</option>
          ))}
        </select>
      </td>
      <td>
        <button
          disabled={!assigned || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await post(
                `/admin/users/${user.id}/approve`,
                { assigned_kit_label: assigned },
                "PATCH",
              );
              await refresh();
            } catch (e) {
              onError(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Saving…" : user.is_approved ? "Update kit" : "Approve →"}
        </button>
      </td>
    </tr>
  );
}
function useTelemetry(label) {
  const [data, setData] = useState(null),
    [history, setHistory] = useState([]),
    [connection, setConnection] = useState("Connecting"),
    [error, setError] = useState(""),
    [now, setNow] = useState(Date.now());
  useEffect(() => {
    let client,
      cancelled = false;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    setData(null);
    setHistory([]);
    setError("");
    setConnection("Connecting");
    api(`/kits/${encodeURIComponent(label)}/mqtt`)
      .then((c) => {
        if (cancelled) return;
        client = mqtt.connect(c.url, {
          username: c.username,
          password: c.password,
          clientId: "web_" + crypto.randomUUID(),
          reconnectPeriod: 5000,
          connectTimeout: 10000,
          clean: true,
        });
        client.on("connect", () =>
          client.subscribe(c.topic, { qos: 0 }, (err, grants) => {
            if (cancelled) return;
            if (err || !grants?.length || grants.some((g) => g.qos === 128)) {
              setError("Broker denied access to this kit");
              setConnection("Disconnected");
            } else {
              setError("");
              setConnection("Connected");
            }
          }),
        );
        client.on("message", (topic, payload, packet) => {
          if (topic !== c.topic || packet.retain) return;
          const d = parseTelemetry(payload.toString(), label);
          if (!d) return;
          const point = {
            ...d,
            receivedAt: Date.now(),
            time: new Date().toLocaleTimeString(),
          };
          setData(point);
          setHistory((h) => [...h.slice(-119), point]);
        });
        client.on("offline", () => setConnection("Disconnected"));
        client.on("error", () =>
          setError(
            "Could not connect to the broker. Check credentials and topic permissions.",
          ),
        );
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e.message);
          setConnection("Not configured");
        }
      });
    return () => {
      cancelled = true;
      clearInterval(timer);
      client?.end(true);
    };
  }, [label]);
  return {
    data,
    history,
    error,
    status:
      connection !== "Connected"
        ? connection
        : !data
          ? "Awaiting telemetry"
          : now - data.receivedAt > 20000
            ? "Offline"
            : data.status === "WARNING"
              ? "Needs attention"
              : "Optimal",
  };
}
function FleetCard({ kit, onClick }) {
  const { data, status } = useTelemetry(kit.kit_label);
  return (
    <button className="fleet-card" onClick={onClick}>
      <div className="card-top">
        <span className="kit-icon">⌁</span>
        <span
          className={
            "badge " +
            (status === "Optimal"
              ? "green"
              : status === "Needs attention"
                ? "amber"
                : "")
          }
        >
          {status}
        </span>
      </div>
      <h3>{kit.kit_label}</h3>
      <p>Pink oyster mushroom kit</p>
      <div className="mini-metrics">
        <div>
          <strong>{data?.co2 ?? "—"}</strong>
          <small>CO₂ · ppm</small>
        </div>
        <div>
          <strong>
            {data?.humidity ?? "—"}
            {data ? "%" : ""}
          </strong>
          <small>Humidity</small>
        </div>
      </div>
      <div className="card-bottom">
        <span>
          {kit.students.length
            ? kit.students.map((s) => s.name).join(", ")
            : "No students assigned"}
        </span>
        <span aria-hidden="true">↗</span>
      </div>
    </button>
  );
}
function Monitor({ label }) {
  const { data, history, status, error } = useTelemetry(label);
  return (
    <>
      <div className="section-title">
        <h2>{label}</h2>
        <span className={"badge " + (status === "Optimal" ? "green" : "amber")}>
          {status}
        </span>
      </div>
      <Alert message={error} />
      <div className="monitor-metrics">
        <Metric
          title="Carbon dioxide"
          value={data?.co2}
          unit="ppm"
          threshold={data?.co2_threshold}
          warning={data && data.co2 > data.co2_threshold}
          note="Maximum"
        />
        <Metric
          title="Relative humidity"
          value={data?.humidity}
          unit="%"
          threshold={data?.humidity_threshold}
          warning={data && data.humidity < data.humidity_threshold}
          note="Minimum"
        />
      </div>
      {data?.mock && (
        <p className="notice">
          SIMULATED SENSOR DATA · Replace the firmware sensor adapter to monitor
          physical conditions.
        </p>
      )}
      <div className="chart-grid">
        {[
          { key: "co2", title: "CO₂ over time", unit: "ppm", color: "#276652" },
          {
            key: "humidity",
            title: "Humidity over time",
            unit: "%",
            color: "#b07447",
          },
        ].map((m) => (
          <section className="panel chart" key={m.key}>
            <h3>
              {m.title} <small>{m.unit}</small>
            </h3>
            <p className="muted">Last 120 readings · Updated every 5 seconds</p>
            {history.length ? (
              <ResponsiveContainer width="100%" height={240}>
                <LineChart
                  data={history}
                  accessibilityLayer
                  margin={{ right: 20, left: 0, top: 10, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="time"
                    minTickGap={55}
                    tick={{ fontSize: 10 }}
                  />
                  <YAxis
                    domain={m.key === "humidity" ? [0, 100] : [0, "auto"]}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip />
                  <ReferenceLine
                    y={data[m.key + "_threshold"]}
                    stroke="#ba7145"
                    strokeDasharray="4 4"
                  />
                  <Line
                    type="monotone"
                    dataKey={m.key}
                    stroke={m.color}
                    strokeWidth={2.5}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="chart-empty">
                Waiting for the first sensor reading…
              </div>
            )}
          </section>
        ))}
      </div>
      <p className="muted">
        {data
          ? "Last reading: " + new Date(data.receivedAt).toLocaleTimeString()
          : "Readings will appear when your kit connects."}{" "}
        · History is kept in this browser session while this view is open.
      </p>
    </>
  );
}
function Metric({ title, value, unit, threshold, warning, note }) {
  return (
    <div className={"metric panel " + (warning ? "warning" : "")}>
      <span>{title}</span>
      <strong>
        {value ?? "—"} <small>{unit}</small>
      </strong>
      <p>
        {threshold
          ? `${note} target: ${threshold} ${unit}`
          : "Waiting for sensor thresholds"}
      </p>
      {warning && (
        <span role="status" className="warning-label">
          ⚠ Outside target range
        </span>
      )}
    </div>
  );
}
function Provision({ user }) {
  const [kits, setKits] = useState([]),
    [kit, setKit] = useState(""),
    [co2, setCo2] = useState(800),
    [humidity, setHumidity] = useState(85),
    [connected, setConnected] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const serial = useRef(null);
  useEffect(() => {
    (user.role === "admin"
      ? api("/admin/kits")
      : api(`/kits/${user.assigned_kit_label}`).then((k) => [k])
    )
      .then((k) => {
        setKits(k);
        setKit(k[0]?.kit_label || "");
      })
      .catch((e) => setError(e.message));
    return () => {
      serial.current?.close();
    };
  }, [user.assigned_kit_label]);
  useEffect(() => {
    const k = kits.find((k) => k.kit_label === kit);
    if (k) {
      setCo2(k.co2_threshold);
      setHumidity(k.humidity_threshold);
    }
  }, [kit, kits]);
  async function connect() {
    setBusy(true);
    setError("");
    try {
      await serial.current?.close();
      serial.current = new KitSerial(() => setConnected(false));
      await serial.current.connect();
      setConnected(true);
      setMessage("USB connected. Your kit is ready to configure.");
    } catch (e) {
      setError(e.message);
      await serial.current?.close();
    } finally {
      setBusy(false);
    }
  }
  async function configure(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const form = e.currentTarget;
    try {
      const b = Object.fromEntries(new FormData(form));
      const broker = await api(`/kits/${kit}/device-config`);
      await serial.current.send(broker, "MQTT_SAVED");
      await serial.current.send(
        {
          cmd: "SET_CONFIG",
          ssid: b.ssid,
          pass: b.pass,
          label: kit,
          co2: Number(co2),
          humidity: Number(humidity),
        },
        "CONFIG_SAVED",
      );
      setMessage(
        "Configuration saved to your kit. It is reconnecting to Wi-Fi.",
      );
      form.elements.pass.value = "";
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading
        eyebrow="FROM YOUR BROWSER TO YOUR KIT"
        title="Let’s get growing."
        description="Connect your ESP32 by USB, add your network, and give your kit its growing targets."
      />
      <div className="provision-grid">
        <section className="panel">
          <div className="section-title">
            <h2>
              <span className="step">1</span> Connect your kit
            </h2>
            <span className={"badge " + (connected ? "green" : "")}>
              {connected ? "Connected" : "Disconnected"}
            </span>
          </div>
          <p>
            Use a data-capable USB cable. Close Arduino Serial Monitor before
            connecting.
          </p>
          <button
            disabled={busy}
            onClick={
              connected
                ? async () => {
                    await serial.current?.close();
                    setConnected(false);
                  }
                : connect
            }
          >
            {connected ? "Disconnect USB" : "Connect via USB"}
          </button>
          <small className="muted block">
            115200 baud · CP210x, CH340, and Espressif USB devices
          </small>
          <hr />
          <h2>
            <span className="step">2</span> Configure growing conditions
          </h2>
          <Alert message={error} />
          {message && (
            <p className="success" role="status">
              {message}
            </p>
          )}
          <form onSubmit={configure}>
            <Field label="Registered kit label">
              <select
                value={kit}
                onChange={(e) => setKit(e.target.value)}
                required
                disabled={user.role !== "admin" || busy}
              >
                <option value="">Select a kit</option>
                {kits.map((k) => (
                  <option key={k.id}>{k.kit_label}</option>
                ))}
              </select>
            </Field>
            <Field
              label="Wi-Fi network (2.4 GHz)"
              name="ssid"
              maxLength={32}
              required
              autoComplete="off"
            />
            <Field
              label="Wi-Fi password"
              name="pass"
              type="password"
              maxLength={63}
              autoComplete="off"
            />
            <div className="form-row">
              <Field
                label="CO₂ maximum (ppm)"
                type="number"
                min={250}
                max={10000}
                value={co2}
                onChange={(e) => setCo2(e.target.value)}
                required
              />
              <Field
                label="Humidity minimum (%)"
                type="number"
                min={1}
                max={100}
                step="0.1"
                value={humidity}
                onChange={(e) => setHumidity(e.target.value)}
                required
              />
            </div>
            <button className="primary" disabled={!connected || !kit || busy}>
              {busy ? "Working…" : "Flash Configuration to Kit →"}
            </button>
            <small>
              Writes persistent settings to installed firmware. It does not
              install a firmware binary.
            </small>
          </form>
        </section>
        <section className="grow-note">
          <span className="eyebrow">A GOOD PLACE TO START</span>
          <h2>
            Made for
            <br />
            pink oysters.
          </h2>
          <p>
            Pink oyster mushrooms thrive with fresh air and consistent humidity.
          </p>
          <div>
            <strong>
              800 <small>ppm</small>
            </strong>
            <span>Maximum carbon dioxide</span>
          </div>
          <div>
            <strong>
              85 <small>%</small>
            </strong>
            <span>Minimum relative humidity</span>
          </div>
          <p className="muted">
            These are your baseline targets. Device overrides appear in live
            telemetry; registered fleet baselines stay available for future
            setups.
          </p>
          <p>
            Broker credentials and a trusted TLS certificate are installed
            securely over USB with this configuration.
          </p>
        </section>
      </div>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
