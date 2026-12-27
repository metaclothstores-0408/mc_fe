/**
 * DTF client-side preprocessing middleware.
 * Isolated pipeline: hidden canvas, no 3D disruption.
 *
 * Sheet presets — physical DTF frames (garment-size invariant at 300 DPI):
 *  A4 = 8.3×11.7" (2490×3510 px) pocket / small
 *  A3 = 11.7×16.5" (3510×4950 px) chest/back
 */
export const SHEET_PRESETS = {
  A4: { id: "A4", label: "A4 Sheet (Pocket / Small Print)", widthInches: 8.3, heightInches: 11.7, widthPx300: 2490, heightPx300: 3510 },
  A3: { id: "A3", label: "A3 Sheet (Standard Chest / Back Print)", widthInches: 11.7, heightInches: 16.5, widthPx300: 3510, heightPx300: 4950 },
};
export const DEFAULT_SHEET = "A3";
const DPI = 300;
export function getSheetPreset(id){ return SHEET_PRESETS[id] || SHEET_PRESETS[DEFAULT_SHEET]; }
/** Garment-size invariant: S–XXL press same physical transfer. occupancy=printScale/2 → 1.0 = 50% of sheet (A3→5.85"). */
export function computePrintWidthInches(sheetPresetId, printScale){
  const sh=getSheetPreset(sheetPresetId); const s=Math.max(0.4,Math.min(4.0,Number(printScale)||1));
  return Math.round(sh.widthInches * (s/2) * 100)/100;
}
export function computePixelDimsForSheet(sheetPresetId, printScale, srcW, srcH){
  const wIn=computePrintWidthInches(sheetPresetId,printScale); const wPx=Math.round(wIn*DPI);
  if(srcW&&srcH){ const asp=srcW/srcH; return { widthInches:wIn, widthPx:wPx, heightPx:Math.round(wPx/asp), dpi:DPI }; }
  return { widthInches:wIn, widthPx:wPx, heightPx:null, dpi:DPI };
}
export function inchesToPixels(inches){ return Math.round(Number(inches)*DPI); }


