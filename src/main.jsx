import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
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
    if (
      response.status === 401 &&
      !["/auth/login", "/auth/class"].includes(url)
    )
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
function Brand() {
  return (
    <div className="brand" style={{ gap: 10, letterSpacing: 0 }}>
      <svg
        width="42"
        height="42"
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <rect width="48" height="48" rx="13" fill="#244f3f" />
        <path d="M9 25C9 16.7 15.7 10 24 10s15 6.7 15 15H9Z" fill="#dce8c7" />
        <path d="M20 25h8v11a4 4 0 0 1-8 0V25Z" fill="#f6f7f3" />
        <path
          d="m20 19 3 3 6-7"
          stroke="#244f3f"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14 39h20"
          stroke="#a2b576"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <span style={{ display: "grid", gap: 3 }}>
        <span style={{ fontSize: 18, lineHeight: 1.1 }}>Optimal</span>
        <span style={{ fontSize: 10, fontWeight: 600, lineHeight: 1.4 }}>
          Mushroom Cultivation Kits
        </span>
      </span>
    </div>
  );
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
        <p role="status">Loading dashboard…</p>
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
  return (
    <div className="layout">
      <aside>
        <Brand />
        <p className="workspace">CULTIVATION WORKSPACE</p>
        <nav aria-label="Main navigation">
          <button
            className={page === "overview" ? "active" : ""}
            onClick={() => setPage("overview")}
          >
            ◉{" "}
            <span>
              {user.role === "admin" ? "Kits overview" : "Class kits"}
            </span>
          </button>
          {user.role === "admin" && (
            <button
              className={page === "provision" ? "active" : ""}
              onClick={() => setPage("provision")}
            >
              ⌁ <span>USB provisioning</span>
            </button>
          )}
          {user.role === "admin" && (
            <button
              className={page === "account" ? "active" : ""}
              onClick={() => setPage("account")}
            >
              ◎ <span>Account settings</span>
            </button>
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="avatar">
            {user.name === "Fleet Administrator"
              ? "K"
              : user.name[0].toUpperCase()}
          </div>
          <div>
            <strong>
              {user.name === "Fleet Administrator"
                ? "Kit administrator"
                : user.name}
            </strong>
            <small>
              {user.role === "admin" ? "Kit administrator" : "Class viewer"}
            </small>
          </div>
          <button className="logout" onClick={logout}>
            Sign out
          </button>
        </div>
      </aside>
      <main className="content">
        <header className="topbar">
          <span>MUSHROOM CULTIVATION LAB</span>
          <span className="pill">
            {user.role === "admin" ? "Kit administration" : "Student workspace"}
          </span>
        </header>
        {user.role !== "admin" ? (
          <ClassDashboard />
        ) : page === "account" ? (
          <Account logout={logout} />
        ) : page === "provision" ? (
          <Provision user={user} />
        ) : (
          <Admin />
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
  const [adminMode, setAdminMode] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const d = await post(
        adminMode ? "/auth/login" : "/auth/class",
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      token = d.token;
      sessionStorage.setItem("mushroom-token", token);
      onLogin(d.user);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth">
      <section className="auth-story">
        <Brand />
        <div>
          <h1>Optimal Mushroom Cultivation Kits</h1>
          <div className="mushroom-art" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
        </div>
      </section>
      <section className="auth-form">
        <h2>{adminMode ? "Administrator sign in" : "View your class kits"}</h2>
        <p>
          {adminMode
            ? "Sign in to check on your connected kits."
            : "Enter your class code, then choose your kit number."}
        </p>
        <Alert message={error} />
        <form key={String(adminMode)} onSubmit={submit}>
          {adminMode ? (
            <>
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
                autoComplete="current-password"
                required
                maxLength={72}
              />
            </>
          ) : (
            <Field
              label="Class code"
              name="code"
              autoComplete="off"
              maxLength={100}
              required
            />
          )}
          <button className="primary" disabled={busy}>
            {busy
              ? "Please wait…"
              : adminMode
                ? "Sign in →"
                : "View class kits →"}
          </button>
        </form>
        <button
          className="text-button"
          onClick={() => {
            setAdminMode(!adminMode);
            setError("");
          }}
        >
          {adminMode
            ? "Student access with class code"
            : "Administrator sign in"}
        </button>
      </section>
    </main>
  );
}
function ClassDashboard() {
  const [kits, setKits] = useState([]),
    [selected, setSelected] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    const refresh = () =>
      api("/class/kits")
        .then((k) => {
          if (active) {
            setKits(k);
            setError("");
            setSelected((old) =>
              k.some((x) => x.kit_label === old) ? old : "",
            );
          }
        })
        .catch((e) => {
          if (active) {
            setError(e.message);
            setKits([]);
            setSelected("");
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  return (
    <>
      <Heading
        eyebrow="CLASS KITS"
        title="Kit monitoring"
        description="Choose a kit from your class to view its readings."
      />
      <Alert message={error} />
      <section className="panel">
        <Field label="Kit number">
          <select
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            <option value="">Select a kit</option>
            {kits.map((k) => (
              <option key={k.kit_label}>{k.kit_label}</option>
            ))}
          </select>
        </Field>
        {!kits.length && !error && (
          <p>
            {loading
              ? "Loading kits…"
              : "Your teacher has not assigned any kits to this class yet."}
          </p>
        )}
      </section>
      {selected && <Monitor key={selected} label={selected} />}
    </>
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
    [classes, setClasses] = useState([]),
    [error, setError] = useState(""),
    [create, setCreate] = useState(false),
    [selected, setSelected] = useState(""),
    [busy, setBusy] = useState(false);
  async function refresh() {
    try {
      const [k, u] = await Promise.all([
        api("/admin/kits"),
        api("/admin/classes"),
      ]);
      setKits(k);
      setClasses(u);
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 20000);
    return () => clearInterval(id);
  }, []);
  const pending = kits.filter((k) => !k.class_id).length;
  return (
    <>
      <Heading
        eyebrow="ADMINISTRATION"
        title="Kits overview"
        description="Manage kits, class access, and sensor readings."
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
          <small>Kits registered to this platform</small>
        </div>
        <div>
          <span>Classes</span>
          <strong>{String(classes.length).padStart(2, "0")}</strong>
          <small>Classes with shared access codes</small>
        </div>
        <div>
          <span>Unassigned kits</span>
          <strong>
            {String(pending).padStart(2, "0")}
            <i className="status-dot amber" />
          </strong>
          <small>Assign these kits to a class</small>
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
          Your kits <span className="count">{kits.length}</span>
        </h2>
        <span className="muted">Pink oyster · Pleurotus djamor</span>
      </div>
      {!kits.length ? (
        <div className="panel empty">
          <h3>No kits registered</h3>
          <p>
            Register a label, then provision its Wi-Fi and thresholds over USB.
          </p>
        </div>
      ) : (
        <div className="fleet-grid">
          {kits.map((k) => (
            <FleetCard
              key={k.id}
              kit={{
                ...k,
                class_name: classes.find((c) => c.id === k.class_id)?.name,
              }}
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
      <ClassManager classes={classes} kits={kits} refresh={refresh} />
    </>
  );
}
function ClassManager({ classes, kits, refresh }) {
  const [error, setError] = useState(""),
    [code, setCode] = useState(null),
    [busy, setBusy] = useState(false);
  async function action(fn) {
    setBusy(true);
    setError("");
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="section-title">
        <h2>Class access</h2>
      </div>
      <section className="panel">
        <p>Each code gives view-only access to kits assigned to that class.</p>
        <Alert message={error} />
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const name = new FormData(form).get("name");
            action(async () => {
              setCode(await post("/admin/classes", { name }));
              form.reset();
            });
          }}
        >
          <Field label="Class name" name="name" maxLength={100} required />
          <button className="primary" disabled={busy}>
            Create class code
          </button>
        </form>
        {code && (
          <div className="success" role="status">
            <strong>{code.name || "New class code"}</strong>
            <p>
              <output style={{ fontSize: 22, letterSpacing: 2 }}>
                {code.code}
              </output>
            </p>
            <p>
              Copy and share this code with your class. It is shown only now.
            </p>
            <button onClick={() => setCode(null)}>Done</button>
          </div>
        )}
        <div className="table-wrap">
          <table>
            <caption className="sr-only">Class codes</caption>
            <thead>
              <tr>
                <th>Class</th>
                <th>Kits</th>
                <th>Code</th>
              </tr>
            </thead>
            <tbody>
              {classes.map((c) => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td>{c.kit_count}</td>
                  <td>
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (
                          window.confirm(
                            "Replace this class code? Everyone using the old code will need the new one.",
                          )
                        )
                          action(async () =>
                            setCode({
                              ...(await post(
                                "/admin/classes/" + c.id + "/rotate",
                                {},
                              )),
                              name: c.name,
                            }),
                          );
                      }}
                    >
                      Replace code
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3>Assign kits to classes</h3>
        <div className="table-wrap">
          <table>
            <caption className="sr-only">Kit class assignments</caption>
            <thead>
              <tr>
                <th>Kit</th>
                <th>Class</th>
              </tr>
            </thead>
            <tbody>
              {kits.map((k) => (
                <tr key={k.id}>
                  <td>{k.kit_label}</td>
                  <td>
                    <select
                      aria-label={"Class for " + k.kit_label}
                      value={k.class_id || ""}
                      disabled={busy}
                      onChange={(e) => {
                        const class_id = e.target.value
                          ? Number(e.target.value)
                          : null;
                        action(() =>
                          post(
                            "/admin/kits/" +
                              encodeURIComponent(k.kit_label) +
                              "/class",
                            { class_id },
                            "PATCH",
                          ),
                        );
                      }}
                    >
                      <option value="">No class assigned</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
function useTelemetry(label) {
  const [data, setData] = useState(null),
    [history, setHistory] = useState([]),
    [connection, setConnection] = useState("Connecting"),
    [error, setError] = useState(""),
    [now, setNow] = useState(Date.now());
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false,
      retry;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    setData(null);
    setHistory([]);
    setError("");
    setConnection("Connecting");
    async function connect() {
      try {
        const response = await fetch(
          "/api/kits/" + encodeURIComponent(label) + "/stream",
          {
            headers: { Authorization: "Bearer " + token },
            signal: controller.signal,
          },
        );
        if (!response.ok) {
          const body = await response.json();
          setError(body.error);
          setConnection("Disconnected");
          if (response.status === 401)
            window.dispatchEvent(new Event("session-expired"));
          if (response.status === 401 || response.status === 403) {
            setData(null);
            setHistory([]);
            return;
          }
          throw new Error(body.error);
        }
        setError("");
        const reader = response.body.getReader(),
          decoder = new TextDecoder();
        let buffer = "";
        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let end;
          while ((end = buffer.indexOf("\n\n")) !== -1) {
            const block = buffer.slice(0, end);
            buffer = buffer.slice(end + 2);
            const lines = block.split("\n");
            const event = lines.find((l) => l.startsWith("event: "))?.slice(7);
            const raw = lines.find((l) => l.startsWith("data: "))?.slice(6);
            if (!raw) continue;
            const payload = JSON.parse(raw);
            if (event === "status") setConnection(payload);
            if (event === "reading") {
              const d = parseTelemetry(JSON.stringify(payload), label);
              if (d) {
                const point = {
                  ...d,
                  receivedAt: Date.now(),
                  time: new Date().toLocaleTimeString(),
                };
                setData(point);
                setHistory((h) => [...h.slice(-119), point]);
              }
            }
          }
        }
      } catch (e) {
        if (cancelled) return;
        setError(e.message || "Connection interrupted");
      }
      if (!cancelled) {
        setConnection("Disconnected");
        setData(null);
        setHistory([]);
        retry = setTimeout(connect, 5000);
      }
    }
    connect();
    return () => {
      cancelled = true;
      controller.abort();
      clearInterval(timer);
      clearTimeout(retry);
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
        <span>{kit.class_name || "No class assigned"}</span>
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
        eyebrow="KIT SETUP"
        title="USB provisioning"
        description="Connect your ESP32 by USB to configure Wi-Fi and sensor thresholds."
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
            <small>Writes persistent settings to installed firmware.</small>
          </form>
        </section>
        <section className="grow-note">
          <span className="eyebrow">DEFAULT THRESHOLDS</span>
          <h2>Pink oyster settings</h2>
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
        </section>
      </div>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
