import React, { Suspense, useEffect, useMemo, useState, useRef, useCallback } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, useGLTF, ContactShadows } from "@react-three/drei";
import { Crop, RotateCcw, Check, Move } from "lucide-react";
import * as THREE from "three";

const CLASSIC_MODEL_URL = "/models/tshirt.glb";
const OVERSIZED_MODEL_URL = "/models/Oversized_Tshirt.glb";

// Indian/Tirupur cotton chest specifications (in inches):
export const SIZE_SPECS = {
  S:   { label: "S", chest: 38, widthFactor: 0.93, depthFactor: 0.94 },
  M:   { label: "M", chest: 40, widthFactor: 1.00, depthFactor: 1.00 },
  L:   { label: "L", chest: 42, widthFactor: 1.07, depthFactor: 1.04 },
  XL:  { label: "XL", chest: 44, widthFactor: 1.14, depthFactor: 1.08 },
  XXL: { label: "XXL", chest: 46, widthFactor: 1.21, depthFactor: 1.12 }
};

export const GARMENT_PROFILES = {
  ROUND_NECK: { label: "Classic Round Neck", widthMul: 1.0, lengthMul: 1.0 },
  OVERSIZED:  { label: "Oversized Streetwear (Boxy / Drop-Shoulder)", widthMul: 1.0, lengthMul: 1.0 },
  HOODIE:     { label: "Fleece Hoodie", widthMul: 1.05, lengthMul: 1.02 },
  ACID_WASH:  { label: "Acid Wash Vintage", widthMul: 1.0, lengthMul: 1.0 },
  SPORTS:     { label: "Sports Jersey", widthMul: 0.98, lengthMul: 1.0 }
};

