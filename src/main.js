
import "./style.css";
import { auth, db } from "./firebase.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile
} from "firebase/auth";
import {
  addDoc,
  collection,
  getDocs,
  query,
  where,
  doc,
  updateDoc,
  serverTimestamp
} from "firebase/firestore";

const ADMIN_EMAIL = "admin@sevasetu.in";

const departments = [
  "Revenue Department",
  "Municipal Corporation",
  "Health Department",
  "Education Department"
];

const slots = [
  "10:00 AM", "10:30 AM", "11:00 AM",
  "11:30 AM", "12:00 PM", "02:00 PM",
  "02:30 PM", "03:00 PM", "03:30 PM"
];

const serviceGroups = [
  { icon: "▤", name: "Certificates & Documents", desc: "Certificate and document-related assistance", tag: "Information" },
  { icon: "🏛", name: "Revenue Services", desc: "Revenue department appointment assistance", tag: "Appointments" },
  { icon: "🏙", name: "Municipal Services", desc: "Municipal office appointment assistance", tag: "Appointments" },
  { icon: "✚", name: "Health Services", desc: "Health department appointment assistance", tag: "Appointments" },
  { icon: "🎓", name: "Education Services", desc: "Education department appointment assistance", tag: "Appointments" },
  { icon: "☏", name: "Grievance Support", desc: "Information about grievance procedures", tag: "Information" }
];

let currentUser = null;
let mode = "login";
let activeTab = "home";
let authReturn = "book";

const app = document.querySelector("#app");

const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  }[c]));

const today = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

const bookingId = () =>
  "SS" + Date.now().toString().slice(-8) +
  Math.floor(Math.random() * 90 + 10);

const isAdmin = () =>
  currentUser?.email?.toLowerCase() === ADMIN_EMAIL;

function header() {
  return `
    <header class="app-header">
      <button class="brand" data-go="home">
        <span class="brand-mark">S</span>
        <span>
          <b>SevaSetu</b>
          <small>Citizen Services</small>
        </span>
      </button>
      <div class="header-actions">
        <span class="language-pill">🇮🇳 भारत</span>
        ${
          currentUser
            ? `<button class="avatar" data-go="profile">
                ${esc((currentUser.displayName || currentUser.email || "U").slice(0, 1).toUpperCase())}
              </button>`
            : `<button class="header-login" data-action="login">Login</button>`
        }
      </div>
    </header>`;
}

function bottomNav() {
  if (!currentUser) return "";

  const items = isAdmin()
    ? [
        ["admin", "▦", "Dashboard"],
        ["profile", "◉", "Profile"]
      ]
    : [
        ["home", "⌂", "Home"],
        ["services", "▦", "Services"],
        ["book", "＋", "Book"],
        ["history", "▤", "My Requests"],
        ["profile", "◉", "Profile"]
      ];

  return `
    <nav class="bottom-nav">
      ${items.map(([id, icon, label]) => `
        <button class="nav-item ${activeTab === id ? "active" : ""}" data-go="${id}">
          <span>${icon}</span>
          <small>${label}</small>
        </button>
      `).join("")}
    </nav>`;
}

function frame(content, { nav = true } = {}) {
  app.innerHTML = `
    <div class="app-shell">
      ${header()}
      ${content}
      <footer class="app-footer">
        SevaSetu · Academic project prototype · Not an official government portal
      </footer>
      ${nav ? bottomNav() : ""}
    </div>`;
  bindGlobal();
}

function bindGlobal() {
  document.querySelectorAll("[data-go]").forEach(button => {
    button.onclick = () => go(button.dataset.go);
  });

  document.querySelectorAll('[data-action="login"]').forEach(button => {
    button.onclick = () => openAuth("login", "book");
  });

  document.querySelectorAll('[data-action="logout"]').forEach(button => {
    button.onclick = async () => {
      await signOut(auth);
      activeTab = "home";
    };
  });
}

function go(tab) {
  if (tab === "book" && !currentUser) {
    openAuth("login", "book");
    return;
  }

  if (!currentUser && ["history", "profile", "admin"].includes(tab)) {
    openAuth("login", tab);
    return;
  }

  activeTab = tab;
  render();
}

