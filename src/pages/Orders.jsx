import { Link } from "react-router-dom";
import { 
  ChevronRight, 
  PackageOpen, 
  Printer, 
  Truck, 
  CheckCircle2, 
  Clock, 
  XCircle, 
  ExternalLink, 
  Sparkles,
  ShoppingBag,
  LogIn
} from "lucide-react";
import { getAccessToken, getOrders, money } from "../lib/storage";
import { api } from "../lib/api";
import { useEffect, useState } from "react";

function parseItemDetails(item) {
  let name = item.name || "Custom Heavyweight Apparel";
  let color = item.color || "";
  let size = item.size || "";
  let image = item.image || item.previewRenderUrl || "";
  let isCustom = Boolean(item.custom || item.printConfigJson);

  if (item.printConfigJson && typeof item.printConfigJson === "string") {
    try {
      const cfg = JSON.parse(item.printConfigJson);
      if (cfg.garmentType) {
        const gt = String(cfg.garmentType).toUpperCase();
        if (gt === "OVERSIZED") name = "SHADE 01 Oversized Boxy Tee";
        else if (gt === "ROUND_NECK") name = "SHADE 01 Heavyweight Classic Tee";
        else if (gt === "HOODIE") name = "SHADE 01 French Terry Boxy Hoodie";
        else if (gt === "ACID_WASH") name = "SHADE 01 Vintage Mineral Wash Tee";
      }
      if (cfg.color) color = cfg.color;
      if (cfg.size) size = cfg.size;
      if (!image && cfg.dtf_print_parameters?.preview_data_url) {
        image = cfg.dtf_print_parameters.preview_data_url;
      }
    } catch (_) {}
  }

  if (!image) {
    image = "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=800";
  }

  const quantity = item.quantity || 1;
  const price = item.price || item.unitPrice || 0;

  return { name, color, size, image, isCustom, quantity, price };
}

function getStatusBadge(rawStatus) {
  const status = (rawStatus || "PLACED").toUpperCase();
  switch (status) {
    case "IN_PRINTING":
      return {
        label: "In Printing",
        sub: "Tirupur DTF Hub",
        icon: Printer,
        classes: "bg-indigo-500/10 text-indigo-400 border-indigo-500/30",
        dotColor: "bg-indigo-400",
      };
    case "SHIPPED":
      return {
        label: "Dispatched",
        sub: "In Transit",
        icon: Truck,
        classes: "bg-sky-500/10 text-sky-400 border-sky-500/30",
        dotColor: "bg-sky-400 animate-pulse",
      };
    case "DELIVERED":
      return {
        label: "Delivered",
        sub: "Signed & Received",
        icon: CheckCircle2,
        classes: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
        dotColor: "bg-emerald-400",
      };
    case "CANCELLED":
      return {
        label: "Cancelled",
        sub: "Refund Processed",
        icon: XCircle,
        classes: "bg-rose-500/10 text-rose-400 border-rose-500/30",
        dotColor: "bg-rose-400",
      };
    case "PLACED":
    default:
      return {
        label: "Order Placed",
        sub: "Queued for Print",
        icon: Clock,
        classes: "bg-amber-500/10 text-amber-300 border-amber-500/30",
        dotColor: "bg-amber-400",
      };
  }
}

