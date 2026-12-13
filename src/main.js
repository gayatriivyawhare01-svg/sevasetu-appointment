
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
  "10:00 AM",
  "10:30 AM",
  "11:00 AM",
  "11:30 AM",
  "12:00 PM",
  "02:00 PM",
  "02:30 PM",
  "03:00 PM",
  "03:30 PM"
];

const app = document.querySelector("#app");

let currentUser = null;
let mode = "login";
let activeTab = "home";
let lang = localStorage.getItem("ss-lang") || "en";
let appointmentsCache = [];
let textScale = Number(localStorage.getItem("ss-scale") || 1);
let highContrast = localStorage.getItem("ss-contrast") === "1";

const T = {
  en: {
    home: "Home",
    services: "Services",
    book: "Book appointment",
    requests: "My requests",
    profile: "Profile",
    welcome: "Your services, simpler.",
    subtitle: "Book office appointments, track requests and stay updated — all in one place.",
    bookNow: "Book an appointment",
    track: "Track your request",
    upcoming: "Upcoming appointments",
    pending: "Pending",
    approved: "Approved",
    completed: "Completed",
    notifications: "Notifications",
    recent: "Recent activity",
    how: "How it works",
    step1: "Choose a department",
    step2: "Select a date and slot",
    step3: "Track your request",
    login: "Sign in",
    register: "Create account",
    email: "Email address",
    password: "Password",
    name: "Full name",
    logout: "Log out",
    department: "Department",
    service: "Service required",
    date: "Preferred date",
    slot: "Available time slot",
    phone: "Mobile number",
    details: "Additional details",
    confirm: "Confirm appointment",
    history: "Appointment history",
    status: "Status",
    dateTime: "Date & time",
    bookingId: "Booking ID",
    cancel: "Cancel request",
    empty: "No appointments yet.",
    admin: "Admin dashboard",
    manage: "Manage requests",
    language: "मराठी",
    access: "Accessibility",
    larger: "Larger text",
    contrast: "High contrast",
    notificationsEmpty: "No updates yet",
    notOfficial: "Independent academic project. Not an official government website."
  },

  mr: {
    home: "मुख्यपृष्ठ",
    services: "सेवा",
    book: "अपॉइंटमेंट बुक करा",
    requests: "माझ्या विनंत्या",
    profile: "प्रोफाइल",
    welcome: "तुमच्या सेवा, आता अधिक सोप्या.",
    subtitle: "कार्यालयीन अपॉइंटमेंट बुक करा, विनंत्यांचा मागोवा घ्या आणि अपडेट्स मिळवा.",
    bookNow: "अपॉइंटमेंट बुक करा",
    track: "विनंतीचा मागोवा",
    upcoming: "आगामी अपॉइंटमेंट्स",
    pending: "प्रलंबित",
    approved: "मंजूर",
    completed: "पूर्ण",
    notifications: "सूचना",
    recent: "अलीकडील अपडेट्स",
    how: "प्रक्रिया कशी आहे",
    step1: "विभाग निवडा",
    step2: "तारीख आणि वेळ निवडा",
    step3: "विनंतीचा मागोवा घ्या",
    login: "लॉग इन",
    register: "खाते तयार करा",
    email: "ईमेल",
    password: "पासवर्ड",
    name: "पूर्ण नाव",
    logout: "लॉग आउट",
    department: "विभाग",
    service: "आवश्यक सेवा",
    date: "अपॉइंटमेंटची तारीख",
    slot: "उपलब्ध वेळ",
    phone: "मोबाईल क्रमांक",
    details: "अधिक माहिती",
    confirm: "अपॉइंटमेंट निश्चित करा",
    history: "अपॉइंटमेंट इतिहास",
    status: "स्थिती",
    dateTime: "तारीख आणि वेळ",
    bookingId: "बुकिंग आयडी",
    cancel: "विनंती रद्द करा",
    empty: "अजून अपॉइंटमेंट नाहीत.",
    admin: "प्रशासक डॅशबोर्ड",
    manage: "विनंत्या व्यवस्थापित करा",
    language: "English",
    access: "सुलभता",
    larger: "मोठा मजकूर",
    contrast: "हाय कॉन्ट्रास्ट",
    notificationsEmpty: "अद्याप अपडेट्स नाहीत",
    notOfficial: "स्वतंत्र शैक्षणिक प्रकल्प. अधिकृत सरकारी वेबसाइट नाही."
  }
};

