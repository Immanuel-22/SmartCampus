
/* =========================================
   SMART CAMPUS CIRCULAR ECONOMY
   Firebase Authentication + Firestore
   ========================================= */

// 1. FIREBASE IMPORTS

import { initializeApp } from
  "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  onAuthStateChanged,
  signOut
} from
  "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";

import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  serverTimestamp
} from
  "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";


// 2. FIREBASE CONFIGURATION

const firebaseConfig = {
  apiKey: "AIzaSyDmJLxPT1hl3Meygq0HG5ROdPmJwl8b1A4",
  authDomain: "smartcampus-c0851.firebaseapp.com",
  projectId: "smartcampus-c0851",
  storageBucket: "smartcampus-c0851.firebasestorage.app",
  messagingSenderId: "50404227779",
  appId: "1:50404227779:web:440ad44618af54479a8076",
  measurementId: "G-YXF8JE0XXH"
};


// 3. INITIALIZE FIREBASE

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);


// 4. HTML ELEMENTS

const authScreen = document.getElementById("authScreen");
const dashboard = document.getElementById("dashboard");

const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");

const loginTab = document.getElementById("loginTab");
const registerTab = document.getElementById("registerTab");

const message = document.getElementById("message");


// 5. DISPLAY MESSAGES

function showMessage(text, success = false) {
  message.textContent = text;
  message.className = success ? "message success" : "message";
}


// 6. ERROR HANDLING

function friendlyError(error) {

  const errors = {
    "auth/email-already-in-use":
      "This email is already registered. Please log in.",

    "auth/invalid-email":
      "Please enter a valid email address.",

    "auth/weak-password":
      "Password must contain at least 6 characters.",

    "auth/invalid-credential":
      "Incorrect email or password.",

    "auth/user-not-found":
      "No account found with this email.",

    "auth/wrong-password":
      "Incorrect password.",

    "auth/too-many-requests":
      "Too many attempts. Try again later.",

    "auth/network-request-failed":
      "Check your internet connection.",

    "permission-denied":
      "Firestore permission denied. Check your security rules."
  };

  return errors[error.code] || error.message || "Something went wrong.";
}


// 7. LOGIN / REGISTER SWITCH

function switchForm(type) {

  const isLogin = type === "login";

  loginForm.classList.toggle("hidden", !isLogin);
  registerForm.classList.toggle("hidden", isLogin);

  loginTab.classList.toggle("active", isLogin);
  registerTab.classList.toggle("active", !isLogin);

  document.getElementById("formTitle").textContent =
    isLogin ? "Welcome back" : "Create your account";

  document.getElementById("formSubtitle").textContent =
    isLogin
      ? "Sign in to access your account."
      : "Join your sustainable campus ecosystem.";

  showMessage("");
}

loginTab.addEventListener("click", () => switchForm("login"));
registerTab.addEventListener("click", () => switchForm("register"));


// 8. REGISTER NEW USER

registerForm.addEventListener("submit", async (event) => {

  event.preventDefault();

  const button = registerForm.querySelector(".primary-btn");

  button.disabled = true;

  showMessage("Creating your account...", true);

  const name = document.getElementById("name").value.trim();

  const department =
    document.getElementById("department").value;

  const email =
    document.getElementById("regEmail").value.trim().toLowerCase();

  const password =
    document.getElementById("regPassword").value;

  try {

    if (!name || !department) {
      throw new Error("Please complete all required fields.");
    }

    if (!email) {
      throw new Error("Please enter your college email.");
    }

    if (password.length < 6) {
      throw new Error("Password must contain at least 6 characters.");
    }

    const credential = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );

    await setDoc(doc(db, "users", credential.user.uid), {

      name: name,
      email: email,
      department: department,
      role: "student",
      createdAt: serverTimestamp()

    });

    registerForm.reset();

    showMessage("Account created successfully!", true);

    await loadDashboard(credential.user);

  } catch (error) {

    showMessage(friendlyError(error));

  } finally {

    button.disabled = false;

  }

});


// 9. USER LOGIN

loginForm.addEventListener("submit", async (event) => {

  event.preventDefault();

  const button = loginForm.querySelector(".primary-btn");

  button.disabled = true;

  showMessage("Verifying your credentials...", true);

  const email =
    document.getElementById("loginEmail").value.trim();

  const password =
    document.getElementById("loginPassword").value;

  try {

    const credential = await signInWithEmailAndPassword(
      auth,
      email,
      password
    );

    await loadDashboard(credential.user);

  } catch (error) {

    showMessage(friendlyError(error));

  } finally {

    button.disabled = false;

  }

});


// 10. FORGOT PASSWORD

