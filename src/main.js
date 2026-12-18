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
  serverTimestamp,
  runTransaction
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

const serviceCatalog = {
  "Certificates & Documents": [
    { name: "Birth Certificate Assistance", department: "Revenue Department", desc: "Guidance for birth certificate-related requests." },
    { name: "Income Certificate Assistance", department: "Revenue Department", desc: "Assistance with income certificate applications." },
    { name: "Caste Certificate Assistance", department: "Revenue Department", desc: "Guidance for caste certificate requests." },
    { name: "Domicile Certificate Assistance", department: "Revenue Department", desc: "Help with domicile certificate-related requests." },
    { name: "Document Verification", department: "Revenue Department", desc: "Request an appointment for document verification." }
  ],

  "Revenue Services": [
    { name: "Land Record Assistance", department: "Revenue Department", desc: "Guidance regarding land records." },
    { name: "7/12 Extract Guidance", department: "Revenue Department", desc: "Assistance regarding 7/12 extract information." },
    { name: "Property Revenue Query", department: "Revenue Department", desc: "Discuss revenue-related queries." }
  ],

  "Municipal Services": [
    { name: "Water Connection Assistance", department: "Municipal Corporation", desc: "Discuss water connection-related requests." },
    { name: "Property Tax Assistance", department: "Municipal Corporation", desc: "Get assistance with property tax queries." },
    { name: "Waste Management Complaint", department: "Municipal Corporation", desc: "Request assistance for waste management issues." },
    { name: "Trade License Guidance", department: "Municipal Corporation", desc: "Guidance regarding trade license requests." }
  ],

  "Health Services": [
    { name: "Health Scheme Information", department: "Health Department", desc: "Discuss health scheme-related queries." },
    { name: "Hospital Appointment Assistance", department: "Health Department", desc: "Request assistance regarding hospital appointments." },
    { name: "Health Certificate Guidance", department: "Health Department", desc: "Guidance regarding health certificates." }
  ],

  "Education Services": [
    { name: "Scholarship Assistance", department: "Education Department", desc: "Guidance regarding scholarship applications." },
    { name: "Bonafide Certificate Guidance", department: "Education Department", desc: "Assistance with bonafide certificate requests." },
    { name: "Student Document Verification", department: "Education Department", desc: "Request student document verification." }
  ],

  "Grievance Support": [
    { name: "Public Service Complaint", department: "Municipal Corporation", desc: "Request an appointment to discuss a complaint." },
    { name: "Application Status Enquiry", department: "Revenue Department", desc: "Discuss the status of an application." },
    { name: "General Grievance Appointment", department: "Municipal Corporation", desc: "Request an appointment for a general grievance." }
  ]
};