function render() {
  if (!currentUser) {
    if (activeTab === "auth") return authView();
    return homeView();
  }

  if (isAdmin()) {
    if (activeTab !== "profile") activeTab = "admin";
    return activeTab === "profile" ? profileView() : adminPanel();
  }

  if (activeTab === "auth") return authView();
  if (activeTab === "book") return bookingView();
  if (activeTab === "history") return historyView();
  if (activeTab === "profile") return profileView();
  if (activeTab === "services") return servicesView();

  return homeView();
}

function homeView() {
  frame(`
    <main class="page home-page">

      <section class="welcome-hero">
        <div class="hero-copy">
          <div class="eyebrow light">A SIMPLER WAY TO ACCESS SERVICES</div>
          <h1>Welcome to<br><span>SevaSetu</span></h1>
          <p>
            Your convenient platform to explore citizen services
            and request government office appointments.
          </p>
          <button class="hero-cta" data-go="book">
            Book an Appointment <b>→</b>
          </button>
          <div class="hero-trust">
            ● Simple &nbsp; ● Accessible &nbsp; ● Convenient
          </div>
        </div>

        <div class="hero-art">
          <div class="art-sun"></div>
          <div class="art-building">
            <div class="building-roof"></div>
            <div class="building-top">🏛</div>
            <div class="building-columns">
              <i></i><i></i><i></i><i></i>
            </div>
            <div class="building-base"></div>
          </div>
          <div class="art-leaf leaf-one">✦</div>
          <div class="art-leaf leaf-two">✦</div>
        </div>
      </section>

      <section class="quick-actions">
        <button class="quick-card primary-quick" data-go="book">
          <span>＋</span>
          <b>Book Appointment</b>
          <small>Choose department & time</small>
        </button>

        <button class="quick-card" data-go="history">
          <span>▤</span>
          <b>Track Request</b>
          <small>View appointment status</small>
        </button>

        <button class="quick-card" data-go="services">
          <span>▦</span>
          <b>Explore Services</b>
          <small>Browse service categories</small>
        </button>
      </section>

      <section class="section-block">
        <div class="section-heading">
          <div>
            <div class="eyebrow">FIND WHAT YOU NEED</div>
            <h2>Explore Services</h2>
            <p>Discover service categories available in this demo.</p>
          </div>
          <button class="text-link" data-go="services">View all →</button>
        </div>

        <div class="service-grid">
          ${serviceGroups.slice(0, 4).map(serviceCard).join("")}
        </div>
      </section>

      <section class="steps-section">
        <div class="section-heading">
          <div>
            <div class="eyebrow">QUICK & SIMPLE</div>
            <h2>How SevaSetu Works</h2>
          </div>
        </div>

        <div class="steps-grid">
          <div>
            <span>01</span>
            <b>Select a Department</b>
            <p>Choose the office department related to your requirement.</p>
          </div>
          <div>
            <span>02</span>
            <b>Choose Date & Time</b>
            <p>Select your preferred date and an available time slot.</p>
          </div>
          <div>
            <span>03</span>
            <b>Track Your Request</b>
            <p>Submit your request and check its status in the app.</p>
          </div>
        </div>
      </section>

      <section class="help-banner">
        <div>
          <b>Need help getting started?</b>
          <p>Sign in to book and manage your appointment requests.</p>
        </div>
        <button class="outline-light" data-go="book">Get Started →</button>
      </section>

    </main>
  `, { nav: !!currentUser });
}

function serviceCard(s) {
  return `
    <button class="service-card" data-go="services">
      <span class="service-icon">${s.icon}</span>
      <b>${esc(s.name)}</b>
      <small>${esc(s.desc)}</small>
      <em>${esc(s.tag)} →</em>
    </button>`;
}

