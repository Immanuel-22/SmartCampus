import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import {
  getFirestore, doc, getDoc, collection, addDoc, updateDoc, deleteDoc,
  onSnapshot, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

// Keep this configuration identical to the one in your existing app.js.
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

const $ = (id) => document.getElementById(id);
const adminPanel = $("adminPanel");
const resourceForm = $("resourceForm");
const resourceGrid = $("resourceGrid");
const pageMessage = $("pageMessage");
const formMessage = $("formMessage");
const searchInput = $("searchInput");
const categoryFilter = $("categoryFilter");

let currentProfile = null;
let resources = [];
let isAdmin = false;
let stopInventoryListener = null;

function showFormMessage(message, isSuccess = false) {
  formMessage.textContent = message;
  formMessage.style.color = isSuccess ? "#047857" : "#b45309";
}

function safeText(value, fallback = "Not specified") {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function iconForCategory(category) {
  const icons = {
    "Electronics": "💻", "Furniture": "🪑", "Event Materials": "🎪",
    "Sports Equipment": "🏸", "Laboratory Equipment": "🧪", "Other": "📦"
  };
  return icons[category] || "📦";
}

function updateStats(items) {
  $("totalTypes").textContent = items.length;
  $("totalQuantity").textContent = items.reduce((sum, item) => sum + (Number(item.totalQuantity) || 0), 0);
  $("availableQuantity").textContent = items.reduce((sum, item) => sum + (Number(item.availableQuantity) || 0), 0);
}

function makeMeta(label, value) {
  const wrapper = document.createElement("div");
  wrapper.append(document.createTextNode(label));
  const strong = document.createElement("strong");
  strong.textContent = value;
  wrapper.appendChild(strong);
  return wrapper;
}

function renderResources() {
  const search = searchInput.value.trim().toLowerCase();
  const category = categoryFilter.value;
  const filtered = resources.filter((item) => {
    const matchesSearch = [
      item.name, item.category, item.departmentName, item.location, item.description
    ].some((value) => String(value || "").toLowerCase().includes(search));
    return matchesSearch && (!category || item.category === category);
  });

  $("resultCount").textContent = `${filtered.length} item${filtered.length === 1 ? "" : "s"}`;
  resourceGrid.replaceChildren();

  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = resources.length
      ? "No resources match your search. Try another keyword or category."
      : "No resources have been added yet.";
    resourceGrid.appendChild(empty);
    return;
  }

  filtered.forEach((item) => {
    const card = document.createElement("article");
    card.className = "resource-card";

    const top = document.createElement("div");
    top.className = "resource-top";
    const icon = document.createElement("div");
    icon.className = "resource-icon";
    icon.textContent = iconForCategory(item.category);
    const categoryTag = document.createElement("span");
    categoryTag.className = "category-tag";
    categoryTag.textContent = safeText(item.category);
    top.append(icon, categoryTag);

    const name = document.createElement("h3");
    name.textContent = safeText(item.name, "Unnamed resource");

    const description = document.createElement("p");
    description.className = "resource-description";
    description.textContent = safeText(item.description, "No description provided.");

    const meta = document.createElement("div");
    meta.className = "resource-meta";
    meta.append(
      makeMeta("Department", safeText(item.departmentName)),
      makeMeta("Location", safeText(item.location)),
      makeMeta("Condition", safeText(item.condition)),
      makeMeta("Total stock", String(Number(item.totalQuantity) || 0))
    );

    const stock = document.createElement("div");
    stock.className = "stock-row";
    const quantity = document.createElement("strong");
    quantity.textContent = `${Number(item.availableQuantity) || 0} available`;
    const status = document.createElement("span");
    const available = Number(item.availableQuantity) || 0;
    status.className = `availability ${available <= 0 ? "none" : available <= 2 ? "low" : "available"}`;
    status.textContent = available <= 0 ? "Unavailable" : available <= 2 ? "Low stock" : "Available";
    stock.append(quantity, status);

    card.append(top, name, description, meta, stock);

    if (isAdmin) {
      const actions = document.createElement("div");
      actions.className = "admin-actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.textContent = "Edit";
      edit.addEventListener("click", () => startEdit(item));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "delete-btn";
      remove.textContent = "Delete";
      remove.addEventListener("click", () => removeResource(item.id, item.name));
      actions.append(edit, remove);
      card.appendChild(actions);
    }

    resourceGrid.appendChild(card);
  });
}

function startEdit(item) {
  $("resourceId").value = item.id;
  $("resourceName").value = item.name || "";
  $("category").value = item.category || "";
  $("departmentName").value = item.departmentName || "";
  $("departmentId").value = item.departmentId || "";
  $("totalQty").value = Number(item.totalQuantity) || 0;
  $("availableQty").value = Number(item.availableQuantity) || 0;
  $("condition").value = item.condition || "Good";
  $("location").value = item.location || "";
  $("description").value = item.description || "";
  $("formHeading").textContent = "Edit resource";
  $("saveBtn").textContent = "Save changes";
  $("cancelEditBtn").classList.remove("hidden");
  adminPanel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetForm() {
  resourceForm.reset();
  $("resourceId").value = "";
  $("formHeading").textContent = "Add a resource";
  $("saveBtn").textContent = "Add resource";
  $("cancelEditBtn").classList.add("hidden");
  showFormMessage("");
}

resourceForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isAdmin) return;

  const totalQuantity = Number($("totalQty").value);
  const availableQuantity = Number($("availableQty").value);

  if (!Number.isInteger(totalQuantity) || totalQuantity < 1 ||
      !Number.isInteger(availableQuantity) || availableQuantity < 0 ||
      availableQuantity > totalQuantity) {
    showFormMessage("Enter valid quantities. Available quantity cannot exceed total quantity.");
    return;
  }

  const data = {
    name: $("resourceName").value.trim(),
    category: $("category").value,
    departmentName: $("departmentName").value.trim(),
    departmentId: $("departmentId").value.trim(),
    totalQuantity,
    availableQuantity,
    condition: $("condition").value,
    location: $("location").value.trim(),
    description: $("description").value.trim(),
    status: "active"
  };

  if (!data.name || !data.category || !data.departmentName ||
      !data.departmentId || !data.location) {
    showFormMessage("Please complete all required fields.");
    return;
  }

  const saveButton = $("saveBtn");
  saveButton.disabled = true;

  try {
    const id = $("resourceId").value;
    if (id) {
      await updateDoc(doc(db, "resources", id), {
        ...data,
        updatedAt: serverTimestamp()
      });
      showFormMessage("Resource updated successfully.", true);
    } else {
      await addDoc(collection(db, "resources"), {
        ...data,
        createdAt: serverTimestamp()
      });
      showFormMessage("Resource added successfully.", true);
    }
    resetForm();
  } catch (error) {
    console.error("Saving resource failed:", error);
    showFormMessage(error.code === "permission-denied"
      ? "Permission denied. Check your Firestore rules and admin role."
      : error.message || "Could not save the resource.");
  } finally {
    saveButton.disabled = false;
  }
});

