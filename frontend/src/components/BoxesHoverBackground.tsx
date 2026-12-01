import React, { useEffect, useRef, useState } from 'react';

/**
 * Replace 'not-exported-yet' with your exported Spline public URL, e.g.:
 * 'https://prod.spline.design/YOUR_SCENE_ID/scene.splinecode'
 */
export const SPLINE_DASHBOARD_BG_SCENE_URL = 'not-exported-yet';

interface BoxesHoverBackgroundProps {
  sceneUrl?: string;
}

interface CubeState {
  gx: number;
  gz: number;
  lift: number;
  glow: number;
}

export const BoxesHoverBackground: React.FC<BoxesHoverBackgroundProps> = ({
  sceneUrl = SPLINE_DASHBOARD_BG_SCENE_URL,
}) => {
  const hasValidSplineUrl =
    sceneUrl.startsWith('https://') || sceneUrl.startsWith('http://');
  const [viewerReady, setViewerReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mouseRef = useRef({ x: -9999, y: -9999, smoothX: -9999, smoothY: -9999 });

  useEffect(() => {
    if (!hasValidSplineUrl) return;
    const scriptId = 'spline-viewer-runtime';
    if (document.getElementById(scriptId)) {
      setViewerReady(true);
      return;
    }
    const script = document.createElement('script');
    script.id = scriptId;
    script.type = 'module';
    script.src = 'https://unpkg.com/@splinetool/viewer/build/spline-viewer.js';
    script.onload = () => setViewerReady(true);
    document.head.appendChild(script);
  }, [hasValidSplineUrl]);

  useEffect(() => {
    if (hasValidSplineUrl && viewerReady) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const handleMouseMove = (e: MouseEvent) => {
      mouseRef.current.x = e.clientX;
      mouseRef.current.y = e.clientY;
      if (mouseRef.current.smoothX < -5000) {
        mouseRef.current.smoothX = e.clientX;
        mouseRef.current.smoothY = e.clientY;
      }
    };
    const handleMouseLeave = () => {
      mouseRef.current.x = -9999;
      mouseRef.current.y = -9999;
    };

    window.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseleave', handleMouseLeave);

    // Wide isometric matrix visible across the entire background
    const cols = 10;
    const rows = 10;
    const cubes: CubeState[] = [];
    for (let gz = 0; gz < rows; gz++) {
      for (let gx = 0; gx < cols; gx++) {
        cubes.push({ gx, gz, lift: 0, glow: 0 });
      }
    }

    // 4-dot star clusters like the Spline "Boxes Hover" scene
    const stars = Array.from({ length: 48 }, (_, i) => ({
      rx: ((i * 37 + 11) % 100) / 100,
      ry: ((i * 53 + 19) % 100) / 100,
      phase: i * 0.55,
    }));

    let animId = 0;
    let t = 0;

    const render = () => {
      t += 0.02;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      if (mouseRef.current.x > -5000) {
        mouseRef.current.smoothX += (mouseRef.current.x - mouseRef.current.smoothX) * 0.18;
        mouseRef.current.smoothY += (mouseRef.current.y - mouseRef.current.smoothY) * 0.18;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Background 4-point dot clusters
      stars.forEach((s) => {
        const sx = s.rx * w;
        const sy = s.ry * h;
        const a = 0.2 + Math.sin(t + s.phase) * 0.1;
        ctx.fillStyle = `rgba(180, 175, 235, ${a})`;
        const d = 4.5;
        ctx.fillRect(sx - d, sy, 1.5, 1.5);
        ctx.fillRect(sx + d, sy, 1.5, 1.5);
        ctx.fillRect(sx, sy - d, 1.5, 1.5);
        ctx.fillRect(sx, sy + d, 1.5, 1.5);
      });

      // Cursor radial ambient glow
      if (mouseRef.current.x > -5000) {
        const spot = ctx.createRadialGradient(
          mouseRef.current.smoothX,
          mouseRef.current.smoothY,
          10,
          mouseRef.current.smoothX,
          mouseRef.current.smoothY,
          260
        );
        spot.addColorStop(0, 'rgba(123, 208, 255, 0.18)');
        spot.addColorStop(0.45, 'rgba(160, 120, 255, 0.1)');
        spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = spot;
        ctx.fillRect(0, 0, w, h);
      }

      const scale = Math.max(0.85, Math.min(w, h) / 760);
      const spacing = 92 * scale;
      const halfW = 36 * scale;
      const halfH = 20 * scale;
      const cubeH = 36 * scale;

      // Subtle camera parallax based on cursor position
      const camOffsetX =
        mouseRef.current.x > -5000 ? ((mouseRef.current.smoothX / w) - 0.5) * -28 : 0;
      const camOffsetY =
        mouseRef.current.y > -5000 ? ((mouseRef.current.smoothY / h) - 0.5) * -18 : 0;

      const originX = w * 0.5 + camOffsetX;
      const originY = h * 0.52 + camOffsetY;

      const toIso = (gx: number, gz: number, yOffset = 0) => {
        const cx = gx - (cols - 1) / 2;
        const cz = gz - (rows - 1) / 2;
        return {
          x: originX + (cx - cz) * spacing * 0.78,
          y: originY + (cx + cz) * spacing * 0.43 - yOffset,
        };
      };

      // Glowing isometric gradient floor plate under the matrix
      const padMargin = 0.65;
      const pTop = toIso(-padMargin, -padMargin, -cubeH * 0.45);
      const pRight = toIso(cols - 1 + padMargin, -padMargin, -cubeH * 0.45);
      const pBottom = toIso(cols - 1 + padMargin, rows - 1 + padMargin, -cubeH * 0.45);
      const pLeft = toIso(-padMargin, rows - 1 + padMargin, -cubeH * 0.45);

      const padGrad = ctx.createLinearGradient(pLeft.x, pLeft.y, pRight.x, pRight.y);
      padGrad.addColorStop(0, 'rgba(0, 210, 255, 0.16)');
      padGrad.addColorStop(0.5, 'rgba(160, 120, 255, 0.22)');
      padGrad.addColorStop(1, 'rgba(123, 208, 255, 0.22)');

      ctx.beginPath();
      ctx.moveTo(pTop.x, pTop.y);
      ctx.lineTo(pRight.x, pRight.y);
      ctx.lineTo(pBottom.x, pBottom.y);
      ctx.lineTo(pLeft.x, pLeft.y);
      ctx.closePath();
      ctx.fillStyle = padGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(123, 208, 255, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Sort cubes back-to-front (painter's algorithm)
      const sorted = [...cubes].sort((a, b) => a.gx + a.gz - (b.gx + b.gz));

      sorted.forEach((cube) => {
        const basePos = toIso(cube.gx, cube.gz, 0);
        // Skip off-screen cubes for high FPS
        if (
          basePos.x < -120 ||
          basePos.x > w + 120 ||
          basePos.y < -120 ||
          basePos.y > h + 160
        ) {
          return;
        }

        const dx = mouseRef.current.smoothX - basePos.x;
        const dy = mouseRef.current.smoothY - basePos.y;
        const dist = Math.hypot(dx, dy);
        const hoverRadius = 210 * scale;
        const targetFactor =
          mouseRef.current.x > -5000 ? Math.max(0, 1 - dist / hoverRadius) : 0;
        const ambientWave = (Math.sin(t * 1.3 + cube.gx * 0.7 + cube.gz * 0.7) + 1) * 0.5;

        const targetLift = Math.pow(targetFactor, 1.3) * 38 + ambientWave * 5;
        const targetGlow = Math.min(1, targetFactor * 1.15 + ambientWave * 0.18);

        cube.lift += (targetLift - cube.lift) * 0.16;
        cube.glow += (targetGlow - cube.glow) * 0.16;

        // Subtle glowing tile on floor plate underneath lifted cube
        if (cube.glow > 0.28) {
          ctx.beginPath();
          ctx.moveTo(basePos.x, basePos.y - halfH * 0.9);
          ctx.lineTo(basePos.x + halfW * 0.9, basePos.y);
          ctx.lineTo(basePos.x, basePos.y + halfH * 0.9);
          ctx.lineTo(basePos.x - halfW * 0.9, basePos.y);
          ctx.closePath();
          ctx.fillStyle = `rgba(123, 208, 255, ${(cube.glow - 0.25) * 0.35})`;
          ctx.fill();
        }

        const pos = toIso(cube.gx, cube.gz, cube.lift);
        const x = pos.x;
        const y = pos.y;

        const top = { x, y: y - halfH };
        const right = { x: x + halfW, y };
        const bottom = { x, y: y + halfH };
        const left = { x: x - halfW, y };

        const rightB = { x: right.x, y: right.y + cubeH };
        const bottomB = { x: bottom.x, y: bottom.y + cubeH };
        const leftB = { x: left.x, y: left.y + cubeH };

        const edgeBlend = (cube.gx + cube.gz) / (cols + rows - 2);
        const baseAlpha = 0.32 + cube.glow * 0.68;
        const strokeCol =
          cube.glow > 0.45
            ? `rgba(123, 208, 255, ${baseAlpha})`
            : edgeBlend > 0.5
              ? `rgba(160, 120, 255, ${baseAlpha})`
              : `rgba(88, 210, 255, ${baseAlpha})`;

        ctx.save();
        if (cube.glow > 0.3) {
          ctx.shadowColor = cube.glow > 0.6 ? 'rgba(0, 240, 255, 0.75)' : 'rgba(160, 120, 255, 0.55)';
          ctx.shadowBlur = 16 * cube.glow;
        }

        // Left face
        ctx.beginPath();
        ctx.moveTo(left.x, left.y);
        ctx.lineTo(bottom.x, bottom.y);
        ctx.lineTo(bottomB.x, bottomB.y);
        ctx.lineTo(leftB.x, leftB.y);
        ctx.closePath();
        ctx.fillStyle = 'rgba(7, 9, 15, 0.95)';
        ctx.fill();
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.3 + cube.glow * 0.6;
        ctx.stroke();

        // Right face
        ctx.beginPath();
        ctx.moveTo(bottom.x, bottom.y);
        ctx.lineTo(right.x, right.y);
        ctx.lineTo(rightB.x, rightB.y);
        ctx.lineTo(bottomB.x, bottomB.y);
        ctx.closePath();
        ctx.fillStyle = 'rgba(11, 13, 20, 0.96)';
        ctx.fill();
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.3 + cube.glow * 0.6;
        ctx.stroke();

        // Top face
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(right.x, right.y);
        ctx.lineTo(bottom.x, bottom.y);
        ctx.lineTo(left.x, left.y);
        ctx.closePath();
        ctx.fillStyle = `rgba(14, 17, 26, ${0.92 + cube.glow * 0.07})`;
        ctx.fill();
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.5 + cube.glow * 0.7;
        ctx.stroke();

        ctx.restore();
      });

      animId = window.requestAnimationFrame(render);
    };

    animId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [hasValidSplineUrl, viewerReady]);

  if (hasValidSplineUrl && viewerReady) {
    return (
      <div className="fixed inset-0 z-0 pointer-events-none opacity-80 overflow-hidden">
        <spline-viewer
          url={sceneUrl}
          style={{ width: '100%', height: '100%', background: 'transparent' }}
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none opacity-90 overflow-hidden"
    >
      <canvas ref={canvasRef} className="w-full h-full" />
    </div>
  );
};
