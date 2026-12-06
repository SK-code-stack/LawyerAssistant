import React, { useEffect, useRef } from 'react';
import { OrbState } from '../../types';

interface GlobeCanvasProps {
  state: OrbState;
  micVolume: number;
  compact?: boolean;
  isReducedMotion?: boolean;
}

export const GlobeCanvas: React.FC<GlobeCanvasProps> = ({
  state,
  micVolume,
  compact = false,
  isReducedMotion = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Mutable animation state references to avoid React state re-renders
  const animRef = useRef({
    state,
    micVolume,
    smoothVolume: 0,
    rotY: 0,
    tiltX: 0.28,
    time: 0,
    implosion: 0, // For done state shockwave
    rafId: 0,
    isVisible: true,
  });

  // Keep animRef in sync with incoming props
  useEffect(() => {
    animRef.current.state = state;
    animRef.current.micVolume = micVolume;
  }, [state, micVolume]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    // Particle count: 650 for normal, 130 for compact
    const count = compact ? 130 : 650;
    const basePositions = new Float32Array(count * 3);
    const particlePhases = new Float32Array(count);

    // 1. Fibonacci Sphere Generation
    const phi = Math.PI * (3 - Math.sqrt(5)); // Golden ratio angle (~2.39996)
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const radius = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = phi * i;
      const x = Math.cos(theta) * radius;
      const z = Math.sin(theta) * radius;

      basePositions[i * 3] = x;
      basePositions[i * 3 + 1] = y;
      basePositions[i * 3 + 2] = z;

      particlePhases[i] = Math.atan2(z, x) * 2 + y * 3;
    }

    // 2. Pre-computed Adjacency Links (Front-facing neural network lines)
    // Avoids O(N^2) distance calculations in the hot animation loop!
    const links: [number, number][] = [];
    if (!compact) {
      const maxDistance = 0.22;
      const maxDistanceSq = maxDistance * maxDistance;
      const maxLinksPerNode = 2;
      const linkCounts = new Uint8Array(count);

      for (let i = 0; i < count; i++) {
        if (linkCounts[i] >= maxLinksPerNode) continue;
        const x1 = basePositions[i * 3];
        const y1 = basePositions[i * 3 + 1];
        const z1 = basePositions[i * 3 + 2];

        for (let j = i + 1; j < count; j++) {
          if (linkCounts[i] >= maxLinksPerNode) break;
          if (linkCounts[j] >= maxLinksPerNode) continue;

          const dx = x1 - basePositions[j * 3];
          const dy = y1 - basePositions[j * 3 + 1];
          const dz = z1 - basePositions[j * 3 + 2];
          const distSq = dx * dx + dy * dy + dz * dz;

          if (distSq < maxDistanceSq) {
            links.push([i, j]);
            linkCounts[i]++;
            linkCounts[j]++;
          }
        }
      }
    }

    // Canvas sizing with DPR cap at 2
    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.floor(rect.width);
      height = Math.floor(rect.height);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    resize();

    // Visibility listener to pause loop when tab is hidden
    const handleVisibilityChange = () => {
      animRef.current.isVisible = !document.hidden;
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Arrays for transformed coordinates per frame
    const projX = new Float32Array(count);
    const projY = new Float32Array(count);
    const projZ = new Float32Array(count);
    const projScale = new Float32Array(count);

    // ==========================================
    // 3. Main Animation Loop (60 FPS, Zero Allocations)
    // ==========================================
    const render = () => {
      if (!animRef.current.isVisible) {
        animRef.current.rafId = requestAnimationFrame(render);
        return;
      }

      const st = animRef.current.state;
      const targetVol = animRef.current.micVolume;

      // Spring-like lerp for voice volume
      animRef.current.smoothVolume += (targetVol - animRef.current.smoothVolume) * 0.16;
      const sVol = animRef.current.smoothVolume;

      // Rotation speed per state
      let speedY = 0.009;
      if (st === 'listening') speedY = 0.015;
      else if (st === 'thinking') speedY = 0.038;
      else if (st === 'working') speedY = 0.02;
      else if (st === 'speaking') speedY = 0.014;

      if (!isReducedMotion) {
        animRef.current.rotY += speedY;
        animRef.current.time += 0.02;
      }

      const time = animRef.current.time;
      const rotY = animRef.current.rotY;
      const tiltX = animRef.current.tiltX;

      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(tiltX);
      const sinX = Math.sin(tiltX);

      const cx = width / 2;
      const cy = height / 2;

      // Base globe radius: scales comfortably within container bounds
      let baseR = Math.min(width, height) * (compact ? 0.4 : 0.38);

      // State radius adjustments
      if (st === 'listening') {
        baseR *= 1.08 + sVol * 0.15;
      } else if (st === 'thinking') {
        baseR *= 0.88;
      } else if (st === 'speaking') {
        // Synthesized vocal envelope wave
        const speechEnvelope =
          0.04 * Math.sin(time * 6) + 0.025 * Math.sin(time * 12 + 1.2);
        baseR *= 1.02 + speechEnvelope;
      }

      // Clear canvas with deep transparent wipe
      ctx.clearRect(0, 0, width, height);

      // ==========================================
      // A. Central Luminous Plasma Core
      // ==========================================
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      const coreRadius = compact ? 8 : 18;
      const coreGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, coreRadius * 2.2);

      if (st === 'done') {
        coreGrad.addColorStop(0, '#FFFFFF');
        coreGrad.addColorStop(0.3, '#3FB68B');
        coreGrad.addColorStop(0.7, 'rgba(63, 182, 139, 0.4)');
        coreGrad.addColorStop(1, 'rgba(63, 182, 139, 0)');
      } else if (st === 'listening') {
        coreGrad.addColorStop(0, '#FFFFFF');
        coreGrad.addColorStop(0.3, '#FFD269');
        coreGrad.addColorStop(0.7, 'rgba(224, 169, 59, 0.45)');
        coreGrad.addColorStop(1, 'rgba(224, 169, 59, 0)');
      } else if (st === 'thinking') {
        coreGrad.addColorStop(0, '#FFFFFF');
        coreGrad.addColorStop(0.35, '#4DE3FF');
        coreGrad.addColorStop(0.7, 'rgba(139, 124, 255, 0.45)');
        coreGrad.addColorStop(1, 'rgba(77, 227, 255, 0)');
      } else if (st === 'speaking') {
        coreGrad.addColorStop(0, '#FFFFFF');
        coreGrad.addColorStop(0.35, '#6EE7B7');
        coreGrad.addColorStop(0.7, 'rgba(63, 182, 139, 0.5)');
        coreGrad.addColorStop(1, 'rgba(77, 227, 255, 0)');
      } else {
        // Idle & Working
        coreGrad.addColorStop(0, '#FFF5D6');
        coreGrad.addColorStop(0.35, '#DFBE6E');
        coreGrad.addColorStop(0.65, 'rgba(77, 227, 255, 0.35)');
        coreGrad.addColorStop(1, 'rgba(200, 162, 74, 0)');
      }

      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, coreRadius * 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // ==========================================
      // B. 3D Particle Calculations & Perspective Projection
      // ==========================================
      const fov = 3.2;

      for (let i = 0; i < count; i++) {
        let x = basePositions[i * 3];
        let y = basePositions[i * 3 + 1];
        let z = basePositions[i * 3 + 2];

        // Surface traveling ripple wave even in idle
        const wave = Math.sin(time * 2.5 + particlePhases[i]) * 0.038;
        let rFactor = 1 + wave;

        // Reactive voice displacement in listening
        if (st === 'listening') {
          const vNoise = Math.sin(i * 3.8 + time * 7);
          rFactor += sVol * (0.2 + 0.16 * vNoise);
        } else if (st === 'thinking') {
          // Shimmering jitter
          rFactor += Math.sin(time * 12 + i) * 0.05;
        }

        x *= rFactor;
        y *= rFactor;
        z *= rFactor;

        // 3D Rotation (Y then tilt X)
        const x1 = x * cosY + z * sinY;
        const y1 = y;
        const z1 = -x * sinY + z * cosY;

        const x2 = x1;
        const y2 = y1 * cosX - z1 * sinX;
        const z2 = y1 * sinX + z1 * cosX;

        // Perspective scale factor
        const pScale = fov / (fov + z2);

        projX[i] = cx + x2 * baseR * pScale;
        projY[i] = cy + y2 * baseR * pScale;
        projZ[i] = z2;
        projScale[i] = pScale;
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // ==========================================
      // C. Neural Network Links (Front-Facing Only)
      // ==========================================
      if (!compact && links.length > 0) {
        ctx.lineWidth = 0.8;
        for (let l = 0; l < links.length; l++) {
          const i1 = links[l][0];
          const i2 = links[l][1];
          const z1 = projZ[i1];
          const z2 = projZ[i2];

          // Draw links only if both particles are facing front
          if (z1 > -0.15 && z2 > -0.15) {
            const avgZ = (z1 + z2) / 2;
            const alpha = Math.min(0.35, Math.max(0.05, (avgZ + 0.15) * 0.3));

            if (st === 'thinking') {
              ctx.strokeStyle = `rgba(77, 227, 255, ${alpha * 1.3})`;
            } else if (st === 'done') {
              ctx.strokeStyle = `rgba(63, 182, 139, ${alpha * 1.4})`;
            } else if (st === 'speaking') {
              ctx.strokeStyle = `rgba(110, 231, 183, ${alpha * 1.2})`;
            } else {
              ctx.strokeStyle = `rgba(127, 181, 255, ${alpha})`;
            }

            ctx.beginPath();
            ctx.moveTo(projX[i1], projY[i1]);
            ctx.lineTo(projX[i2], projY[i2]);
            ctx.stroke();
          }
        }
      }

      // ==========================================
      // D. Draw Particles (Additive Depth-Cueing)
      // ==========================================
      for (let i = 0; i < count; i++) {
        const px = projX[i];
        const py = projY[i];
        const z = projZ[i];
        const scale = projScale[i];

        // Depth cueing: front particles larger and brighter
        const depth = (z + 1) / 2; // 0 (back) to 1 (front)
        const radius = Math.max(0.6, (compact ? 1.4 : 2.2) * scale * (0.6 + depth * 0.7));
        const alpha = Math.min(1, Math.max(0.18, 0.2 + depth * 0.8));

        // Color mapping by state and latitude
        const origY = basePositions[i * 3 + 1]; // -1 (bottom) to +1 (top)

        let r = 200, g = 162, b = 74; // Gold default

        if (st === 'thinking') {
          // Electric cyan to violet
          if (origY > 0.1) {
            r = 77; g = 227; b = 255; // Cyan
          } else {
            r = 139; g = 124; b = 255; // Violet
          }
        } else if (st === 'done') {
          // Emerald to warm gold rim
          if (origY > 0.4) {
            r = 223; g = 190; b = 110; // Gold rim
          } else {
            r = 63; g = 182; b = 139; // Emerald
          }
        } else if (st === 'speaking') {
          // Emerald to cyan
          if (origY > 0) {
            r = 110; g = 231; b = 183;
          } else {
            r = 77; g = 227; b = 255;
          }
        } else if (st === 'listening') {
          // Saturated amber-gold with cyan sparks
          if (i % 7 === 0) {
            r = 77; g = 227; b = 255; // Electric cyan spark
          } else {
            r = 255; g = 210; b = 105; // Bright gold
          }
        } else {
          // Idle: Gold at top, cyan at bottom, violet transition
          if (origY > 0.25) {
            r = 223; g = 190; b = 110; // Gold
          } else if (origY < -0.25) {
            r = 77; g = 227; b = 255; // Cyan
          } else {
            r = 127; g = 181; b = 255; // Ice blue
          }
        }

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      // Continue loop unless reduced motion requested
      if (!isReducedMotion) {
        animRef.current.rafId = requestAnimationFrame(render);
      }
    };

    // Initial trigger
    animRef.current.rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animRef.current.rafId);
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [compact, isReducedMotion]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full flex items-center justify-center pointer-events-none"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
};
