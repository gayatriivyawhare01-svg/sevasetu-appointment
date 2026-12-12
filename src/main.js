
import './style.css';
import { auth, db } from './firebase';

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from 'firebase/auth';

import {
  collection,
  doc,
  getDocs,
  query,
  where,
  runTransaction,
  serverTimestamp,
  updateDoc,
  deleteDoc
} from 'firebase/firestore';

const ADMIN_EMAIL = 'admin@sevasetu.in';
const app = document.querySelector('#app');

const departments = [
  'Revenue Department',
  'Municipal Department',
  'Health Department',
  'Education Department'
];

const slots = [
  '10:00 AM - 10:30 AM',
  '10:30 AM - 11:00 AM',
  '11:00 AM - 11:30 AM',
  '11:30 AM - 12:00 PM',
  '02:00 PM - 02:30 PM',
  '02:30 PM - 03:00 PM',
  '03:00 PM - 03:30 PM'
];

let currentUser = null;

const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};

const isAdmin = () =>
  currentUser?.email?.toLowerCase() === ADMIN_EMAIL;

function shell(content) {
  app.innerHTML = `
    <header class="navbar">
      <a class="brand" href="#" id="homeLink">Seva<span>Setu</span></a>
      <div class="nav-right">
        <span class="user-email">${safe(currentUser?.email)}</span>
        <button class="btn secondary" id="logoutBtn">Logout</button>
      </div>
    </header>
    ${content}
    <footer>© 2026 SevaSetu | Government Appointment Booking System</footer>
  `;

  document.querySelector('#logoutBtn').onclick = () => signOut(auth);

  document.querySelector('#homeLink').onclick = e => {
    e.preventDefault();
    renderDashboard();
  };
}

