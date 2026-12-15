
import {
  initializeApp,
  getApps,
  getApp
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";

import {
  getFirestore,
  collection,
  doc,
  getDoc,
  addDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  updateDoc
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

// ========================================
// 1. FIREBASE CONFIGURATION
// ========================================

const firebaseConfig = {
  apiKey: "AIzaSyDmJLxPT1hl3Meygq0HG5ROdPmJwl8b1A4",
  authDomain: "smartcampus-c0851.firebaseapp.com",
  projectId: "smartcampus-c0851",
  storageBucket: "smartcampus-c0851.firebasestorage.app",
  messagingSenderId: "50404227779",
  appId: "1:50404227779:web:440ad44618af54479a8076",
  measurementId: "G-YXF8JE0XXH"
};

const app = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

const auth = getAuth(app);
const db = getFirestore(app);

// ========================================
// 2. HTML ELEMENTS
// ========================================

const $ = (id) => document.getElementById(id);

const studentPanel = $("studentPanel");
const requestForm = $("requestForm");
const resourceSelect = $("resourceSelect");
const requestsList = $("requestsList");
const messageBox = $("message");
const submitButton = $("submitRequestBtn");

let currentUser = null;
let profile = null;

let resourcesCache = [];
let requestsCache = [];

let unsubscribeRequests = null;
let unsubscribeResources = null;

// ========================================
// 3. MESSAGE FUNCTIONS
// ========================================

function showMessage(message, type = "success") {
  messageBox.textContent = message;
  messageBox.className = `message show ${type}`;

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

function clearMessage() {
  messageBox.textContent = "";
  messageBox.className = "message";
}

// Prevent user-entered text from being interpreted as HTML.
function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[char]));
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(`${value}T00:00:00`);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString();
}

function getSelectedResource() {
  return resourcesCache.find(
    resource => resource.id === resourceSelect.value
  );
}

// ========================================
// 4. CHECK LOGIN AND LOAD USER PROFILE
// ========================================

onAuthStateChanged(auth, async (user) => {

  if (!user) {
    window.location.href = "index.html";
    return;
  }

  currentUser = user;

  try {
    const profileRef = doc(db, "users", user.uid);
    const profileSnapshot = await getDoc(profileRef);

    if (!profileSnapshot.exists()) {
      showMessage(
        "Your user profile was not found. Please contact the administrator.",
        "error"
      );
      return;
    }

    profile = profileSnapshot.data();

    $("signedInAs").textContent =
      `${profile.name || user.email} · ${profile.role}`;

    setupRoleView();

    listenToResources();
    listenToRequests();

  } catch (error) {
    console.error(error);

    showMessage(
      "Unable to load your profile: " + error.message,
      "error"
    );
  }
});

// ========================================
// 5. ROLE-BASED DASHBOARD
// ========================================

function setupRoleView() {

  const role = profile.role;

  const isStudent = role === "student";
  const isCoordinator = role === "department_coordinator";

  const isStoreAdmin =
    role === "store_admin" ||
    role === "super_admin";

  if (!isStudent && !isCoordinator && !isStoreAdmin) {
    showMessage(
      "Your account does not have permission to access requests.",
      "error"
    );
    return;
  }

  studentPanel.classList.toggle("hidden", !isStudent);

  if (isStudent) {
    $("pageTitle").textContent = "Request a Resource";
    $("pageDescription").textContent =
      "Find resources and send borrowing requests.";
    $("listTitle").textContent = "My Requests";

  } else if (isCoordinator) {
    $("pageTitle").textContent = "Department Approvals";
    $("pageDescription").textContent =
      "Review requests sent to your department.";
    $("listTitle").textContent = "Incoming Requests";

  } else {
    $("pageTitle").textContent = "Resource Requests";
    $("pageDescription").textContent =
      "Monitor campus resource requests.";
    $("listTitle").textContent = "All Requests";
  }
}

// ========================================
// 6. LOAD AVAILABLE RESOURCES
// ========================================

function listenToResources() {

  if (profile.role !== "student") return;

  const resourcesQuery = query(
    collection(db, "resources"),
    where("status", "==", "active")
  );

  unsubscribeResources = onSnapshot(
    resourcesQuery,

    (snapshot) => {

      resourcesCache = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      renderResourceOptions();
    },

    (error) => {
      console.error(error);

      showMessage(
        "Unable to load resources: " + error.message,
        "error"
      );
    }
  );
}

