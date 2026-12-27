import {
  BarChart3,
  Box,
  ClipboardList,
  IndianRupee,
  PackageCheck,
  Image,
  Plus,
  ArrowRight,
  LogOut,
  Users,
  Trash2,
  RefreshCw,
} from "lucide-react";

import { getOrders, money, logoutUser } from "../lib/storage";
import { products } from "../data/mock";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import AdminOrderProgressTab from "../components/AdminOrderProgressTab";

export default function Admin() {
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState("");
  const [deletingId, setDeletingId] = useState(null);
  const [storageMetrics, setStorageMetrics] = useState(null);
  const [storageLoading, setStorageLoading] = useState(false);
  const [purgeLoading, setPurgeLoading] = useState(false);
  const [purgeResult, setPurgeResult] = useState(null);

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") === "orders" ? "orders" : "overview";
  const setActiveTab = (tab) => {
    setSearchParams(tab === "orders" ? { tab: "orders" } : {}, { replace: true });
  };

  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState("");
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [dashboardStats, setDashboardStats] = useState(null);

  const loadStorageMetrics = async () => {
    try {
      setStorageLoading(true);
      const data = await api.getAdminStorageMetrics();
      setStorageMetrics(data);
    } catch (e) {
      console.warn("Unable to load storage telemetry:", e);
    } finally {
      setStorageLoading(false);
    }
  };

  const handleRunPurge = async () => {
    if (
      !window.confirm(
        "Trigger automated lifecycle purge now? Any collections older than 14 days and production print files older than 30 days will be removed from Cloudflare R2."
      )
    ) {
      return;
    }
    try {
      setPurgeLoading(true);
      setPurgeResult(null);
      const res = await api.runAdminStorageCleanup();
      setPurgeResult(res);
      await loadStorageMetrics();
    } catch (e) {
      window.alert("Purge failed: " + e.message);
    } finally {
      setPurgeLoading(false);
    }
  };

  const loadUsers = async () => {
    try {
      setUsersLoading(true);
      setUsersError("");
      const data = await api.getAdminUsers();
      setUsers(data || []);
    } catch (err) {
      setUsersError(err.message || "Unable to load users.");
    } finally {
      setUsersLoading(false);
    }
  };

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    setOrdersError("");
    try {
      let ordData = null;
      try {
        ordData = await api.getAdminOrderProgress();
      } catch (progErr) {
        console.warn("Falling back to /api/v1/admin/orders:", progErr?.message);
        ordData = await api.getAdminOrders();
      }
      if (Array.isArray(ordData)) {
        setOrders(ordData);
      } else {
        setOrders(getOrders());
      }
      try {
        const statsRes = await api.getAdminDashboardStats();
        if (statsRes) setDashboardStats(statsRes);
      } catch (_) {}
    } catch (err) {
      setOrdersError(err?.message || "Unable to load orders.");
      setOrders(getOrders());
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
    loadOrders();
  }, [loadOrders]);

  const handleUpdateOrderStatus = async (orderId, nextStatus) => {
    const prevOrders = orders;
    setUpdatingOrderId(orderId);
    setOrdersError("");
    setOrders((curr) =>
      curr.map((o) =>
        o.id === orderId ? { ...o, status: nextStatus, orderStatus: nextStatus } : o
      )
    );
    try {
      await api.updateOrderStatus(orderId, nextStatus);
    } catch (err) {
      setOrders(prevOrders);
      setOrdersError(err?.message || "Failed to update order status.");
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const pendingOrdersCount = orders.filter((o) => {
    const s = (o.status || o.orderStatus || "PLACED").toUpperCase();
    return s === "PLACED" || s === "IN_PRINTING";
  }).length;

  const revenue =
    dashboardStats?.totalRevenue != null
      ? Number(dashboardStats.totalRevenue)
      : orders.reduce((s, o) => s + Number(o.totalAmount || 0), 0);

  const totalOrdersCount =
    dashboardStats?.totalOrders != null ? Number(dashboardStats.totalOrders) : orders.length;

  const stats = [
    ["Revenue", money(revenue), IndianRupee],
    ["Orders", totalOrdersCount, ClipboardList],
    ["Products", products.length, Box],
    [
      "Delivered",
      orders.filter((o) => (o.status || o.orderStatus) === "DELIVERED").length,
      PackageCheck,
    ],
  ];

  const logout = () => {
    logoutUser();
    navigate("/admin/login");
  };

  const deleteUser = async (user) => {
    const label = user.email || user.fullName || `User #${user.id}`;
    if (!window.confirm(`Delete ${label}? This action cannot be undone.`)) {
      return;
    }

    try {
      setDeletingId(user.id);
      await api.deleteAdminUser(user.id);
      setUsers((currentUsers) =>
        currentUsers.filter((currentUser) => currentUser.id !== user.id)
      );
    } catch (err) {
      window.alert(err.message || "Unable to delete user.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#070708]">
      {/* HEADER */}
      <div className="border-b border-white/10 bg-[#0B0B0C]">
        <div className="mc-container flex h-16 items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-violet-600 text-xs font-black">
              MC
            </div>
            <div>
              <div className="text-sm font-bold">Admin Control Desk</div>
              <div className="text-[10px] uppercase tracking-widest text-zinc-600">
                Operations
              </div>
            </div>
          </div>

          <div className="flex items-center gap-5">
            <Link to="/" className="text-xs text-zinc-500 hover:text-white">
              Visit Store
            </Link>
            <button
              onClick={logout}
              className="flex items-center gap-2 text-xs text-zinc-500 hover:text-red-400"
            >
              <LogOut size={14} />
              Logout
            </button>
          </div>
        </div>
      </div>

      {/* MAIN */}
      <div className="mc-container py-10 sm:py-14">
        {/* TITLE & TAB BAR */}
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[.2em] text-violet-400">
              Control Desk
            </p>
            <h1 className="text-4xl font-black">
              {activeTab === "orders" ? "All Order Progress" : "Admin Dashboard"}
            </h1>
            <p className="mt-3 text-sm text-zinc-500">
              {activeTab === "orders"
                ? "Track every order, preview & download lossless 300 DPI print files and originals, and update fulfillment stages in one place."
                : "Manage your MetaCloth store, products, avatars and orders."}
            </p>
          </div>

          <div className="inline-flex items-center gap-1 rounded-2xl border border-white/10 bg-[#18181B] p-1 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setActiveTab("overview")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                activeTab === "overview"
                  ? "bg-white text-black shadow-sm"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <BarChart3 size={14} />
              <span>Overview</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("orders")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                activeTab === "orders"
                  ? "bg-white text-black shadow-sm"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <ClipboardList size={14} />
              <span>All Order Progress</span>
              {pendingOrdersCount > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-mono font-bold ${
                    activeTab === "orders"
                      ? "bg-black text-white"
                      : "bg-amber-400 text-black"
                  }`}
                >
                  {pendingOrdersCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {activeTab === "orders" ? (
          <div className="mt-8">
            <AdminOrderProgressTab
              orders={orders}
              loading={ordersLoading}
              error={ordersError}
              onRefresh={loadOrders}
              onStatusChange={handleUpdateOrderStatus}
              updatingOrderId={updatingOrderId}
            />
          </div>
        ) : (
          <>
            {/* ADMIN ACTIONS */}
            <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* ALL ORDER PROGRESS */}
              <button
                type="button"
                onClick={() => setActiveTab("orders")}
                className="group text-left rounded-2xl border border-amber-500/25 bg-[#18181B] p-6 transition hover:border-amber-400/50 hover:bg-[#1C1C20]"
              >
                <div className="flex items-start justify-between">
                  <div className="grid h-12 w-12 place-items-center rounded-xl bg-amber-500/10 text-amber-400">
                    <ClipboardList size={22} />
                  </div>
                  <ArrowRight
                    size={18}
                    className="text-zinc-600 transition group-hover:translate-x-1 group-hover:text-amber-400"
                  />
                </div>
                <h2 className="mt-5 text-lg font-bold">All Order Progress</h2>
                <p className="mt-2 text-sm text-zinc-500">
                  Filter orders by stage, download original & 300 DPI print files, and update dispatch status.
                </p>
                <div className="mt-5 flex items-center gap-2 text-xs font-semibold text-amber-400">
                  <span>{pendingOrdersCount} active in queue</span>
                </div>
              </button>

              {/* PRODUCTS */}
              <Link
                to="/admin/products"
                className="group rounded-2xl border border-white/10 bg-[#18181B] p-6 transition hover:border-violet-500/40 hover:bg-[#1C1C20]"
              >
                <div className="flex items-start justify-between">
                  <div className="grid h-12 w-12 place-items-center rounded-xl bg-violet-500/10 text-violet-400">
                    <Box size={22} />
                  </div>
                  <ArrowRight
                    size={18}
                    className="text-zinc-600 transition group-hover:translate-x-1 group-hover:text-violet-400"
                  />
                </div>
                <h2 className="mt-5 text-lg font-bold">Product Management</h2>
                <p className="mt-2 text-sm text-zinc-500">
                  Add products, manage pricing, garment types and activate or deactivate products.
                </p>
                <div className="mt-5 flex items-center gap-2 text-xs font-semibold text-violet-400">
                  <Plus size={15} />
                  Manage Products
                </div>
              </Link>

              {/* AVATARS */}
              <Link
                to="/admin/avatars"
                className="group rounded-2xl border border-white/10 bg-[#18181B] p-6 transition hover:border-violet-500/40 hover:bg-[#1C1C20]"
              >
                <div className="flex items-start justify-between">
                  <div className="grid h-12 w-12 place-items-center rounded-xl bg-violet-500/10 text-violet-400">
                    <Image size={22} />
                  </div>
                  <ArrowRight
                    size={18}
                    className="text-zinc-600 transition group-hover:translate-x-1 group-hover:text-violet-400"
                  />
                </div>
                <h2 className="mt-5 text-lg font-bold">Avatar Management</h2>
                <p className="mt-2 text-sm text-zinc-500">
                  Add preset avatars, manage avatar categories and activate or deactivate avatars.
                </p>
                <div className="mt-5 flex items-center gap-2 text-xs font-semibold text-violet-400">
                  <Plus size={15} />
                  Manage Avatars
                </div>
              </Link>
            </div>

            {/* CUSTOMER USERS */}
            <div className="mt-6 rounded-2xl border border-white/10 bg-[#18181B] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Users className="text-violet-400" />
                  <div>
                    <h2 className="font-semibold">Customer Users</h2>
                    <p className="mt-1 text-xs text-zinc-600">
                      Manage customer accounts for development and operations.
                    </p>
                  </div>
                </div>
                <button
                  onClick={loadUsers}
                  disabled={usersLoading}
                  className="mc-btn-ghost"
                >
                  <RefreshCw size={15} className={usersLoading ? "animate-spin" : ""} />
                  Refresh
                </button>
              </div>

              {usersError && (
                <div className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                  {usersError}
                </div>
              )}

              {usersLoading ? (
                <p className="py-10 text-center text-sm text-zinc-600">Loading users...</p>
              ) : users.length === 0 ? (
                <p className="py-10 text-center text-sm text-zinc-600">
                  No customer users found.
                </p>
              ) : (
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full min-w-[850px] text-left text-sm">
                    <thead className="text-xs uppercase text-zinc-600">
                      <tr>
                        <th className="pb-3">ID</th>
                        <th className="pb-3">Name</th>
                        <th className="pb-3">Email</th>
                        <th className="pb-3">Phone</th>
                        <th className="pb-3">Provider</th>
                        <th className="pb-3">Created</th>
                        <th className="pb-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((user) => (
                        <tr key={user.id} className="border-t border-white/5">
                          <td className="py-4 text-zinc-500">{user.id}</td>
                          <td className="py-4 font-semibold">{user.fullName || "—"}</td>
                          <td className="py-4 text-zinc-400">{user.email || "—"}</td>
                          <td className="py-4 text-zinc-400">{user.phoneNumber || "—"}</td>
                          <td className="py-4">
                            <span className="rounded-full bg-violet-500/10 px-2.5 py-1 text-xs text-violet-300">
                              {user.authProvider || "—"}
                            </span>
                          </td>
                          <td className="py-4 text-zinc-500">
                            {user.createdAt
                              ? new Date(user.createdAt).toLocaleDateString("en-IN")
                              : "—"}
                          </td>
                          <td className="py-4 text-right">
                            <button
                              onClick={() => deleteUser(user)}
                              disabled={deletingId === user.id}
                              className="inline-flex items-center gap-2 rounded-lg border border-red-500/20 px-3 py-2 text-xs text-red-400 transition hover:bg-red-500/10 disabled:opacity-50"
                            >
                              <Trash2 size={14} />
                              {deletingId === user.id ? "Deleting..." : "Delete"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* STATISTICS */}
            <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {stats.map(([label, value, Icon]) => (
                <div
                  key={label}
                  className="rounded-2xl border border-white/10 bg-[#18181B] p-5"
                >
                  <Icon className="text-violet-400" size={19} />
                  <div className="mt-5 text-2xl font-black">{value}</div>
                  <div className="mt-1 text-xs text-zinc-500">{label}</div>
                </div>
              ))}
            </div>

            {/* RECENT ORDERS PREVIEW */}
            <div className="mt-6 rounded-2xl border border-white/10 bg-[#18181B] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <BarChart3 className="text-violet-400" />
                  <h2 className="font-semibold">Recent Orders</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("orders")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 transition"
                >
                  <span>Open All Order Progress</span>
                  <ArrowRight size={14} />
                </button>
              </div>

              {orders.length === 0 ? (
                <p className="py-12 text-center text-sm text-zinc-600">
                  Orders created from the frontend checkout will appear here.
                </p>
              ) : (
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full min-w-[650px] text-left text-sm">
                    <thead className="text-xs uppercase text-zinc-600">
                      <tr>
                        <th className="pb-3">Order</th>
                        <th className="pb-3">Customer</th>
                        <th className="pb-3">Amount</th>
                        <th className="pb-3">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.slice(0, 8).map((o) => (
                        <tr
                          key={o.id}
                          onClick={() => setActiveTab("orders")}
                          className="border-t border-white/5 cursor-pointer hover:bg-white/[0.02] transition"
                        >
                          <td className="py-4 font-semibold font-mono">{o.orderNumber}</td>
                          <td className="py-4 text-zinc-400">
                            {o.shipping?.name || o.shippingName || "Customer"}
                          </td>
                          <td className="py-4">{money(o.totalAmount)}</td>
                          <td className="py-4">
                            <span className="rounded-full bg-violet-500/10 px-2.5 py-1 text-xs text-violet-300">
                              {o.status || o.orderStatus || "PLACED"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