function hexToRgb(hex) {
  if (!hex || typeof hex !== "string") return null;
  let h = hex.trim().replace(/^#/, "");
  if (h.length === 3) h = h.split("").map(function(c){return c+c;}).join("");
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return { r: parseInt(h.slice(0,2),16), g: parseInt(h.slice(2,4),16), b: parseInt(h.slice(4,6),16) };
}
function colorDistance(r1,g1,b1,r2,g2,b2){
  var dr=r1-r2,dg=g1-g2,db=b1-b2;
  return Math.sqrt(dr*dr+dg*dg+db*db);
}
export function hueToHex(hue){
  var h=((hue%360)+360)%360;
  var c=1,x=c*(1-Math.abs(((h/60)%2)-1)),m=-0.5;
  var r=0,g=0,b=0;
  if(h<60){r=c;g=x;} else if(h<120){r=x;g=c;} else if(h<180){g=c;b=x;}
  else if(h<240){g=x;b=c;} else if(h<300){r=x;b=c;} else {r=c;b=x;}
  function toHex(v){return Math.round((v+m)*255).toString(16).padStart(2,"0");}
  return "#"+toHex(r)+toHex(g)+toHex(b);
}
export function hexToHue(hex){
  var rgb=hexToRgb(hex); if(!rgb) return 0;
  var r=rgb.r/255,g=rgb.g/255,b=rgb.b/255;
  var max=Math.max(r,g,b),min=Math.min(r,g,b);
  if(max===min) return 0;
  var d=max-min,h=0;
  if(max===r) h=((g-b)/d)%6; else if(max===g) h=(b-r)/d+2; else h=(r-g)/d+4;
  h*=60; if(h<0) h+=360; return Math.round(h);
}
function loadImage(url){
  return new Promise(function(resolve,reject){
    if(url.indexOf("data:")===0){
      var img=new Image();
      img.onload=function(){resolve({img:img,revoke:null});};
      img.onerror=reject; img.src=url; return;
    }
    fetch(url,{mode:"cors"}).then(function(r){
      if(!r.ok) throw new Error("fetch "+r.status);
      return r.blob();
    }).then(function(blob){
      var objectUrl=URL.createObjectURL(blob);
      var img2=new Image();
      img2.crossOrigin="anonymous";
      img2.onload=function(){ resolve({img:img2,revoke:function(){URL.revokeObjectURL(objectUrl);}}); };
      img2.onerror=function(e){ URL.revokeObjectURL(objectUrl); reject(e); };
      img2.src=objectUrl;
    }).catch(reject);
  });
}
export function validateHex(hex){
  if(!hex) return false;
  return /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(String(hex).trim());
}

export function isDarkGarmentColor(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return true; // Default SHADE 01 garment is Noir Black
  const lum = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  return lum < 0.45;
}

function rgbToHex(r, g, b) {
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return "#" + clamp(r) + clamp(g) + clamp(b);
}

/**
 * 1-click DTF processing presets tuned for Tirupur 240+ GSM cotton tees.
 */
export const DTF_PRESETS = [
  {
    id: "auto",
    label: "Auto Smart",
    description: "Detects artwork background & matches tee color automatically"
  },
  {
    id: "black_tee",
    label: "Black Tee",
    description: "Knocks out black BG (#000) with breathable softness",
    stripColorHex: "#000000",
    stripSensitivity: 16,
    halftoneDensity: 18
  },
  {
    id: "white_tee",
    label: "White Tee",
    description: "Knocks out white BG (#FFF) with crisp vivid inks",
    stripColorHex: "#ffffff",
    stripSensitivity: 16,
    halftoneDensity: 0
  },
  {
    id: "vintage",
    label: "Vintage Fade",
    description: "Soft distressed halftone feel for retro streetwear",
    stripSensitivity: 20,
    halftoneDensity: 38
  },
  {
    id: "solid",
    label: "Crisp Solid",
    description: "No background removal — best for transparent PNGs or posters",
    stripSensitivity: 0,
    halftoneDensity: 0
  }
];

/**
 * Fast client-side image analyzer (runs in <15ms on a <=160px offscreen canvas).
 * Inspects border transparency, dominant corner/edge color, border noise/variance,
 * and interior mid-tone coverage to recommend ideal DTF knockout & halftone defaults.
 *
 * @param {string} sourceUrl image URL or dataURL
 * @param {string} garmentHex active t-shirt hex color
 * @returns {Promise<{stripColorHex:string, stripSensitivity:number, halftoneDensity:number, isAlreadyTransparent:boolean, isDarkGarment:boolean, detectedBgHex:string|null, presetId:string, summaryReason:string}>}
 */
export async function analyzeImageForDtfDefaults(sourceUrl, garmentHex = "#0B0B0C") {
  const isDark = isDarkGarmentColor(garmentHex);
  const fallbackHex = isDark ? "#000000" : "#ffffff";
  const fallback = {
    stripColorHex: fallbackHex,
    stripSensitivity: 16,
    halftoneDensity: isDark ? 16 : 0,
    isAlreadyTransparent: false,
    isDarkGarment: isDark,
    detectedBgHex: null,
    presetId: isDark ? "black_tee" : "white_tee",
    summaryReason: isDark
      ? "Matched Noir/Dark tee — removing black background with breathable ink softness"
      : "Matched Light tee — removing white background with crisp ink finish"
  };

  if (!sourceUrl) return fallback;

  let loaded;
  try {
    loaded = await loadImage(sourceUrl);
  } catch {
    return fallback;
  }

  const { img, revoke } = loaded;
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) {
    if (revoke) revoke();
    return fallback;
  }

  const MAX_SAMPLE = 140;
  const scale = Math.min(1, MAX_SAMPLE / Math.max(w, h));
  const sw = Math.max(16, Math.round(w * scale));
  const sh = Math.max(16, Math.round(h * scale));

  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    if (revoke) revoke();
    return fallback;
  }

  ctx.clearRect(0, 0, sw, sh);
  ctx.drawImage(img, 0, 0, sw, sh);
  if (revoke) revoke();

  let imageData;
  try {
    imageData = ctx.getImageData(0, 0, sw, sh);
  } catch {
    return fallback;
  }

  const data = imageData.data;
  const borderPad = Math.max(2, Math.round(Math.min(sw, sh) * 0.06));
  const cornerPad = Math.max(3, Math.round(Math.min(sw, sh) * 0.1));

  let borderTotal = 0;
  let borderTransparent = 0;
  let sumR = 0, sumG = 0, sumB = 0;
  const borderColors = [];

  let opaqueInterior = 0;
  let midtoneInterior = 0;
  let highSatInterior = 0;

  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const i = (y * sw + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
      const onBorder = x < borderPad || x >= sw - borderPad || y < borderPad || y >= sh - borderPad;

      if (onBorder) {
        borderTotal++;
        if (a < 25) {
          borderTransparent++;
        } else {
          const inCorner =
            (x < cornerPad || x >= sw - cornerPad) &&
            (y < cornerPad || y >= sh - cornerPad);
          const weight = inCorner ? 2 : 1;
          sumR += r * weight;
          sumG += g * weight;
          sumB += b * weight;
          for (let k = 0; k < weight; k++) borderColors.push([r, g, b]);
        }
      } else if (a > 40) {
        opaqueInterior++;
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        if (lum >= 0.25 && lum <= 0.85) midtoneInterior++;
        const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
        if (maxC - minC > 60) highSatInterior++;
      }
    }
  }

  const transparentRatio = borderTotal > 0 ? borderTransparent / borderTotal : 0;
  const midtoneRatio = opaqueInterior > 0 ? midtoneInterior / opaqueInterior : 0;
  const satRatio = opaqueInterior > 0 ? highSatInterior / opaqueInterior : 0;

  // Estimate ideal halftone softness from artwork texture & garment shade
  // Flat graphic/logo (low mid-tone coverage) -> crisp (0-8%)
  // Detailed/photographic art (high mid-tone coverage) on dark shirt -> 18-24% for breathable DTF print
  let recommendedHalftone = 0;
  if (isDark) {
    if (midtoneRatio > 0.55) recommendedHalftone = 22;
    else if (midtoneRatio > 0.35) recommendedHalftone = 16;
    else if (satRatio < 0.25) recommendedHalftone = 0;
    else recommendedHalftone = 10;
  } else {
    if (midtoneRatio > 0.62) recommendedHalftone = 12;
    else recommendedHalftone = 0;
  }

  // Case 1: Image already has transparent edges (ready PNG cutout!)
  if (transparentRatio >= 0.2) {
    return {
      stripColorHex: fallbackHex,
      stripSensitivity: 0,
      halftoneDensity: recommendedHalftone,
      isAlreadyTransparent: true,
      isDarkGarment: isDark,
      detectedBgHex: null,
      presetId: "solid",
      summaryReason: `Transparent PNG detected — kept crisp edges (${recommendedHalftone > 0 ? recommendedHalftone + "% breathable softness" : "crisp ink"})`
    };
  }

  // Case 2: Analyze opaque border background uniformity
  const count = borderColors.length || 1;
  const avgR = sumR / count;
  const avgG = sumG / count;
  const avgB = sumB / count;

  let varSum = 0;
  for (let i = 0; i < borderColors.length; i++) {
    const [cr, cg, cb] = borderColors[i];
    const d = colorDistance(cr, cg, cb, avgR, avgG, avgB);
    varSum += d * d;
  }
  const stdDev = Math.sqrt(varSum / count);
  const bgLum = (0.299 * avgR + 0.587 * avgG + 0.114 * avgB) / 255;

  // High border variance -> full-bleed poster/photo (don't blindly eat into artwork!)
  if (stdDev > 42) {
    return {
      stripColorHex: fallbackHex,
      stripSensitivity: 0,
      halftoneDensity: recommendedHalftone,
      isAlreadyTransparent: false,
      isDarkGarment: isDark,
      detectedBgHex: null,
      presetId: "solid",
      summaryReason: `Full-bleed artwork detected — kept solid frame (${recommendedHalftone > 0 ? recommendedHalftone + "% softness" : "crisp"}). Use DTF Enhancer for AI BG removal.`
    };
  }

  // Snap near-black / near-white borders to pure #000000 / #ffffff for cleaner matching
  let stripHex;
  let bgLabel;
  if (bgLum < 0.22) {
    stripHex = "#000000";
    bgLabel = "black";
  } else if (bgLum > 0.78) {
    stripHex = "#ffffff";
    bgLabel = "white";
  } else {
    stripHex = rgbToHex(avgR, avgG, avgB);
    bgLabel = stripHex.toUpperCase();
  }

  // Calibrate sensitivity based on border noise (JPEG artifacts / soft edges)
  let sensitivity;
  if (stdDev < 8) sensitivity = 14;
  else if (stdDev < 20) sensitivity = 18;
  else sensitivity = 24;

  // Choose friendly preset tag if it aligns
  let presetId = "auto";
  if (stripHex === "#000000" && sensitivity >= 12 && sensitivity <= 22) presetId = "black_tee";
  else if (stripHex === "#ffffff" && sensitivity >= 12 && sensitivity <= 22) presetId = "white_tee";

  return {
    stripColorHex: stripHex,
    stripSensitivity: sensitivity,
    halftoneDensity: recommendedHalftone,
    isAlreadyTransparent: false,
    isDarkGarment: isDark,
    detectedBgHex: stripHex,
    presetId,
    summaryReason: `Detected ${bgLabel} background · ${sensitivity}% knockout · ${recommendedHalftone === 0 ? "crisp" : recommendedHalftone + "% halftone"}`
  };
}

