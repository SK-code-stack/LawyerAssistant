"use client";

import React, { useEffect, useRef } from "react";

interface WaveformProps {
  isListening: boolean;
  onVolumeChange?: (volume: number) => void;
}

export const Waveform: React.FC<WaveformProps> = ({ isListening, onVolumeChange }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;

    const setupAudio = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;

        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        const audioCtx = new AudioCtx();
        audioContextRef.current = audioCtx;

        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        analyserRef.current = analyser;

        const source = audioCtx.createMediaStreamSource(stream);
        source.connect(analyser);
        sourceRef.current = source;
      } catch {}
    };

    if (isListening) {
      setupAudio();
    } else {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
    }

    let tick = 0;
    const dataArray = new Uint8Array(32);

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const width = canvas.width;
      const height = canvas.height;
      const midY = height / 2;

      let avgVolume = 0;

      if (isListening && analyserRef.current) {
        analyserRef.current.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        avgVolume = sum / (dataArray.length * 255);
        onVolumeChange?.(avgVolume);
      } else {
        onVolumeChange?.(0);
      }

      const barCount = 30;
      const barWidth = 3.5;
      const gap = (width - barCount * barWidth) / (barCount - 1);

      tick += 0.08;

      for (let i = 0; i < barCount; i++) {
        let barHeight = 4;

        if (isListening) {
          if (analyserRef.current) {
            const freqVal = dataArray[i % dataArray.length] / 255;
            barHeight = Math.max(4, freqVal * (height * 0.88));
          } else {
            barHeight = Math.max(
              4,
              (Math.sin(tick + i * 0.4) * 0.5 + 0.5) * (height * 0.65)
            );
          }
        } else {
          barHeight = 3 + Math.sin(tick * 0.5 + i * 0.2) * 2;
        }

        const x = i * (barWidth + gap);
        const y = midY - barHeight / 2;

        const grad = ctx.createLinearGradient(0, y, 0, y + barHeight);
        if (isListening) {
          grad.addColorStop(0, "rgba(232, 201, 121, 0.95)");
          grad.addColorStop(1, "rgba(201, 162, 75, 0.4)");
        } else {
          grad.addColorStop(0, "rgba(201, 162, 75, 0.6)");
          grad.addColorStop(1, "rgba(201, 162, 75, 0.15)");
        }

        ctx.fillStyle = grad;
        ctx.fillRect(x, y, barWidth, barHeight);
      }

      animId = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(animId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
      }
    };
  }, [isListening, onVolumeChange]);

  return (
    <div className="w-full flex flex-col justify-center">
      <div className="flex items-center justify-between text-[11px] font-sans tracking-widest text-ivory-muted uppercase mb-1.5 font-medium">
        <span>AAWAZ KI LEHAR / VOICE WAVEFORM</span>
        <span className={isListening ? "text-brass-glow animate-pulse font-bold" : "text-ivory-faint"}>
          {isListening ? "MIC ACTIVE" : "STANDBY"}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        width={280}
        height={46}
        className="w-full h-[46px] block rounded-[2px] bg-[#070B14] border border-brass/30"
      />
    </div>
  );
};