function renderResourceOptions() {

  const previousValue = resourceSelect.value;

  const availableResources = resourcesCache.filter(
    resource => Number(resource.availableQuantity) > 0
  );

  resourceSelect.innerHTML =
    '<option value="">Choose a resource</option>';

  availableResources.forEach(resource => {

    const option = document.createElement("option");

    option.value = resource.id;

    option.textContent =
      `${resource.name} · ${resource.departmentName} · ${resource.availableQuantity} available`;

    resourceSelect.appendChild(option);
  });

  if (
    availableResources.some(resource => resource.id === previousValue)
  ) {
    resourceSelect.value = previousValue;
  }

  $("resourceHint").textContent =
    availableResources.length > 0
      ? "Choose an available resource."
      : "No resources are currently available.";
}

// ========================================
// 7. LOAD REQUESTS IN REAL TIME
// ========================================

function listenToRequests() {

  if (unsubscribeRequests) {
    unsubscribeRequests();
  }

  let requestsQuery;

  if (profile.role === "student") {

    requestsQuery = query(
      collection(db, "requests"),
      where("userId", "==", currentUser.uid)
    );

  } else if (profile.role === "department_coordinator") {

    requestsQuery = query(
      collection(db, "requests"),
      where("departmentName", "==", profile.department)
    );

  } else {

    requestsQuery = query(
      collection(db, "requests")
    );
  }

  unsubscribeRequests = onSnapshot(
    requestsQuery,

    (snapshot) => {

      requestsCache = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      // Newest requests first.
      requestsCache.sort((a, b) => {
        const dateA = a.createdAt?.toMillis?.() || 0;
        const dateB = b.createdAt?.toMillis?.() || 0;

        return dateB - dateA;
      });

      renderRequests();
    },

    (error) => {

      console.error(error);

      showMessage(
        "Unable to load requests: " + error.message,
        "error"
      );

      requestsList.innerHTML =
        '<p class="empty">Check Firestore permissions and try again.</p>';
    }
  );
}

// ========================================
// 8. STUDENT SUBMITS A REQUEST
// ========================================