export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);
  const token = getAccessToken();

  useEffect(() => {
    let cancelled = false;

    async function fetchOrders() {
      setLoading(true);
      setSessionExpired(false);

      if (token) {
        try {
          const res = await api.myOrders();
          if (cancelled) return;

          if (Array.isArray(res) && res.length > 0) {
            // Deduplicate & merge with any local un-synced guest orders
            const local = getOrders();
            const serverNumbers = new Set(res.map(o => o.orderNumber));
            const merged = [...res];
            for (const loc of local) {
              if (loc.orderNumber && !serverNumbers.has(loc.orderNumber)) {
                merged.push(loc);
              }
            }
            // Sort by createdAt descending
            merged.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
            setOrders(merged);
          } else {
            setOrders(getOrders());
          }
        } catch (err) {
          if (cancelled) return;
          console.warn("Orders fetch fallback:", err.message);
          if (err.message?.includes("Forbidden") || err.message?.includes("Unauthorized")) {
            setSessionExpired(true);
          }
          setOrders(getOrders());
        } finally {
          if (!cancelled) setLoading(false);
        }
      } else {
        // Guest user viewing locally cached orders
        setOrders(getOrders());
        setLoading(false);
      }
    }

    fetchOrders();

    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="mc-container min-h-[75vh] py-10 sm:py-14">
      {/* Top Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.25em] text-zinc-400">
            Account Wardrobe
          </p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-white sm:text-4xl">
            Your Orders
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/track"
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-medium text-zinc-300 transition hover:border-white/20 hover:bg-white/10 hover:text-white"
          >
            <Truck size={14} className="text-zinc-400" />
            <span>Track by Order ID / Phone</span>
          </Link>
          <Link
            to="/studio"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-black transition hover:bg-zinc-200"
          >
            <Sparkles size={14} />
            <span>Create New Art</span>
          </Link>
        </div>
      </div>

      {/* Session notice banner if expired */}
      {sessionExpired && (
        <div className="mt-6 flex flex-col items-start justify-between gap-3 rounded-2xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-200 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <span className="flex h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
            <span>Your previous login session timed out. Showing orders saved on this device.</span>
          </div>
          <Link
            to="/signin"
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400/20 px-3 py-1.5 text-xs font-semibold text-amber-300 transition hover:bg-amber-400/30"
          >
            <LogIn size={13} />
            <span>Sign in again</span>
          </Link>
        </div>
      )}

      {/* Loading Skeleton State */}
      {loading ? (
        <div className="mt-8 space-y-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="flex animate-pulse flex-col gap-5 rounded-2xl border border-white/10 bg-[#121214] p-5 sm:flex-row sm:items-center sm:p-6"
            >
              {/* Thumbnail skeleton */}
              <div className="h-24 w-20 flex-shrink-0 rounded-xl bg-white/10 sm:h-28 sm:w-24" />

              {/* Content skeleton */}
              <div className="min-w-0 flex-1 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="h-5 w-44 rounded-lg bg-white/10" />
                  <div className="h-5 w-24 rounded-full bg-white/5" />
                </div>
                <div className="h-4 w-32 rounded bg-white/5" />
                <div className="h-3 w-56 rounded bg-white/5" />
              </div>

              {/* Price & action skeleton */}
              <div className="flex items-center justify-between border-t border-white/5 pt-4 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
                <div className="h-6 w-20 rounded bg-white/10" />
                <div className="mt-2 h-4 w-28 rounded bg-white/5" />
              </div>
            </div>
          ))}
        </div>
      ) : orders.length === 0 ? (
        /* Empty State */
        <div className="mt-12 rounded-3xl border border-white/10 bg-[#121214]/60 py-20 text-center">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-white/5 text-zinc-500">
            <PackageOpen size={32} />
          </div>
          <h2 className="mt-5 text-xl font-bold text-white">No orders placed yet</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-zinc-400">
            Design your heavyweight graphic tee with high-density DTF printing from our Tirupur atelier.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/studio"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-bold text-black transition hover:bg-zinc-200"
            >
              <Sparkles size={14} />
              <span>Launch Studio</span>
            </Link>
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/10"
            >
              <ShoppingBag size={14} />
              <span>Browse Essentials</span>
            </Link>
          </div>
        </div>
      ) : (
        /* Visual Orders List */
        <div className="mt-8 space-y-4">
          {orders.map((o) => {
            const items = o.items || [];
            const primaryItem = items.length > 0 ? parseItemDetails(items[0]) : null;
            const extraCount = items.length > 1 ? items.length - 1 : 0;
            const badge = getStatusBadge(o.status || o.orderStatus);
            const StatusIcon = badge.icon;
            const dateStr = o.createdAt
              ? new Date(o.createdAt).toLocaleString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "Recent Order";

            return (
              <div
                key={o.id || o.orderNumber}
                className="group relative flex flex-col justify-between gap-5 rounded-2xl border border-white/10 bg-[#121214] p-5 transition-all duration-200 hover:border-white/20 hover:bg-[#161619] sm:flex-row sm:items-center sm:p-6"
              >
                {/* Left: Product Thumbnail & Badges */}
                <div className="flex items-center gap-4">
                  <div className="relative h-24 w-20 flex-shrink-0 overflow-hidden rounded-xl border border-white/10 bg-black/60 sm:h-28 sm:w-24">
                    <img
                      src={primaryItem?.image || "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=800"}
                      alt={primaryItem?.name || "Order Item"}
                      className="h-full w-full object-contain p-1 transition-transform duration-300 group-hover:scale-105"
                      loading="lazy"
                    />
                    {extraCount > 0 && (
                      <span className="absolute bottom-1 right-1 rounded-md bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-white shadow">
                        +{extraCount} more
                      </span>
                    )}
                  </div>

                  {/* Item Summary Details */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-base font-bold text-white sm:text-lg">
                        {primaryItem?.name || "SHADE 01 Custom Apparel"}
                      </h2>
                      {primaryItem?.isCustom && (
                        <span className="rounded-full bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold text-violet-300 border border-violet-500/20">
                          Custom DTF
                        </span>
                      )}
                    </div>

                    {/* Specs / Garment Details */}
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
                      {primaryItem?.color && (
                        <span className="flex items-center gap-1.5">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full border border-white/20"
                            style={{
                              backgroundColor:
                                primaryItem.color.toLowerCase().includes("black") || primaryItem.color.toLowerCase().includes("noir")
                                  ? "#111"
                                  : primaryItem.color.toLowerCase().includes("white")
                                  ? "#f4f4f5"
                                  : "#666",
                            }}
                          />
                          {primaryItem.color}
                        </span>
                      )}
                      {primaryItem?.size && <span>Size {primaryItem.size}</span>}
                      <span>Qty {primaryItem?.quantity || 1}</span>
                    </div>

                    {/* Meta info: Order Number & Timestamp */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono text-[11px] font-semibold tracking-wider text-zinc-300">
                        {o.orderNumber || `MC-${o.id}`}
                      </span>
                      <span className="text-zinc-600">·</span>
                      <span className="text-zinc-500">{dateStr}</span>
                    </div>
                  </div>
                </div>

                {/* Right: Status Pill, Price & Action Link */}
                <div className="flex flex-row items-center justify-between border-t border-white/5 pt-4 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
                  {/* Status Pill */}
                  <div className="flex flex-col sm:items-end">
                    <div
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${badge.classes}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${badge.dotColor}`} />
                      <StatusIcon size={13} />
                      <span>{badge.label}</span>
                    </div>
                    <span className="mt-1 hidden text-[10px] text-zinc-500 sm:inline-block">
                      {badge.sub}
                    </span>
                  </div>

                  {/* Price & Action button */}
                  <div className="flex items-center gap-3 sm:mt-4">
                    <div className="text-right">
                      <div className="text-base font-extrabold text-white sm:text-lg">
                        {money(o.totalAmount || primaryItem?.price || 0)}
                      </div>
                      <div className="text-[10px] text-zinc-500">
                        {items.length} {items.length === 1 ? "item" : "items"}
                      </div>
                    </div>

                    <Link
                      to={`/orders/${o.id || o.orderNumber}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-400 transition hover:border-white/30 hover:bg-white hover:text-black"
                      title="View Order Details"
                    >
                      <ChevronRight size={18} />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