const tr = key => T[lang][key] || T.en[key] || key;

const esc = (value = "") =>
  String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));

const today = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const makeId = () =>
  "SS" + Date.now().toString().slice(-8) +
  Math.floor(Math.random() * 90 + 10);

const isAdmin = () =>
  currentUser?.email?.toLowerCase() === ADMIN_EMAIL;

function applyAccessibility() {
  document.documentElement.style.setProperty("--user-scale", textScale);
  document.body.classList.toggle("high-contrast", highContrast);
}

function shell(content) {
  app.innerHTML = `
    <header class="topbar">
      <a class="brand" href="#" id="brandHome" aria-label="SevaSetu home">
        <span class="brand-mark">S</span>
        <span>
          <b>SevaSetu</b>
          <small>Citizen Service Portal</small>
        </span>
      </a>

      <div class="top-actions">
        <button class="icon-btn" id="languageBtn" aria-label="Change language">
          ${tr("language")}
        </button>

        ${currentUser
          ? `<button class="icon-btn" id="accessBtn">Aa</button>
             <button class="avatar" id="profileQuick" aria-label="Profile">
               ${esc((currentUser.displayName || currentUser.email || "S").slice(0, 1).toUpperCase())}
             </button>`
          : `<button class="btn btn-primary" id="loginQuick">${tr("login")}</button>`
        }
      </div>
    </header>

    ${content}

    <footer>${tr("notOfficial")}</footer>
  `;

  document.querySelector("#brandHome").onclick = event => {
    event.preventDefault();

    if (currentUser) {
      activeTab = "home";
      dashboard();
    } else {
      authView();
    }
  };

  document.querySelector("#languageBtn").onclick = () => {
    lang = lang === "en" ? "mr" : "en";
    localStorage.setItem("ss-lang", lang);
    currentUser ? dashboard() : authView();
  };

  document.querySelector("#loginQuick")?.addEventListener("click", () => {
    mode = "login";
    authView();
  });

  document.querySelector("#profileQuick")?.addEventListener("click", () => {
    activeTab = "profile";
    dashboard();
  });

  document.querySelector("#accessBtn")?.addEventListener("click", accessibilityPanel);
}

function authView() {
  applyAccessibility();

  shell(`
    <main class="auth-layout">
      <section class="auth-hero">
        <span class="eyebrow">SEVASETU · CITIZEN SERVICES</span>
        <h1>${tr("welcome")}</h1>
        <p>${tr("subtitle")}</p>

        <div class="hero-points">
          <div>✓ ${tr("bookNow")}</div>
          <div>✓ ${tr("track")}</div>
          <div>✓ ${tr("notifications")}</div>
        </div>

        <div class="hero-graphic" aria-hidden="true">🏛️</div>
      </section>

      <section class="auth-card">
        <span class="eyebrow">WELCOME</span>
        <h2>${mode === "login" ? tr("login") : tr("register")}</h2>
        <p class="muted">
          ${mode === "login"
            ? "Access your appointments and updates."
            : "Create an account to submit a request."}
        </p>

        <form id="authForm">
          ${mode === "register"
            ? `<label>${tr("name")}</label>
               <input name="name" autocomplete="name" required placeholder="Enter your full name">`
            : ""
          }

          <label>${tr("email")}</label>
          <input name="email" type="email" autocomplete="email" required placeholder="you@example.com">

          <label>${tr("password")}</label>
          <input name="password" type="password" minlength="6" autocomplete="current-password" required placeholder="Minimum 6 characters">

          <button class="btn btn-primary btn-block">
            ${mode === "login" ? tr("login") : tr("register")}
          </button>

          <p class="switch">
            ${mode === "login"
              ? `New here? <a id="switch">Create an account</a>`
              : `Already registered? <a id="switch">Sign in</a>`
            }
          </p>

          <div id="notice" class="notice" role="alert" aria-live="polite"></div>
        </form>
      </section>
    </main>
  `);

  document.querySelector("#switch").onclick = () => {
    mode = mode === "login" ? "register" : "login";
    authView();
  };

  document.querySelector("#authForm").onsubmit = async event => {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);

    try {
      if (mode === "register") {
        const credential = await createUserWithEmailAndPassword(
          auth,
          formData.get("email").trim(),
          formData.get("password")
        );

        await updateProfile(credential.user, {
          displayName: formData.get("name").trim()
        });
      } else {
        await signInWithEmailAndPassword(
          auth,
          formData.get("email").trim(),
          formData.get("password")
        );
      }
    } catch (error) {
      notice(error.message);
    }
  };
}

