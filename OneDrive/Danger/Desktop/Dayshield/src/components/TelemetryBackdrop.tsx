import React, { useEffect, useRef } from 'react';

interface DriftNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  phase: number;
}

export const TelemetryBackdrop: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const mouse = { x: -9999, y: -9999 };
    const handleMouseMove = (e: MouseEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };
    const handleMouseLeave = () => {
      mouse.x = -9999;
      mouse.y = -9999;
    };

    window.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseleave', handleMouseLeave);

    const wInit = window.innerWidth;
    const hInit = window.innerHeight;
    const nodes: DriftNode[] = Array.from({ length: 34 }, (_, i) => ({
      x: ((i * 97) % Math.max(400, wInit)),
      y: ((i * 61) % Math.max(400, hInit)),
      vx: ((i % 2 === 0 ? 1 : -1) * (0.18 + (i % 4) * 0.08)),
      vy: ((i % 3 === 0 ? 1 : -1) * (0.14 + (i % 3) * 0.07)),
      radius: 1.6 + (i % 3) * 0.8,
      color: i % 2 === 0 ? '#7bd0ff' : '#d0bcff',
      phase: i * 0.5,
    }));

    let animId = 0;
    let t = 0;

    const render = () => {
      t += prefersReduced ? 0 : 0.015;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // 1. Ambient drifting radar glow orbs
      const orb1X = w * 0.18 + Math.sin(t * 0.45) * 60;
      const orb1Y = h * 0.25 + Math.cos(t * 0.35) * 40;
      const g1 = ctx.createRadialGradient(orb1X, orb1Y, 10, orb1X, orb1Y, 320);
      g1.addColorStop(0, 'rgba(160, 120, 255, 0.12)');
      g1.addColorStop(1, 'rgba(160, 120, 255, 0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, w, h);

      const orb2X = w * 0.82 + Math.cos(t * 0.4) * 65;
      const orb2Y = h * 0.7 + Math.sin(t * 0.38) * 50;
      const g2 = ctx.createRadialGradient(orb2X, orb2Y, 10, orb2X, orb2Y, 340);
      g2.addColorStop(0, 'rgba(123, 208, 255, 0.11)');
      g2.addColorStop(1, 'rgba(123, 208, 255, 0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, w, h);

      // 2. Subtle drifting telemetry coordinate grid
      const gridStep = 64;
      const offsetX = (t * 14) % gridStep;
      const offsetY = (t * 9) % gridStep;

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

      // 3. Flowing corridor wave vectors across background
      const waveConfigs = [
        { yBase: h * 0.26, amp: 32, freq: 0.0045, speed: 1.1, color: 'rgba(123, 208, 255, 0.12)' },
        { yBase: h * 0.54, amp: 42, freq: 0.0038, speed: -0.85, color: 'rgba(208, 188, 255, 0.11)' },
        { yBase: h * 0.8, amp: 28, freq: 0.005, speed: 0.7, color: 'rgba(160, 120, 255, 0.09)' },
      ];

      waveConfigs.forEach((wc) => {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 24) {
          const dy =
            Math.sin(x * wc.freq + t * wc.speed) * wc.amp +
            Math.cos(x * wc.freq * 0.6 - t * wc.speed * 0.7) * (wc.amp * 0.45);
          const y = wc.yBase + dy;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = wc.color;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      });

      // 4. Drifting telemetry nodes + cursor constellation filaments
      nodes.forEach((n) => {
        if (!prefersReduced) {
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < -20) n.x = w + 20;
          if (n.x > w + 20) n.x = -20;
          if (n.y < -20) n.y = h + 20;
          if (n.y > h + 20) n.y = -20;
        }

        const dx = mouse.x - n.x;
        const dy = mouse.y - n.y;
        const dist = Math.hypot(dx, dy);
        const nearCursor = mouse.x > -5000 && dist < 190;

        if (nearCursor) {
          const strength = 1 - dist / 190;
          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.strokeStyle = `rgba(123, 208, 255, ${strength * 0.28})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        const pulse = 0.45 + Math.sin(t * 2 + n.phase) * 0.25 + (nearCursor ? 0.3 : 0);
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius + (nearCursor ? 1 : 0), 0, Math.PI * 2);
        ctx.fillStyle = n.color;
        ctx.globalAlpha = Math.min(0.95, pulse);
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      // Connect nearby nodes subtly
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
          if (d < 145) {
            ctx.beginPath();
            ctx.moveTo(nodes[i].x, nodes[i].y);
            ctx.lineTo(nodes[j].x, nodes[j].y);
            ctx.strokeStyle = `rgba(208, 188, 255, ${(1 - d / 145) * 0.14})`;
            ctx.lineWidth = 0.8;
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
