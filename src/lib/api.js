import { getAccessToken, clearAuth } from "./storage";

const API_BASE =
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8080";

function getActiveUserId() {
  try {
    const raw = localStorage.getItem("mc_user_v1");
    if (raw) {
      const u = JSON.parse(raw);
      if (u && u.id && u.id !== "local-user") return String(u.id);
    }
  } catch (_) {}
  return null;
}

async function request(path, options = {}) {
  const token = getAccessToken();
  const userId = getActiveUserId();

  const headers = {
    "Content-Type": "application/json",
    ...(userId ? { "X-User-Id": userId } : {}),
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    if (response.status === 401 || (response.status === 403 && token)) {
      console.warn(`[Auth] Session invalid or expired (${response.status}) on ${path}. Clearing local auth.`);
      clearAuth();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("mc_auth_expired", { detail: { path, status: response.status } }));
      }
    }

    let message = "Request failed";
    try {
      const data = await response.json();
      message = data.message || data.error || message;
    } catch (_) {}

    throw new Error(message);
  }



  if (response.status === 204) {

    return null;

  }



  return response.json();

}



export const api = {

  // =========================

  // AUTH

  // =========================



  adminLogin: (data) =>

    request("/api/v1/auth/admin/signin", {

      method: "POST",

      body: JSON.stringify(data),

    }),



  sendOtp: (phoneNumber) =>

    request("/api/v1/auth/otp/send", {

      method: "POST",

      body: JSON.stringify({ phoneNumber }),

    }),



  verifyOtp: (phoneNumber, otp) =>

    request("/api/v1/auth/otp/verify", {

      method: "POST",

      body: JSON.stringify({ phoneNumber, otp }),

    }),



  signup: (data) =>

    request("/api/v1/auth/signup", {

      method: "POST",

      body: JSON.stringify(data),

    }),



  signin: (data) =>

    request("/api/v1/auth/signin", {

      method: "POST",

      body: JSON.stringify(data),

    }),



  // =========================

  // PRODUCTS

  // =========================



  getProducts: () =>

    request("/api/v1/products/customizable"),



  getProductReviews: (productId) =>

    request(`/api/v1/products/${productId}/reviews`),



  getProductRating: (productId) =>

    request(`/api/v1/products/${productId}/rating`),



  createReview: (productId, data) =>

    request(`/api/v1/products/${productId}/reviews`, {

      method: "POST",

      body: JSON.stringify(data),

    }),



  deleteReview: (productId) =>

    request(`/api/v1/products/${productId}/reviews`, {

      method: "DELETE",

    }),



  // =========================

  // AVATARS

  // =========================



  getAvatars: () =>

    request("/api/v1/avatars"),



  // =========================

  // ADMIN CATALOG

  // =========================



  createProduct: (data) =>

    request("/api/v1/admin/catalog/products", {

      method: "POST",

      body: JSON.stringify(data),

    }),



  createAvatar: (data) =>

    request("/api/v1/admin/catalog/avatars", {

      method: "POST",

      body: JSON.stringify(data),

    }),



  updateProductStatus: (id, active) =>

    request(

      `/api/v1/admin/catalog/products/${id}/active?active=${active}`,

      {

        method: "PATCH",

      }

    ),



  updateAvatarStatus: (id, active) =>

    request(

      `/api/v1/admin/catalog/avatars/${id}/active?active=${active}`,

      {

        method: "PATCH",

      }

    ),



  // =========================

  // ADMIN

  // =========================



  getAdminDashboardStats: () =>

    request("/api/v1/admin/dashboard/stats"),



  getAdminOrders: () =>

    request("/api/v1/admin/orders"),



  getAdminOrderProgress: () =>

    request("/api/v1/admin/orders/progress"),



  updateOrderStatus: (id, status) =>

    request(`/api/v1/admin/orders/${id}/status`, {

      method: "PUT",

      body: JSON.stringify({ status }),

    }),



  // =========================

  // USER

  // =========================



  getMe: () =>

    request("/api/v1/me"),



  updateProfile: (data) =>

  request("/api/v1/me/profile", {

    method: "PUT",

    body: JSON.stringify(data),

  }),



getAdminUsers: () =>

  request("/api/v1/admin/users"),



deleteAdminUser: (id) =>

  request(`/api/v1/admin/users/${id}`, {

    method: "DELETE",

  }),



  // =========================

  // ORDERS (incl. DTF payload)

  // =========================

  createOrder: (data) =>

    request("/api/v1/orders", {

      method: "POST",

      body: JSON.stringify(data),

    }),



  createPaymentOrder: (data) =>
    request("/api/v1/payments/create-order", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  verifyPayment: (data) =>
    request("/api/v1/payments/verify", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  myOrders: () => request("/api/v1/orders/my-orders"),



  trackOrder: (idOrQuery) => request(`/api/v1/orders/track/${encodeURIComponent(idOrQuery)}`),

  trackOrderById: (id) => request(`/api/v1/orders/${id}/track`),



  // DTF production asset (generated async server-side)

  getDtfAsset: (orderId, itemId) =>

    request(`/api/v1/orders/${orderId}/items/${itemId}/dtf-asset`),



  getDtfFileUrl: (orderId, itemId) =>

    `${API_BASE}/api/v1/orders/${orderId}/items/${itemId}/dtf-file`,



  // On-demand high-res render â€” isolated middleware pipeline

  // Returns a Blob; caller triggers native download.

  downloadDtfPng: async (payload) => {

    const token = localStorage.getItem("accessToken");

    const headers = { "Content-Type": "application/json" };

    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${API_BASE}/api/v1/dtf/download`, {

      method: "POST",

      headers,

      body: JSON.stringify(payload),

    });

    if (!res.ok) {

      let msg = "DTF render failed";

      try { const j = await res.json(); msg = j.message || j.error || msg; } catch (_) {}

      throw new Error(msg);

    }

    return await res.blob();

  },



  // =========================

  // DTF COLLECTIONS & VERSIONS

  // =========================

  getDtfCollections: (sessionId) =>

    request(`/api/v1/dtf-collections?sessionId=${encodeURIComponent(sessionId || "")}`, {

      headers: sessionId ? { "X-Session-Id": sessionId } : {},

    }),



  saveDtfCollection: (data, sessionId) =>

    request("/api/v1/dtf-collections", {

      method: "POST",

      headers: sessionId ? { "X-Session-Id": sessionId } : {},

      body: JSON.stringify(data),

    }),



  updateDtfCollection: (id, data, sessionId) =>

    request(`/api/v1/dtf-collections/${id}`, {

      method: "PUT",

      headers: sessionId ? { "X-Session-Id": sessionId } : {},

      body: JSON.stringify(data),

    }),



  deleteDtfCollection: (id, sessionId) =>

    request(`/api/v1/dtf-collections/${id}`, {

      method: "DELETE",

      headers: sessionId ? { "X-Session-Id": sessionId } : {},

    }),

  getStorageQuota: () => request("/api/v1/dtf-collections/storage-quota"),

  getAdminStorageMetrics: () => request("/api/v1/admin/storage/metrics"),

  runAdminStorageCleanup: () => request("/api/v1/admin/storage/cleanup", { method: "POST" }),

  // =========================
  // CLOUDFLARE R2 STORAGE
  // =========================
  uploadArtworkFile: async (fileOrBlob, folder = "artworks") => {
    const formData = new FormData();
    const fileName = fileOrBlob.name || "artwork.png";
    formData.append("file", fileOrBlob, fileName);
    formData.append("folder", folder);

    const token = localStorage.getItem("accessToken");
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${API_BASE}/api/v1/storage/upload`, {
      method: "POST",
      headers,
      body: formData,
    });
    if (!res.ok) {
      let msg = "Cloud storage upload failed";
      try {
        const d = await res.json();
        msg = d.message || d.error || msg;
      } catch (_) {}
      throw new Error(msg);
    }
    const data = await res.json();
    if (data?.url && data.url.startsWith("/")) {
      data.url = `${API_BASE}${data.url}`;
    }
    return data;
  },

  uploadArtworkDataUrl: async (dataUrl, folder = "artworks") => {
    const data = await request("/api/v1/storage/upload-data-url", {
      method: "POST",
      body: JSON.stringify({ dataUrl, folder }),
    });
    if (data?.url && data.url.startsWith("/")) {
      data.url = `${API_BASE}${data.url}`;
    }
    return data;
  },

};



const API_BASE_URL =

  import.meta.env.VITE_API_BASE_URL || "http://localhost:8080";



export async function getGoogleOAuthSession(token) {

  const url = token

    ? `${API_BASE_URL}/api/v1/auth/google/session?token=${encodeURIComponent(token)}`

    : `${API_BASE_URL}/api/v1/auth/google/session`;



  const response = await fetch(

    url,

    {

      method: "GET",

      credentials: "include",

      headers: {

        Accept: "application/json",

        ...(token ? { Authorization: `Bearer ${token}` } : {}),

      },

    }

  );



  let data = null;



  try {

    data = await response.json();

  } catch {

    data = null;

  }



  if (!response.ok) {

    throw new Error(

      data?.message ||

        "Unable to complete Google authentication."

    );

  }



  return data;

}



export function startGoogleOAuth() {

  window.location.href =

    `${API_BASE_URL}/api/v1/auth/google/start`;

}