document.getElementById("forgotPassword")
  .addEventListener("click", async () => {

    const email =
      document.getElementById("loginEmail").value.trim();

    if (!email) {

      showMessage("Enter your email address first.");

      return;

    }

    try {

      await sendPasswordResetEmail(auth, email);

      showMessage(
        "Password reset link sent. Check your email.",
        true
      );

    } catch (error) {

      showMessage(friendlyError(error));

    }

  });


// 11. ROLE-BASED DASHBOARD

const modules = {

  student: [

    ["🔍", "Search Resources", "Discover reusable campus equipment."],

    ["📋", "My Requests", "Track your resource requests."],

    ["📦", "Borrowed Items", "View items currently borrowed."],

    ["🔔", "Notifications", "View important account updates."]

  ],

  department_coordinator: [

    ["📨", "Incoming Requests", "Review requests from other departments."],

    ["📦", "Department Inventory", "Monitor department resources."],

    ["📊", "Resource Activity", "Review borrowing and return activity."]

  ],

  store_admin: [

    ["📥", "Issue Resources", "Verify and issue approved products."],

    ["📤", "Manage Returns", "Verify returned products."],

    ["📦", "Inventory", "Monitor available and borrowed stock."]

  ],

  super_admin: [

    ["👥", "User Management", "Manage registered campus users."],

    ["🏢", "Departments", "Manage departments and coordinators."],

    ["📦", "Inventory Management", "Oversee campus resources."],

    ["📊", "Analytics", "Monitor campus sustainability."]

  ]

};


// 12. DASHBOARD MODULE NAVIGATION

function getModulePage(title) {

  const pageRoutes = {

    "Search Resources": "inventory.html",

    "Department Inventory": "inventory.html",

    "Inventory": "inventory.html",

    "Inventory Management": "inventory.html",

    "My Requests": "requests.html",

    "Incoming Requests": "requests.html",

    "Issue Resources": "issue-resources.html",

    "Manage Returns": "manage-returns.html"

  };

  return pageRoutes[title] || null;

}


// 13. LOAD USER DASHBOARD

async function loadDashboard(user) {

  try {

    const profileRef = doc(db, "users", user.uid);

    const profileSnap = await getDoc(profileRef);

    if (!profileSnap.exists()) {

      await signOut(auth);

      throw new Error(
        "Your account profile is missing. Contact the administrator."
      );

    }

    const profile = profileSnap.data();

    const allowedRoles = [
      "student",
      "department_coordinator",
      "store_admin",
      "super_admin"
    ];

    if (!allowedRoles.includes(profile.role)) {

      throw new Error("Your account has an invalid role.");

    }

    authScreen.classList.add("hidden");

    dashboard.classList.remove("hidden");

    document.getElementById("userName").textContent =
      profile.name;

    document.getElementById("profileName").textContent =
      profile.name;

    document.getElementById("profileEmail").textContent =
      profile.email;

    document.getElementById("profileDepartment").textContent =
      profile.department;

    document.getElementById("profileRole").textContent =
      profile.role.replaceAll("_", " ");

    document.getElementById("avatar").textContent =
      profile.name.charAt(0).toUpperCase();

    const roleModules =
      document.getElementById("roleModules");

    roleModules.replaceChildren();

    modules[profile.role].forEach(
      ([icon, title, description]) => {

        const card = document.createElement("article");

        card.className = "module-card";

        const iconElement = document.createElement("div");

        iconElement.className = "module-icon";

        iconElement.textContent = icon;

        const heading = document.createElement("h3");

        heading.textContent = title;

        const paragraph = document.createElement("p");

        paragraph.textContent = description;

        card.append(iconElement, heading, paragraph);

        // CONNECT DASHBOARD MODULES

        const targetPage = getModulePage(title);

        if (targetPage) {

          card.style.cursor = "pointer";

          card.addEventListener("click", () => {

            window.location.href = targetPage;

          });

        }

        roleModules.appendChild(card);

      }
    );

  } catch (error) {

    authScreen.classList.remove("hidden");

    dashboard.classList.add("hidden");

    showMessage(friendlyError(error));

  }

}


// 14. AUTHENTICATION SESSION CHECK

onAuthStateChanged(auth, async (user) => {

  if (user) {

    await loadDashboard(user);

  } else {

    authScreen.classList.remove("hidden");

    dashboard.classList.add("hidden");

  }

});


// 15. LOGOUT

document.getElementById("logoutBtn")
  .addEventListener("click", async () => {

    try {

      await signOut(auth);

      switchForm("login");

    } catch (error) {

      alert(friendlyError(error));

    }

  });


console.log("Smart Campus Firebase initialized successfully!");