function notice(message, good = false) {
  const element = document.querySelector("#notice");

  if (element) {
    element.textContent = message;
    element.className = "notice " + (good ? "good" : "");
  }
}

async function loadAppointments() {
  const appointmentsQuery = isAdmin()
    ? collection(db, "appointments")
    : query(
        collection(db, "appointments"),
        where("userId", "==", currentUser.uid)
      );

  const snapshot = await getDocs(appointmentsQuery);

  appointmentsCache = snapshot.docs
    .map(item => ({ id: item.id, ...item.data() }))
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""));

  return appointmentsCache;
}

function nav() {
  return `
    <nav class="bottom-nav" aria-label="Main navigation">
      ${[
        ["home", "⌂", tr("home")],
        ["services", "▦", tr("services")],
        ["book", "＋", tr("book")],
        ["requests", "▤", tr("requests")],
        ["profile", "○", tr("profile")]
      ].map(([id, icon, label]) => `
        <button data-tab="${id}" class="nav-item ${activeTab === id ? "active" : ""}">
          <span>${icon}</span>
          <small>${label}</small>
        </button>
      `).join("")}
    </nav>
  `;
}

async function dashboard() {
  applyAccessibility();

  try {
    await loadAppointments();
  } catch (error) {
    console.error(error);
  }

  const name = esc(
    currentUser.displayName || currentUser.email.split("@")[0]
  );

  shell(`
    <main class="app-main">
      <div class="dash-top">
        <div>
          <span class="eyebrow">
            ${isAdmin() ? tr("admin") : "CITIZEN DASHBOARD"}
          </span>
          <h1>${lang === "mr" ? "नमस्कार" : "Hello"}, ${name}</h1>
          <p>${tr("subtitle")}</p>
        </div>

        <span class="user-chip">${esc(currentUser.email)}</span>
      </div>

      ${isAdmin()
        ? adminView()
        : `
          <section class="welcome-card">
            <div>
              <span class="eyebrow light">SEVASETU SERVICES</span>
              <h2>${tr("welcome")}</h2>
              <p>${tr("subtitle")}</p>
              <button class="btn btn-gold" data-goto="book">
                ${tr("bookNow")} →
              </button>
            </div>

            <div class="welcome-symbol">🌿</div>
          </section>

          <section class="stats-grid">
            ${statCard("◷", tr("pending"), appointmentsCache.filter(a => a.status === "Pending").length)}
            ${statCard("✓", tr("approved"), appointmentsCache.filter(a => a.status === "Approved").length)}
            ${statCard("▣", tr("completed"), appointmentsCache.filter(a => a.status === "Completed").length)}
          </section>

          ${activeTab === "home" ? homeContent()
            : activeTab === "services" ? servicesContent()
            : activeTab === "book" ? bookingContent()
            : activeTab === "requests" ? requestsContent()
            : profileContent()
          }
        `
      }
    </main>

    ${nav()}
  `);

  document.querySelectorAll("[data-tab]").forEach(button => {
    button.onclick = () => {
      activeTab = button.dataset.tab;
      dashboard();
    };
  });

  document.querySelectorAll("[data-goto]").forEach(button => {
    button.onclick = () => {
      activeTab = button.dataset.goto;
      dashboard();
    };
  });

  document.querySelector("#logout")?.addEventListener("click", () => signOut(auth));

  document.querySelector("#bookingForm")?.addEventListener("submit", book);

  document.querySelectorAll("[data-cancel]").forEach(button => {
    button.onclick = () => cancelBooking(button.dataset.cancel);
  });

  document.querySelectorAll("[data-status]").forEach(select => {
    select.onchange = () => updateStatus(select.dataset.status, select.value);
  });

  document.querySelector("#langInline")?.addEventListener("click", () => {
    lang = lang === "en" ? "mr" : "en";
    localStorage.setItem("ss-lang", lang);
    dashboard();
  });

  document.querySelector("#logoutProfile")?.addEventListener("click", () => signOut(auth));
  document.querySelector("#accessInline")?.addEventListener("click", accessibilityPanel);
}