let activeServiceCategory = null;
let selectedService = null;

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

  document.querySelectorAll('[data-action="all-services"]').forEach(button => {
    button.onclick = () => {
      activeServiceCategory = null;
      go("services");
    };
  });

  document.querySelectorAll("[data-category]").forEach(button => {
    button.onclick = () => {
      activeServiceCategory = button.dataset.category;
      go("services");
    };
  });

  document.querySelectorAll("[data-book-service]").forEach(button => {
    button.onclick = () => {
      selectedService = {
        name: button.dataset.service,
        department: button.dataset.department
      };

      if (!currentUser) {
        openAuth("login", "book");
        return;
      }

      activeTab = "book";
      bookingView();
    };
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
    if (activeTab === "services") return servicesView();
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


async function homeView() {
  if (!currentUser) {
    frame(`
      <main class="page home-page citizen-dashboard">
        <section class="citizen-hero">
          <div>
            <span class="citizen-eyebrow">WELCOME TO SEVASETU</span>
            <h1>Government services,<br><span>made simpler.</span></h1>
            <p>Explore citizen service categories, request office appointments and track your appointment status in one place.</p>
            <button class="citizen-primary-btn" data-action="login">Get Started →</button>
            <div class="citizen-trust"><span>✓ Easy booking</span><span>✓ Appointment tracking</span><span>✓ Simple access</span></div>
          </div>
          <div class="citizen-hero-art">🏛️</div>
        </section>
        <section class="citizen-section">
          <div class="citizen-section-heading"><div><span class="citizen-eyebrow">WHAT YOU CAN DO</span><h2>Citizen Services</h2></div><button class="citizen-text-btn" data-action="all-services">View all →</button></div>
          <div class="service-grid">serviceGroups.map(serviceCard).join("")}</div>
        </section>
        <section class="citizen-info-grid">
          <article class="citizen-info-card"><span>01</span><h3>Choose a service</h3><p>Select the department related to your requirement.</p></article>
          <article class="citizen-info-card"><span>02</span><h3>Book a slot</h3><p>Choose your preferred date and available time slot.</p></article>
          <article class="citizen-info-card"><span>03</span><h3>Track your request</h3><p>View the latest status of your submitted appointment.</p></article>
        </section>
        <section class="citizen-notice"><div class="citizen-notice-icon">ℹ</div><div><b>Important information</b><p>SevaSetu is an academic project prototype. It is not an official government portal and does not issue government certificates.</p></div></section>
      </main>
    `, { nav: false });
    return;
  }

  const userName = currentUser.displayName || (currentUser.email ? currentUser.email.split("@")[0] : "Citizen");
  frame(`
    <main class="page citizen-dashboard">
      <section class="citizen-dashboard-hero">
        <div class="citizen-dashboard-copy">
          <span class="citizen-eyebrow">CITIZEN DASHBOARD</span>
          <h1>Namaste, ${esc(userName)} <span>👋</span></h1>
          <p>Welcome back! Here's an overview of your SevaSetu activity.</p>
          <button class="citizen-primary-btn" data-go="book">+ Book an Appointment</button>
        </div>
        <div class="citizen-dashboard-art"><div class="citizen-art-circle">🏛️</div><span class="citizen-art-star star-one">✦</span><span class="citizen-art-star star-two">✦</span></div>
      </section>

      <section class="citizen-section">
        <div class="citizen-section-heading"><div><span class="citizen-eyebrow">YOUR ACTIVITY</span><h2>Application Summary</h2></div><button class="citizen-text-btn" data-go="history">View history →</button></div>
        <div class="citizen-stats-grid">
          <article class="citizen-stat-card"><div class="citizen-stat-top"><span>Total Requests</span><span class="citizen-stat-icon total-icon">▤</span></div><strong id="citizenTotal">—</strong><small>All submitted requests</small></article>
          <article class="citizen-stat-card"><div class="citizen-stat-top"><span>Pending</span><span class="citizen-stat-icon pending-icon">◷</span></div><strong id="citizenPending">—</strong><small>Waiting for review</small></article>
          <article class="citizen-stat-card"><div class="citizen-stat-top"><span>Approved</span><span class="citizen-stat-icon approved-icon">✓</span></div><strong id="citizenApproved">—</strong><small>Approved requests</small></article>
          <article class="citizen-stat-card"><div class="citizen-stat-top"><span>Rejected</span><span class="citizen-stat-icon rejected-icon">!</span></div><strong id="citizenRejected">—</strong><small>Requests not approved</small></article>
        </div>
        <p id="citizenStatsMessage" class="citizen-loading">Loading your application summary...</p>
      </section>

      <section class="citizen-section">
        <div class="citizen-section-heading"><div><span class="citizen-eyebrow">STAY PREPARED</span><h2>Upcoming Appointment</h2></div><span class="citizen-live-label">YOUR SCHEDULE</span></div>
        <div id="citizenUpcoming" class="citizen-upcoming-card"><div class="citizen-loading">Checking your appointments...</div></div>
      </section>

      <section class="citizen-section">
        <div class="citizen-section-heading"><div><span class="citizen-eyebrow">QUICK ACCESS</span><h2>What do you need today?</h2><p>Quickly access the available service categories.</p></div><button class="citizen-text-btn" data-go="services">All services →</button></div>
        <div class="service-grid citizen-service-grid">serviceGroups.map(serviceCard).join("")}</div>
      </section>

      <section class="citizen-section">
        <div class="citizen-section-heading"><div><span class="citizen-eyebrow">LATEST UPDATES</span><h2>Recent Activity</h2></div><button class="citizen-text-btn" data-go="history">See all →</button></div>
        <div id="citizenRecentActivity" class="citizen-activity-list"><div class="citizen-loading">Loading recent activity...</div></div>
      </section>

      <section class="citizen-bottom-grid">
        <article class="citizen-notice-card"><div class="citizen-card-icon">📢</div><div><span class="citizen-eyebrow">IMPORTANT INFORMATION</span><h3>Before visiting an office</h3><p>Keep your appointment reference number and relevant documents ready. Check your appointment status before visiting.</p></div></article>
        <article class="citizen-notice-card support-card"><div class="citizen-card-icon">💬</div><div><span class="citizen-eyebrow">NEED ASSISTANCE?</span><h3>We're here to help</h3><p>Review your appointment history or explore the available service categories.</p><button class="citizen-text-btn" data-go="history">Check my requests →</button></div></article>
      </section>
      <section class="citizen-disclaimer">SevaSetu is an academic project prototype, not an official government portal. Service categories are illustrative.</section>
    </main>
  `);

  const totalEl = document.querySelector("#citizenTotal");
  const pendingEl = document.querySelector("#citizenPending");
  const approvedEl = document.querySelector("#citizenApproved");
  const rejectedEl = document.querySelector("#citizenRejected");
  const messageEl = document.querySelector("#citizenStatsMessage");
  const upcomingEl = document.querySelector("#citizenUpcoming");
  const recentEl = document.querySelector("#citizenRecentActivity");

  const formatDate = value => {
    if (!value) return "Date not available";
    const date = new Date(value + "T00:00:00");
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  };
  const statusClass = status => String(status || "Pending").toLowerCase().replace(/\s+/g, "-");

  try {
    const snapshot = await getDocs(query(collection(db, "appointments"), where("userId", "==", currentUser.uid)));
        if (!document.querySelector("#citizenTotal")) return;

    const appointments = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    totalEl.textContent = appointments.length;
    pendingEl.textContent = appointments.filter(a => a.status === "Pending").length;
    approvedEl.textContent = appointments.filter(a => a.status === "Approved").length;
    rejectedEl.textContent = appointments.filter(a => a.status === "Rejected").length;
    messageEl.textContent = appointments.length
      ? "Your appointment information is up to date."
      : "You have not submitted any appointment requests yet.";

    const upcoming = appointments
      .filter(a => a.date >= today() && ["Pending", "Approved"].includes(a.status))
      .sort((a, b) => {
        const dateCompare = (a.date || "").localeCompare(b.date || "");
        return dateCompare || (a.slot || "").localeCompare(b.slot || "");
      })[0];

    upcomingEl.innerHTML = upcoming ? `
      <div class="citizen-upcoming-main">
        <div class="citizen-upcoming-icon">📅</div>
        <div class="citizen-upcoming-details">
          <span class="citizen-eyebrow">NEXT APPOINTMENT</span>
          <h3>${esc(upcoming.service || "Appointment Request")}</h3>
          <p>${esc(upcoming.department || "Department")}</p>
          <div class="citizen-appointment-meta">
            <span>▣ ${esc(formatDate(upcoming.date))}</span>
            <span>◷ ${esc(upcoming.slot || "Time not available")}</span>
          </div>
          <small>Reference: ${esc(upcoming.bookingId || "N/A")}</small>
        </div>
      </div>
      <div class="citizen-upcoming-side">
        <span class="status ${statusClass(upcoming.status)}">${esc(upcoming.status)}</span>
        <button class="citizen-outline-btn" data-go="history">Track request →</button>
      </div>
    ` : `
      <div class="citizen-empty-upcoming">
        <div class="citizen-empty-icon">🗓️</div>
        <div>
          <h3>No upcoming appointments</h3>
          <p>Your future pending or approved appointments will appear here.</p>
        </div>
        <button class="citizen-primary-btn" data-go="book">Book an Appointment →</button>
      </div>
    `;

    const recent = [...appointments]
      .sort((a, b) => {
        const createdA = a.createdAt?.seconds || 0;
        const createdB = b.createdAt?.seconds || 0;
        if (createdA && createdB) return createdB - createdA;
        return (b.date || "").localeCompare(a.date || "");
      })
      .slice(0, 5);

    recentEl.innerHTML = recent.length ? recent.map(a => `
      <article class="citizen-activity-item">
        <div class="citizen-activity-icon">▤</div>
        <div class="citizen-activity-content">
          <b>${esc(a.service || "Appointment Request")}</b>
          <p>${esc(a.department || "Department")} · ${esc(formatDate(a.date))}</p>
          <small>Reference: ${esc(a.bookingId || "N/A")}</small>
        </div>
        <span class="status ${statusClass(a.status)}">${esc(a.status || "Pending")}</span>
      </article>
    `).join("") : `
      <div class="citizen-empty-activity">
        <span>▤</span>
        <b>No recent activity</b>
        <p>Your submitted appointment requests will appear here.</p>
        <button class="citizen-text-btn" data-go="book">Create your first request →</button>
      </div>
    `;
  } catch (error) {
    if (messageEl) messageEl.textContent = "Unable to load appointment information. Please try again.";
    if (upcomingEl) upcomingEl.innerHTML = `
      <div class="citizen-error">
        Could not load upcoming appointments. Please check your connection and try again.
      </div>`;
    if (recentEl) recentEl.innerHTML = `
      <div class="citizen-error">Could not load recent activity.</div>`;
    console.error("Citizen dashboard error:", error);
  }
}


function serviceCard(s) {
  return `
    <button class="service-card" data-category="${esc(s.name)}">
      <span class="service-icon">${s.icon}</span>
      <b>${esc(s.name)}</b>
      <small>${esc(s.desc)}</small>
      <em>Explore services →</em>
    </button>`;
}

function servicesView() {
  const category = activeServiceCategory;
  const services = category ? (serviceCatalog[category] || []) : [];

  frame(`
    <main class="page">
      <div class="page-intro">
        <div class="eyebrow">SEVASETU SERVICE DIRECTORY</div>
        <h1>${category ? esc(category) : "All Citizen Services"}</h1>
        <p>
          ${category
            ? "Choose a service below to view its appointment option."
            : "Explore service categories and find the assistance you need."}
        </p>
      </div>

      ${category ? `
        <button class="back-home" data-action="all-services">
          ← Back to All Services
        </button>

        <div class="service-grid full-services">
          ${services.map(s => `
            <button
              class="service-card service-option-card"
              data-book-service
              data-service="${esc(s.name)}"
              data-department="${esc(s.department)}"
            >
              <span class="service-icon">▤</span>
              <b>${esc(s.name)}</b>
              <small>${esc(s.desc)}</small>
              <small>Department: ${esc(s.department)}</small>
              <em>Book this service →</em>
            </button>
          `).join("")}
        </div>
      ` : `
        <div class="service-grid full-services">
          ${serviceGroups.map(serviceCard).join("")}
        </div>

        <section class="content-card">
          <h2>How SevaSetu works</h2>
          <p>1. Select your service category.</p>
          <p>2. Choose the service you require.</p>
          <p>3. Select a department, date and time slot.</p>
          <p>4. Submit your appointment request and track its status.</p>
        </section>
      `}

      <div class="notice info-note">
        SevaSetu is an academic project prototype. These services
        are illustrative and are not connected to actual government departments.
      </div>

      <section class="help-banner">
        <div>
          <b>Need an office appointment?</b>
          <p>Select a service and submit an appointment request.</p>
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
              ${departments.map(d =>
  `<option value="${esc(d)}" ${selectedService?.department === d ? "selected" : ""}>
    ${esc(d)}
  </option>`
).join("")}
            </select>

            <label>Service required</label>
            <input
  name="service"
  required
  placeholder="e.g. Document verification"
  value="${esc(selectedService?.name || "")}"
>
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
  const service = fd.get("service");
  const phone = fd.get("phone");
  const details = fd.get("details");

  const notice = document.querySelector("#notice");

  if (!currentUser) {
    if (notice) {
      notice.textContent = "Please login before booking an appointment.";
    }
    return;
  }

  if (!date || !slot || !department || !service || !phone) {
    if (notice) {
      notice.textContent = "Please fill all required fields.";
    }
    return;
  }

  // Create a unique lock ID for this date, department and slot
  const safeDepartment = department.replace(/[^a-zA-Z0-9]/g, "_");
  const safeSlot = slot.replace(/[^a-zA-Z0-9]/g, "_");

  const lockId = `${date}__${safeDepartment}__${safeSlot}`;

  const lockRef = doc(db, "slotLocks", lockId);
  const appointmentRef = doc(collection(db, "appointments"));

  const ref = bookingId();

  try {
    await runTransaction(db, async (transaction) => {

      // Check whether this slot is already locked
      const lockSnapshot = await transaction.get(lockRef);

      if (lockSnapshot.exists()) {
        throw new Error(
          "This appointment slot is already booked. Please select another slot."
        );
      }

      // Create slot lock
      transaction.set(lockRef, {
        userId: currentUser.uid,
        appointmentId: appointmentRef.id,
        date,
        slot,
        department,
        createdAt: serverTimestamp()
      });

      // Create appointment
      transaction.set(appointmentRef, {
        bookingId: ref,
        userId: currentUser.uid,
        userEmail: currentUser.email,
        citizenName: currentUser.displayName || "",
        department,
        service,
        date,
        slot,
        phone,
        details: details || "",
        status: "Pending",
        createdAt: serverTimestamp()
      });
    });

    // Booking successful
    activeTab = "history";

    frame(`
      <main class="page">
        <section class="success-card">
          <div class="success-check">✓</div>

          <div class="eyebrow">REQUEST SUBMITTED</div>

          <h1>Appointment request received</h1>

          <p>
            Your request has been saved.
            The administrator will review it.
          </p>

          <div class="booking-reference">
            <small>BOOKING REFERENCE</small>
            <b>${esc(ref)}</b>
            <small>Status: <strong>Pending</strong></small>
          </div>

          <button class="primary-button full-button" data-go="history">
            View My Requests →
          </button>

          <button class="back-home" data-go="home">
            Return to Home
          </button>
        </section>
      </main>
    `);

  } catch (err) {
    console.error("Appointment booking error:", err);

    if (notice) {
      notice.textContent = err.message ||
        "Unable to book appointment. Please try again.";
    }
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