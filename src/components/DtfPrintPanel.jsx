import { useMemo, useState, useEffect } from "react";
import { ChevronDown, ChevronUp, Download, Loader2, Sliders, Sparkles, UploadCloud, X } from "lucide-react";
import { DTF_PRESETS, SHEET_PRESETS, computePrintWidthInches, hexToHue, hueToHex, validateHex } from "../lib/dtfProcessor";
import { api } from "../lib/api";
import { getUser } from "../lib/storage";

export default function DtfPrintPanel(p) {
  const user = getUser();
  const hue = useMemo(() => hexToHue(p.value.stripColorHex || "#ffffff"), [p.value.stripColorHex]);
  const valid = validateHex(p.value.stripColorHex);
  const upd = (o) => p.onChange(Object.assign({}, p.value, o));
  const scale = p.value.printScale ?? 1;
  const sheetId = p.value.selectedSheetPreset || "A3";
  const sheet = SHEET_PRESETS[sheetId] || SHEET_PRESETS.A3;
  const wIn = computePrintWidthInches(sheetId, scale);

  // Collapsible quality settings — stay clean & collapsed by default unless user explicitly opens them
  const [isExpanded, setIsExpanded] = useState(() => !!p.value?.isAdvancedExpanded);

  useEffect(() => {
    if (p.value?.isAdvancedExpanded !== undefined) {
      setIsExpanded(!!p.value.isAdvancedExpanded);
    }
  }, [p.value?.isAdvancedExpanded]);

  // Download state
  const [downloading, setDownloading] = useState(false);
  const [downErr, setDownErr] = useState("");

  async function handleDownload() {
    if (p.isGuest) {
      p.onRequireAuth?.("Download Production DTF");
      return;
    }
    if (!p.hasSource) { setDownErr("Upload an image first."); return; }
    const maybeBlob = String(p.rawSourceUrl || "");
    if (maybeBlob.startsWith("blob:") && !p.uploadedDataUrl && !p.previewDataUrl) {
      setDownErr("Please re-upload the file to generate high-resolution PNG.");
      return;
    }
    setDownErr(""); setDownloading(true);
    try {
      const srcCandidate = p.rawSourceUrl || p.uploadedDataUrl || p.previewDataUrl || p.previewUrl || null;
      const effectiveSource = (srcCandidate && String(srcCandidate).startsWith("blob:")) 
        ? (p.uploadedDataUrl || p.previewDataUrl || p.previewUrl || srcCandidate) 
        : srcCandidate;

      const rawBase = (p.activeFileName || p.sourceLabel || "dtf_print")
        .replace(/\.[^/.]+$/, "")
        .replace(/_dtf_output.*$/i, "")
        .replace(/_print_ready.*$/i, "")
        .replace(/^B&D\s*/i, "")
        .replace(/^SHADE\s*01\s*/i, "")
        .replace(/\s+/g, "_");
      const cleanBase = rawBase.replace(/[^a-zA-Z0-9_\-\.]/g, "_") || "dtf_print";

      const payload = {
        original_asset_url: effectiveSource,
        original_filename: `${cleanBase}.png`,
        dtf_print_parameters: {
          original_filename: `${cleanBase}.png`,
          selected_sheet_preset: sheetId,
          print_width_inches: wIn,
          strip_color_hex: p.value.stripColorHex,
          strip_sensitivity: p.value.stripSensitivity,
          halftone_density: p.value.halftoneDensity,
          print_scale: scale,
          sheet_width_inches: sheet.widthInches,
          sheet_height_inches: sheet.heightInches,
          preview_data_url: p.previewDataUrl || p.previewUrl || null,
          original_asset_url: p.uploadedDataUrl || p.rawSourceUrl || null,
          collar_distance_inches: p.value.collarDistanceInches ?? 2.5,
          print_placement: `Back DTF Centered · ${(p.value.collarDistanceInches ?? 2.5).toFixed(1)}″ below collar seam`
        }
      };
      const blob = await api.downloadDtfPng(payload);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; 
      a.download = `${cleanBase}_dtf_300dpi.png`;
      document.body.appendChild(a); 
      a.click(); 
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e) { 
      setDownErr(e.message || "Download failed"); 
    } finally { 
      setDownloading(false); 
    }
  }

  return (
    <section className="mc-card overflow-hidden">
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.02] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-white/10 text-[10px] font-bold text-white">DTF</span>
          <div>
            <h2 className="text-sm font-semibold leading-none text-white">Custom Graphic Upload</h2>
            <p className="mt-1 text-[11px] text-zinc-500">Oversized back DTF transfer · Tirupur press</p>
          </div>
        </div>
        <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] font-medium text-zinc-300">
          300 DPI LOSSLESS
        </span>
      </div>

      <div className="space-y-4 p-5">
        {/* Upload State / Dropzone */}
        {!p.uploadedUrl ? (
          <label className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-white/[0.02] p-6 text-center cursor-pointer hover:border-white/40 hover:bg-white/[0.04] transition group">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/5 text-zinc-400 group-hover:text-white group-hover:bg-white/10 transition mb-2">
              <UploadCloud size={20} />
            </div>
            <span className="text-xs font-semibold text-white">Upload Your Artwork or Brand Logo</span>
            <span className="text-[11px] text-zinc-500 mt-1">PNG, JPG, or WEBP · Automatic transparent background knockout</span>
            <input 
              type="file" 
              accept="image/png,image/jpeg,image/webp" 
              className="hidden" 
              onChange={e => {
                if (p.isGuest) {
                  e.target.value = "";
                  p.onRequireAuth?.("Upload Artwork");
                  return;
                }
                const f = e.target.files && e.target.files[0];
                if (f) p.onUpload(f);
                e.target.value = "";
              }} 
            />
          </label>
        ) : (
          <div className="rounded-xl border border-white/15 bg-white/[0.03] p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-12 w-12 shrink-0 rounded-lg border border-white/10 bg-zinc-900 overflow-hidden flex items-center justify-center"
                   style={{ backgroundImage: "conic-gradient(#27272a 25%,transparent 0 50%,#27272a 0 75%,transparent 0)", backgroundSize: "8px 8px" }}>
                <img src={p.previewUrl || p.uploadedUrl} alt="uploaded" className="h-full w-full object-contain" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate max-w-[170px]">
                  {p.sourceLabel || "custom_graphic.png"}
                </div>
                <div className="text-[11px] text-emerald-400 flex items-center gap-1.5 mt-0.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Mapped to Back DTF (A3)</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              {p.onOpenCrop && (
                <button
                  type="button"
                  onClick={p.onOpenCrop}
                  className="text-xs font-medium text-zinc-300 hover:text-white underline decoration-white/20 underline-offset-4"
                  title="Adjust 1:1 Boxy Framing"
                >
                  Adjust Crop
                </button>
              )}
              <label className="cursor-pointer text-xs font-medium text-zinc-300 hover:text-white underline decoration-white/20 underline-offset-4">
                Replace
                <input 
                  type="file" 
                  accept="image/png,image/jpeg,image/webp" 
                  className="hidden" 
                  onChange={e => {
                    const f = e.target.files && e.target.files[0];
                    if (f) p.onUpload(f);
                    e.target.value = "";
                  }} 
                />
              </label>
              <button 
                type="button" 
                onClick={p.onClearUpload} 
                aria-label="Remove uploaded image" 
                className="grid h-7 w-7 place-items-center rounded-lg border border-white/10 text-zinc-400 hover:text-white hover:bg-white/10"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {/* 1-Click Smart Print Presets */}
        {p.hasSource && (
          <div className="rounded-xl border border-white/15 bg-white/[0.03] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles size={13} className="text-sky-400" />
                <span className="text-xs font-semibold text-white">Smart DTF Presets</span>
              </div>
              {p.activeGarmentName && (
                <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-mono text-zinc-400">
                  {p.activeGarmentName}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
              {DTF_PRESETS.map((preset) => {
                const isActive = (p.value.activePreset || "auto") === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.description}
                    onClick={() => {
                      if (preset.id === "auto") {
                        p.onRunAutoPreset?.();
                      } else if (preset.id === "vintage") {
                        upd({
                          stripSensitivity: preset.stripSensitivity,
                          halftoneDensity: preset.halftoneDensity,
                          activePreset: preset.id,
                          manualOverride: true,
                          presetReason: "Vintage distressed halftone softness applied"
                        });
                      } else if (preset.id === "solid") {
                        upd({
                          stripSensitivity: 0,
                          halftoneDensity: 0,
                          activePreset: preset.id,
                          manualOverride: true,
                          presetReason: "No background knockout — crisp solid edges preserved"
                        });
                      } else {
                        upd({
                          stripColorHex: preset.stripColorHex,
                          stripSensitivity: preset.stripSensitivity,
                          halftoneDensity: preset.halftoneDensity,
                          activePreset: preset.id,
                          manualOverride: true,
                          presetReason: preset.description
                        });
                      }
                    }}
                    className={`rounded-lg py-1.5 px-1 text-[10px] font-semibold leading-tight transition text-center ${
                      isActive
                        ? "bg-white text-black font-bold shadow-sm"
                        : "bg-white/5 text-zinc-300 hover:text-white hover:bg-white/10 border border-white/10"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="rounded-lg bg-black/40 border border-white/5 px-2.5 py-1.5 text-[10px] font-mono text-zinc-400 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
              <span>
                {p.value.stripSensitivity > 0
                  ? `BG ${String(p.value.stripColorHex || "#000000").toUpperCase()} (${p.value.stripSensitivity}%)`
                  : "BG Keep Solid (0%)"}
                {" · "}
                {p.value.halftoneDensity > 0
                  ? `Halftone ${p.value.halftoneDensity}%`
                  : "Crisp Ink"}
              </span>
              {p.value.presetReason && (
                <span className="text-emerald-400/90 truncate max-w-full">{p.value.presetReason}</span>
              )}
            </div>
          </div>
        )}

        {/* DTF Print Size (Synced live with interactive 3D corner resize) */}
        {p.hasSource && (
          <div className="rounded-xl border border-white/15 bg-white/[0.03] p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="grid h-5 w-5 place-items-center rounded bg-sky-500/15 text-sky-400 text-[10px] font-mono">⤢</span>
                <span className="text-xs font-semibold text-white">Print Size</span>
              </div>
              <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] font-bold text-sky-300">
                {wIn.toFixed(1)}″ wide · {Math.round(scale * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.0}
              step={0.05}
              value={scale}
              onChange={(e) => upd({ printScale: Number(e.target.value) })}
              className="h-1.5 w-full appearance-none rounded-full bg-white/10 accent-sky-400 cursor-pointer"
            />
            <p className="text-[10px] text-zinc-500 font-mono">
              Tip: Click the artwork on the 3D tee to drag-resize corners & move live.
            </p>
          </div>
        )}

        {/* DTF Print Placement / Distance from Collar */}
        {p.hasSource && (
          <div className="rounded-xl border border-white/15 bg-white/[0.03] p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="grid h-5 w-5 place-items-center rounded bg-white/10 text-zinc-300 text-[10px] font-mono">↕</span>
                <span className="text-xs font-semibold text-white">Vertical Print Placement</span>
              </div>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-400">
                {(p.value.collarDistanceInches ?? 2.5).toFixed(1)}″ from collar
              </span>
            </div>

            {/* Quick Placement Presets */}
            <div className="grid grid-cols-4 gap-1.5">
              {[
                { label: "2.0″ High", val: 2.0 },
                { label: "2.5″ Std", val: 2.5 },
                { label: "3.5″ Mid", val: 3.5 },
                { label: "4.5″ Drop", val: 4.5 }
              ].map(preset => {
                const active = Math.abs((p.value.collarDistanceInches ?? 2.5) - preset.val) < 0.15;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => upd({ collarDistanceInches: preset.val })}
                    className={`rounded-lg py-1.5 px-1 text-[10px] font-medium transition text-center ${
                      active
                        ? "bg-white text-black font-bold shadow-sm"
                        : "bg-white/5 text-zinc-400 hover:text-white hover:bg-white/10 border border-white/5"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Precision Slider */}
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-zinc-500 font-mono">
                <span>Higher (1.5″)</span>
                <span>Standard (2.5″)</span>
                <span>Lower (5.5″)</span>
              </div>
              <input
                type="range"
                min={1.5}
                max={5.5}
                step={0.25}
                value={p.value.collarDistanceInches ?? 2.5}
                onChange={e => upd({ collarDistanceInches: Number(e.target.value) })}
                className="h-1.5 w-full appearance-none rounded-full bg-white/10 accent-white cursor-pointer"
              />
            </div>
            <p className="text-[10px] text-zinc-500 font-mono">
              * Exact placement distance is calibrated for Tirupur DTF heat-press alignment.
            </p>
          </div>
        )}

        {/* Save Version Banner */}
        {p.hasSource && p.onSaveVersion && (
          <div className="flex items-center justify-between rounded-xl border border-white/15 bg-white/[0.04] p-3 text-xs">
            <div className="min-w-0 pr-2">
              <span className="block font-semibold text-white">Save Current DTF Version</span>
              <span className="block text-[11px] font-mono text-zinc-400 truncate mt-0.5">
                {p.suggestedVersionName || "Auto-tracked with date & time"}
              </span>
            </div>
            <button
              type="button"
              onClick={p.onSaveVersion}
              disabled={p.isSavingVersion}
              className="shrink-0 flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white text-black hover:bg-zinc-200 text-xs font-bold transition shadow-sm disabled:opacity-50"
            >
              <span>{p.isSavingVersion ? "Saving…" : "Save Version"}</span>
            </button>
          </div>
        )}

        {/* Collapsible Fine-Tuning Controls (CLOSED BY DEFAULT) */}
        {p.hasSource && (
          <div className="rounded-xl border border-white/10 overflow-hidden bg-black/30">
            <button
              type="button"
              onClick={() => {
                const next = !isExpanded;
                setIsExpanded(next);
                upd({ isAdvancedExpanded: next });
              }}
              className="w-full flex items-center justify-between px-4 py-3 text-left text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/5 transition"
            >
              <span className="flex items-center gap-2">
                <Sliders size={14} className="text-zinc-400" />
                <span>Advanced Print Quality Controls</span>
              </span>
              <span className="flex items-center gap-1 text-[11px] font-mono text-zinc-500">
                {isExpanded ? <>Collapse <ChevronUp size={14}/></> : <>Expand <ChevronDown size={14}/></>}
              </span>
            </button>

            {isExpanded && (
              <div className="border-t border-white/10 bg-[#101014] p-4 space-y-4">
                {/* Sheet Size */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-300">Transfer Sheet Size</label>
                  <select 
                    value={sheetId} 
                    onChange={e => upd({ selectedSheetPreset: e.target.value })} 
                    className="mc-input w-full"
                  >
                    <option value="A3">A3 Sheet (11.7″ × 16.5″) — High-Impact Chest Statement</option>
                    <option value="A4">A4 Sheet (8.3″ × 11.7″) — Subtle Standard Print</option>
                  </select>
                </div>

                {/* Remove Background Color */}
                <div>
                  <div className="mb-1.5 flex justify-between text-xs font-semibold text-zinc-300">
                    <span>Background Knockout Color</span>
                    <span className="font-mono text-zinc-400">{valid ? p.value.stripColorHex : "#ffffff"}</span>
                  </div>
                  <div className="flex gap-2 mb-2">
                    <button 
                      type="button" 
                      onClick={() => upd({ stripColorHex: "#ffffff", activePreset: "custom", manualOverride: true, presetReason: "Manual white knockout" })} 
                      className={`flex-1 rounded-lg border py-1.5 text-xs font-medium transition ${p.value.stripColorHex === "#ffffff" ? "border-white bg-white/15 text-white" : "border-white/10 text-zinc-400"}`}
                    >
                      White (#FFF)
                    </button>
                    <button 
                      type="button" 
                      onClick={() => upd({ stripColorHex: "#000000", activePreset: "custom", manualOverride: true, presetReason: "Manual black knockout" })} 
                      className={`flex-1 rounded-lg border py-1.5 text-xs font-medium transition ${p.value.stripColorHex === "#000000" ? "border-white bg-white/15 text-white" : "border-white/10 text-zinc-400"}`}
                    >
                      Black (#000)
                    </button>
                  </div>
                  <input 
                    type="range" 
                    min={0} 
                    max={360} 
                    value={hue} 
                    onChange={e => upd({ stripColorHex: hueToHex(Number(e.target.value)), activePreset: "custom", manualOverride: true, presetReason: "Custom hue knockout" })} 
                    className="h-2 w-full appearance-none rounded-full cursor-pointer" 
                    style={{ background: "linear-gradient(90deg,#ff0000 0%,#ffff00 17%,#00ff00 33%,#00ffff 50%,#0000ff 67%,#ff00ff 83%,#ff0000 100%)" }} 
                  />
                </div>

                {/* Knockout Sensitivity */}
                <div>
                  <div className="mb-1 flex justify-between text-xs font-semibold text-zinc-300">
                    <span>Knockout Sensitivity</span>
                    <span className="font-mono text-zinc-400">{p.value.stripSensitivity}%</span>
                  </div>
                  <input 
                    type="range" 
                    min={0} 
                    max={100} 
                    step={1} 
                    value={p.value.stripSensitivity} 
                    onChange={e => upd({ stripSensitivity: Number(e.target.value), activePreset: "custom", manualOverride: true, presetReason: "Custom knockout sensitivity" })} 
                    className="h-1 w-full appearance-none rounded-full bg-white/10 accent-white" 
                  />
                </div>

                {/* Halftone / Softness */}
                <div>
                  <div className="mb-1 flex justify-between text-xs font-semibold text-zinc-300">
                    <span>Vintage Halftone Softness</span>
                    <span className="font-mono text-zinc-400">{p.value.halftoneDensity === 0 ? "Crisp (0%)" : `${p.value.halftoneDensity}%`}</span>
                  </div>
                  <input 
                    type="range" 
                    min={0} 
                    max={100} 
                    step={1} 
                    value={p.value.halftoneDensity} 
                    onChange={e => upd({ halftoneDensity: Number(e.target.value), activePreset: "custom", manualOverride: true, presetReason: "Custom halftone softness" })} 
                    className="h-1 w-full appearance-none rounded-full bg-white/10 accent-white" 
                  />
                </div>

                {/* Download Button (Admin Only) */}
                {user?.role === "ADMIN" && (
                  <div className="pt-2 border-t border-white/10">
                    <button 
                      type="button" 
                      onClick={handleDownload} 
                      disabled={downloading} 
                      className="w-full flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20 transition disabled:opacity-50"
                    >
                      {downloading ? (
                        <><Loader2 size={15} className="animate-spin" /> Generating 300 DPI PNG…</>
                      ) : (
                        <><Download size={15} /> Download Production DTF (300 DPI - Admin)</>
                      )}
                    </button>
                    {downErr && <p className="mt-2 text-[11px] text-red-400">{downErr}</p>}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
