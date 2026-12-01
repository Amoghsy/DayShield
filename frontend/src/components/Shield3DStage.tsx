import React, { useEffect, useRef, useState } from 'react';

interface Point3D {
  x: number;
  y: number;
  z: number;
}

function projectPoint(
  p: Point3D,
  rotX: number,
  rotY: number,
  width: number,
  height: number,
  fov = 380
): { sx: number; sy: number; depth: number } {
  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);
  const x1 = p.x * cosY - p.z * sinY;
  const z1 = p.x * sinY + p.z * cosY;

  const cosX = Math.cos(rotX);
  const sinX = Math.sin(rotX);
  const y2 = p.y * cosX - z1 * sinX;
  const z2 = p.y * sinX + z1 * cosX;

  const scale = (fov / (fov + z2 + 240)) * 1.32;
  return {
    sx: width / 2 + x1 * scale,
    sy: height / 2 + y2 * scale,
    depth: z2,
  };
}

export const Shield3DStage: React.FC = () => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pointerOffset, setPointerOffset] = useState({ x: 0, y: 0, rx: 0, ry: 0 });
  const pointerRef = useRef({
    targetX: 0,
    targetY: 0,
    smoothX: 0,
    smoothY: 0,
    dragging: false,
    dragRotY: 0,
    dragRotX: 0,
  });

  useEffect(() => {
    const handleWindowMouseMove = (e: MouseEvent) => {
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const normX = Math.max(-1, Math.min(1, (e.clientX - centerX) / (window.innerWidth * 0.45)));
      const normY = Math.max(-1, Math.min(1, (e.clientY - centerY) / (window.innerHeight * 0.45)));

      pointerRef.current.targetX = normX;
      pointerRef.current.targetY = normY;

      if (pointerRef.current.dragging) {
        pointerRef.current.dragRotY -= e.movementX * 0.008;
        pointerRef.current.dragRotX -= e.movementY * 0.008;
      }

      setPointerOffset({
        x: normX * 14,
        y: normY * 14,
        rx: -normY * 6,
        ry: normX * 6,
      });
    };

    const handleWindowMouseUp = () => {
      pointerRef.current.dragging = false;
    };

    const handleMouseLeaveWindow = () => {
      pointerRef.current.dragging = false;
      pointerRef.current.targetX = 0;
      pointerRef.current.targetY = 0;
      setPointerOffset({ x: 0, y: 0, rx: 0, ry: 0 });
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
    document.addEventListener('mouseleave', handleMouseLeaveWindow);

    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
      document.removeEventListener('mouseleave', handleMouseLeaveWindow);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let t = 0;

    // Generate 3D orbital particles
    const particles: Array<{ angle: number; radius: number; tilt: number; speed: number; color: string }> =
      Array.from({ length: 42 }, (_, i) => ({
        angle: (i / 42) * Math.PI * 2,
        radius: 118 + (i % 4) * 14,
        tilt: ((i % 5) - 2) * 0.28,
        speed: 0.004 + (i % 3) * 0.002,
        color: i % 2 === 0 ? '#7bd0ff' : '#d0bcff',
      }));

    // 3D wireframe shield contour points (front & back layer for depth)
    const shieldOutline: Point3D[] = [
      { x: 0, y: -96, z: 12 },
      { x: 74, y: -64, z: 8 },
      { x: 74, y: -2, z: 6 },
      { x: 42, y: 54, z: 8 },
      { x: 0, y: 92, z: 14 },
      { x: -42, y: 54, z: 8 },
      { x: -74, y: -2, z: 6 },
      { x: -74, y: -64, z: 8 },
    ];

    const innerShield: Point3D[] = shieldOutline.map((p) => ({
      x: p.x * 0.68,
      y: p.y * 0.68,
      z: p.z + 18,
    }));

    const backShield: Point3D[] = shieldOutline.map((p) => ({
      x: p.x * 0.92,
      y: p.y * 0.92,
      z: -16,
    }));

    const render = () => {
      t += 0.016;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(260, rect.width);
      const h = Math.max(260, rect.height);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      // Smoothly interpolate toward mouse cursor position
      pointerRef.current.smoothX += (pointerRef.current.targetX - pointerRef.current.smoothX) * 0.12;
      pointerRef.current.smoothY += (pointerRef.current.targetY - pointerRef.current.smoothY) * 0.12;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Mouse-oriented 3D tilt: front face tilts toward wherever the cursor moves
      const rotY =
        -pointerRef.current.smoothX * 0.78 +
        Math.sin(t * 0.5) * 0.09 +
        pointerRef.current.dragRotY;
      const rotX =
        -pointerRef.current.smoothY * 0.62 +
        Math.cos(t * 0.4) * 0.06 +
        pointerRef.current.dragRotX;

      // Draw 3D orbital rings
      [
        { rx: 148, ry: 52, tiltZ: -0.42, tiltX: 0.35, color: 'rgba(208, 188, 255, 0.38)', dash: [6, 6] },
        { rx: 136, ry: 44, tiltZ: 0.55, tiltX: -0.3, color: 'rgba(123, 208, 255, 0.45)', dash: [] },
        { rx: 108, ry: 108, tiltZ: 0.0, tiltX: 0.15, color: 'rgba(208, 188, 255, 0.18)', dash: [3, 5] },
      ].forEach((ring) => {
        ctx.beginPath();
        ctx.setLineDash(ring.dash);
        const steps = 64;
        for (let i = 0; i <= steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const lx = Math.cos(a) * ring.rx;
          const ly = Math.sin(a) * ring.ry;
          const cz = Math.cos(ring.tiltZ);
          const sz = Math.sin(ring.tiltZ);
          const rxp = lx * cz - ly * sz;
          const ryp = lx * sz + ly * cz;
          const pt = projectPoint(
            { x: rxp, y: ryp, z: Math.sin(a + t) * 18 * ring.tiltX },
            rotX,
            rotY,
            w,
            h
          );
          if (i === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.setLineDash([]);
      });

      // Draw orbital particles
      particles.forEach((p) => {
        p.angle += p.speed;
        const px = Math.cos(p.angle) * p.radius;
        const py = Math.sin(p.angle) * p.radius * 0.42 + Math.sin(p.angle + p.tilt) * 28;
        const pz = Math.sin(p.angle) * p.radius * 0.65;
        const proj = projectPoint({ x: px, y: py, z: pz }, rotX, rotY, w, h);
        const alpha = proj.depth < 0 ? 0.85 : 0.3;
        const size = proj.depth < 0 ? 3.2 : 2.0;
        ctx.beginPath();
        ctx.arc(proj.sx, proj.sy, size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha;
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      // Project shield layers
      const projBack = backShield.map((p) => projectPoint(p, rotX, rotY, w, h));
      const projFront = shieldOutline.map((p) => projectPoint(p, rotX, rotY, w, h));
      const projInner = innerShield.map((p) => projectPoint(p, rotX, rotY, w, h));

      // Extrusion struts between back and front shield
      ctx.strokeStyle = 'rgba(123, 208, 255, 0.25)';
      ctx.lineWidth = 1;
      for (let i = 0; i < projFront.length; i++) {
        ctx.beginPath();
        ctx.moveTo(projBack[i].sx, projBack[i].sy);
        ctx.lineTo(projFront[i].sx, projFront[i].sy);
        ctx.stroke();
      }

      // Back shield wireframe
      ctx.beginPath();
      projBack.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      ctx.closePath();
      ctx.strokeStyle = 'rgba(160, 120, 255, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Front shield glass fill & luminous stroke
      ctx.beginPath();
      projFront.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(40, 42, 51, 0.78)';
      ctx.fill();
      ctx.strokeStyle = '#d0bcff';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Inner shield wireframe
      ctx.beginPath();
      projInner.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      ctx.closePath();
      ctx.strokeStyle = 'rgba(123, 208, 255, 0.78)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Core energy pulse
      const core = projectPoint({ x: 0, y: -4, z: 24 }, rotX, rotY, w, h);
      const pulseR = 29 + Math.sin(t * 2.8) * 4;
      ctx.beginPath();
      ctx.arc(core.sx, core.sy, pulseR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(208, 188, 255, 0.18)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(core.sx, core.sy, 12.5, 0, Math.PI * 2);
      ctx.fillStyle = '#7bd0ff';
      ctx.fill();

      animId = window.requestAnimationFrame(render);
    };

    animId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(animId);
  }, []);

  return (
    <div
      ref={stageRef}
      onMouseDown={() => {
        pointerRef.current.dragging = true;
      }}
      className="relative w-full h-[380px] sm:h-[440px] lg:h-[490px] max-w-xl rounded-xl bg-surface-container-low/65 backdrop-blur-xl overflow-hidden flex items-center justify-center p-space-md shadow-[0_0_32px_rgba(160,120,255,0.35),0_0_12px_rgba(123,208,255,0.3)] select-none cursor-grab active:cursor-grabbing"
    >
      <div className="absolute inset-0 bg-gradient-to-tr from-primary/10 via-transparent to-tertiary/10 pointer-events-none" />

      <div
        className="relative w-full h-full flex items-center justify-center transition-transform duration-150 ease-out"
        style={{
          transform: `perspective(1000px) translate3d(${pointerOffset.x}px, ${pointerOffset.y}px, 0) rotateX(${pointerOffset.rx}deg) rotateY(${pointerOffset.ry}deg)`,
        }}
      >
        <div className="absolute w-72 h-72 rounded-full bg-primary/20 blur-3xl animate-pulse pointer-events-none" />
        <div className="absolute w-56 h-56 rounded-full bg-tertiary/15 blur-2xl pointer-events-none" />
        <canvas ref={canvasRef} className="w-full h-full max-w-[460px] max-h-[460px] -mt-6 relative z-10" />
      </div>

      <div className="absolute bottom-5 left-5 right-5 z-20 flex items-center justify-between gap-space-md px-space-md py-space-sm rounded-lg bg-surface-container-high/85 backdrop-blur-md">
        <div className="flex flex-col">
          <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
            PREDICTIVE BUFFER
          </span>
          <span className="font-body-sm text-body-sm text-on-surface">
            +18m Optimal Recovery
          </span>
        </div>
        <div className="flex items-center gap-space-xs">
          <span className="material-symbols-outlined text-primary text-[18px]">
            shield_with_heart
          </span>
          <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
            99.4% CONFIDENCE
          </span>
        </div>
      </div>
    </div>
  );
};