async function removeResource(id, name) {
  if (!isAdmin) return;
  if (!window.confirm(`Delete "${name}" from the inventory?`)) return;

  try {
    await deleteDoc(doc(db, "resources", id));
  } catch (error) {
    console.error("Deleting resource failed:", error);
    pageMessage.textContent = error.code === "permission-denied"
      ? "Permission denied. Your account may not have store admin access."
      : error.message || "Could not delete this resource.";
  }
}

$("cancelEditBtn").addEventListener("click", resetForm);
searchInput.addEventListener("input", renderResources);
categoryFilter.addEventListener("change", renderResources);

$("logoutBtn").addEventListener("click", async () => {
  try {
    if (stopInventoryListener) stopInventoryListener();
    await signOut(auth);
    window.location.replace("index.html");
  } catch (error) {
    alert(error.message || "Could not log out.");
  }
});

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.replace("index.html");
    return;
  }

  try {
    const profileSnap = await getDoc(doc(db, "users", user.uid));
    if (!profileSnap.exists()) {
      await signOut(auth);
      window.location.replace("index.html");
      return;
    }

    currentProfile = profileSnap.data();
    const role = currentProfile.role;
    const allowedRoles = ["student", "department_coordinator", "store_admin", "super_admin"];
    if (!allowedRoles.includes(role)) {
      pageMessage.textContent = "Your account does not have permission to view this page.";
      return;
    }

    isAdmin = ["store_admin", "super_admin"].includes(role);
    adminPanel.classList.toggle("hidden", !isAdmin);
    $("signedInAs").textContent = `${currentProfile.name || user.email} · ${role.replaceAll("_", " ")}`;

    pageMessage.textContent = "Listening for inventory updates...";
    if (stopInventoryListener) stopInventoryListener();

    stopInventoryListener = onSnapshot(collection(db, "resources"), (snapshot) => {
      resources = snapshot.docs.map((resourceDoc) => ({
        id: resourceDoc.id,
        ...resourceDoc.data()
      }));
      updateStats(resources);
      renderResources();
      pageMessage.textContent = "";
    }, (error) => {
      console.error("Inventory listener failed:", error);
      pageMessage.textContent = error.code === "permission-denied"
        ? "You do not have permission to view the inventory. Check your Firestore rules."
        : error.message || "Could not load inventory.";
    });
  } catch (error) {
    console.error("Profile loading failed:", error);
    pageMessage.textContent = error.message || "Could not verify your account.";
  }
});
