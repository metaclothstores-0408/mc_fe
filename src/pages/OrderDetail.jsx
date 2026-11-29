import { Link, useParams } from "react-router-dom";
import { Check, ChevronLeft, Clock3, PackageCheck, Printer, Truck, ExternalLink, MapPin } from "lucide-react";
import { getAccessToken, getOrders, money } from "../lib/storage";
import { api } from "../lib/api";
import { useEffect, useMemo, useState } from "react";

const stages = [
  ["PLACED", "Order Placed", Clock3],
  ["IN_PRINTING", "Tirupur DTF Print", Printer],
  ["SHIPPED", "Dispatched Courier", Truck],
  ["DELIVERED", "Delivered", PackageCheck]
];

function parseItem(item) {
  let name = item.name || "SHADE 01 Custom Apparel";
  let color = item.color || "";
  let size = item.size || "";
  let image = item.image || item.previewRenderUrl || "";
  let printDesc = "";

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
      if (cfg.dtf_print_parameters?.print_placement) {
        printDesc = cfg.dtf_print_parameters.print_placement;
      }
    } catch (_) {}
  }

  if (!image) {
    image = "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=800";
  }

  const quantity = item.quantity || 1;
  const unitPrice = item.price || item.unitPrice || 0;

  return { name, color, size, image, printDesc, quantity, unitPrice };
}