function readableTextColor(hex) {
  const c = (hex || "#000000").replace("#", "");
  const r = parseInt(c.substr(0, 2), 16);
  const g = parseInt(c.substr(2, 2), 16);
  const b = parseInt(c.substr(4, 2), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.6 ? "#111111" : "#ffffff";
}

function zoneTransform(zoneId, isOversized = true, collarDistanceInches = 2.5) {
  const diffInches = collarDistanceInches - 2.5;

  if (isOversized) {
    const yShift = diffInches * 0.254;
    switch (zoneId) {
      case "POCKET_LEFT":
        return { position: [-1.05, 0.45 - diffInches * 0.15, 1.14], rotation: [0, 0, 0], size: 1.35, unitsPerInch: 0.254 };
      case "CHEST_CENTER":
        return { position: [0, -0.15 - yShift, 1.18], rotation: [0, 0, 0], size: 3.8, unitsPerInch: 0.254 };
      case "BACK_PRINT":
      case "BACK_FULL":
      default:
        return { position: [0, -0.22 - yShift, -1.45], rotation: [0, Math.PI, 0], size: 4.1, unitsPerInch: 0.254 };
    }
  }

  const yShiftClassic = diffInches * 0.896;
  switch (zoneId) {
    case "POCKET_LEFT":
      return { position: [-3.8, 0.6 - diffInches * 0.5, 4.95], rotation: [0, 0, 0], size: 4.8, unitsPerInch: 0.896 };
    case "CHEST_CENTER":
      return { position: [0, 0.0 - yShiftClassic, 5.02], rotation: [0, 0, 0], size: 13.5, unitsPerInch: 0.896 };
    case "BACK_PRINT":
    case "BACK_FULL":
    default:
      return { position: [0, -0.30 - yShiftClassic, -5.32], rotation: [0, Math.PI, 0], size: 14.5, unitsPerInch: 0.896 };
  }
}

function visualScaleFactor(rawVisual) {
  const v = Math.max(0.3, Math.min(2.0, Number(rawVisual) || 1));
  if (v <= 1.0) return v;
  // Compress visual expansion past 1.0 so 2.0x (11.7" full A3) fills the torso without clipping sleeves
  return 1.0 + (v - 1.0) * 0.38;
}

const FONT_WEIGHT = {
  "Bebas Neue": "400",
  Anton: "400",
  Oswald: "700",
  Montserrat: "800",
  Impact: "400",
  Georgia: "700",
  Arial: "700",
  "Courier New": "700",
};

/**
 * Crisp 3D selection box with 4 corner resize handles (uses thin bars so thickness works identically on all WebGL GPUs).
 */
function SelectionOverlay({
  width,
  height,
  z = 0.045,
  isSelected,
  isHovered,
  onHandlePointerDown,
  borderColor = "#38bdf8",
  handleScale = 1,
}) {
  if (!isSelected && !isHovered) return null;

  const halfW = width / 2;
  const halfH = height / 2;
  const stroke = Math.max(0.025, Math.min(width, height) * 0.011) * handleScale;
  const handleSize = Math.max(0.18, Math.min(width, height) * 0.085) * handleScale;
  const borderOpacity = isSelected ? 0.95 : 0.55;
  const color = isSelected ? borderColor : "#ffffff";

  const corners = [
    { key: "nw", x: -halfW, y: halfH, cursor: "nwse-resize" },
    { key: "ne", x: halfW, y: halfH, cursor: "nesw-resize" },
    { key: "sw", x: -halfW, y: -halfH, cursor: "nesw-resize" },
    { key: "se", x: halfW, y: -halfH, cursor: "nwse-resize" },
  ];

  return (
    <group position={[0, 0, z]}>
      {/* Border bars */}
      <mesh position={[0, halfH, 0]} renderOrder={24}>
        <planeGeometry args={[width + stroke, stroke]} />
        <meshBasicMaterial color={color} transparent opacity={borderOpacity} depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, -halfH, 0]} renderOrder={24}>
        <planeGeometry args={[width + stroke, stroke]} />
        <meshBasicMaterial color={color} transparent opacity={borderOpacity} depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[-halfW, 0, 0]} renderOrder={24}>
        <planeGeometry args={[stroke, height + stroke]} />
        <meshBasicMaterial color={color} transparent opacity={borderOpacity} depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[halfW, 0, 0]} renderOrder={24}>
        <planeGeometry args={[stroke, height + stroke]} />
        <meshBasicMaterial color={color} transparent opacity={borderOpacity} depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>

      {/* Center vertical guide tick while selected */}
      {isSelected && (
        <mesh position={[0, 0, -0.002]} renderOrder={23}>
          <planeGeometry args={[stroke * 0.5, height]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.18} depthTest={false} depthWrite={false} toneMapped={false} />
        </mesh>
      )}

      {/* 4 interactive corner resize handles */}
      {isSelected && corners.map((c) => (
        <group key={c.key} position={[c.x, c.y, 0.01]}>
          {/* Dark outer ring */}
          <mesh renderOrder={25}>
            <planeGeometry args={[handleSize * 1.32, handleSize * 1.32]} />
            <meshBasicMaterial color="#09090b" depthTest={false} depthWrite={false} toneMapped={false} />
          </mesh>
          {/* Crisp white inner grip (hit target slightly larger) */}
          <mesh
            renderOrder={26}
            onPointerOver={(e) => {
              e.stopPropagation();
              document.body.style.cursor = c.cursor;
            }}
            onPointerOut={() => {
              document.body.style.cursor = "auto";
            }}
            onPointerDown={(e) => onHandlePointerDown(e, c.key)}
          >
            <planeGeometry args={[handleSize * 1.0, handleSize * 1.0]} />
            <meshBasicMaterial color="#ffffff" depthTest={false} depthWrite={false} toneMapped={false} />
          </mesh>
          {/* Invisible enlarged touch target for effortless mobile/mouse grab */}
          <mesh
            renderOrder={27}
            onPointerOver={(e) => {
              e.stopPropagation();
              document.body.style.cursor = c.cursor;
            }}
            onPointerOut={() => {
              document.body.style.cursor = "auto";
            }}
            onPointerDown={(e) => onHandlePointerDown(e, c.key)}
          >
            <planeGeometry args={[handleSize * 2.4, handleSize * 2.4]} />
            <meshBasicMaterial transparent opacity={0} depthTest={false} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function ShirtModel({
  color,
  avatar,
  text,
  font,
  fontSize,
  zone,
  printScale,
  rawPrintScale,
  size = "M",
  garmentType = "OVERSIZED",
  collarDistanceInches = 2.5,
  isArtSelected,
  onSelectArt,
  onPrintScaleChange,
  onCollarDistanceChange,
  onDraggingChange,
  interactiveEnabled = false,
}) {
  const { camera, gl } = useThree();
  const artworkMeshRef = useRef();
  const [isHovered, setIsHovered] = useState(false);

  const isOversized = garmentType !== "ROUND_NECK";
  const activeModelUrl = isOversized ? OVERSIZED_MODEL_URL : CLASSIC_MODEL_URL;
  const { scene } = useGLTF(activeModelUrl);
  const cloned = useMemo(() => scene.clone(true), [scene]);

  const { center, scale } = useMemo(() => {
    const box = new THREE.Box3().setFromObject(cloned);
    const sz = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(sz.x, sz.y, sz.z) || 1;
    return { center: c, scale: 2.4 / maxDim };
  }, [cloned]);

  const [avatarImg, setAvatarImg] = useState(null);
  const [artAspect, setArtAspect] = useState(1);

  useEffect(() => {
    if (!avatar?.imageUrl) {
      setAvatarImg(null);
      setArtAspect(1);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (!cancelled) {
        const nw = img.naturalWidth || img.width || 1024;
        const nh = img.naturalHeight || img.height || 1024;
        setArtAspect(nw / Math.max(1, nh));
        setAvatarImg(img);
      }
    };
    img.onerror = () => {
      if (!cancelled) setAvatarImg(null);
    };
    img.src = avatar.imageUrl;
    return () => {
      cancelled = true;
    };
  }, [avatar?.imageUrl]);

  const [avatarTex, setAvatarTex] = useState(null);
  useEffect(() => {
    if (!avatarImg) {
      setAvatarTex((prev) => {
        if (prev) prev.dispose?.();
        return null;
      });
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, 1024, 1024);

    const naturalW = avatarImg.naturalWidth || avatarImg.width || 1024;
    const naturalH = avatarImg.naturalHeight || avatarImg.height || 1024;
    const aspect = naturalW / naturalH;
    let drawW = 1024;
    let drawH = 1024;
    let drawX = 0;
    let drawY = 0;

    if (aspect > 1) {
      drawH = Math.round(1024 / aspect);
      drawY = Math.round((1024 - drawH) / 2);
    } else {
      drawW = Math.round(1024 * aspect);
      drawX = Math.round((1024 - drawW) / 2);
    }

    ctx.drawImage(avatarImg, drawX, drawY, drawW, drawH);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.flipY = true;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    setAvatarTex((prev) => {
      if (prev && prev !== tex) prev.dispose?.();
      return tex;
    });
  }, [avatarImg]);

  const [textTex, setTextTex] = useState(null);
  useEffect(() => {
    const hasText = !!(text && String(text).trim().length > 0);
    if (!hasText) {
      setTextTex((prev) => {
        if (prev) prev.dispose?.();
        return null;
      });
      return;
    }
    let cancelled = false;
    const safeFont = font && String(font).trim() ? String(font).trim() : "Bebas Neue";
    const rawSize = Number(fontSize) || 110;
    const px = Math.max(48, Math.min(180, rawSize));
    const wt = FONT_WEIGHT[safeFont] || "700";
    const fill = readableTextColor(color);
    const doDraw = () => {
      if (cancelled) return;
      const canvas = document.createElement("canvas");
      canvas.width = 1024;
      canvas.height = 1024;
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, 1024, 1024);
      ctx.fillStyle = fill;
      ctx.strokeStyle = fill === "#ffffff" ? "rgba(0,0,0,0.55)" : "rgba(255,255,255,0.75)";
      ctx.lineWidth = Math.max(4, px * 0.065);
      ctx.lineJoin = "round";
      ctx.miterLimit = 2;
      ctx.font = `${wt} ${px}px "${safeFont}", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const maxW = 900;
      const lineH = px * 1.15;
      const str = String(text);
      const x = 512, y = 512;
      if (ctx.measureText(str).width > maxW) {
        const words = str.split(" ");
        let line = "";
        const lines = [];
        for (const w of words) {
          const test = line ? line + " " + w : w;
          if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; }
          else line = test;
        }
        if (line) lines.push(line);
        const totalH = lines.length * lineH;
        let curY = y - totalH / 2 + lineH / 2;
        for (const l of lines) { ctx.strokeText(l, x, curY); ctx.fillText(l, x, curY); curY += lineH; }
      } else {
        ctx.strokeText(str, x, y);
        ctx.fillText(str, x, y);
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.flipY = true;
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      setTextTex((prev) => {
        if (prev && prev !== tex) prev.dispose?.();
        return tex;
      });
    };
    if (typeof document !== "undefined" && document.fonts && document.fonts.load) {
      document.fonts.load(`${wt} ${px}px "${safeFont}"`).then(doDraw).catch(doDraw);
    } else {
      doDraw();
    }
    return () => { cancelled = true; };
  }, [text, font, fontSize, color]);

  useEffect(() => {
    cloned.traverse((o) => {
      if (o.isMesh && o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          if (m.map) m.map = null;
          if (m.color && m.color.set) m.color.set(color);
          if (m.metalness !== undefined) m.metalness = 0.04;
          if (m.roughness !== undefined) m.roughness = 0.82;
          m.polygonOffset = true;
          m.polygonOffsetFactor = 1;
          m.polygonOffsetUnits = 1;
          m.needsUpdate = true;
        });
      }
    });
  }, [color, cloned]);

  const tf = zoneTransform(zone?.id, isOversized, collarDistanceInches);
  const sizeSpec = SIZE_SPECS[size] || SIZE_SPECS.M;
  const garmentProfile = GARMENT_PROFILES[garmentType] || (isOversized ? GARMENT_PROFILES.OVERSIZED : GARMENT_PROFILES.ROUND_NECK);

  const chestWidthFactor = sizeSpec.widthFactor * garmentProfile.widthMul;
  const chestDepthFactor = sizeSpec.depthFactor * garmentProfile.widthMul;
  const lengthFactor = garmentProfile.lengthMul;

  const outwardPos = useMemo(() => {
    const zOffset = isOversized
      ? (tf.position[2] >= 0 ? 0.04 : -0.04)
      : (tf.position[2] >= 0 ? 0.22 : -0.22);
    return [
      tf.position[0] * chestWidthFactor,
      tf.position[1] * lengthFactor,
      tf.position[2] * chestDepthFactor + zOffset
    ];
  }, [tf, chestWidthFactor, lengthFactor, chestDepthFactor, isOversized]);

  const ps = visualScaleFactor(printScale);
  const hasTextTex = !!textTex;
  const hasAvatar = !!avatarTex;

  const avatarPlane = (hasTextTex ? tf.size * 0.72 : tf.size * 1.0) * ps;
  const textPlane = tf.size * 0.95 * ps;

  // Tight bounding box hugging actual image aspect ratio
  const boxW = artAspect >= 1 ? avatarPlane : avatarPlane * artAspect;
  const boxH = artAspect >= 1 ? avatarPlane / artAspect : avatarPlane;

  // Screen-space projection helper for smooth corner resizing
  const startResizeDrag = useCallback((e) => {
    if (!interactiveEnabled || !onPrintScaleChange || !artworkMeshRef.current) return;
    e.stopPropagation();

    const rect = gl.domElement.getBoundingClientRect();
    const worldCenter = new THREE.Vector3();
    artworkMeshRef.current.getWorldPosition(worldCenter);
    const ndc = worldCenter.clone().project(camera);
    const cx = rect.left + ((ndc.x + 1) / 2) * rect.width;
    const cy = rect.top + ((-ndc.y + 1) / 2) * rect.height;

    const startClientX = e.nativeEvent?.clientX ?? e.clientX;
    const startClientY = e.nativeEvent?.clientY ?? e.clientY;
    const startDist = Math.max(14, Math.hypot(startClientX - cx, startClientY - cy));
    const startScale = Math.max(0.4, Math.min(2.0, Number(rawPrintScale ?? printScale ?? 1) || 1));

    onDraggingChange?.(true);

    const onMove = (ev) => {
      const dist = Math.hypot(ev.clientX - cx, ev.clientY - cy);
      const ratio = dist / startDist;
      const next = Math.max(0.4, Math.min(2.0, Math.round(startScale * ratio * 20) / 20)); // snap 0.05 steps
      onPrintScaleChange(next);
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.body.style.cursor = "auto";
      onDraggingChange?.(false);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }, [interactiveEnabled, onPrintScaleChange, gl, camera, rawPrintScale, printScale, onDraggingChange]);

  // Smooth vertical drag directly on selected artwork
  const startMoveDrag = useCallback((e) => {
    if (!interactiveEnabled || !isArtSelected || !onCollarDistanceChange || !artworkMeshRef.current) return;
    e.stopPropagation();

    const rect = gl.domElement.getBoundingClientRect();
    const pCenter = new THREE.Vector3();
    artworkMeshRef.current.getWorldPosition(pCenter);
    const pDown = pCenter.clone();
    pDown.y -= tf.unitsPerInch * scale * lengthFactor;

    const n0 = pCenter.clone().project(camera);
    const n1 = pDown.clone().project(camera);
    const y0 = rect.top + ((-n0.y + 1) / 2) * rect.height;
    const y1 = rect.top + ((-n1.y + 1) / 2) * rect.height;
    const pxPerInch = Math.max(10, Math.abs(y1 - y0));

    const startClientY = e.nativeEvent?.clientY ?? e.clientY;
    const startCollar = collarDistanceInches ?? 2.5;
    let moved = false;

    onDraggingChange?.(true);
    document.body.style.cursor = "grabbing";

    const onMove = (ev) => {
      const dy = ev.clientY - startClientY;
      if (!moved && Math.abs(dy) < 3) return;
      moved = true;
      const next = Math.max(1.5, Math.min(5.5, Math.round((startCollar + dy / pxPerInch) * 4) / 4));
      onCollarDistanceChange(next);
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.body.style.cursor = "auto";
      onDraggingChange?.(false);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }, [interactiveEnabled, isArtSelected, onCollarDistanceChange, gl, camera, tf.unitsPerInch, scale, lengthFactor, collarDistanceInches, onDraggingChange]);

  return (
    <group scale={scale} position={[0, 0.1, 0]}>
      <group scale={[chestWidthFactor, lengthFactor, chestDepthFactor]}>
        <primitive object={cloned} position={[-center.x, -center.y, -center.z]} />
      </group>
      <group position={outwardPos} rotation={tf.rotation}>
        {hasAvatar && (
          <group ref={artworkMeshRef} position={[0, hasTextTex ? tf.size * 0.18 : 0, 0.02]}>
            <mesh
              renderOrder={10}
              onClick={(e) => {
                if (!interactiveEnabled) return;
                e.stopPropagation();
                onSelectArt?.(true);
              }}
              onPointerOver={(e) => {
                if (!interactiveEnabled) return;
                e.stopPropagation();
                setIsHovered(true);
                document.body.style.cursor = isArtSelected ? "grab" : "pointer";
              }}
              onPointerOut={() => {
                setIsHovered(false);
                document.body.style.cursor = "auto";
              }}
              onPointerDown={(e) => {
                if (interactiveEnabled && isArtSelected) {
                  startMoveDrag(e);
                }
              }}
            >
              <planeGeometry args={[avatarPlane, avatarPlane]} />
              <meshBasicMaterial
                map={avatarTex}
                transparent
                alphaTest={0.02}
                side={THREE.FrontSide}
                depthWrite={false}
                depthTest
                toneMapped={false}
              />
            </mesh>

            {interactiveEnabled && (
              <SelectionOverlay
                width={boxW}
                height={boxH}
                z={0.04}
                isSelected={isArtSelected}
                isHovered={isHovered}
                handleScale={isOversized ? 1 : 3.2}
                onHandlePointerDown={startResizeDrag}
              />
            )}
          </group>
        )}
        {hasTextTex && (
          <mesh position={[0, hasAvatar ? -tf.size * 0.28 : 0, 0.06]} renderOrder={11}>
            <planeGeometry args={[textPlane, textPlane]} />
            <meshBasicMaterial
              map={textTex}
              transparent
              alphaTest={0.02}
              side={THREE.FrontSide}
              depthWrite={false}
              depthTest
              toneMapped={false}
            />
          </mesh>
        )}
      </group>
    </group>
  );
}

function CameraAndControls({ viewMode = "back", enabled = true }) {
  const { camera } = useThree();
  const controlsRef = useRef();

  useEffect(() => {
    if (!controlsRef.current) return;
    if (viewMode === "front") {
      camera.position.set(0, 0, 4.2);
    } else {
      camera.position.set(0, 0, -4.2);
    }
    camera.lookAt(0, 0, 0);
    controlsRef.current.target.set(0, 0, 0);
    controlsRef.current.update();
  }, [viewMode, camera]);

  return (
    <OrbitControls
      ref={controlsRef}
      enabled={enabled}
      enablePan={false}
      enableZoom
      minDistance={2.5}
      maxDistance={7}
      autoRotate={false}
    />
  );
}

class WebGLErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.warn("Caught WebGL context error in 3D Viewer:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="grid aspect-[4/5] w-full place-items-center rounded-[1.4rem] bg-[#0e0e11] border border-white/10 p-6 text-center">
          <div className="flex flex-col items-center max-w-xs space-y-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <span className="text-xl">⚡</span>
            </div>
            <div className="text-sm font-semibold text-white">WebGL Renderer Reset</div>
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Your browser paused the GPU renderer to protect VRAM. Please open a new tab or click below to resume full 3D rendering.
            </p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false })}
                className="px-3.5 py-1.5 rounded-lg border border-white/20 bg-white/10 text-white text-xs font-semibold hover:bg-white/20 transition"
              >
                Retry Canvas
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3.5 py-1.5 rounded-lg bg-white text-black text-xs font-bold hover:bg-zinc-200 transition"
              >
                Refresh Tab
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function TshirtViewer({
  color,
  avatar,
  zone,
  text,
  font,
  fontSize = 110,
  printScale = 1,
  rawPrintScale,
  sheetPreset = "A3",
  printWidthInches,
  size = "M",
  garmentType = "ROUND_NECK",
  defaultView = "back",
  collarDistanceInches = 2.5,
  onCollarDistanceChange,
  onPrintScaleChange,
  onOpenCrop,
  onResetTransform,
}) {
  const sizeSpec = SIZE_SPECS[size] || SIZE_SPECS.M;
  const isOversized = garmentType !== "ROUND_NECK";
  const garmentProfile = GARMENT_PROFILES[garmentType] || (isOversized ? GARMENT_PROFILES.OVERSIZED : GARMENT_PROFILES.ROUND_NECK);
  const isBackZone = zone?.id === "BACK_FULL" || zone?.id === "BACK_PRINT" || !zone?.id;
  const [viewMode, setViewMode] = useState(defaultView || (isBackZone ? "back" : "front"));

  const [isArtSelected, setIsArtSelected] = useState(false);
  const [isDraggingArt, setIsDraggingArt] = useState(false);

  const interactiveEnabled = !!(avatar && (onPrintScaleChange || onCollarDistanceChange));
  const effectiveRawScale = Math.max(0.4, Math.min(2.0, Number(rawPrintScale ?? printScale ?? 1) || 1));

  useEffect(() => {
    if (zone?.id === "CHEST_CENTER" || zone?.id === "POCKET_LEFT") {
      setViewMode("front");
    } else if (zone?.id === "BACK_FULL" || zone?.id === "BACK_PRINT") {
      setViewMode("back");
    }
  }, [zone?.id]);

  // Clear selection if artwork is removed
  useEffect(() => {
    if (!avatar) {
      setIsArtSelected(false);
      setIsDraggingArt(false);
    }
  }, [avatar]);

  // Press Escape to exit resize mode
  useEffect(() => {
    if (!isArtSelected) return;
    const onKey = (e) => {
      if (e.key === "Escape") setIsArtSelected(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isArtSelected]);

  return (
    <div className="relative grid aspect-[4/5] w-full place-items-center overflow-hidden rounded-[1.4rem] bg-[radial-gradient(circle_at_50%_30%,#ffffff_0%,#f2f2f5_55%,#d8d8de_100%)] shadow-[inset_0_0_80px_rgba(0,0,0,.08)] select-none">
      <WebGLErrorBoundary>
        <Canvas
          camera={{ position: [0, 0, -4.2], fov: 42 }}
          dpr={[1, 1.5]}
          gl={{ antialias: true, alpha: true, powerPreference: "default", preserveDrawingBuffer: false }}
          style={{ position: "absolute", inset: 0 }}
          onPointerMissed={() => {
            if (isArtSelected && !isDraggingArt) {
              setIsArtSelected(false);
            }
          }}
          onCreated={({ gl }) => {
            const canvas = gl.domElement;
            canvas.addEventListener("webglcontextlost", (e) => {
              e.preventDefault();
              console.warn("WebGL context lost detected on 3D canvas.");
            }, false);
          }}
        >
          <ambientLight intensity={0.92} />
          <directionalLight position={[3, 5, 4]} intensity={1.15} />
          <directionalLight position={[-4, 2, 2]} intensity={0.45} />
          <directionalLight position={[0, 4, -4]} intensity={1.15} />
          <directionalLight position={[0, 6, 0]} intensity={0.35} />
          <Suspense fallback={null}>
            <ShirtModel
              color={color}
              avatar={avatar}
              text={text}
              font={font}
              fontSize={fontSize}
              zone={zone}
              printScale={printScale}
              rawPrintScale={effectiveRawScale}
              size={size}
              garmentType={garmentType}
              collarDistanceInches={collarDistanceInches}
              isArtSelected={isArtSelected}
              onSelectArt={setIsArtSelected}
              onPrintScaleChange={onPrintScaleChange}
              onCollarDistanceChange={onCollarDistanceChange}
              onDraggingChange={setIsDraggingArt}
              interactiveEnabled={interactiveEnabled}
            />
            <ContactShadows
              position={[0, -1.25, 0]}
              opacity={0.38}
              scale={5.5}
              blur={2.4}
              far={2.5}
              color="#000000"
            />
          </Suspense>
          <CameraAndControls viewMode={viewMode} enabled={!isDraggingArt} />
        </Canvas>
      </WebGLErrorBoundary>

      {/* Top Left: Fit Spec Badge */}
      <div className="absolute left-4 top-4 rounded-lg border border-black/10 bg-white/75 px-3 py-1.5 text-[11px] font-medium tracking-wide text-zinc-700 backdrop-blur shadow-sm flex items-center gap-1.5 z-10">
        <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
        <span>Fit: <strong className="font-semibold text-zinc-900">{sizeSpec.label}</strong> ({sizeSpec.chest}″) · {garmentProfile.label}</span>
      </div>

      {/* Top Right: Front / Back View Switcher */}
      <div className="absolute right-4 top-4 flex items-center rounded-xl border border-black/15 bg-white/80 p-0.5 backdrop-blur shadow-sm text-xs font-semibold z-10">
        <button
          type="button"
          onClick={() => setViewMode("back")}
          className={`px-3 py-1 rounded-lg transition ${
            viewMode === "back" ? "bg-black text-white shadow-sm" : "text-zinc-600 hover:text-black"
          }`}
        >
          Back View
        </button>
        <button
          type="button"
          onClick={() => setViewMode("front")}
          className={`px-3 py-1 rounded-lg transition ${
            viewMode === "front" ? "bg-black text-white shadow-sm" : "text-zinc-600 hover:text-black"
          }`}
        >
          Front View
        </button>
      </div>

      {/* Selected Artwork Floating Live-Resize / Crop Bar */}
      {isArtSelected && avatar ? (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-black/20 bg-zinc-950/92 px-3 py-2 text-white shadow-2xl backdrop-blur-md max-w-[92%]">
          <div className="flex items-center gap-1.5 pr-2 border-r border-white/15 text-[11px] font-mono">
            <Move size={13} className="text-sky-400" />
            <span className="font-bold text-white">
              {printWidthInches ? `${printWidthInches.toFixed(1)}″` : `${Math.round(effectiveRawScale * 100)}%`}
            </span>
            <span className="text-zinc-400 hidden sm:inline">
              · {Math.round(effectiveRawScale * 100)}% · {sheetPreset} · {(collarDistanceInches ?? 2.5).toFixed(1)}″
            </span>
          </div>

          {onPrintScaleChange && (
            <input
              type="range"
              min={0.4}
              max={2.0}
              step={0.05}
              value={effectiveRawScale}
              onChange={(e) => onPrintScaleChange(Number(e.target.value))}
              className="w-20 sm:w-24 h-1.5 appearance-none rounded-full bg-white/20 accent-sky-400 cursor-pointer"
              title="Resize artwork live on shirt"
            />
          )}

          {onOpenCrop && (
            <button
              type="button"
              onClick={onOpenCrop}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20 transition"
              title="Crop or adjust framing"
            >
              <Crop size={12} />
              <span>Crop</span>
            </button>
          )}

          {onResetTransform && (
            <button
              type="button"
              onClick={onResetTransform}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px] font-medium text-zinc-300 hover:text-white hover:bg-white/20 transition"
              title="Reset size & placement"
            >
              <RotateCcw size={12} />
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsArtSelected(false)}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-400 px-2.5 py-1 text-[11px] font-bold text-black hover:bg-sky-300 transition"
          >
            <Check size={12} />
            <span>Done</span>
          </button>
        </div>
      ) : (
        <>
          {/* On-Screen Graphic Vertical Position & Quick Resize Nudge Pill */}
          {avatar && onCollarDistanceChange && (
            <div className="absolute left-4 bottom-4 flex items-center gap-2 rounded-xl border border-black/15 bg-white/90 px-3 py-1.5 backdrop-blur shadow-md z-10">
              <span className="text-[10px] font-bold text-zinc-900 tracking-wider font-mono">
                COLLAR: {(collarDistanceInches ?? 2.5).toFixed(1)}″
              </span>
              <div className="h-3.5 w-px bg-black/15" />
              <button
                type="button"
                title="Move Graphic Up (Closer to collar)"
                onClick={() => onCollarDistanceChange(Math.max(1.5, Math.round(((collarDistanceInches ?? 2.5) - 0.25) * 100) / 100))}
                className="grid h-5 w-5 place-items-center rounded bg-black/5 hover:bg-black hover:text-white text-zinc-800 text-[11px] font-bold transition"
              >
                ▲
              </button>
              <button
                type="button"
                title="Move Graphic Down (Further from collar)"
                onClick={() => onCollarDistanceChange(Math.min(5.5, Math.round(((collarDistanceInches ?? 2.5) + 0.25) * 100) / 100))}
                className="grid h-5 w-5 place-items-center rounded bg-black/5 hover:bg-black hover:text-white text-zinc-800 text-[11px] font-bold transition"
              >
                ▼
              </button>
              {interactiveEnabled && (
                <>
                  <div className="h-3.5 w-px bg-black/15 hidden sm:block" />
                  <button
                    type="button"
                    onClick={() => setIsArtSelected(true)}
                    className="hidden sm:inline-flex items-center gap-1 rounded-md bg-black px-2 py-0.5 text-[10px] font-bold text-white hover:bg-zinc-800 transition"
                    title="Resize or crop directly on the shirt"
                  >
                    Resize
                  </button>
                </>
              )}
            </div>
          )}

          {/* Subtle Hint */}
          <div className="absolute bottom-4 right-4 rounded-lg border border-black/10 bg-white/70 px-2.5 py-1 text-[9px] uppercase tracking-wider text-zinc-700 backdrop-blur pointer-events-none z-10">
            {interactiveEnabled ? "Click graphic to resize · Drag tee to rotate" : "Drag to rotate 360°"}
          </div>
        </>
      )}
    </div>
  );
}

useGLTF.preload(OVERSIZED_MODEL_URL);
useGLTF.preload(CLASSIC_MODEL_URL);