function statCard(icon, label, value) {
  return `
    <article class="stat-card">
      <span>${icon}</span>
      <div>
        <small>${label}</small>
        <b>${value}</b>
      </div>
    </article>
  `;
}

function homeContent() {
  const upcoming = appointmentsCache
    .filter(a => ["Pending", "Approved"].includes(a.status))
    .slice(0, 3);

  const updates = appointmentsCache.slice(0, 4);

  return `
    <div class="content-grid">
      <section class="surface">
        <div class="section-title">
          <div>
            <span class="eyebrow">OVERVIEW</span>
            <h2>${tr("upcoming")}</h2>
          </div>

          <button class="text-btn" data-goto="requests">View all →</button>
        </div>

        ${upcoming.length
          ? upcoming.map(appointmentMini).join("")
          : `
            <div class="empty-state">
              🌱
              <b>${tr("empty")}</b>
              <button class="btn btn-primary" data-goto="book">${tr("bookNow")}</button>
            </div>
          `
        }
      </section>

      <section class="surface">
        <div class="section-title">
          <div>
            <span class="eyebrow">LIVE UPDATES</span>
            <h2>${tr("notifications")}</h2>
          </div>

          <span class="notification-count">${updates.length}</span>
        </div>

        ${updates.length
          ? updates.map(appointment => `
              <div class="update-row">
                <span class="update-dot ${appointment.status.toLowerCase()}"></span>
                <div>
                  <b>${esc(appointment.bookingId)}</b>
                  <p>${esc(appointment.department)} · ${esc(appointment.status)}</p>
                  <small>${esc(appointment.date || "")}</small>
                </div>
              </div>
            `).join("")
          : `<p class="muted">${tr("notificationsEmpty")}</p>`
        }
      </section>
    </div>

    <section class="surface how-section">
      <span class="eyebrow">SIMPLE PROCESS</span>
      <h2>${tr("how")}</h2>

      <div class="steps">
        <div><i>01</i><b>${tr("step1")}</b></div>
        <div><i>02</i><b>${tr("step2")}</b></div>
        <div><i>03</i><b>${tr("step3")}</b></div>
      </div>
    </section>
  `;
}

function appointmentMini(appointment) {
  return `
    <article class="appointment-mini">
      <div>
        <b>${esc(appointment.service || appointment.department)}</b>
        <p>
          ${esc(appointment.department)} ·
          ${esc(appointment.date)} ·
          ${esc(appointment.slot)}
        </p>
        <small>${esc(appointment.bookingId)}</small>
      </div>

      <span class="status ${appointment.status.toLowerCase()}">
        ${esc(appointment.status)}
      </span>
    </article>
  `;
}

function servicesContent() {
  return `
    <div class="page-heading">
      <span class="eyebrow">CITIZEN SERVICES</span>
      <h2>${tr("services")}</h2>
      <p class="muted">Choose the relevant department to start a request.</p>
    </div>

    <div class="service-grid">
      ${[
        ["🏢", "Revenue Department", "Certificates, land and revenue-related enquiries"],
        ["🏙️", "Municipal Corporation", "Civic services and local administration"],
        ["✚", "Health Department", "Public health office enquiries"],
        ["🎓", "Education Department", "Education-related office services"]
      ].map(([icon, title, description]) => `
        <button class="service-tile" data-goto="book">
          <span>${icon}</span>
          <b>${title}</b>
          <small>${description}</small>
          <em>Start request →</em>
        </button>
      `).join("")}
    </div>

    <p class="notice info">
      Service categories are illustrative for this academic project.
      No live government department integration is claimed.
    </p>
  `;
}