function servicesView() {
  frame(`
    <main class="page">
      <div class="page-intro">
        <div class="eyebrow">CITIZEN SERVICE DIRECTORY</div>
        <h1>Explore Services</h1>
        <p>
          Browse the service categories represented in this academic prototype.
          Actual availability depends on configured departments.
        </p>
      </div>

      <div class="service-grid full-services">
        ${serviceGroups.map(serviceCard).join("")}
      </div>

      <div class="notice info-note">
        These are illustrative service categories. SevaSetu is not connected
        to government departments and does not issue certificates or process
        official grievances.
      </div>

      <section class="help-banner">
        <div>
          <b>Need an office appointment?</b>
          <p>Book a request with one of the configured departments.</p>
        </div>
        <button class="outline-light" data-go="book">Book now →</button>
      </section>
    </main>
  `);
}

function openAuth(nextMode = "login", destination = "book") {
  mode = nextMode;
  authReturn = destination;
  activeTab = "auth";
  authView();
}

function authView() {
  frame(`
    <main class="auth-page">
      <div class="auth-illustration">
        <div class="eyebrow light">WELCOME TO SEVASETU</div>
        <h1>Services made<br><span>simpler.</span></h1>
        <p>Sign in to request appointments and keep track of your bookings.</p>
        <div class="auth-illustration-icon">🏛</div>
      </div>

      <section class="auth-card">
        <div class="eyebrow">YOUR CITIZEN ACCOUNT</div>
        <h2>${mode === "login" ? "Welcome back" : "Create your account"}</h2>
        <p>${mode === "login" ? "Sign in to continue to your services." : "Register to start using SevaSetu."}</p>

        <form id="authForm">
          ${mode === "register" ? `
            <label>Full name</label>
            <input name="name" required placeholder="Enter your full name">
          ` : ""}

          <label>Email address</label>
          <input name="email" type="email" required placeholder="name@example.com">

          <label>Password</label>
          <input name="password" type="password" minlength="6" required placeholder="At least 6 characters">

          <button class="primary-button full-button" type="submit">
            ${mode === "login" ? "Sign in" : "Create account"} <span>→</span>
          </button>
          <div class="form-error" id="notice"></div>
        </form>

        <p class="auth-switch">
          ${
            mode === "login"
              ? `New to SevaSetu? <a id="switch">Create account</a>`
              : `Already have an account? <a id="switch">Sign in</a>`
          }
        </p>

        <button class="back-home" data-go="home">← Back to Home</button>
      </section>
    </main>
  `, { nav: false });

  document.querySelector("#switch").onclick = () => {
    mode = mode === "login" ? "register" : "login";
    authView();
  };

  document.querySelector("#authForm").onsubmit = async e => {
    e.preventDefault();

    const fd = new FormData(e.currentTarget);
    const email = fd.get("email").trim();
    const password = fd.get("password");

    try {
      if (mode === "register") {
        const credential = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(credential.user, {
          displayName: fd.get("name").trim()
        });
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (err) {
      const notice = document.querySelector("#notice");
      if (notice) notice.textContent = err.message;
    }
  };
}

function bookingView() {
  frame(`
    <main class="page">
      <div class="page-intro">
        <div class="eyebrow">APPOINTMENT SERVICES</div>
        <h1>Book an Appointment</h1>
        <p>Enter your details and submit an appointment request.</p>
      </div>

      <div class="booking-layout">
        <section class="content-card">
          <div class="form-step">
            <span>1</span>
            <div>
              <b>Appointment details</b>
              <small>Select department, service and preferred schedule.</small>
            </div>
          </div>

          <form id="bookingForm">
            <label>Department</label>
            <select name="department" required>
              ${departments.map(d => `<option>${esc(d)}</option>`).join("")}
            </select>

            <label>Service required</label>
            <input name="service" required placeholder="e.g. Document verification">

            <div class="form-two">
              <div>
                <label>Preferred date</label>
                <input name="date" type="date" min="${today()}" required>
              </div>
              <div>
                <label>Available time slot</label>
                <select name="slot" required>
                  ${slots.map(s => `<option>${s}</option>`).join("")}
                </select>
              </div>
            </div>

            <label>Mobile number</label>
            <input name="phone" inputmode="numeric" pattern="[0-9]{10}" placeholder="10-digit mobile number" required>

            <label>Additional details <small>(optional)</small></label>
            <textarea name="details" rows="3" placeholder="Add information relevant to your request"></textarea>

            <button class="primary-button full-button" type="submit">
              Submit Appointment Request <span>→</span>
            </button>
            <div id="notice" class="form-error"></div>
          </form>
        </section>

        <aside class="side-info">
          <span class="side-icon">▣</span>
          <h3>Before you submit</h3>
          <ul>
            <li>Choose the correct department.</li>
            <li>Check your date and time carefully.</li>
            <li>Keep your booking ID for reference.</li>
            <li>Your request remains pending until reviewed by the administrator.</li>
          </ul>
        </aside>
      </div>
    </main>
  `);

  document.querySelector("#bookingForm").onsubmit = book;
}

async function book(e) {
  e.preventDefault();

  const fd = new FormData(e.currentTarget);
  const date = fd.get("date");
  const slot = fd.get("slot");
  const department = fd.get("department");
  const notice = document.querySelector("#notice");

  try {
    const existing = await getDocs(
      query(
        collection(db, "appointments"),
        where("date", "==", date),
        where("slot", "==", slot),
        where("department", "==", department),
        where("status", "in", ["Pending", "Approved"])
      )
    );

    if (!existing.empty) {
      notice.textContent = "This slot is already requested. Please choose another slot.";
      return;
    }

    const ref = bookingId();

    await addDoc(collection(db, "appointments"), {
      bookingId: ref,
      userId: currentUser.uid,
      userEmail: currentUser.email,
      citizenName: currentUser.displayName || "",
      department,
      service: fd.get("service"),
      date,
      slot,
      phone: fd.get("phone"),
      details: fd.get("details"),
      status: "Pending",
      createdAt: serverTimestamp()
    });

    activeTab = "history";

    frame(`
      <main class="page">
        <section class="success-card">
          <div class="success-check">✓</div>
          <div class="eyebrow">REQUEST SUBMITTED</div>
          <h1>Appointment request received</h1>
          <p>Your request has been saved. The administrator will review it.</p>

          <div class="booking-reference">
            <small>BOOKING REFERENCE</small>
            <b>${esc(ref)}</b>
            <small>Status: <strong>Pending</strong></small>
          </div>

          <button class="primary-button full-button" data-go="history">
            View My Requests →
          </button>
          <button class="back-home" data-go="home">Return to Home</button>
        </section>
      </main>
    `);

  } catch (err) {
    notice.textContent = err.message;
  }
}

async function historyView() {
  frame(`
    <main class="page">
      <div class="page-intro">
        <div class="eyebrow">YOUR ACTIVITY</div>
        <h1>My Requests</h1>
        <p>View and track your appointment requests.</p>
      </div>

      <section class="content-card">
        <div class="section-heading compact">
          <div>
            <h2>Appointment history</h2>
            <p>Your submitted requests and their latest status.</p>
          </div>
        </div>
        <div id="history-list" class="request-list">Loading your requests…</div>
      </section>
    </main>
  `);

  const target = document.querySelector("#history-list");

  try {
    const snap = await getDocs(
      query(collection(db, "appointments"), where("userId", "==", currentUser.uid))
    );

    const rows = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));

    target.innerHTML = rows.length
      ? rows.map(a => `
          <article class="request-card">
            <div class="request-top">
              <b>${esc(a.department)}</b>
              <span class="status ${String(a.status).toLowerCase()}">${esc(a.status)}</span>
            </div>
            <p>${esc(a.service || "Appointment request")}</p>
            <div class="request-meta">
              <span>▣ ${esc(a.date || "")}</span>
              <span>◷ ${esc(a.slot || "")}</span>
            </div>
            <small>Reference: ${esc(a.bookingId || "")}</small>
            ${
              a.status === "Pending"
                ? `<button class="cancel-link" data-cancel="${a.id}">Cancel request</button>`
                : ""
            }
          </article>
        `).join("")
      : `
        <div class="empty-state">
          <span>▤</span>
          <b>No requests yet</b>
          <p>Your appointment requests will appear here.</p>
          <button class="primary-button" data-go="book">Book an Appointment</button>
        </div>
      `;

    target.querySelectorAll("[data-cancel]").forEach(button => {
      button.onclick = async () => {
        if (confirm("Cancel this pending request?")) {
          await updateDoc(doc(db, "appointments", button.dataset.cancel), {
            status: "Cancelled"
          });
          historyView();
        }
      };
    });

  } catch (err) {
    target.textContent = err.message;
  }
}