/**
 * Main entry: hidden canvas chroma-key + Bayer halftone preview.
 * @param {string|null} sourceUrl original asset URL / dataURL
 * @param {{stripColorHex:string, stripSensitivity:number, halftoneDensity:number}} opts
 * @returns {Promise<string|null>} PNG dataURL with transparency
 */
export async function processDtfImage(sourceUrl, opts){
  opts = opts || {};
  if(!sourceUrl) return null;
  var stripHex = opts.stripColorHex || "#ffffff";
  var sensitivity = Math.max(0, Math.min(100, Number(opts.stripSensitivity!=null?opts.stripSensitivity:30)));
  var halftoneDensity = Math.max(0, Math.min(100, Number(opts.halftoneDensity!=null?opts.halftoneDensity:0)));
  var target = hexToRgb(stripHex);
  var maxDist = 441.67295;
  var tolerance = (sensitivity/100)*maxDist;
  var loaded;
  try{ loaded = await loadImage(sourceUrl); } catch(e){ return null; }
  var img = loaded.img, revoke = loaded.revoke;
  var w = img.naturalWidth||img.width, h = img.naturalHeight||img.height;
  if(!w||!h){ if(revoke) revoke(); return null; }
  var MAX_PREVIEW = 1024;
  var cw = w, ch = h;
  if(Math.max(w,h) > MAX_PREVIEW){ var s = MAX_PREVIEW/Math.max(w,h); cw=Math.round(w*s); ch=Math.round(h*s); }
  var canvas = document.createElement("canvas");
  canvas.width=cw; canvas.height=ch;
  var ctx = canvas.getContext("2d");
  if(!ctx){ if(revoke) revoke(); return null; }
  ctx.clearRect(0,0,cw,ch);
  ctx.drawImage(img,0,0,cw,ch);
  if(revoke) revoke();
  var imageData = ctx.getImageData(0,0,cw,ch);
  var data = imageData.data;
  // Bayer 4x4 0..15
  var bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
  for(var i=0;i<data.length;i+=4){
    var r=data[i], g=data[i+1], b=data[i+2], a=data[i+3];
    if(a===0) continue;
    if(target && sensitivity > 0){
      var dist=colorDistance(r,g,b,target.r,target.g,target.b);
      if(dist <= tolerance){ data[i+3]=0; continue; }
      var featherBand=maxDist*0.04;
      if(dist < tolerance+featherBand && tolerance>0){
        var fade=(dist-tolerance)/featherBand;
        if(fade<0) fade=0; if(fade>1) fade=1;
        data[i+3]=Math.round(a*fade);
        if(fade<0.5) continue;
      }
    }
    if(halftoneDensity>0 && data[i+3]>20){
      var gray=(0.299*r+0.587*g+0.114*b)/255;
      var idx=i/4, x=idx%cw, y=Math.floor(idx/cw);
      var bayerVal=bayer[(y%4)*4+(x%4)]/16;
      var blend=halftoneDensity/100;
      var threshold=bayerVal*(0.55+blend*0.45)+(1-blend)*0.15;
      if(gray>0.35 && gray<0.92 && gray < threshold+blend*0.15){
        var holeStrength = blend*(gray>0.6?1:0.6);
        data[i+3]=Math.round(data[i+3]*(1-holeStrength*0.85));
      }
    }
  }
  ctx.putImageData(imageData,0,0);
  return canvas.toDataURL("image/png");
}