function bookingContent() {
  return `
    <div class="booking-layout">
      <section class="surface">
        <span class="eyebrow">NEW REQUEST · STEP 1 OF 1</span>
        <h2>${tr("book")}</h2>
        <p class="muted">Enter your details and submit your appointment request.</p>

        <form id="bookingForm">
          <div class="form-grid">
            <div>
              <label>${tr("department")}</label>
              <select name="department" required>
                ${departments.map(department => `<option>${department}</option>`).join("")}
              </select>
            </div>

            <div>
              <label>${tr("service")}</label>
              <input name="service" required placeholder="e.g. Document verification">
            </div>

            <div>
              <label>${tr("date")}</label>
              <input name="date" type="date" min="${today()}" required>
            </div>

            <div>
              <label>${tr("slot")}</label>
              <select name="slot" required>
                ${slots.map(slot => `<option>${slot}</option>`).join("")}
              </select>
            </div>

            <div>
              <label>${tr("phone")}</label>
              <input name="phone" inputmode="numeric" pattern="[0-9]{10}" required placeholder="10-digit mobile number">
            </div>

            <div>
              <label>${tr("details")}</label>
              <input name="details" placeholder="Optional information">
            </div>
          </div>

          <button class="btn btn-primary btn-block">${tr("confirm")}</button>
          <div id="notice" class="notice" aria-live="polite"></div>
        </form>
      </section>

      <aside class="side-help">
        <span>🌿</span>
        <h3>Before you book</h3>
        <ul>
          <li>Carry required original documents.</li>
          <li>Arrive 10 minutes before your slot.</li>
          <li>Keep your booking ID.</li>
          <li>Requests are subject to office approval.</li>
        </ul>
      </aside>
    </div>
  `;
}

async function book(event) {
  event.preventDefault();

  const formData = new FormData(event.currentTarget);
  const date = formData.get("date");
  const slot = formData.get("slot");
  const department = formData.get("department");
  const message = document.querySelector("#notice");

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
      message.textContent = "This slot is already requested. Please choose another slot.";
      return;
    }

    const bookingId = makeId();

    await addDoc(collection(db, "appointments"), {
      bookingId,
      userId: currentUser.uid,
      userEmail: currentUser.email,
      citizenName: currentUser.displayName || "",
      department,
      service: formData.get("service"),
      date,
      slot,
      phone: formData.get("phone"),
      details: formData.get("details"),
      status: "Pending",
      createdAt: serverTimestamp()
    });

    await loadAppointments();
    activeTab = "requests";
    dashboard();
  } catch (error) {
    message.textContent = error.message;
  }
}

function requestsContent() {
  return `
    <div class="surface">
      <div class="section-title">
        <div>
          <span class="eyebrow">YOUR RECORDS</span>
          <h2>${tr("history")}</h2>
        </div>
      </div>

      ${appointmentsCache.length
        ? `
          <div class="request-list">
            ${appointmentsCache.map(appointment => `
              <article class="request-card">
                <div class="request-head">
                  <div>
                    <b>${esc(appointment.service || appointment.department)}</b>
                    <small>${esc(appointment.bookingId)}</small>
                  </div>

                  <span class="status ${appointment.status.toLowerCase()}">
                    ${esc(appointment.status)}
                  </span>
                </div>

                <p>
                  ${esc(appointment.department)} ·
                  ${esc(appointment.date)} ·
                  ${esc(appointment.slot)}
                </p>

                <div class="tracking">
                  <div class="track-line">
                    <i class="${["Pending", "Approved", "Completed"].includes(appointment.status) ? "done" : ""}"></i>
                    <i class="${["Approved", "Completed"].includes(appointment.status) ? "done" : ""}"></i>
                    <i class="${appointment.status === "Completed" ? "done" : ""}"></i>
                  </div>

                  <div class="track-labels">
                    <span>Submitted</span>
                    <span>Reviewed</span>
                    <span>Completed</span>
                  </div>
                </div>

                ${appointment.status === "Pending"
                  ? `<button class="text-btn danger-text" data-cancel="${appointment.id}">
                       ${tr("cancel")}
                     </button>`
                  : ""
                }
              </article>
            `).join("")}
          </div>
        `
        : `
          <div class="empty-state">
            🌱
            <b>${tr("empty")}</b>
            <button class="btn btn-primary" data-goto="book">${tr("bookNow")}</button>
          </div>
        `
      }
    </div>
  `;
}

function profileContent() {
  return `
    <section class="surface profile-surface">
      <div class="profile-avatar">
        ${esc((currentUser.displayName || currentUser.email).slice(0, 1).toUpperCase())}
      </div>

      <h2>${esc(currentUser.displayName || "Citizen")}</h2>
      <p>${esc(currentUser.email)}</p>

      <div class="profile-row">
        <span>Account</span>
        <b>Citizen</b>
      </div>

      <div class="profile-row">
        <span>Language / भाषा</span>
        <button class="text-btn" id="langInline">
          ${lang === "en" ? "English · मराठी" : "मराठी · English"}
        </button>
      </div>

      <div class="profile-row">
        <span>${tr("access")}</span>
        <button class="text-btn" id="accessInline">Configure</button>
      </div>

      <button class="btn btn-outline" id="logoutProfile">${tr("logout")}</button>
    </section>
  `;
}