async function adminPanel() {
  frame(`
    <main class="page">
      <div class="page-intro">
        <div class="eyebrow">ADMINISTRATION</div>
        <h1>Appointment Dashboard</h1>
        <p>Review citizen appointment requests and update their status.</p>
      </div>

      <section class="content-card">
        <div class="admin-heading">
          <div>
            <h2>All appointment requests</h2>
            <p>Only authorized administrator accounts can access this screen.</p>
          </div>
          <span class="admin-tag">ADMIN</span>
        </div>

        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Reference / Citizen</th>
                <th>Department / Service</th>
                <th>Date / Slot</th>
                <th>Status</th>
                <th>Update</th>
              </tr>
            </thead>
            <tbody id="adminRows">
              <tr><td colspan="5">Loading…</td></tr>
            </tbody>
          </table>
        </div>
        <div id="notice" class="form-error"></div>
      </section>
    </main>
  `);

  const target = document.querySelector("#adminRows");

  try {
    const snap = await getDocs(collection(db, "appointments"));

    const rows = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));

    target.innerHTML = rows.length
      ? rows.map(a => `
          <tr>
            <td>
              <b>${esc(a.bookingId)}</b>
              <small>${esc(a.citizenName || a.userEmail || "")}</small>
            </td>
            <td>
              ${esc(a.department)}
              <small>${esc(a.service)}</small>
            </td>
            <td>
              ${esc(a.date)}
              <small>${esc(a.slot)}</small>
            </td>
            <td>
              <span class="status ${String(a.status).toLowerCase()}">${esc(a.status)}</span>
            </td>
            <td>
              <select data-status="${a.id}" class="status-select">
                ${["Pending", "Approved", "Rejected", "Completed", "Cancelled"].map(s =>
                  `<option ${a.status === s ? "selected" : ""}>${s}</option>`
                ).join("")}
              </select>
            </td>
          </tr>
        `).join("")
      : `<tr><td colspan="5">No appointment requests found.</td></tr>`;

    target.querySelectorAll("[data-status]").forEach(select => {
      select.onchange = async () => {
        try {
          await updateDoc(doc(db, "appointments", select.dataset.status), {
            status: select.value
          });
          adminPanel();
        } catch (err) {
          document.querySelector("#notice").textContent = err.message;
        }
      };
    });

  } catch (err) {
    target.innerHTML = `<tr><td colspan="5">${esc(err.message)}</td></tr>`;
  }
}

function profileView() {
  frame(`
    <main class="page">
      <div class="page-intro">
        <div class="eyebrow">ACCOUNT</div>
        <h1>My Profile</h1>
        <p>Manage your SevaSetu account.</p>
      </div>

      <section class="content-card profile-card">
        <div class="profile-avatar">
          ${esc((currentUser.displayName || currentUser.email || "U").slice(0, 1).toUpperCase())}
        </div>
        <h2>${esc(currentUser.displayName || "SevaSetu User")}</h2>
        <p>${esc(currentUser.email)}</p>

        <div class="profile-row">
          <span>Account type</span>
          <b>${isAdmin() ? "Administrator" : "Citizen user"}</b>
        </div>
        <div class="profile-row">
          <span>Authentication</span>
          <b>Firebase account</b>
        </div>

        <button class="logout-button" data-action="logout">Sign out</button>
      </section>
    </main>
  `);
}

onAuthStateChanged(auth, user => {
  currentUser = user;

  if (user) {
    if (user.email?.toLowerCase() === ADMIN_EMAIL) {
      activeTab = "admin";
    } else {
      activeTab = authReturn || "home";
    }
  } else if (activeTab !== "auth") {
    activeTab = "home";
  }

  render();
});
