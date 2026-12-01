import React, { useEffect, useRef } from 'react';

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

export const CursorEffects: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const pointer = {
      x: -9999,
      y: -9999,
      ringX: -9999,
      ringY: -9999,
      lastEmitX: -9999,
      lastEmitY: -9999,
      hoveringInteractive: false,
      active: false,
    };

    const sparks: Spark[] = [];
    const ripples: Ripple[] = [];

    const onMouseMove = (e: MouseEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
      if (pointer.ringX < -5000) {
        pointer.ringX = e.clientX;
        pointer.ringY = e.clientY;
        pointer.lastEmitX = e.clientX;
        pointer.lastEmitY = e.clientY;
      }

      const target = e.target as HTMLElement | null;
      pointer.hoveringInteractive = Boolean(
        target?.closest('a, button, input, select, textarea, [role="button"]')
      );

      const moveDist = Math.hypot(e.clientX - pointer.lastEmitX, e.clientY - pointer.lastEmitY);
      if (moveDist > 12) {
        pointer.lastEmitX = e.clientX;
        pointer.lastEmitY = e.clientY;
        sparks.push({
          x: e.clientX + (Math.random() - 0.5) * 6,
          y: e.clientY + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 0.9,
          vy: (Math.random() - 0.5) * 0.9 - 0.3,
          life: 0,
          maxLife: 24 + Math.random() * 14,
          size: 1.6 + Math.random() * 1.6,
          color: sparks.length % 2 === 0 ? '#7bd0ff' : '#d0bcff',
        });
        if (sparks.length > 36) sparks.shift();
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      ripples.push({ x: e.clientX, y: e.clientY, radius: 6, alpha: 0.75 });
    };

    const onMouseLeave = () => {
      pointer.active = false;
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    document.addEventListener('mouseleave', onMouseLeave);

    let animId = 0;
    let angle = 0;

    const render = () => {
      angle += 0.03;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (pointer.active && pointer.x > -5000) {
        pointer.ringX += (pointer.x - pointer.ringX) * 0.18;
        pointer.ringY += (pointer.y - pointer.ringY) * 0.18;

        // Soft ambient cursor glow
        const aura = ctx.createRadialGradient(
          pointer.ringX,
          pointer.ringY,
          2,
          pointer.ringX,
          pointer.ringY,
          140
        );
        aura.addColorStop(0, 'rgba(123, 208, 255, 0.12)');
        aura.addColorStop(0.5, 'rgba(208, 188, 255, 0.05)');
        aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = aura;
        ctx.fillRect(pointer.ringX - 140, pointer.ringY - 140, 280, 280);

        // Tactical dashed rotating outer reticle
        const ringRadius = pointer.hoveringInteractive ? 22 : 16;
        ctx.save();
        ctx.translate(pointer.ringX, pointer.ringY);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.setLineDash([7, 5]);
        ctx.arc(0, 0, ringRadius, 0, Math.PI * 2);
        ctx.strokeStyle = pointer.hoveringInteractive
          ? 'rgba(123, 208, 255, 0.78)'
          : 'rgba(208, 188, 255, 0.48)';
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Crisp inner dot synced to cursor
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, pointer.hoveringInteractive ? 3.5 : 2.5, 0, Math.PI * 2);
        ctx.fillStyle = '#7bd0ff';
        ctx.fill();
      }

      // Draw fading trail sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.life += 1;
        if (s.life >= s.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        const alpha = 1 - s.life / s.maxLife;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * alpha, 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.globalAlpha = alpha * 0.85;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Draw click pulse ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.radius += 2.6;
        r.alpha *= 0.91;
        if (r.alpha < 0.03) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(123, 208, 255, ${r.alpha})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      animId = window.requestAnimationFrame(render);
    };

    animId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('mouseleave', onMouseLeave);
    };
  }, []);

  return (
    <div aria-hidden="true" className="fixed inset-0 z-30 pointer-events-none overflow-hidden">
      <canvas ref={canvasRef} className="w-full h-full" />
    </div>
  );
};
