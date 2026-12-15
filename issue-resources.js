
import { initializeApp } from
  "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged
} from
  "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";

import {
  getFirestore,
  collection,
  onSnapshot,
  query,
  where,
  doc,
  runTransaction,
  serverTimestamp
} from
  "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyDmJLxPT1hl3Meygq0HG5ROdPmJwl8b1A4",
  authDomain: "smartcampus-c0851.firebaseapp.com",
  projectId: "smartcampus-c0851",
  storageBucket: "smartcampus-c0851.firebasestorage.app",
  messagingSenderId: "50404227779",
  appId: "1:50404227779:web:440ad44618af54479a8076",
  measurementId: "G-YXF8JE0XXH"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = id => document.getElementById(id);

let currentUser = null;
let selectedRequest = null;
let approvedRequests = [];
let issuedRecords = [];

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");

  setTimeout(() => {
    toast.classList.remove("show");
  }, 2500);
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

// Authenticate and check store admin role
onAuthStateChanged(auth, async user => {
  if (!user) {
    window.location.href = "index.html";
    return;
  }

  currentUser = user;

  try {
    const { getDoc } = await import(
      "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js"
    );

    const profile = await getDoc(doc(db, "users", user.uid));

    if (!profile.exists()) {
      showToast("User profile not found.");
      return;
    }

    const role = profile.data().role;

    if (!["store_admin", "super_admin"].includes(role)) {
      alert("Access denied. Store administrator only.");
      window.location.href = "index.html";
      return;
    }

    loadApprovedRequests();

  } catch (error) {
    console.error(error);
    showToast("Unable to verify your account.");
  }
});

// Listen for approved requests
function loadApprovedRequests() {
  const q = query(
    collection(db, "requests"),
    where("status", "==", "approved")
  );

  onSnapshot(q, snapshot => {
    approvedRequests = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    renderApproved();
  }, error => {
    console.error(error);
    showToast("Could not load approved requests.");
  });
}

function renderApproved() {
  const term = $("searchInput").value.toLowerCase();

  const filtered = approvedRequests.filter(r =>
    `${r.userName} ${r.resourceName} ${r.departmentName}`
      .toLowerCase()
      .includes(term)
  );

  $("approvedTable").innerHTML = filtered.map(r => `
    <tr>
      <td>
        <strong>${escapeHTML(r.userName)}</strong>
        <small>${escapeHTML(r.userId)}</small>
      </td>
      <td>${escapeHTML(r.resourceName)}</td>
      <td>${escapeHTML(r.departmentName)}</td>
      <td>${Number(r.quantity)}</td>
      <td>${escapeHTML(r.collectionDate)}</td>
      <td>
        <button class="issue-btn" data-id="${escapeHTML(r.id)}">
          Issue Resource
        </button>
      </td>
    </tr>
  `).join("");

  $("emptyMessage").classList.toggle("hidden", filtered.length > 0);

  $("approvedCount").textContent = approvedRequests.length;
  $("awaitingCount").textContent = approvedRequests.length;

  document.querySelectorAll(".issue-btn").forEach(button => {
    button.addEventListener("click", () => {
      openIssue(button.dataset.id);
    });
  });
}

function openIssue(id) {
  selectedRequest = approvedRequests.find(r => r.id === id);

  if (!selectedRequest) return;

  $("requestDetails").textContent =
    `${selectedRequest.resourceName} requested by ${selectedRequest.userName}`;

  $("issueQuantity").value = selectedRequest.quantity;
  $("issueQuantity").max = selectedRequest.quantity;
  $("issueDate").value = new Date().toISOString().slice(0, 10);
  $("issueNote").value = "";

  $("issueDialog").showModal();
}

$("cancelIssue").addEventListener("click", () => {
  $("issueDialog").close();
});

// Issue resource atomically
$("issueForm").addEventListener("submit", async event => {
  event.preventDefault();

  if (!selectedRequest || !currentUser) return;

  const quantity = Number($("issueQuantity").value);
  const issueDate = $("issueDate").value;

  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > Number(selectedRequest.quantity)
  ) {
    showToast("Enter a valid quantity.");
    return;
  }

  const requestId = selectedRequest.id;
  const requestRef = doc(db, "requests", requestId);
  const resourceRef = doc(db, "resources", selectedRequest.resourceId);

  try {
    await runTransaction(db, async transaction => {
      const requestSnap = await transaction.get(requestRef);
      const resourceSnap = await transaction.get(resourceRef);

      if (!requestSnap.exists() || !resourceSnap.exists()) {
        throw new Error("Request or resource not found.");
      }

      const request = requestSnap.data();
      const resource = resourceSnap.data();

      if (request.status !== "approved") {
        throw new Error("This request is no longer approved.");
      }

      if (quantity !== Number(request.quantity)) {
        throw new Error("Issue the full approved quantity in this version.");
      }

      if (Number(resource.availableQuantity) < quantity) {
        throw new Error("Insufficient available stock.");
      }

      const transactionRef = doc(collection(db, "transactions"));

      transaction.update(resourceRef, {
        availableQuantity: Number(resource.availableQuantity) - quantity
      });

      transaction.update(requestRef, {
        status: "issued",
        issuedBy: currentUser.uid,
        issuedAt: serverTimestamp(),
        issuedQuantity: quantity
      });

      transaction.set(transactionRef, {
        requestId,
        resourceId: request.resourceId,
        resourceName: request.resourceName,
        userId: request.userId,
        userName: request.userName,
        issuedQuantity: quantity,
        returnedQuantity: 0,
        issuedBy: currentUser.uid,
        issuedAt: serverTimestamp(),
        issueDate,
        issueNote: $("issueNote").value.trim(),
        status: "issued"
      });
    });

    $("issueDialog").close();
    selectedRequest = null;
    showToast("Resource successfully issued!");

  } catch (error) {
    console.error(error);
    showToast(error.message || "Unable to issue resource.");
  }
});

// Recently issued transactions
function loadIssuedRecords() {
  const q = query(
    collection(db, "transactions"),
    where("status", "==", "issued")
  );

  return onSnapshot(q, snapshot => {
    issuedRecords = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    $("issuedTable").innerHTML = issuedRecords.map(r => `
      <tr>
        <td>${escapeHTML(r.userName)}</td>
        <td>${escapeHTML(r.resourceName)}</td>
        <td>${Number(r.issuedQuantity)}</td>
        <td>${r.issueDate || "—"}</td>
        <td>Issued</td>
      </tr>
    `).join("");

    $("issuedEmpty").classList.toggle(
      "hidden",
      issuedRecords.length > 0
    );

    $("issuedCount").textContent = issuedRecords.length;
  }, error => {
    console.error(error);
    showToast("Could not load issued records.");
  });
}

// Start listening after authentication
onAuthStateChanged(auth, user => {
  if (user) {
    loadIssuedRecords();
  }
});

$("searchInput").addEventListener("input", renderApproved);
