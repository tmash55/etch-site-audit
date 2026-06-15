"use client";

import { useRef, useState } from "react";
import { MicIcon, StopIcon } from "@/components/icons";

type RecState = "idle" | "recording" | "processing";

export default function VoiceRecorder({
  auditId,
  onTranscript,
  compact = false,
}: {
  auditId: string;
  onTranscript: (transcript: string, audioUrl: string | null) => void;
  compact?: boolean;
}) {
  const [state, setState] = useState<RecState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  async function start() {
    setMessage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : "audio/webm";
      const rec = new MediaRecorder(stream, { mimeType });
      chunks.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks.current, { type: mimeType });
        await transcribe(blob, mimeType);
      };
      rec.start();
      recorder.current = rec;
      setSeconds(0);
      timer.current = setInterval(() => setSeconds((s) => s + 1), 1000);
      setState("recording");
    } catch {
      setMessage(
        "Microphone unavailable. Allow mic access in Settings, or type your notes below."
      );
    }
  }

  function stop() {
    if (timer.current) clearInterval(timer.current);
    recorder.current?.stop();
    setState("processing");
  }

  async function transcribe(blob: Blob, mimeType: string) {
    try {
      const form = new FormData();
      const ext = mimeType === "audio/mp4" ? "m4a" : "webm";
      form.append("file", blob, `note.${ext}`);
      form.append("auditId", auditId);
      const res = await fetch("/api/transcribe", { method: "POST", body: form });
      const body = await res.json();
      if (!res.ok) {
        setMessage(
          body.error ??
            "Transcription failed. Your audio was saved — type a summary below."
        );
        return;
      }
      onTranscript(body.transcript, body.audioUrl ?? null);
    } catch {
      setMessage("Transcription failed. Check your connection and try again.");
    } finally {
      setState("idle");
    }
  }

  // Static bar pattern; each bar pulses on its own delay so the wave feels live.
  const BARS = [12, 22, 16, 30, 24, 36, 20, 32, 26, 38, 22, 34, 18, 28, 14, 24, 30, 18, 26, 14];

  return (
    <div className={compact ? "" : "mt-3"}>
      {compact ? (
        <button
          onClick={start}
          disabled={state !== "idle"}
          aria-label="Record voice note"
          className={`flex h-6 w-6 items-center justify-center transition-transform active:scale-[0.9] disabled:opacity-60 ${
            state === "recording" ? "animate-pulse text-red-600" : ""
          }`}
        >
          <MicIcon className="h-6 w-6" />
        </button>
      ) : (
        <button
          onClick={start}
          disabled={state !== "idle"}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-etch-bright py-3.5 text-sm font-semibold text-etch-mid transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          {state === "processing" ? (
            "Transcribing…"
          ) : state === "recording" ? (
            "Recording…"
          ) : (
            <>
              <MicIcon /> Record Voice Note
            </>
          )}
        </button>
      )}

      {state === "recording" && (
        <div className="fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/30" aria-hidden />
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-surface px-6 pt-6 text-center shadow-[0_-8px_30px_rgba(0,0,0,0.12)] safe-bottom">
            <p className="text-base font-bold">Voice Note</p>
            <div
              className="mt-6 flex h-12 items-center justify-center gap-[5px]"
              aria-hidden
            >
              {BARS.map((h, i) => (
                <span
                  key={i}
                  className="waveform-bar w-[4px] rounded-full bg-etch-bright"
                  style={{
                    height: `${h}px`,
                    animationDelay: `${(i % 7) * 0.13}s`,
                  }}
                />
              ))}
            </div>
            <p className="mt-4 text-sm font-medium tabular-nums text-gray-400">
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
            </p>
            <button
              onClick={stop}
              aria-label="Stop recording"
              className="mx-auto mb-2 mt-5 flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-white shadow-lg shadow-red-600/30 transition-transform active:scale-[0.94]"
            >
              <StopIcon className="h-6 w-6" />
            </button>
            <p className="pb-1 text-xs text-gray-400">
              Tap stop when you&apos;re done — we&apos;ll transcribe it for you.
            </p>
          </div>
        </div>
      )}

      {message && <p className="mt-2 text-xs text-amber-700">{message}</p>}
    </div>
  );
}
