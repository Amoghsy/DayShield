import React, { useEffect, useRef } from 'react';

interface StarNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  phase: number;
}

export const DashboardBackdrop: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const mouse = { x: -9999, y: -9999, smoothX: -9999, smoothY: -9999 };
    const handleMouseMove = (e: MouseEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      if (mouse.smoothX < -5000) {
        mouse.smoothX = e.clientX;
        mouse.smoothY = e.clientY;
      }
    };
    const handleMouseLeave = () => {
      mouse.x = -9999;
      mouse.y = -9999;
    };

    window.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseleave', handleMouseLeave);

    const wInit = Math.max(800, window.innerWidth);
    const hInit = Math.max(600, window.innerHeight);
    const nodes: StarNode[] = Array.from({ length: 44 }, (_, i) => ({
      x: (i * 137) % wInit,
      y: (i * 89) % hInit,
      vx: (i % 2 === 0 ? 1 : -1) * (0.22 + (i % 4) * 0.09),
      vy: (i % 3 === 0 ? 1 : -1) * (0.16 + (i % 3) * 0.08),
      radius: 1.5 + (i % 3) * 0.85,
      color: i % 2 === 0 ? '#7bd0ff' : '#d0bcff',
      phase: i * 0.45,
    }));

    let animId = 0;
    let t = 0;

    const render = () => {
      t += prefersReduced ? 0 : 0.016;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      if (mouse.x > -5000) {
        mouse.smoothX += (mouse.x - mouse.smoothX) * 0.14;
        mouse.smoothY += (mouse.y - mouse.smoothY) * 0.14;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // 1. Flowing edge-to-edge aurora blooms
      const orbs = [
        {
          x: w * 0.14 + Math.sin(t * 0.42) * 85,
          y: h * 0.2 + Math.cos(t * 0.35) * 55,
          r: 420,
          color: 'rgba(160, 120, 255, 0.18)',
        },
        {
          x: w * 0.86 + Math.cos(t * 0.38) * 90,
          y: h * 0.28 + Math.sin(t * 0.32) * 65,
          r: 390,
          color: 'rgba(123, 208, 255, 0.16)',
        },
        {
          x: w * 0.5 + Math.sin(t * 0.28 + 1.2) * 140,
          y: h * 0.82 + Math.cos(t * 0.31) * 50,
          r: 460,
          color: 'rgba(123, 208, 255, 0.13)',
        },
      ];

      orbs.forEach((orb) => {
        const g = ctx.createRadialGradient(orb.x, orb.y, 12, orb.x, orb.y, orb.r);
        g.addColorStop(0, orb.color);
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      });

      // 2. Subtle drifting spatial mesh
      const gridStep = 72;
      const offsetX = (t * 10) % gridStep;
      const offsetY = (t * 7) % gridStep;
      ctx.strokeStyle = 'rgba(208, 188, 255, 0.045)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = -gridStep + offsetX; x < w + gridStep; x += gridStep) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = -gridStep + offsetY; y < h + gridStep; y += gridStep) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();

      // 3. Soft vertical radar scan sweep
      if (!prefersReduced) {
        const scanY = ((t * 58) % (h + 240)) - 120;
        const scanGrad = ctx.createLinearGradient(0, scanY - 70, 0, scanY + 70);
        scanGrad.addColorStop(0, 'rgba(123, 208, 255, 0)');
        scanGrad.addColorStop(0.5, 'rgba(123, 208, 255, 0.075)');
        scanGrad.addColorStop(1, 'rgba(123, 208, 255, 0)');
        ctx.fillStyle = scanGrad;
        ctx.fillRect(0, scanY - 70, w, 140);
      }

      // 4. Interactive aurora wave ribbons across viewport
      const ribbons = [
        { yBase: h * 0.22, amp: 36, freq: 0.0042, speed: 1.05, color: 'rgba(123, 208, 255, 0.2)' },
        { yBase: h * 0.42, amp: 46, freq: 0.0034, speed: -0.82, color: 'rgba(208, 188, 255, 0.18)' },
        { yBase: h * 0.64, amp: 38, freq: 0.0046, speed: 0.72, color: 'rgba(160, 120, 255, 0.16)' },
        { yBase: h * 0.84, amp: 30, freq: 0.0052, speed: -0.95, color: 'rgba(123, 208, 255, 0.15)' },
      ];

      ribbons.forEach((rb) => {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 20) {
          let y =
            rb.yBase +
            Math.sin(x * rb.freq + t * rb.speed) * rb.amp +
            Math.cos(x * rb.freq * 0.55 - t * rb.speed * 0.6) * (rb.amp * 0.45);

          if (mouse.x > -5000) {
            const dx = x - mouse.smoothX;
            const dy = y - mouse.smoothY;
            const d = Math.hypot(dx, dy);
            if (d < 220) {
              const push = (1 - d / 220) * 28;
              y += dy >= 0 ? push : -push;
            }
          }

          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = rb.color;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      });

      // 5. Cursor ambient glow field
      if (mouse.x > -5000) {
        const cursorSpot = ctx.createRadialGradient(
          mouse.smoothX,
          mouse.smoothY,
          8,
          mouse.smoothX,
          mouse.smoothY,
          260
        );
        cursorSpot.addColorStop(0, 'rgba(123, 208, 255, 0.16)');
        cursorSpot.addColorStop(0.5, 'rgba(160, 120, 255, 0.08)');
        cursorSpot.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = cursorSpot;
        ctx.fillRect(0, 0, w, h);
      }

      // 6. Drifting constellation nodes & cursor filaments
      nodes.forEach((n) => {
        if (!prefersReduced) {
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < -24) n.x = w + 24;
          if (n.x > w + 24) n.x = -24;
          if (n.y < -24) n.y = h + 24;
          if (n.y > h + 24) n.y = -24;
        }

        const nearCursor =
          mouse.x > -5000 && Math.hypot(mouse.smoothX - n.x, mouse.smoothY - n.y) < 200;

        if (nearCursor) {
          const dist = Math.hypot(mouse.smoothX - n.x, mouse.smoothY - n.y);
          const strength = 1 - dist / 200;
          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(mouse.smoothX, mouse.smoothY);
          ctx.strokeStyle = `rgba(123, 208, 255, ${strength * 0.34})`;
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }

        const pulse = 0.5 + Math.sin(t * 2.1 + n.phase) * 0.25 + (nearCursor ? 0.25 : 0);
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius + (nearCursor ? 1.1 : 0), 0, Math.PI * 2);
        ctx.fillStyle = n.color;
        ctx.globalAlpha = Math.min(0.95, pulse);
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      // Inter-node links
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
          if (d < 150) {
            ctx.beginPath();
            ctx.moveTo(nodes[i].x, nodes[i].y);
            ctx.lineTo(nodes[j].x, nodes[j].y);
            ctx.strokeStyle = `rgba(208, 188, 255, ${(1 - d / 150) * 0.16})`;
            ctx.lineWidth = 0.85;
            ctx.stroke();
          }
        }
      }

      if (!prefersReduced) {
        animId = window.requestAnimationFrame(render);
      }
    };

    animId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  return (
    <div aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
      <canvas ref={canvasRef} className="w-full h-full" />
    </div>
  );
};
