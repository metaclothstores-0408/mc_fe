import { useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  ExternalLink,
  MapPin,
  PackageOpen,
  Printer,
  RefreshCw,
  Search,
  Truck,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import { money } from "../lib/storage";

const STATUS_META = {
  PLACED: {
    label: "Order Placed",
    short: "Placed",
    icon: Clock,
    badge: "bg-amber-500/10 text-amber-300 border-amber-500/30",
    dot: "bg-amber-400",
    nextStatus: "IN_PRINTING",
    nextLabel: "Start Printing",
  },
  IN_PRINTING: {
    label: "In Printing",
    short: "Printing",
    icon: Printer,
    badge: "bg-indigo-500/10 text-indigo-300 border-indigo-500/30",
    dot: "bg-indigo-400 animate-pulse",
    nextStatus: "SHIPPED",
    nextLabel: "Mark Shipped",
  },
  SHIPPED: {
    label: "Dispatched",
    short: "Shipped",
    icon: Truck,
    badge: "bg-sky-500/10 text-sky-300 border-sky-500/30",
    dot: "bg-sky-400 animate-pulse",
    nextStatus: "DELIVERED",
    nextLabel: "Mark Delivered",
  },
  DELIVERED: {
    label: "Delivered",
    short: "Delivered",
    icon: CheckCircle2,
    badge: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30",
    dot: "bg-emerald-400",
    nextStatus: null,
    nextLabel: null,
  },
  CANCELLED: {
    label: "Cancelled",
    short: "Cancelled",
    icon: XCircle,
    badge: "bg-rose-500/10 text-rose-300 border-rose-500/30",
    dot: "bg-rose-400",
    nextStatus: null,
    nextLabel: null,
  },
};

const PROGRESS_STEPS = ["PLACED", "IN_PRINTING", "SHIPPED", "DELIVERED"];

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function parseDtfConfig(printConfigJson) {
  if (!printConfigJson || typeof printConfigJson !== "string") return null;
  try {
    const root = JSON.parse(printConfigJson);
    const dtf = root?.dtf_print_parameters || null;
    return {
      zone: root?.zone || null,
      garmentType: root?.garmentType || null,
      color: root?.color || null,
      size: root?.size || null,
      sheetPreset: dtf?.selected_sheet_preset || null,
      printWidthInches: dtf?.print_width_inches ?? null,
      collarDistanceInches: dtf?.collar_distance_inches ?? null,
      printPlacement: dtf?.print_placement || null,
      stripColorHex: dtf?.strip_color_hex || null,
      stripSensitivity: dtf?.strip_sensitivity ?? null,
      halftoneDensity: dtf?.halftone_density ?? null,
      originalFilename: dtf?.original_filename || null,
      originalAssetUrl: dtf?.original_asset_url || null,
      previewDataUrl: dtf?.preview_data_url || null,
    };
  } catch {
    return null;
  }
}

function isHttpUrl(url) {
  return typeof url === "string" && (url.startsWith("http://") || url.startsWith("https://"));
}

function getDtfBadge(dtfStatus) {
  switch ((dtfStatus || "ORIGINAL_ONLY").toUpperCase()) {
    case "READY":
      return { label: "300 DPI Ready", cls: "bg-emerald-500/10 text-emerald-300 border-emerald-500/25" };
    case "PROCESSING":
      return { label: "Rendering DTF", cls: "bg-sky-500/10 text-sky-300 border-sky-500/25" };
    case "FAILED":
      return { label: "DTF Failed (Use Original)", cls: "bg-rose-500/10 text-rose-300 border-rose-500/25" };
    case "PENDING":
      return { label: "DTF Queued", cls: "bg-amber-500/10 text-amber-300 border-amber-500/25" };
    case "ARCHIVED_PURGED":
      return { label: "Archived (>30d)", cls: "bg-zinc-500/10 text-zinc-400 border-white/10" };
    default:
      return { label: "Original Artwork", cls: "bg-white/5 text-zinc-300 border-white/10" };
  }
}

function exportOrdersCsv(orders) {
  const headers = [
    "Order Number",
    "Status",
    "Payment Status",
    "Razorpay Payment ID",
    "Created At",
    "Customer Name",
    "Phone",
    "Address",
    "City",
    "Postal Code",
    "Items",
    "Total (INR)",
  ];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = orders.map((o) => {
    const itemsSummary = (o.items || [])
      .map((it) => `${it.productName || "Item"} (${it.color || "-"} / ${it.size || "-"} x${it.quantity || 1})`)
      .join(" | ");
    return [
      o.orderNumber,
      o.status,
      o.paymentConfirmed ? "PAID" : "PENDING",
      o.razorpayPaymentId || "",
      o.createdAt ? new Date(o.createdAt).toLocaleString("en-IN") : "",
      o.shippingName,
      o.shippingPhone,
      o.shippingAddressLine,
      o.city,
      o.postalCode,
      itemsSummary,
      o.totalAmount,
    ]
      .map(esc)
      .join(",");
  });
  const csv = [headers.map(esc).join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `shade01_orders_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function AdminOrderProgressTab({
  orders = [],
  loading = false,
  error = "",
  onRefresh,
  onStatusChange,
  updatingOrderId = null,
}) {
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [copiedKey, setCopiedKey] = useState(null);

  const toggleExpand = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const copyText = (text, key) => {
    if (!text) return;
    navigator.clipboard?.writeText(String(text)).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    });
  };

  const counts = useMemo(() => {
    const map = { ALL: orders.length, PLACED: 0, IN_PRINTING: 0, SHIPPED: 0, DELIVERED: 0, CANCELLED: 0 };
    for (const o of orders) {
      const s = (o.status || o.orderStatus || "PLACED").toUpperCase();
      if (map[s] != null) map[s]++;
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      const st = (o.status || o.orderStatus || "PLACED").toUpperCase();
      if (statusFilter !== "ALL" && st !== statusFilter) return false;
      if (!q) return true;
      const fields = [
        o.orderNumber,
        o.shippingName,
        o.shippingPhone,
        o.shippingAddressLine,
        o.city,
        o.postalCode,
        o.razorpayPaymentId,
        o.razorpayOrderId,
      ];
      return fields.some((f) => String(f || "").toLowerCase().includes(q));
    });
  }, [orders, statusFilter, searchQuery]);

  const activeRevenue = useMemo(
    () =>
      filteredOrders
        .filter((o) => (o.status || "").toUpperCase() !== "CANCELLED")
        .reduce((sum, o) => sum + Number(o.totalAmount || 0), 0),
    [filteredOrders]
  );

  return (
    <div className="space-y-6">
      {/* Stage Summary Counters (Click to filter) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { key: "PLACED", label: "Pending Print", color: "text-amber-300", ring: "border-amber-500/40 bg-amber-500/10" },
          { key: "IN_PRINTING", label: "In Printing", color: "text-indigo-300", ring: "border-indigo-500/40 bg-indigo-500/10" },
          { key: "SHIPPED", label: "Dispatched", color: "text-sky-300", ring: "border-sky-500/40 bg-sky-500/10" },
          { key: "DELIVERED", label: "Delivered", color: "text-emerald-300", ring: "border-emerald-500/40 bg-emerald-500/10" },
          { key: "ALL", label: "All Orders", color: "text-white", ring: "border-white/30 bg-white/10" },
        ].map((card) => {
          const active = statusFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setStatusFilter(card.key)}
              className={`rounded-2xl border p-4 text-left transition ${
                active
                  ? card.ring
                  : "border-white/10 bg-[#18181B] hover:border-white/20"
              }`}
            >
              <div className={`text-2xl font-black font-mono ${card.color}`}>
                {counts[card.key] ?? 0}
              </div>
              <div className="mt-1 text-xs text-zinc-400">{card.label}</div>
            </button>
          );
        })}
      </div>

      {/* Filter & Search Toolbar */}
      <div className="rounded-2xl border border-white/10 bg-[#18181B] p-4 space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          {/* Search */}
          <div className="relative flex-1 max-w-xl">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order ID (MC-...), customer name, phone, city, PIN, or payment ID..."
              className="w-full rounded-xl border border-white/10 bg-black/40 pl-10 pr-4 py-2.5 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-violet-400/50 transition"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono text-zinc-400 mr-1">
              {filteredOrders.length} shown · {money(activeRevenue)}
            </span>
            <button
              type="button"
              onClick={() => exportOrdersCsv(filteredOrders)}
              disabled={filteredOrders.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 disabled:opacity-40 transition"
            >
              <Download size={14} />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 disabled:opacity-40 transition"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap gap-1.5">
          {["ALL", "PLACED", "IN_PRINTING", "SHIPPED", "DELIVERED", "CANCELLED"].map((key) => {
            const active = statusFilter === key;
            const label = key === "ALL" ? "All" : STATUS_META[key]?.label || key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold border transition ${
                  active
                    ? "bg-white text-black border-white"
                    : "bg-white/[0.03] text-zinc-400 border-white/10 hover:text-white hover:border-white/20"
                }`}
              >
                <span>{label}</span>
                <span className={`font-mono text-[10px] ${active ? "text-black/70" : "text-zinc-500"}`}>
                  {counts[key] ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
          <AlertTriangle size={15} />
          <span>{error}</span>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && orders.length === 0 ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="animate-pulse rounded-2xl border border-white/10 bg-[#18181B] p-5 flex flex-col gap-4 md:flex-row md:items-center"
            >
              <div className="h-24 w-20 rounded-xl bg-white/10 shrink-0" />
              <div className="flex-1 space-y-2.5">
                <div className="h-5 w-48 rounded bg-white/10" />
                <div className="h-4 w-72 rounded bg-white/5" />
                <div className="h-3 w-56 rounded bg-white/5" />
              </div>
              <div className="h-9 w-36 rounded-xl bg-white/10" />
            </div>
          ))}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#18181B] py-16 text-center">
          <PackageOpen className="mx-auto text-zinc-700" size={40} />
          <p className="mt-4 text-sm font-semibold text-zinc-300">No orders match this filter</p>
          <p className="mt-1 text-xs text-zinc-500">Try clearing the search query or switching to All Orders.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const st = (order.status || order.orderStatus || "PLACED").toUpperCase();
            const meta = STATUS_META[st] || STATUS_META.PLACED;
            const StatusIcon = meta.icon;
            const stepIdx = PROGRESS_STEPS.indexOf(st);
            const items = order.items || [];
            const firstItem = items[0] || {};
            const firstCfg = parseDtfConfig(firstItem.printConfigJson);
            const thumbUrl =
              firstItem.previewRenderUrl ||
              firstCfg?.previewDataUrl ||
              firstItem.originalAssetUrl ||
              firstItem.dtfDownloadUrl ||
              "";
            const isExpanded = expandedIds.has(order.id);
            const isUpdating = updatingOrderId === order.id;

            const createdStr = order.createdAt
              ? new Date(order.createdAt).toLocaleString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "Recent";

            const hasDtfIssue = items.some((it) => it.dtfStatus === "FAILED");
            const allDtfReady = items.length > 0 && items.every((it) => it.dtfStatus === "READY");

            return (
              <div
                key={order.id}
                className="rounded-2xl border border-white/10 bg-[#18181B] overflow-hidden transition hover:border-white/20"
              >
                <div className="p-5 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  {/* Left: Thumbnail + Core Order & Shipping Details */}
                  <div className="flex gap-4 min-w-0 flex-1">
                    <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-black/50 flex items-center justify-center">
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={firstItem.productName || "Order artwork"}
                          className="h-full w-full object-contain p-1"
                          loading="lazy"
                        />
                      ) : (
                        <PackageOpen size={22} className="text-zinc-600" />
                      )}
                      {items.length > 1 && (
                        <span className="absolute bottom-1 right-1 rounded bg-black/85 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          +{items.length - 1}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-2">
                      {/* Order # + Badges */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-base font-black text-white tracking-wide">
                          {order.orderNumber}
                        </span>
                        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badge}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                          <StatusIcon size={12} />
                          <span>{meta.label}</span>
                        </span>
                        {order.paymentConfirmed ? (
                          <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                            PAID
                          </span>
                        ) : (
                          <span className="rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                            PAYMENT UNCONFIRMED
                          </span>
                        )}
                        {allDtfReady && (
                          <span className="rounded-full border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                            300 DPI Ready
                          </span>
                        )}
                        {hasDtfIssue && (
                          <span className="rounded-full border border-rose-500/25 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                            DTF Issue
                          </span>
                        )}
                      </div>

                      {/* Timestamp & Payment Ref */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-400">
                        <span>{createdStr}</span>
                        <span className="font-bold text-white">{money(order.totalAmount)}</span>
                        {order.razorpayPaymentId && (
                          <button
                            type="button"
                            onClick={() => copyText(order.razorpayPaymentId, `pay-${order.id}`)}
                            className="inline-flex items-center gap-1 font-mono text-[10px] text-zinc-400 hover:text-white transition"
                            title="Copy Razorpay Payment ID"
                          >
                            <span>{order.razorpayPaymentId}</span>
                            {copiedKey === `pay-${order.id}` ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                          </button>
                        )}
                      </div>

                      {/* Compact Shipping Address */}
                      <div className="flex items-start gap-2 text-xs text-zinc-300 pt-0.5">
                        <MapPin size={13} className="text-zinc-500 mt-0.5 shrink-0" />
                        <div className="leading-relaxed">
                          <span className="font-semibold text-white">{order.shippingName || "Customer"}</span>
                          {order.shippingPhone && (
                            <button
                              type="button"
                              onClick={() => copyText(order.shippingPhone, `ph-${order.id}`)}
                              className="ml-2 inline-flex items-center gap-1 font-mono text-[11px] text-zinc-400 hover:text-white"
                            >
                              {order.shippingPhone}
                              {copiedKey === `ph-${order.id}` ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                            </button>
                          )}
                          <div className="text-[11px] text-zinc-400">
                            {order.shippingAddressLine || "—"} · {order.city || "—"} — {order.postalCode || "—"}
                          </div>
                        </div>
                      </div>

                      {/* Mini 4-step Fulfillment Progress Bar */}
                      {st !== "CANCELLED" && (
                        <div className="pt-2 flex items-center gap-1.5 max-w-md">
                          {PROGRESS_STEPS.map((step, i) => {
                            const done = i <= stepIdx;
                            return (
                              <div key={step} className="flex-1 flex flex-col gap-1">
                                <div className={`h-1.5 rounded-full transition ${done ? "bg-violet-500" : "bg-white/10"}`} />
                                <span className={`text-[9px] font-mono uppercase tracking-wider ${done ? "text-zinc-200" : "text-zinc-600"}`}>
                                  {STATUS_META[step].short}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Status Controls & Artwork Expand */}
                  <div className="flex flex-col gap-2.5 lg:items-end lg:min-w-[230px] border-t border-white/5 pt-4 lg:border-0 lg:pt-0">
                    <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                      {meta.nextStatus && (
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => onStatusChange?.(order.id, meta.nextStatus)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-black hover:bg-zinc-200 transition disabled:opacity-50"
                        >
                          {isUpdating ? <RefreshCw size={13} className="animate-spin" /> : null}
                          <span>{meta.nextLabel}</span>
                        </button>
                      )}
                      <select
                        value={st}
                        disabled={isUpdating}
                        onChange={(e) => onStatusChange?.(order.id, e.target.value)}
                        className="rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-xs font-semibold text-white outline-none focus:border-violet-400/60 disabled:opacity-50 cursor-pointer"
                      >
                        <option value="PLACED">Order Placed</option>
                        <option value="IN_PRINTING">In Printing</option>
                        <option value="SHIPPED">Dispatched</option>
                        <option value="DELIVERED">Delivered</option>
                        <option value="CANCELLED">Cancelled</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleExpand(order.id)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-zinc-300 hover:bg-white/10 hover:text-white transition"
                    >
                      <span>{isExpanded ? "Hide" : "View"} Artwork & Print Specs ({items.length})</span>
                      {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                  </div>
                </div>

                {/* Expanded Artwork & DTF Print Specs Drawer */}
                {isExpanded && (
                  <div className="border-t border-white/10 bg-black/35 p-5 space-y-4">
                    {items.map((item, idx) => {
                      const cfg = parseDtfConfig(item.printConfigJson);
                      const dtfBadge = getDtfBadge(item.dtfStatus);
                      const origUrl = isHttpUrl(item.originalAssetUrl)
                        ? item.originalAssetUrl
                        : isHttpUrl(cfg?.originalAssetUrl)
                        ? cfg.originalAssetUrl
                        : isHttpUrl(item.previewRenderUrl)
                        ? item.previewRenderUrl
                        : null;
                      const processedUrl = isHttpUrl(item.dtfDownloadUrl) ? item.dtfDownloadUrl : null;
                      const fileSizeLabel = formatBytes(item.fileSizeBytes);

                      return (
                        <div
                          key={item.itemId || idx}
                          className="rounded-xl border border-white/10 bg-[#121215] p-4 space-y-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-sm font-bold text-white">
                                Item #{idx + 1} · {item.productName || "Custom Apparel"}
                              </div>
                              <div className="mt-0.5 text-xs text-zinc-400">
                                {item.color || cfg?.color || "—"} · Size {item.size || cfg?.size || "—"} · Qty {item.quantity} · {money(item.unitPrice)}
                              </div>
                            </div>
                            <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${dtfBadge.cls}`}>
                              {dtfBadge.label}
                              {fileSizeLabel ? ` · ${fileSizeLabel}` : ""}
                            </span>
                          </div>

                          {/* DTF Recipe Details */}
                          {cfg && (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
                              <div className="rounded-lg bg-black/40 border border-white/5 px-3 py-2">
                                <span className="block text-[9px] uppercase text-zinc-500">Sheet / Width</span>
                                <span className="text-white font-semibold">
                                  {cfg.sheetPreset || "A3"}{cfg.printWidthInches ? ` · ${cfg.printWidthInches}″` : ""}
                                </span>
                              </div>
                              <div className="rounded-lg bg-black/40 border border-white/5 px-3 py-2">
                                <span className="block text-[9px] uppercase text-zinc-500">Collar Offset</span>
                                <span className="text-white font-semibold">
                                  {cfg.collarDistanceInches != null ? `${cfg.collarDistanceInches}″ below seam` : "—"}
                                </span>
                              </div>
                              <div className="rounded-lg bg-black/40 border border-white/5 px-3 py-2">
                                <span className="block text-[9px] uppercase text-zinc-500">BG Knockout</span>
                                <span className="text-white font-semibold">
                                  {cfg.stripSensitivity > 0 ? `${String(cfg.stripColorHex || "").toUpperCase()} (${cfg.stripSensitivity}%)` : "Solid (0%)"}
                                </span>
                              </div>
                              <div className="rounded-lg bg-black/40 border border-white/5 px-3 py-2">
                                <span className="block text-[9px] uppercase text-zinc-500">Halftone</span>
                                <span className="text-white font-semibold">
                                  {cfg.halftoneDensity ? `${cfg.halftoneDensity}%` : "Crisp (0%)"}
                                </span>
                              </div>
                            </div>
                          )}

                          {item.dtfErrorMessage && (
                            <div className="rounded-lg border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-300">
                              DTF Render Note: {item.dtfErrorMessage}
                            </div>
                          )}

                          {/* Side-by-side Original vs 300 DPI Print File */}
                          <div className="grid gap-3 sm:grid-cols-2">
                            {/* Actual / Original */}
                            <div className="rounded-xl border border-white/10 bg-black/40 p-3 flex flex-col justify-between gap-3">
                              <div>
                                <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                                  Actual / Original Artwork
                                </div>
                                <div className="h-36 rounded-lg bg-zinc-950 border border-white/5 flex items-center justify-center overflow-hidden">
                                  {origUrl ? (
                                    <img src={origUrl} alt="Original Artwork" className="h-full w-full object-contain p-1.5" />
                                  ) : (
                                    <span className="text-[11px] text-zinc-600">No artwork URL recorded</span>
                                  )}
                                </div>
                              </div>
                              {origUrl && (
                                <a
                                  href={origUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15 transition"
                                >
                                  <ExternalLink size={13} />
                                  <span>Open / Download Original</span>
                                </a>
                              )}
                            </div>

                            {/* Processed 300 DPI PNG */}
                            <div className="rounded-xl border border-emerald-500/20 bg-black/40 p-3 flex flex-col justify-between gap-3">
                              <div>
                                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 mb-2">
                                  Processed 300 DPI Print PNG
                                </div>
                                <div
                                  className="h-36 rounded-lg border border-white/5 flex items-center justify-center overflow-hidden"
                                  style={{ backgroundImage: "conic-gradient(#1f1f23 25%,#121215 0 50%,#1f1f23 0 75%,#121215 0)", backgroundSize: "14px 14px" }}
                                >
                                  {processedUrl ? (
                                    <img src={processedUrl} alt="Processed 300 DPI Print" className="h-full w-full object-contain p-1.5" />
                                  ) : (
                                    <span className="text-[11px] text-zinc-500">
                                      {item.dtfStatus === "PROCESSING" ? "Processing 300 DPI PNG…" : "Not generated yet"}
                                    </span>
                                  )}
                                </div>
                              </div>
                              {processedUrl && (
                                <a
                                  href={processedUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-bold text-black hover:bg-zinc-200 transition"
                                >
                                  <Download size={13} />
                                  <span>Download 300 DPI PNG</span>
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