export default function OrderDetail() {
  const { id } = useParams();
  const localOrder = useMemo(() => {
    return getOrders().find(
      (o) => String(o.id) === String(id) || String(o.orderNumber || "").toUpperCase() === String(id || "").toUpperCase()
    );
  }, [id]);

  const [liveOrder, setLiveOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const token = getAccessToken();

    async function load() {
      setLoading(true);

      // 1. Try public tracking lookup first (works for both guest & signed in users)
      try {
        const trackRes = await api.trackOrder(id);
        if (!cancelled && trackRes && (trackRes.orderNumber || trackRes.id)) {
          setLiveOrder((prev) => ({
            ...(prev || localOrder || {}),
            status: trackRes.status,
            orderNumber: trackRes.orderNumber,
            timeline: trackRes.timeline,
            shippingName: trackRes.shippingName,
            city: trackRes.city,
            totalAmount: trackRes.totalAmount,
            estimatedDelivery: trackRes.estimatedDelivery,
            courierPartner: trackRes.courierPartner,
            awbNumber: trackRes.awbNumber,
          }));
        }
      } catch (_) {}

      // 2. If signed in, query full authenticated orders for items & full delivery specs
      if (token) {
        try {
          const all = await api.myOrders();
          if (!cancelled && Array.isArray(all)) {
            const found = all.find(
              (o) => String(o.id) === String(id) || String(o.orderNumber || "").toUpperCase() === String(id || "").toUpperCase()
            );
            if (found) {
              setLiveOrder((prev) => ({ ...(prev || {}), ...found }));
            }
          }
        } catch (_) {}
      }

      if (!cancelled) setLoading(false);
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [id, localOrder]);

  const order = liveOrder || localOrder;

  if (loading && !order) {
    return (
      <div className="mc-container min-h-[60vh] py-16">
        <div className="flex animate-pulse flex-col gap-6">
          <div className="h-4 w-28 rounded bg-white/10" />
          <div className="h-10 w-64 rounded-xl bg-white/10" />
          <div className="h-48 rounded-2xl bg-white/5" />
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="h-64 rounded-2xl bg-white/5" />
            <div className="h-64 rounded-2xl bg-white/5" />
          </div>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mc-container py-20 text-center">
        <h1 className="text-2xl font-bold text-white">Order not found.</h1>
        <p className="mt-2 text-sm text-zinc-400">
          The requested order ID could not be retrieved from your session.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/orders" className="rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20">
            Back to Orders
          </Link>
          <Link to="/track" className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-black hover:bg-zinc-200">
            Track via Courier
          </Link>
        </div>
      </div>
    );
  }

  const status = (order.status || order.orderStatus || "PLACED").toUpperCase();
  const current = stages.findIndex((s) => s[0] === status);
  const effectiveCurrent = current >= 0 ? current : 0;

  const shippingName = order.shipping?.name || order.shippingName || "Customer";
  const shippingAddress = order.shipping?.address || order.shippingAddressLine || "—";
  const shippingLandmark = order.shipping?.landmark || "";
  const shippingCity = order.shipping?.city || order.city || "—";
  const shippingState = order.shipping?.state || "";
  const shippingPostal = order.shipping?.postalCode || order.postalCode || "—";
  const shippingPhone = order.shipping?.phone || order.shippingPhone || "—";
  const rawItems = order.items || [];

  return (
    <div className="mc-container py-10 sm:py-14">
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link to="/orders" className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400 hover:text-white">
          <ChevronLeft size={16} /> All Orders
        </Link>
        <Link
          to={`/track?query=${order.orderNumber || order.id}`}
          className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-zinc-300 transition hover:border-white/20 hover:bg-white/10 hover:text-white"
        >
          <Truck size={14} className="text-zinc-400" />
          <span>Live Tracking & Logistics</span>
          <ExternalLink size={12} className="text-zinc-500" />
        </Link>
      </div>

      {/* Order Header Title */}
      <div className="mt-7 flex flex-col justify-between gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium uppercase tracking-[.25em] text-zinc-500">Official Receipt</p>
          <h1 className="mt-1 font-mono text-3xl font-black tracking-tight text-white sm:text-4xl">
            {order.orderNumber || `MC-${order.id}`}
          </h1>
        </div>
        <div className="text-xs text-zinc-400 sm:text-right">
          <div>Ordered: {order.createdAt ? new Date(order.createdAt).toLocaleString("en-IN") : "Recent"}</div>
          <div className="mt-1 text-[11px] text-zinc-500">Fulfilled from Tirupur Atelier Hub</div>
        </div>
      </div>

      {/* Fulfillment Status Progress Stepper */}
      <div className="mt-8 rounded-2xl border border-white/10 bg-[#121214] p-5 sm:p-8">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Production & Dispatch Timeline</h2>
        <div className="mt-8 grid gap-5 sm:grid-cols-4">
          {stages.map(([key, label, Icon], i) => (
            <div key={key} className="relative">
              <div className={`flex items-center gap-3 ${i <= effectiveCurrent ? "text-white" : "text-zinc-600"}`}>
                <div
                  className={`grid h-11 w-11 place-items-center rounded-xl border transition ${
                    i < effectiveCurrent
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                      : i === effectiveCurrent
                      ? "border-white/30 bg-white text-black shadow-lg shadow-white/10"
                      : "border-white/5 bg-white/5 text-zinc-600"
                  }`}
                >
                  {i < effectiveCurrent ? <Check size={18} /> : <Icon size={18} />}
                </div>
                <div>
                  <div className="text-sm font-bold">{label}</div>
                  <div className="text-[11px] text-zinc-500">
                    {i < effectiveCurrent ? "Completed" : i === effectiveCurrent ? "In Progress" : "Pending"}
                  </div>
                </div>
              </div>
              {i < 3 && (
                <div
                  className={`my-3 h-0.5 sm:absolute sm:left-12 sm:right-[-16px] sm:top-5 sm:my-0 ${
                    i < effectiveCurrent ? "bg-emerald-500/60" : "bg-white/10"
                  }`}
                />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Order Content Grid */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* Purchased Items List */}
        <div className="rounded-2xl border border-white/10 bg-[#121214] p-6">
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Garment Items ({rawItems.length})</h2>
          <div className="mt-5 space-y-4">
            {rawItems.map((raw, idx) => {
              const item = parseItem(raw);
              return (
                <div key={raw.id || idx} className="flex gap-4 rounded-xl border border-white/5 bg-black/30 p-3 sm:p-4">
                  <div className="h-20 w-16 flex-shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black/60 sm:h-24 sm:w-20">
                    <img
                      src={item.image}
                      className="h-full w-full object-contain p-1"
                      alt={item.name}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-white sm:text-base">{item.name}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                      {item.color && <span>{item.color}</span>}
                      {item.size && <span>· Size {item.size}</span>}
                      <span>· Qty {item.quantity}</span>
                    </div>
                    {item.printDesc && (
                      <div className="mt-1.5 text-xs text-violet-300">
                        {item.printDesc}
                      </div>
                    )}
                  </div>
                  <div className="text-right text-sm font-extrabold text-white">
                    {money(item.unitPrice * item.quantity)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Shipping Destination & Cost Breakdown */}
        <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#121214] p-6">
          <div>
            <div className="flex items-center gap-2">
              <MapPin size={15} className="text-zinc-400" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Delivery Destination</h2>
            </div>
            <div className="mt-4 rounded-xl border border-white/5 bg-black/30 p-4 text-sm leading-relaxed text-zinc-300">
              <div className="font-bold text-white">{shippingName}</div>
              <div className="mt-1 text-zinc-400">{shippingAddress}</div>
              {shippingLandmark && (
                <div className="text-xs text-zinc-500">Landmark: {shippingLandmark}</div>
              )}
              <div className="text-zinc-400">
                {shippingCity} {shippingState ? `, ${shippingState}` : ""} — {shippingPostal}
              </div>
              <div className="mt-2 text-xs text-zinc-500 font-mono">Contact: {shippingPhone}</div>
            </div>
          </div>

          <div className="mt-6 border-t border-white/10 pt-5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Subtotal</span>
              <span>{money(order.totalAmount)}</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-zinc-400">
              <span>Standard Express Shipping</span>
              <span className="text-emerald-400 font-semibold">FREE</span>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-4 text-lg font-black text-white">
              <span>Total Paid</span>
              <span>{money(order.totalAmount)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