function adminView() {
  return `
    <section class="stats-grid">
      ${statCard("◷", "Pending", appointmentsCache.filter(a => a.status === "Pending").length)}
      ${statCard("✓", "Approved", appointmentsCache.filter(a => a.status === "Approved").length)}
      ${statCard("▣", "Total requests", appointmentsCache.length)}
    </section>

    <section class="surface">
      <div class="section-title">
        <div>
          <span class="eyebrow">ADMIN CONSOLE</span>
          <h2>${tr("manage")}</h2>
        </div>

        <button class="text-btn" id="logout">${tr("logout")}</button>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Booking ID</th>
              <th>Citizen</th>
              <th>Department / Service</th>
              <th>Date & slot</th>
              <th>Status</th>
              <th>Update</th>
            </tr>
          </thead>

          <tbody>
            ${appointmentsCache.length
              ? appointmentsCache.map(appointment => `
                  <tr>
                    <td><b>${esc(appointment.bookingId)}</b></td>
                    <td>
                      ${esc(appointment.citizenName)}
                      <small>${esc(appointment.userEmail)}</small>
                    </td>
                    <td>
                      ${esc(appointment.department)}
                      <small>${esc(appointment.service)}</small>
                    </td>
                    <td>
                      ${esc(appointment.date)}
                      <small>${esc(appointment.slot)}</small>
                    </td>
                    <td>
                      <span class="status ${appointment.status.toLowerCase()}">
                        ${esc(appointment.status)}
                      </span>
                    </td>
                    <td>
                      <select data-status="${appointment.id}">
                        ${["Pending", "Approved", "Rejected", "Completed", "Cancelled"].map(status => `
                          <option ${appointment.status === status ? "selected" : ""}>
                            ${status}
                          </option>
                        `).join("")}
                      </select>
                    </td>
                  </tr>
                `).join("")
              : `<tr><td colspan="6">No requests found.</td></tr>`
            }
          </tbody>
        </table>
      </div>

      <div id="notice" class="notice"></div>
    </section>
  `;
}

async function cancelBooking(id) {
  if (!confirm("Cancel this appointment request?")) return;

  try {
    await updateDoc(doc(db, "appointments", id), {
      status: "Cancelled"
    });

    await loadAppointments();
    dashboard();
  } catch (error) {
    alert(error.message);
  }
}

async function updateStatus(id, status) {
  try {
    await updateDoc(doc(db, "appointments", id), {
      status
    });

    await loadAppointments();
    dashboard();
  } catch (error) {
    notice(error.message);
  }
}

function accessibilityPanel() {
  const oldPanel = document.querySelector(".access-panel");

  if (oldPanel) {
    oldPanel.remove();
    return;
  }

  const panel = document.createElement("section");
  panel.className = "access-panel";
  panel.setAttribute("aria-label", "Accessibility settings");

  panel.innerHTML = `
    <b>${tr("access")}</b>
    <button id="smallerText" aria-label="Decrease text size">A−</button>
    <button id="largerText">${tr("larger")} A+</button>
    <button id="contrastToggle">
      ${tr("contrast")}: ${highContrast ? "ON" : "OFF"}
    </button>
    <button id="closeAccess" aria-label="Close">×</button>
  `;

  document.body.append(panel);

  panel.querySelector("#smallerText").onclick = () => {
    textScale = Math.max(0.9, textScale - 0.1);
    localStorage.setItem("ss-scale", textScale);
    applyAccessibility();
  };

  panel.querySelector("#largerText").onclick = () => {
    textScale = Math.min(1.3, textScale + 0.1);
    localStorage.setItem("ss-scale", textScale);
    applyAccessibility();
  };

  panel.querySelector("#contrastToggle").onclick = () => {
    highContrast = !highContrast;
    localStorage.setItem("ss-contrast", highContrast ? "1" : "0");
    applyAccessibility();
  };

  panel.querySelector("#closeAccess").onclick = () => panel.remove();
}

onAuthStateChanged(auth, user => {
  currentUser = user;

  if (user) {
    activeTab = isAdmin() ? "admin" : "home";
    dashboard();
  } else {
    appointmentsCache = [];
    authView();
  }
});