requestForm.addEventListener("submit", async (event) => {

  event.preventDefault();
  clearMessage();

  const resource = getSelectedResource();

  const quantity = Number($("quantity").value);

  const eventName = $("eventName").value.trim();
  const purpose = $("purpose").value.trim();

  const collectionDate = $("collectionDate").value;
  const returnDate = $("returnDate").value;

  if (!resource) {
    showMessage("Please select a resource.", "error");
    return;
  }

  if (!Number.isInteger(quantity) || quantity < 1) {
    showMessage("Enter a valid quantity.", "error");
    return;
  }

  if (quantity > Number(resource.availableQuantity)) {
    showMessage(
      `Only ${resource.availableQuantity} items are available.`,
      "error"
    );
    return;
  }

  if (!eventName || !purpose || !collectionDate || !returnDate) {
    showMessage("Please complete all fields.", "error");
    return;
  }

  if (returnDate < collectionDate) {
    showMessage(
      "Return date cannot be earlier than collection date.",
      "error"
    );
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "Submitting...";

  try {

    // Verify the resource again before creating the request.
    const resourceSnapshot = await getDoc(
      doc(db, "resources", resource.id)
    );

    if (!resourceSnapshot.exists()) {
      throw new Error("This resource no longer exists.");
    }

    const latestResource = resourceSnapshot.data();

    if (
      latestResource.status !== "active" ||
      Number(latestResource.availableQuantity) < quantity
    ) {
      throw new Error(
        "The available quantity has changed. Please refresh and try again."
      );
    }

    // Create the request document.
    await addDoc(collection(db, "requests"), {

      userId: currentUser.uid,

      userName: profile.name || currentUser.email,

      resourceId: resource.id,

      resourceName: latestResource.name,

      departmentId: latestResource.departmentId || "",

      departmentName: latestResource.departmentName || "",

      quantity: quantity,

      eventName: eventName,

      purpose: purpose,

      collectionDate: collectionDate,

      returnDate: returnDate,

      status: "pending",

      createdAt: serverTimestamp()

    });

    requestForm.reset();

    $("quantity").value = 1;

    showMessage(
      "Request submitted successfully! You can track its status below.",
      "success"
    );

  } catch (error) {

    console.error(error);

    showMessage(
      "Request submission failed: " + error.message,
      "error"
    );

  } finally {

    submitButton.disabled = false;
    submitButton.textContent = "Submit request";
  }
});

// ========================================
// 9. DISPLAY REQUESTS
// ========================================

function renderRequests() {

  const searchTerm =
    $("searchInput").value.trim().toLowerCase();

  const selectedStatus = $("statusFilter").value;

  const filteredRequests = requestsCache.filter(item => {

    const searchText =
      `${item.resourceName || ""} ${item.eventName || ""} ${item.userName || ""}`
        .toLowerCase();

    const matchesSearch = searchText.includes(searchTerm);

    const matchesStatus =
      selectedStatus === "all" ||
      item.status === selectedStatus;

    return matchesSearch && matchesStatus;
  });

  $("requestCount").textContent =
    `${filteredRequests.length} requests`;

  if (filteredRequests.length === 0) {

    requestsList.innerHTML =
      '<p class="empty">No requests found.</p>';

    return;
  }

  const canReview =
    profile.role === "department_coordinator";

  requestsList.innerHTML = filteredRequests.map(item => {

    const status = escapeHtml(item.status || "pending");

    let actions = "";

    if (canReview && item.status === "pending") {

      actions = `
        <div class="request-actions">
          <button class="btn-approve"
            data-action="approve"
            data-id="${escapeHtml(item.id)}">
            Approve
          </button>

          <button class="btn-reject"
            data-action="reject"
            data-id="${escapeHtml(item.id)}">
            Reject
          </button>
        </div>
      `;
    }

    const reviewNote = item.reviewNote
      ? `<p class="request-purpose">
          Coordinator note: ${escapeHtml(item.reviewNote)}
        </p>`
      : "";

    return `
      <article class="request-card">

        <div class="request-main">

          <h3>
            ${escapeHtml(item.resourceName || "Resource")}
            × ${Number(item.quantity) || 0}
          </h3>

          <div class="request-meta">

            <span>Event: ${escapeHtml(item.eventName || "—")}</span>

            <span>Department:
              ${escapeHtml(item.departmentName || "—")}
            </span>

            <span>Collection:
              ${formatDate(item.collectionDate)}
            </span>

            <span>Return:
              ${formatDate(item.returnDate)}
            </span>

            ${
              profile.role !== "student"
                ? `<span>Requested by:
                    ${escapeHtml(item.userName || "Student")}
                  </span>`
                : ""
            }

          </div>

          <p class="request-purpose">
            ${escapeHtml(item.purpose || "")}
          </p>

          ${reviewNote}

        </div>

        <div class="request-side">

          <span class="status status-${status}">
            ${status}
          </span>

          ${actions}

        </div>

      </article>
    `;

  }).join("");
}

// ========================================
// 10. COORDINATOR APPROVES OR REJECTS
// ========================================

requestsList.addEventListener("click", async (event) => {

  const button = event.target.closest("button[data-action]");

  if (!button) return;

  if (profile.role !== "department_coordinator") {
    showMessage("You are not authorized to review requests.", "error");
    return;
  }

  const requestId = button.dataset.id;
  const action = button.dataset.action;

  const requestItem = requestsCache.find(
    item => item.id === requestId
  );

  if (!requestItem || requestItem.status !== "pending") {
    return;
  }

  const reviewNote = window.prompt(
    action === "approve"
      ? "Enter an optional approval note:"
      : "Enter an optional rejection reason:"
  );

  if (reviewNote === null) return;

  button.disabled = true;

  try {

    await updateDoc(
      doc(db, "requests", requestId),
      {
        status: action === "approve" ? "approved" : "rejected",

        reviewedBy: currentUser.uid,

        reviewedAt: serverTimestamp(),

        reviewNote: reviewNote.trim()
      }
    );

    showMessage(
      `Request ${action === "approve" ? "approved" : "rejected"} successfully.`,
      "success"
    );

  } catch (error) {

    console.error(error);

    showMessage(
      "Unable to update request: " + error.message,
      "error"
    );

    button.disabled = false;
  }
});

// ========================================
// 11. SEARCH AND STATUS FILTER
// ========================================

$("searchInput").addEventListener("input", renderRequests);

$("statusFilter").addEventListener("change", renderRequests);

// ========================================
// 12. LOGOUT
// ========================================

$("logoutBtn").addEventListener("click", async () => {

  try {

    if (unsubscribeRequests) unsubscribeRequests();

    if (unsubscribeResources) unsubscribeResources();

    await signOut(auth);

    window.location.href = "index.html";

  } catch (error) {

    showMessage(
      "Logout failed: " + error.message,
      "error"
    );
  }
});