function loginPage() {
  app.innerHTML = `
    <div class="auth-layout">
      <section class="auth-info">
        <h1>Seva<span>Setu</span></h1>
        <h2>Government services, made simpler.</h2>
        <p>Book appointments online and save time at government offices.</p>
        <div class="auth-points">
          <p>✓ Easy online appointment booking</p>
          <p>✓ Track your appointment status</p>
          <p>✓ Convenient department selection</p>
        </div>
      </section>
      <section class="auth-card">
        <div class="auth-tabs">
          <button class="active" id="showLogin">Login</button>
          <button id="showRegister">Register</button>
        </div>
        <h2 id="authTitle">Welcome Back</h2>
        <p id="authDesc">Login to your SevaSetu account.</p>
        <form id="authForm">
          <div id="nameField" class="hidden">
            <label>Full Name</label>
            <input id="fullName" placeholder="Enter your name">
          </div>
          <label>Email Address</label>
          <input id="email" type="email" required placeholder="Enter email">
          <label>Password</label>
          <input id="password" type="password" required minlength="6" placeholder="Minimum 6 characters">
          <button class="btn primary full" type="submit" id="authSubmit">Login</button>
        </form>
        <p class="message" id="authMessage"></p>
        <small>Demo portal for academic project purposes.</small>
      </section>
    </div>
  `;

  let mode = 'login';

  const setMode = next => {
    mode = next;
    document.querySelector('#nameField').classList.toggle('hidden', mode === 'login');
    document.querySelector('#fullName').required = mode === 'register';
    document.querySelector('#authTitle').textContent =
      mode === 'login' ? 'Welcome Back' : 'Create Account';
    document.querySelector('#authDesc').textContent =
      mode === 'login' ? 'Login to your SevaSetu account.' : 'Register to book appointments.';
    document.querySelector('#authSubmit').textContent =
      mode === 'login' ? 'Login' : 'Create Account';
    document.querySelector('#showLogin').classList.toggle('active', mode === 'login');
    document.querySelector('#showRegister').classList.toggle('active', mode === 'register');
  };

  document.querySelector('#showLogin').onclick = () => setMode('login');
  document.querySelector('#showRegister').onclick = () => setMode('register');

  document.querySelector('#authForm').onsubmit = async e => {
    e.preventDefault();
    const message = document.querySelector('#authMessage');
    const email = document.querySelector('#email').value.trim().toLowerCase();
    const password = document.querySelector('#password').value;

    message.textContent = 'Please wait...';

    try {
      if (mode === 'register') {
        await createUserWithEmailAndPassword(auth, email, password);
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (error) {
      message.textContent = error.message;
    }
  };
}

function renderDashboard() {
  if (!currentUser) return loginPage();

  shell(`
    <main class="dashboard">
      <section class="welcome">
        <p class="eyebrow">CITIZEN SERVICE PORTAL</p>
        <h1>${isAdmin() ? 'Admin Dashboard' : 'Welcome to SevaSetu'}</h1>
        <p>${isAdmin()
          ? 'Manage citizen appointments and service requests.'
          : 'Book your government office appointment online.'}</p>
      </section>
      <nav class="tabs">
        ${isAdmin()
          ? '<button class="tab active" id="adminTab">All Appointments</button>'
          : `<button class="tab active" id="bookTab">Book Appointment</button>
             <button class="tab" id="historyTab">My Appointments</button>`}
      </nav>
      <section id="mainContent"></section>
    </main>
  `);

  if (isAdmin()) {
    document.querySelector('#adminTab').onclick = renderAdmin;
    renderAdmin();
  } else {
    document.querySelector('#bookTab').onclick = renderBooking;
    document.querySelector('#historyTab').onclick = renderHistory;
    renderBooking();
  }
}

function renderBooking() {
  document.querySelector('#mainContent').innerHTML = `
    <div class="panel">
      <h2>Book an Appointment</h2>
      <p class="muted">Fill in your details to submit an appointment request.</p>
      <form id="bookingForm" class="form-grid">
        <div>
          <label>Full Name</label>
          <input id="name" required placeholder="Your full name">
        </div>
        <div>
          <label>Mobile Number</label>
          <input id="phone" required pattern="[0-9]{10}" maxlength="10" placeholder="10 digit number">
        </div>
        <div>
          <label>Email Address</label>
          <input value="${safe(currentUser.email)}" disabled>
        </div>
        <div>
          <label>Department</label>
          <select id="department" required>
            <option value="">Select department</option>
            ${departments.map(d => `<option value="${safe(d)}">${safe(d)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label>Appointment Date</label>
          <input type="date" id="date" min="${today()}" required>
        </div>
        <div>
          <label>Time Slot</label>
          <select id="slot" required>
            <option value="">Select time slot</option>
            ${slots.map(s => `<option value="${safe(s)}">${safe(s)}</option>`).join('')}
          </select>
        </div>
        <div class="wide">
          <label>Purpose of Visit</label>
          <textarea id="purpose" required placeholder="Describe your reason for visiting"></textarea>
        </div>
        <div class="wide">
          <button class="btn primary" type="submit">Confirm Appointment</button>
        </div>
      </form>
      <p class="message" id="bookingMessage"></p>
    </div>
  `;

  document.querySelector('#bookingForm').onsubmit = async e => {
    e.preventDefault();

    const form = e.currentTarget;
    const btn = form.querySelector('button[type="submit"]');
    const message = document.querySelector('#bookingMessage');

    btn.disabled = true;
    btn.textContent = 'Confirming...';
    message.textContent = '';

    const department = document.querySelector('#department').value;
    const date = document.querySelector('#date').value;
    const slot = document.querySelector('#slot').value;

    const slotId = [department, date, slot]
      .join('_').replace(/[^a-zA-Z0-9_-]/g, '-');

    const appointmentRef = doc(collection(db, 'appointments'));
    const slotRef = doc(db, 'slotLocks', slotId);

    const record = {
      userId: currentUser.uid,
      name: document.querySelector('#name').value.trim(),
      email: currentUser.email,
      phone: document.querySelector('#phone').value.trim(),
      department,
      date,
      slot,
      purpose: document.querySelector('#purpose').value.trim(),
      status: 'Pending',
      createdAt: serverTimestamp()
    };

    try {
      if (date < today()) {
        throw new Error('Please select a valid future date.');
      }

      await runTransaction(db, async transaction => {
        const existing = await transaction.get(slotRef);

        if (existing.exists()) {
          throw new Error('This slot is already booked. Please choose another slot.');
        }

        transaction.set(slotRef, {
          userId: currentUser.uid,
          appointmentId: appointmentRef.id,
          createdAt: serverTimestamp()
        });

        transaction.set(appointmentRef, record);
      });

      renderConfirmation(appointmentRef.id, record);

    } catch (error) {
      message.textContent = error.message;
      btn.disabled = false;
      btn.textContent = 'Confirm Appointment';
    }
  };
}

function renderConfirmation(id, appointment) {
  const content = document.querySelector('#mainContent');

  content.innerHTML = `
    <div class="panel">
      <h2>Appointment Submitted Successfully!</h2>
      <p>Your appointment request has been saved.</p>
      <p><b>Booking ID:</b> ${safe(id)}</p>
      <p><b>Department:</b> ${safe(appointment.department)}</p>
      <p><b>Date:</b> ${safe(appointment.date)}</p>
      <p><b>Time:</b> ${safe(appointment.slot)}</p>
      <p><b>Status:</b> <span class="status pending">Pending</span></p>
      <button class="btn primary" id="historyButton">View Appointment History</button>
      <button class="btn secondary" id="newBookingButton">Book Another Appointment</button>
    </div>
  `;

  document.querySelector('#historyButton').onclick = renderHistory;
  document.querySelector('#newBookingButton').onclick = renderBooking;
}

async function getMyAppointments() {
  const q = query(
    collection(db, 'appointments'),
    where('userId', '==', currentUser.uid)
  );

  const snapshot = await getDocs(q);

  return snapshot.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => {
      const at = a.createdAt?.toMillis?.() || 0;
      const bt = b.createdAt?.toMillis?.() || 0;
      return bt - at;
    });
}

function appointmentCard(a, admin = false) {
  const status = a.status || 'Pending';

  return `
    <article class="appointment-card">
      <div class="card-heading">
        <h3>${safe(a.department)}</h3>
        <span class="status ${safe(status.toLowerCase())}">${safe(status)}</span>
      </div>
      <p><b>Booking ID:</b> ${safe(a.id)}</p>
      <p><b>Citizen:</b> ${safe(a.name)}</p>
      <p><b>Email:</b> ${safe(a.email)}</p>
      <p><b>Phone:</b> ${safe(a.phone)}</p>
      <p><b>Date:</b> ${safe(a.date)}</p>
      <p><b>Time:</b> ${safe(a.slot)}</p>
      <p><b>Purpose:</b> ${safe(a.purpose)}</p>
      ${admin && status === 'Pending' ? `
        <div class="actions">
          <button class="btn approve" data-action="Approved" data-id="${safe(a.id)}">Approve</button>
          <button class="btn reject" data-action="Rejected" data-id="${safe(a.id)}">Reject</button>
        </div>` : ''}
    </article>
  `;
}

async function renderHistory() {
  if (isAdmin()) return renderAdmin();

  const content = document.querySelector('#mainContent');
  content.innerHTML = '<div class="panel">Loading appointments...</div>';

  try {
    const list = await getMyAppointments();

    content.innerHTML = `
      <div class="panel">
        <h2>My Appointments</h2>
        ${list.length
          ? list.map(a => appointmentCard(a)).join('')
          : '<p class="muted">No appointments found. Book your first appointment.</p>'}
      </div>
    `;
  } catch (error) {
    content.innerHTML = `<div class="panel">Unable to load appointments: ${safe(error.message)}</div>`;
  }
}

async function renderAdmin() {
  if (!isAdmin()) return renderDashboard();

  const content = document.querySelector('#mainContent');
  content.innerHTML = '<div class="panel">Loading admin records...</div>';

  try {
    // No orderBy: avoids requiring a composite Firestore index.
    const snapshot = await getDocs(collection(db, 'appointments'));

    const list = snapshot.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => {
        const at = a.createdAt?.toMillis?.() || 0;
        const bt = b.createdAt?.toMillis?.() || 0;
        return bt - at;
      });

    const pending = list.filter(a => a.status === 'Pending').length;
    const approved = list.filter(a => a.status === 'Approved').length;
    const rejected = list.filter(a => a.status === 'Rejected').length;

    content.innerHTML = `
      <div class="stats">
        <div class="stat"><strong>${list.length}</strong><span>Total Appointments</span></div>
        <div class="stat"><strong>${pending}</strong><span>Pending</span></div>
        <div class="stat"><strong>${approved}</strong><span>Approved</span></div>
        <div class="stat"><strong>${rejected}</strong><span>Rejected</span></div>
      </div>
      <div class="panel">
        <h2>Manage Appointments</h2>
        <div class="filter-row">
          <input id="searchBox" placeholder="Search name, email or booking ID">
          <select id="statusFilter">
            <option value="All">All Statuses</option>
            <option>Pending</option>
            <option>Approved</option>
            <option>Rejected</option>
          </select>
        </div>
        <div id="adminList">
          ${list.map(a => appointmentCard(a, true)).join('') || '<p>No appointments yet.</p>'}
        </div>
      </div>
    `;

    const filter = () => {
      const search = document.querySelector('#searchBox').value.toLowerCase();
      const status = document.querySelector('#statusFilter').value;

      const filtered = list.filter(a =>
        (status === 'All' || a.status === status) &&
        [a.name, a.email, a.id].some(v =>
          String(v || '').toLowerCase().includes(search)
        )
      );

      document.querySelector('#adminList').innerHTML =
        filtered.map(a => appointmentCard(a, true)).join('') ||
        '<p>No matching appointments.</p>';
    };

    document.querySelector('#searchBox').oninput = filter;
    document.querySelector('#statusFilter').onchange = filter;

    document.querySelector('#adminList').onclick = async e => {
      const button = e.target.closest('[data-action]');
      if (!button) return;

      button.disabled = true;

      try {
        const id = button.dataset.id;
        const status = button.dataset.action;
        const ref = doc(db, 'appointments', id);

        await updateDoc(ref, { status });

        if (status === 'Rejected') {
          const appointment = list.find(a => a.id === id);
          const slotId = [
            appointment.department,
            appointment.date,
            appointment.slot
          ].join('_').replace(/[^a-zA-Z0-9_-]/g, '-');

          await deleteDoc(doc(db, 'slotLocks', slotId));
        }

        await renderAdmin();

      } catch (error) {
        alert(error.message);
        button.disabled = false;
      }
    };

  } catch (error) {
    content.innerHTML = `
      <div class="panel">
        <h2>Admin error</h2>
        <p>${safe(error.message)}</p>
      </div>
    `;
  }
}

onAuthStateChanged(auth, user => {
  currentUser = user;
  if (user) renderDashboard();
  else loginPage();
});
