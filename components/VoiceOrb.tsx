"use client";

import React, { useEffect, useRef } from "react";
import { OrbState } from "@/lib/types";

interface VoiceOrbProps {
  state: OrbState;
  isListening: boolean;
  onToggle: () => void;
}

export const VoiceOrb: React.FC<VoiceOrbProps> = ({ state, isListening, onToggle }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let angle = 0;

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const baseR = 54;

      angle += isListening ? 0.04 : 0.01;

      // Glow Core
      const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, baseR * 1.5);
      if (isListening) {
        grad.addColorStop(0, "rgba(232, 201, 121, 0.45)");
        grad.addColorStop(0.6, "rgba(201, 162, 75, 0.2)");
      } else {
        grad.addColorStop(0, "rgba(201, 162, 75, 0.25)");
        grad.addColorStop(0.6, "rgba(201, 162, 75, 0.08)");
      }
      grad.addColorStop(1, "rgba(8, 12, 20, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 1.5, 0, Math.PI * 2);
      ctx.fill();

      // Outer Ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 1.15, 0, Math.PI * 2);
      ctx.strokeStyle = isListening ? "rgba(232, 201, 121, 0.9)" : "rgba(201, 162, 75, 0.5)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.restore();

      // Inner Ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-angle * 1.5);
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 0.85, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(201, 162, 75, 0.7)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 8]);
      ctx.stroke();
      ctx.restore();

      // Center Microphone Dot
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fillStyle = isListening ? "#E8C979" : "#C9A24B";
      ctx.shadowColor = "rgba(232, 201, 121, 0.8)";
      ctx.shadowBlur = isListening ? 15 : 6;
      ctx.fill();
      ctx.shadowBlur = 0;

      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, [isListening, state]);

  return (
    <div className="flex flex-col items-center justify-center my-2">
      <button
        type="button"
        onClick={onToggle}
        aria-label={isListening ? "Ruk jayein" : "Bol kar hukum dein"}
        className="relative group focus:outline-none rounded-full p-2 hover:scale-105 transition-transform"
      >
        <canvas ref={canvasRef} width={180} height={180} className="block cursor-pointer" />
      </button>

      {/* Clear Status Message */}
      <div className="text-center mt-1">
        <div className="text-base sm:text-lg font-medium text-brass">
          {isListening
            ? "Sun raha hoon… (Aap boliye)"
            : state === "working"
            ? "Soch raha hoon…"
            : "Tap karein aur bol kar hukum dein"}
        </div>
        <div className="text-xs text-ivory-muted tracking-wide">
          {isListening ? "Bolna khatam karne ke liye dobara tap karein" : "Urdu, Roman Urdu ya English mein boliye"}
        </div>
      </div>
    </div>
  );
};
