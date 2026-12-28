import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import symposium from "./mushroom-cosmos.jpg";
import portrait from "./sruthi.jpg";
import workshop from "./workshop.jpg";
import kitPhoto from "./kit.jpg";
import displayPhoto from "./lcd.png";
import poster from "./cosmos-poster.png";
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
import logo from "./optimal.svg";
const favicon = document.createElement("link");
favicon.rel = "icon";
favicon.href = logo;
document.head.append(favicon);

let token = sessionStorage.getItem("mushroom-token");
async function api(url, options = {}) {
  const response = await fetch("/api" + url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  const data = await response.json().catch(() => ({
    error: "The service is temporarily unavailable. Please try again.",
  }));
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

function Oyster() {
  return (
    <svg
      className="oyster"
      aria-hidden="true"
      viewBox="0 0 520 480"
      fill="none"
      stroke="currentColor"
    >
      {[
        [-24, 24, -24, 1],
        [65, -55, 13, 1],
        [110, 110, 34, 0.85],
        [-65, 120, -48, 0.83],
        [24, 135, 0, 0.9],
      ].map(([x, y, a, k], i) => (
        <g
          key={i}
          transform={`translate(${x} ${y}) rotate(${a} 255 300) scale(${k})`}
        >
          <path
            fill="#163f37"
            strokeWidth="2"
            d="M238 408 Q268 325 143 222 C39 146 82 80 166 95 Q230 115 280 83 C370 28 487 99 426 177 Q269 290 280 409 Z"
          />
          {Array.from({ length: 41 }, (_, j) => {
            const t = j / 40;
            return (
              <path
                key={j}
                opacity=".8"
                d={`M${251 + t * 22} 394 Q${256 + 30 * t} ${220 + 75 * t} ${111 + t * 314} ${150 + 40 * Math.cos(t * 5) - 50 * Math.sin(t * 3)}`}
              />
            );
          })}
          <path
            strokeWidth="3"
            d="M94 166 C150 139 184 190 270 135 S410 90 438 151"
          />
        </g>
      ))}
    </svg>
  );
}
function Contact() {
  const [state, setState] = useState("");
  return (
    <form
      id="contact"
      className="panel contact"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        setState("Sending…");
        try {
          await post("/support", Object.fromEntries(new FormData(form)));
          form.reset();
          setState("We received your request. We’ll reply by email.");
        } catch (err) {
          setState(err.message);
        }
      }}
    >
      <h2>Contact us</h2>
      <p>
        Need help or a replacement part? Tell us what happened and what the
        display showed.
      </p>
      <Field
        label="Your email"
        type="email"
        name="email"
        maxLength={254}
        required
      />
      <Field label="How can we help?">
        <textarea
          name="message"
          minLength={5}
          maxLength={3000}
          rows={4}
          required
        />
      </Field>
      <button className="primary" disabled={state === "Sending…"}>
        Send request
      </button>
      <p role="status">{state}</p>
    </form>
  );
}
function Workbench() {
  const [data, setData] = useState(null);
  useEffect(() => {
    api("/workbench")
      .then(setData)
      .catch(() => {});
  }, []);
  if (!data) return null;
  return (
    <section className="panel">
      <h2>Developer tools</h2>
      <details>
        <summary>Permanent labels and MQTT identifiers</summary>
        <p>
          Write the permanent label on each matching kit. New entries in
          Render’s MQTT_CONFIG_JSON receive a label automatically when the
          service restarts.
        </p>
        <table>
          <thead>
            <tr>
              <th>MQTT identifier</th>
              <th>Permanent label</th>
            </tr>
          </thead>
          <tbody>
            {data.labels.map((k) => (
              <tr key={k.kit_label}>
                <td>{k.kit_label}</td>
                <td>{k.label_code}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <details>
        <summary>Support requests ({data.requests.length})</summary>
        {data.requests.map((r) => (
          <article key={r.id}>
            <hr />
            <b>{r.created_at} UTC · </b>
            <a href={"mailto:" + r.email}>{r.email}</a>
            <p style={{ whiteSpace: "pre-wrap" }}>{r.message}</p>
          </article>
        ))}
      </details>
    </section>
  );
}

function SystemGuide() {
  const [co2, setCo2] = useState(1200);
  const [humidity, setHumidity] = useState(88);
  const [rate, setRate] = useState(1);
  const seconds = (co2 - 800) / (19.63 - rate);
  const start = Math.trunc(-1250 * Math.log((humidity - 64.02) / 28.32));
  const predicted =
    64.02 +
    28.32 * Math.exp(-0.0008 * (start + Math.trunc(seconds * 1000) / 100));
  return (
    <main className="desk guide">
      <h1>How the system works</h1>
      <p>
        When the fan brings in fresh air, it also carries moisture out. The kit
        anticipates that change and coordinates the fan and humidifier
        automatically. Smaller swings mean fewer sharp drops in humidity and
        less CO₂ buildup between air changes.
      </p>
      <div className="guide-steps">
        <section>
          <h2>1. Watch the chamber</h2>
          <p>
            Set your humidity and CO₂ limits once. Sensors keep checking the air
            inside and outside the chamber. Between fan cycles, the kit tracks
            how quickly CO₂ builds up.
          </p>
        </section>
        <section>
          <h2>2. Plan each air change</h2>
          <p>
            When CO₂ climbs above the 800 ppm limit, the kit checks whether
            outside air can help. It estimates how long the fan should run and
            predicts how much moisture will escape before the fan stops.
          </p>
        </section>
        <section>
          <h2>3. Balance the moisture</h2>
          <p>
            If the forecast dips below 85%, the kit calculates how much mist to
            add. It keeps checking the actual humidity and can stop misting
            early. You can follow the readings without switching either device
            on and off yourself.
          </p>
        </section>
      </div>
      <section className="prediction">
        <div>
          <h2>Try a ventilation cycle</h2>
          <p>
            Move the sliders to change the starting conditions. This example
            assumes outside CO₂ is lower and the fan is ready. It won’t change
            your kit.
          </p>
          {[
            ["Inside CO₂", co2, setCo2, 850, 1800, 50, "ppm"],
            ["Relative humidity", humidity, setHumidity, 80, 95, 1, "%"],
            ["CO₂ rise with fan off", rate, setRate, 0, 5, 0.5, "ppm/s"],
          ].map(([name, value, update, min, max, step, unit]) => (
            <label key={name}>
              {name}{" "}
              <b>
                {value} {unit}
              </b>
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={value}
                onChange={(e) => update(Number(e.target.value))}
                aria-valuetext={value + " " + unit}
              />
            </label>
          ))}
        </div>
        <div aria-live="polite">
          Estimated fan time<strong>{seconds.toFixed(1)} seconds</strong>
          Predicted humidity after ventilation alone
          <strong>{predicted.toFixed(2)}%</strong>
          {predicted < 85
            ? "The model predicts a drop below 85%, so the controller requests mist."
            : "The model expects humidity to stay at or above 85%. No extra mist is requested."}
        </div>
      </section>
      <h2 style={{ marginTop: "3rem" }}>
        What does 20% less energy usage mean?
      </h2>
      <p>
        The comparison is with the original reactive system, which waited for
        readings to cross a limit before responding. In the COSMOS project, the
        fan and humidifier together used 20% less energy with predictive
        control. That figure covers those two devices, excluding the rest of the
        kit.
      </p>
      <p>
        The symposium poster reports run times separately. The humidifier ran
        for 26% less time and the fan for 12% less time. It also shows a 78%
        drop in humidity fluctuations.
      </p>
      <p>
        <a href={poster}>View the research poster</a> ·{" "}
        <a href="#setup">Set up a kit</a>
      </p>
    </main>
  );
}

function SetupGuide() {
  return (
    <main className="desk guide">
      <h1>Setup &amp; Help</h1>
      <div className="guide-steps">
        <section>
          <h2>1. Register your kit</h2>
          <p>
            Open <a href="#kits">My kits</a>, sign in and select{" "}
            <b>Register a kit</b>. Enter the kit label and mushroom type.
            Already registered? Go to step 2.
          </p>
        </section>
        <section>
          <h2>2. Set up Wi-Fi</h2>
          <p>
            Wi-Fi lets you monitor humidity and CO₂ inside the chamber on this
            website from your phone or computer. Open Wi-Fi setup in Chrome or
            Edge on a computer. Use a USB data cable to connect the ESP32
            microcontroller on your kit and save your 2.4 GHz Wi-Fi details.
          </p>
          <p>
            <b>Changed your Wi-Fi?</b> If you switch networks or change the
            network name or password, reconnect the USB cable and repeat Wi-Fi
            setup. Keep the same kit label.
          </p>
          <a className="guide-link" href="#usb">
            Open Wi-Fi setup →
          </a>
        </section>
        <section>
          <h2>3. Start the kit</h2>
          <p>
            After saving, gently hold the ESP32 down by its edges and pull the
            USB plug straight out. Check the water and fan below before
            connecting wall power.
          </p>
        </section>
      </div>
      <h2>Before starting or refilling</h2>
      <p>
        <strong>Unplug the wall adapter and disconnect USB.</strong> Wait for
        the fan to stop. Keep fingers away from the blades and avoid touching
        the wiring or other electronics.
      </p>
      <div className="board-help">
        <section>
          <h3>Fill the humidifier cup</h3>
          <p>
            Use a separate cup to pour water slowly into the humidifier cup.
            Stop just below the bottom edge of the tape that holds the
            humidifier in place. Keep the tape and electronics dry.
          </p>
        </section>
        <section>
          <h3>Check the fan</h3>
          <p>
            The fan should be centered over the opening. If it has slipped,
            gently lift the frame back into place and reapply the tape if
            needed. Keep tape clear of the blades. If the fan won’t stay in
            place, leave the kit unplugged and contact us.
          </p>
        </section>
      </div>
      <h2>Allow 1–2 minutes for startup</h2>
      <p>
        The blue screen can light up before numbers appear. Give the sensors up
        to two minutes. The fan and humidifier run as needed, so either may stay
        off when conditions are within range.
      </p>
      <div className="board-help">
        <section>
          <h2>Power and restart</h2>
          <figure>
            <div className="board-view">
              <img
                src={kitPhoto}
                alt="Kit with the ESP32 on the left and the power button beside the round plug on the right"
              />
              <svg viewBox="0 0 1000 650" aria-hidden="true">
                <g stroke="white" strokeWidth="17" fill="none">
                  <path d="M424 87V221 M403 199L424 221L445 199 M830 121L750 397 M734 362L750 397L782 377" />
                </g>
                <g stroke="#ad300f" strokeWidth="9" fill="none">
                  <path d="M424 87V221 M403 199L424 221L445 199 M830 121L750 397 M734 362L750 397L782 377" />
                </g>
                <g fill="#10372f">
                  <rect x="270" y="19" width="308" height="80" rx="12" />
                  <rect x="681" y="50" width="290" height="80" rx="12" />
                </g>
                <g
                  fill="white"
                  fontSize="46"
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  <text x="424" y="75">
                    Reset
                  </text>
                  <text x="826" y="106">
                    Power
                  </text>
                </g>
              </svg>
            </div>
            <figcaption>
              Match the labels on your board before pressing a button.
            </figcaption>
          </figure>
          <p>
            <b>Use the wall outlet for everyday power.</b> With dry hands, plug
            the adapter into the outlet. If the green light stays off, press the
            white button beside the power cord once. Leave that button on and
            use the outlet switch or unplug the adapter at the wall to turn the
            kit off. Leave the round plug attached to the board.
          </p>
          <p>
            If pressing the button shifts the power module, disconnect both wall
            power and USB first. With dry hands, gently press the module
            straight down by its edges until it sits upright in both sockets. If
            the pins look bent or the module resists, stop and contact us.
          </p>
          <p>
            <b>If the display shows strange characters,</b> switch the power
            off, wait a few seconds and turn it back on. Wait two minutes. If
            the problem continues, briefly press the ESP32 button marked{" "}
            <b>EN</b> or <b>RST</b> (reset) once. Avoid BOOT. If you can’t
            identify the button, contact us using the form below.
          </p>
        </section>
        <section>
          <h2>Reading the LCD</h2>
          <figure>
            <div className="lcd-view">
              <img
                loading="lazy"
                src={displayPhoto}
                alt="Blue LCD showing H 84.42% and CO₂ 1080 ppm"
              />
            </div>
            <figcaption>
              Both lines show conditions inside the growing chamber.
            </figcaption>
          </figure>
          <p>
            <b>H is relative humidity.</b> The top line shows 84.42%. That’s
            just below the minimum of 85%.
          </p>
          <p>
            <b>CO₂ is carbon dioxide.</b> The bottom line shows 1,080 parts per
            million (ppm). That’s above the default limit of 800 ppm, so the
            chamber may need more fresh air.
          </p>
        </section>
      </div>
      <h2>Troubleshooting</h2>
      <details>
        <summary>The kit doesn’t appear in the USB list</summary>
        <p>
          Check that the wall adapter is unplugged. Try a different USB data
          cable or port. A charging-only cable can light up the board without
          connecting it to the website.
        </p>
      </details>
      <details>
        <summary>The screen works but the website says offline</summary>
        <p>
          Check that the kit is near your 2.4 GHz Wi-Fi network. If the password
          or network changed, repeat <a href="#usb">Wi-Fi setup</a>. You can
          keep the same kit label.
        </p>
      </details>
      <details>
        <summary>A wire is loose or a sensor has stopped working</summary>
        <p>
          Switch off the kit and disconnect power. Leave the wiring and
          components in place. Use the form below to tell us what happened and
          describe what the screen showed.
        </p>
      </details>
      <p>
        Keep the electronics dry. Handle the display by its edges and use only
        the buttons described above. Avoid touching or removing other parts of
        the circuit board.
      </p>
      <Contact />
    </main>
  );
}

function App() {
  const [hasKits, setHasKits] = useState(false),
    [recent, setRecent] = useState("");
  const [user, setUser] = useState(null),
    [loading, setLoading] = useState(!!token),
    [page, setPage] = useState(location.hash || "#home");
  function logout() {
    sessionStorage.removeItem("mushroom-token");
    token = null;
    setUser(null);
    setRecent("");
    setHasKits(false);
    location.hash = "kits";
  }
  useEffect(() => {
    const move = () => {
      setPage(location.hash || "#home");
      window.scrollTo(0, 0);
    };
    if (token)
      api("/auth/me")
        .then(setUser)
        .catch(logout)
        .finally(() => setLoading(false));
    window.addEventListener("hashchange", move);
    window.addEventListener("session-expired", logout);
    return () => {
      window.removeEventListener("hashchange", move);
      window.removeEventListener("session-expired", logout);
    };
  }, []);
  const home = page === "#home",
    about = page === "#about";
  return (
    <div className="site">
      <header className={home ? "mast over" : "mast"}>
        <a href="#home" aria-label="Optimal home">
          <Brand />
        </a>
        <div className="links" role="navigation" aria-label="Main">
          {[
            ["#home", "Home"],
            ["#system", "How the System Works"],
            ["#about", "About Us"],
            ["#setup", "Setup & Help"],
            ["#kits", "View kits"],
          ].map(([url, title]) => (
            <a
              key={url}
              href={url}
              aria-current={page === url ? "page" : undefined}
            >
              {title}
            </a>
          ))}
          {user ? (
            <button onClick={logout}>Sign out</button>
          ) : (
            <a className="signin" href="#signin">
              Sign in
            </a>
          )}
        </div>
      </header>
      {home ? (
        <main>
          <section className="hero">
            <Oyster />
            <div>
              <h1>
                Optimal Mushroom
                <br />
                Cultivation Kits
              </h1>
              <p>Monitor carbon dioxide and humidity as your mushrooms grow.</p>
              <a href="#kits">View kits</a>
            </div>
          </section>
          <section className="intro">
            <h2>Steadier growing conditions with less hands-on work</h2>
            <p>
              Mushrooms need fresh air, but running the fan also dries the
              chamber. A purely reactive system waits until humidity falls too
              low.
              <strong> This kit takes a proactive approach.</strong> As the fan
              starts, it predicts how much moisture will escape and calculates
              how much mist the chamber will need. Follow both readings from
              your phone or computer.
            </p>
            <div className="grow-results">
              <div>
                <h3>
                  <strong>20%</strong> less energy used
                </h3>
                <p>
                  The fan and humidifier used 20% less energy together than in
                  the original system, which waited for readings to cross a
                  limit before taking action.
                </p>
              </div>
              <div>
                <h3>
                  <strong>80%+</strong> smaller swings in humidity and CO₂
                </h3>
                <p>
                  By predicting how much moisture the fan will remove, the
                  system keeps both readings closer to their targets.
                </p>
              </div>
            </div>
            <a href="#system">How the system works</a>
          </section>
          <section className="targets">
            <div>
              <h3>Carbon dioxide</h3>
              <p>
                The kit targets 800 ppm. The dashboard shows 700–900 ppm as in
                range.
              </p>
            </div>
            <div>
              <h3>Relative humidity</h3>
              <p>
                The humidifier uses an 85% minimum. The dashboard shows 80–90%
                humidity as in range.
              </p>
            </div>
          </section>
        </main>
      ) : page === "#contact" ? (
        <main className="desk guide">
          <Contact />
        </main>
      ) : page === "#setup" ? (
        <SetupGuide />
      ) : page === "#system" ? (
        <SystemGuide />
      ) : about ? (
        <main className="story">
          <h1>About Us</h1>
          <div className="mission">
            <h2>Our mission</h2>
            <p>
              We make mushroom cultivation more accessible to growers, teachers
              and students. Our kits automate ventilation and humidity control
              while giving growers a clear view of what happens inside the
              chamber.
            </p>
            <p>
              We built the kits because one adjustment can create another
              problem. Fresh air lowers carbon dioxide but also carries moisture
              away. By anticipating that trade-off, the kit helps growers
              maintain steadier conditions with fewer manual adjustments. In the
              classroom, students can see those changes in real time and explore
              how biology and engineering work together.
            </p>
            <a href="#system">How the system works</a>
          </div>
          <section>
            <div>
              <h2>About Sruthi Manoj</h2>
              <p>
                Sruthi Manoj is the founder of Optimal Mushroom Cultivation
                Kits. She is a high school junior in Northern California. She
                has six years of coding experience and enjoys exploring how
                algorithms and data science can promote sustainability.
              </p>
              <p>
                She advocates for the environment with Silicon Valley Climate
                Youth Action. In her free time, she enjoys reading, playing the
                violin, and biking with her family.
              </p>
              <p>
                <a href="#contact">Contact us</a>
              </p>
            </div>
            <img
              src={portrait}
              width="512"
              height="305"
              alt="Sruthi Manoj on a rocky coastline"
            />
          </section>
          <section>
            <div>
              <h2>How the kits began</h2>
              <p>
                During the COSMOS program at UC Merced, Sruthi and Nikita Das
                spent two weeks growing blue oyster mushrooms under the
                mentorship of Dr. Stark. They faced a challenge. Running the fan
                lowered CO₂ levels but also drew moisture out of the chamber.
                How could they keep the air fresh without drying out the
                mushrooms?
              </p>
              <p>
                Sruthi developed a feedback control system using a digital twin,
                a computer model of the growing chamber. It used sensor readings
                to calculate how long to run the fan, predict how much humidity
                would drop, and decide how long to run the humidifier.
              </p>
              <p>
                The system cut the fan and humidifier’s combined energy use by{" "}
                <strong>20%</strong> and reduced fluctuations in humidity and
                CO₂ by <strong>more than 80%</strong>.
              </p>
            </div>
            <figure>
              <img
                src={symposium}
                width="1500"
                height="1125"
                alt="Presenting the mushroom chamber project at UC Merced COSMOS"
              />
              <figcaption>
                Sruthi and Nikita presented their work at the COSMOS symposium
                on August 1. <a href={poster}>View the full research poster</a>
              </figcaption>
            </figure>
          </section>
          <section>
            <div>
              <h2>From the lab to the classroom</h2>
              <p>
                Sruthi turned the prototype into a mushroom cultivation kit and
                led workshops for eighth graders. Students wired the circuits
                themselves. With the kit, they can watch the humidity and CO₂
                graphs change when the fan turns on and see how the two readings
                are connected.
              </p>
              <a href="#kits">View kits</a>
            </div>
            <figure>
              <img
                src={workshop}
                width="1600"
                height="1200"
                loading="lazy"
                alt="Students assembling the kit’s circuitry during a workshop"
              />
              <figcaption>
                <a href="https://sruthi-maker-portfolio.netlify.app/mushroom">
                  See more workshop photos in Sruthi’s portfolio
                </a>
              </figcaption>
            </figure>
          </section>
        </main>
      ) : (
        <main className="desk">
          {loading ? (
            <p role="status">Loading…</p>
          ) : !user ? (
            <Auth
              onLogin={(u) => {
                setUser(u);
                if (page !== "#usb") location.hash = "kits";
              }}
            />
          ) : (
            <>
              <nav className="tools" aria-label="Kit tools">
                <a
                  href="#kits"
                  aria-current={
                    !["#usb", "#account"].includes(page) ? "page" : undefined
                  }
                >
                  My kits
                </a>
                {(hasKits || page === "#usb") && (
                  <a
                    href="#usb"
                    aria-current={page === "#usb" ? "page" : undefined}
                  >
                    Wi-Fi setup
                  </a>
                )}
                <a
                  href="#account"
                  aria-current={page === "#account" ? "page" : undefined}
                >
                  Account settings
                </a>
                <span>{user.email}</span>
              </nav>
              {page === "#usb" ? (
                <Provision recent={recent} setHasKits={setHasKits} />
              ) : page === "#account" ? (
                <Account logout={logout} />
              ) : (
                <MyKits setHasKits={setHasKits} setRecent={setRecent} />
              )}
            </>
          )}
        </main>
      )}
      <footer>Optimal Mushroom Cultivation Kits</footer>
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
  const [create, setCreate] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const body = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (create) await post("/auth/register", body);
      const d = await post("/auth/login", body);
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
    <section className="entry">
      <div>
        <h1>{create ? "Create account" : "Sign in"}</h1>
        <p>
          {create
            ? "Use your email to set up a personal account."
            : "Sign in to check on your connected kits."}
        </p>
        <img
          src={kitPhoto}
          alt="Mushroom cultivation kit with the controller and blue display on the lid"
        />
      </div>
      <div className="panel">
        <Alert message={error} />
        <form onSubmit={submit} key={String(create)}>
          <Field
            label="Email address"
            type="email"
            name="email"
            autoComplete="username"
            required
          />
          <Field
            label={create ? "Password (at least 12 characters)" : "Password"}
            name="password"
            type="password"
            minLength={create ? 12 : 1}
            maxLength={72}
            autoComplete={create ? "new-password" : "current-password"}
            required
          />
          <button disabled={busy} className="primary">
            {busy ? "Please wait…" : create ? "Create account" : "Sign in"}
          </button>
        </form>
        <button
          className="text-button"
          disabled={busy}
          onClick={() => {
            setCreate(!create);
            setError("");
          }}
        >
          {create ? "Already have an account? Sign in" : "Create an account"}
        </button>
      </div>
    </section>
  );
}
function Account({ logout }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <>
      <Heading
        eyebrow="YOUR ACCOUNT"
        title="Account settings"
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
      <Workbench />
    </>
  );
}

function MyKits({ setHasKits, setRecent }) {
  const [kits, setKits] = useState([]),
    [ready, setReady] = useState(false),
    [registered, setRegistered] = useState(""),
    [error, setError] = useState(""),
    [create, setCreate] = useState(false),
    [selected, setSelected] = useState(""),
    [busy, setBusy] = useState(false),
    [released, setReleased] = useState(null);
  async function refresh() {
    try {
      const k = await api("/kits");
      setKits(k);
      setHasKits(k.length > 0);
      setReady(true);
      setSelected((old) => (k.some((x) => x.kit_label === old) ? old : ""));
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => clearInterval(timer);
  }, []);
  async function remove(k) {
    if (
      !window.confirm(
        "Remove " +
          k.label_code +
          " from this account? Anyone with its permanent label can register it. This does not erase the device’s Wi-Fi settings.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await api("/kits/" + k.kit_label, { method: "DELETE" });
      setReleased(k);
      setRegistered("");
      setRecent("");
      setSelected("");
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading
        title={kits.length ? "My kits" : "Register a kit"}
        description={
          kits.length
            ? "Select a kit to see its live readings and graphs."
            : "Enter the permanent label printed on your kit to get started."
        }
      >
        {kits.length > 0 && (
          <button
            className="primary"
            onClick={() => {
              setRegistered("");
              setCreate(!create);
            }}
          >
            {create ? "Cancel" : "Register a kit"}
          </button>
        )}
      </Heading>
      {registered && (
        <div className="setup-guide" role="status">
          <strong>
            Kit {registered} is registered. Next, connect it to Wi-Fi on a
            computer.
          </strong>
          <a href="#usb">Continue to Wi-Fi setup →</a>
        </div>
      )}{" "}
      <Alert message={error} />
      {released && (
        <p role="status" className="success">
          Kit removed. Keep the label <strong>{released.label_code}</strong> for
          the next registration.{" "}
          <button onClick={() => setReleased(null)}>Dismiss</button>
        </p>
      )}
      {ready && (create || !kits.length) && (
        <>
          <p>
            All kits use a CO₂ limit of 800 ppm and a humidity minimum of 85%.
            Wi-Fi setup saves these settings to your kit.
          </p>

          <form
            className="panel inline-form"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                const b = Object.fromEntries(new FormData(e.currentTarget));
                const result = await post("/kits", b);

                setRegistered(result.label_code);
                setRecent(result.label_code);
                setReleased(null);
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
              label="Kit label (4 letters or numbers)"
              name="kit_label"
              placeholder="e.g. K7M2"
              autoCapitalize="characters"
              pattern="[A-Za-z0-9]{4}|([A-Fa-f0-9]{4}-?){3}[A-Fa-f0-9]{4}"
              title="Enter four letters or numbers. Older printed labels also work."
              required
            />
            <Field
              label="Mushroom type"
              name="mushroom_type"
              placeholder="e.g. Shiitake"
              maxLength={80}
              required
            />

            <button className="primary" disabled={busy}>
              Register
            </button>
          </form>
        </>
      )}{" "}
      {kits.length > 0 && (
        <div className="fleet-grid">
          {kits.map((k) => (
            <article key={k.id}>
              <FleetCard
                kit={k}
                onClick={() =>
                  setSelected(selected === k.kit_label ? "" : k.kit_label)
                }
              />
              <p>
                <a href="#usb" onClick={() => setRecent(k.label_code)}>
                  Set up Wi-Fi
                </a>
              </p>
              <button disabled={busy} onClick={() => remove(k)}>
                Remove {k.label_code}
              </button>
            </article>
          ))}
        </div>
      )}
      {selected && (
        <section className="panel">
          <button className="text-button" onClick={() => setSelected("")}>
            Close kit details ×
          </button>
          <Monitor
            key={selected}
            label={selected}
            display={kits.find((k) => k.kit_label === selected)?.label_code}
          />
        </section>
      )}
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
          if (response.status === 401 || [403, 404].includes(response.status)) {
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
            : dashboardStatus(data),
  };
}
function inRange(value, target, margin) {
  return Number.isFinite(value) && Math.abs(value - target) <= margin;
}
function dashboardStatus(d) {
  return inRange(d.co2, d.co2_threshold, 100) &&
    inRange(d.humidity, d.humidity_threshold, 5)
    ? "In range"
    : "Out of range";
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
            (status === "In range"
              ? "green"
              : status === "Out of range"
                ? "amber"
                : "")
          }
        >
          {status}
        </span>
      </div>
      <h3>Kit {kit.label_code}</h3>
      <p>{kit.mushroom_type || "Mushroom kit"}</p>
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
        <span>View readings</span>
        <span aria-hidden="true">↗</span>
      </div>
    </button>
  );
}
function Monitor({ label, display }) {
  const { data, history, status, error } = useTelemetry(label);
  return (
    <>
      <div className="section-title">
        <h2>Kit {display}</h2>
        <span
          className={"badge " + (status === "In range" ? "green" : "amber")}
        >
          {status}
        </span>
      </div>
      <Alert message={error} />
      {data?.device_humidity_threshold != null &&
        data.device_humidity_threshold !== data.humidity_threshold && (
          <p className="power-note" role="status">
            The dashboard humidity target is {data.humidity_threshold}%. The kit
            reports a minimum of {data.device_humidity_threshold}%. After saving
            Wi-Fi settings, disconnect USB and wall power until the lights go
            out. Then reconnect wall power only. If the minimum still differs
            after two minutes, <a href="#contact">contact us</a>.
          </p>
        )}
      <div className="monitor-metrics">
        <Metric
          title="Carbon dioxide"
          value={data?.co2}
          unit="ppm"
          threshold={data?.co2_threshold}
          margin={100}
        />
        <Metric
          title="Relative humidity"
          value={data?.humidity}
          unit="%"
          threshold={data?.humidity_threshold}
          margin={5}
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
function Metric({ title, value, unit, threshold, margin }) {
  const warning = threshold != null && !inRange(value, threshold, margin);
  return (
    <div className={"metric panel " + (warning ? "warning" : "")}>
      <span>{title}</span>
      <strong>
        {value ?? "—"} <small>{unit}</small>
      </strong>
      <p>
        {threshold
          ? "Target " +
            threshold +
            " " +
            unit +
            " · In range from " +
            (threshold - margin) +
            " to " +
            (threshold + margin) +
            " " +
            unit
          : "Waiting for sensor thresholds"}
      </p>
      {warning && (
        <span role="status" className="warning-label">
          ⚠ Out of range
        </span>
      )}
    </div>
  );
}
function Provision({ recent, setHasKits }) {
  const [kits, setKits] = useState([]),
    [kit, setKit] = useState(""),
    [showPassword, setShowPassword] = useState(false),
    [connected, setConnected] = useState(false),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false),
    [error, setError] = useState("");
  const serial = useRef(null);
  const step = saved ? 3 : connected ? 2 : 1;
  const titleRef = useRef(null);
  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current !== step) {
      previousStep.current = step;
      titleRef.current?.focus();
      window.scrollTo(0, 0);
    }
  }, [step]);
  useEffect(() => {
    api("/kits")
      .then((k) => {
        setKits(k);
        setHasKits(k.length > 0);
        setKit(
          k.find((x) => x.label_code === recent)?.kit_label ||
            (k.length === 1 ? k[0].kit_label : ""),
        );
      })
      .catch((e) => setError(e.message));
    return () => {
      serial.current?.close();
    };
  }, []);

  async function connect() {
    setBusy(true);
    setError("");
    try {
      await serial.current?.close();
      serial.current = new KitSerial(() => {
        setConnected(false);
        setShowPassword(false);
      });
      await serial.current.connect();
      setConnected(true);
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
          co2: 800,
          humidity: 85,
        },
        "CONFIG_SAVED",
      );
      form.elements.pass.value = "";
      setSaved(true);
      await serial.current.close();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading
        eyebrow={"Step " + step + " of 3"}
        title="Wi-Fi setup"
        description={
          <span className="usb-intro">
            <strong>
              Connect your computer to the kit’s ESP32 microcontroller with a
              USB data cable to set up Wi-Fi.
            </strong>{" "}
            Your Wi-Fi details and sensor limits are saved directly on the kit.
            After setup, the kit sends humidity and CO₂ readings over Wi-Fi so
            you can check them on this website from your phone or computer. If
            your Wi-Fi network, name or password changes, repeat Wi-Fi setup
            over USB. You do not need to register again.
          </span>
        }
      />
      <div
        className="provision-grid"
        style={
          step === 1
            ? undefined
            : {
                gridTemplateColumns: "minmax(0, 1fr)",
                maxWidth: "54rem",
                marginInline: "auto",
              }
        }
      >
        <section className="panel">
          <h2 ref={titleRef} tabIndex={-1}>
            <span className="step">{step}</span>{" "}
            {
              ["Connect your kit", "Save Wi-Fi details", "Check your readings"][
                step - 1
              ]
            }
          </h2>
          <Alert message={error} />
          {step === 1 && (
            <>
              <div className="power-note">
                <strong>Turn off the kit before connecting USB.</strong>
                <p>
                  Unplug the adapter from the wall. Leave the cord attached to
                  the board. Use only USB power during setup.
                </p>
              </div>
              {!kits.length && !error && (
                <p>
                  <a href="#kits">Register a kit</a> before connecting.
                </p>
              )}
              <p>
                Use a USB data cable. Plug the USB-C end into the small port on
                the ESP32 board, then plug the other end into a USB-C or USB-A
                port on your computer.
              </p>
              <p>
                Close Arduino IDE and any other apps using the kit’s USB port.
                In Chrome or Edge, select “Connect via USB”, choose the kit’s
                port and select “Connect”.
              </p>{" "}
              <button disabled={busy || !kits.length} onClick={connect}>
                {busy ? "Connecting…" : "Connect via USB"}
              </button>
            </>
          )}
          {step === 2 && (
            <>
              <p role="status" className="success">
                USB connected. Keep the cable plugged in while saving.
              </p>
              <p>
                Match the label below to the kit you plugged in. Enter your 2.4
                GHz Wi-Fi details. Select “Save settings to kit” and wait for
                confirmation. This also sets the CO₂ limit to 800 ppm and the
                humidity minimum to 85%.
              </p>

              <form onSubmit={configure}>
                <Field label="Registered kit label">
                  <select
                    value={kit}
                    onChange={(e) => setKit(e.target.value)}
                    required
                    disabled={busy}
                  >
                    <option value="">Select a kit</option>
                    {kits.map((k) => (
                      <option key={k.id} value={k.kit_label}>
                        {k.label_code} {k.mushroom_type}
                      </option>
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
                <div className="field">
                  <label htmlFor="wifi-pass">Wi-Fi password</label>
                  <div style={{ position: "relative" }}>
                    <input
                      id="wifi-pass"
                      style={{ width: "100%", paddingRight: 52 }}
                      name="pass"
                      type={showPassword ? "text" : "password"}
                      maxLength={63}
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                    />
                    <button
                      type="button"
                      style={{
                        position: "absolute",
                        right: 2,
                        top: "50%",
                        transform: "translateY(-50%)",
                        background: "transparent",
                        color: "#164638",
                        border: "none",
                        width: 44,
                        height: 40,
                        padding: 0,
                        display: "grid",
                        placeItems: "center",
                      }}
                      aria-label={
                        showPassword
                          ? "Hide Wi-Fi password"
                          : "Show Wi-Fi password"
                      }
                      onClick={() => setShowPassword((v) => !v)}
                    >
                      <svg
                        width="23"
                        height="23"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        aria-hidden="true"
                      >
                        <path d="M2 12Q12 -3 22 12Q12 27 2 12Z" />
                        <circle cx="12" cy="12" r="3" />
                        {showPassword && <path d="M3 3L21 21" />}
                      </svg>
                    </button>
                  </div>
                </div>

                <button
                  className="primary"
                  disabled={!connected || !kit || busy}
                >
                  {busy ? "Working…" : "Save settings to kit"}
                </button>
              </form>
              <button
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    await serial.current.close();
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Disconnect USB and go back
              </button>
            </>
          )}
          {step === 3 && (
            <>
              <p className="success" role="status">
                Settings saved. Restart the kit to apply the 85% humidity
                minimum.
              </p>
              <p>
                Gently hold the ESP32 down by its edges. Grip the USB plug and
                pull it straight out without tugging the cable. Wait until the
                lights go out. Follow the{" "}
                <a href="#setup">water and fan checks</a>, then plug the adapter
                into the wall. Wait 1–2 minutes for the display to show
                readings. The fan and humidifier start as needed. Open{" "}
                <a href="#kits">My kits</a> to see live readings.
              </p>
            </>
          )}
        </section>
        {step === 1 && (
          <aside className="panel cable">
            <h2>Which port do I use?</h2>
            <div className="board-view">
              <img
                src={kitPhoto}
                alt="Small USB-C socket between the two buttons on the black ESP32 board"
              />
              <svg aria-hidden="true" viewBox="0 0 1000 650">
                <rect
                  x="215"
                  y="16"
                  width="284"
                  height="78"
                  rx="12"
                  fill="#10372f"
                />
                <text
                  x="357"
                  y="70"
                  fill="white"
                  fontSize="45"
                  textAnchor="middle"
                >
                  USB-C
                </text>
                <path
                  d="M357 94V200 M333 174L357 200L381 174"
                  stroke="white"
                  strokeWidth="22"
                  fill="none"
                />
                <path
                  d="M357 94V200 M333 174L357 200L381 174"
                  stroke="#ae370b"
                  strokeWidth="11"
                  fill="none"
                />
              </svg>
            </div>
            <p>
              Use the small socket shown above. The larger rectangular socket on
              the power board is not for setup.
            </p>
            <svg
              viewBox="0 0 420 155"
              role="img"
              aria-label="USB-C to USB-C or USB-C to USB-A data cable"
            >
              <g fill="none" stroke="#244f3f" strokeWidth="7">
                <path d="M88 40H320M88 114H320" />
              </g>
              <g fill="#dfeae1" stroke="#244f3f" strokeWidth="3">
                {[40, 114].map((y) => (
                  <g key={y}>
                    <rect x="12" y={y - 10} width="43" height="20" rx="9" />
                    <rect x="44" y={y - 19} width="60" height="38" rx="9" />
                    <rect
                      x="362"
                      y={y - (y === 40 ? 10 : 15)}
                      width="44"
                      height={y === 40 ? 20 : 30}
                      rx={y === 40 ? 9 : 1}
                    />
                    <rect x="310" y={y - 19} width="60" height="38" rx="9" />
                  </g>
                ))}
              </g>
              <g fill="#10372f" fontSize="17" textAnchor="middle">
                <text x="210" y="29">
                  USB-C to USB-C
                </text>
                <text x="210" y="102">
                  USB-C to USB-A
                </text>
              </g>
            </svg>
            <p>
              Choose the end that fits your computer. A charging-only cable
              won’t work.
            </p>
            <a href="#setup">Setup &amp; Help</a>
          </aside>
        )}
      </div>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
