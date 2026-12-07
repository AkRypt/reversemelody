"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  blobToAudioBuffer,
  formatDuration,
  pickMimeType,
  playAudioBuffer,
  reverseAudioBuffer,
  stopSource,
} from "@/lib/audio";

type Phase =
  | "home"
  | "record"
  | "pass"
  | "guess"
  | "imitate"
  | "reveal";

type Clip = {
  blob: Blob;
  durationMs: number;
  buffer: AudioBuffer;
  reversed: AudioBuffer;
};

export default function HomePage() {
  const [phase, setPhase] = useState<Phase>("home");
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState(false);
  const [playingLabel, setPlayingLabel] = useState("");
  const [original, setOriginal] = useState<Clip | null>(null);
  const [imitation, setImitation] = useState<Clip | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startedAtRef = useRef(0);
  const tickRef = useRef<number | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const recordTargetRef = useRef<"original" | "imitate">("original");

  const ensureAudioCtx = () => {
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new Ctx();
    }
    return audioCtxRef.current;
  };

  const clearTick = () => {
    if (tickRef.current != null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
  };

  const stopMic = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    mediaRecorderRef.current = null;
  };

  const stopPlayback = () => {
    stopSource(sourceRef.current);
    sourceRef.current = null;
    setPlaying(false);
    setPlayingLabel("");
  };

  useEffect(() => {
    return () => {
      clearTick();
      stopPlayback();
      stopMic();
      void audioCtxRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetGame = () => {
    clearTick();
    stopPlayback();
    stopMic();
    setRecording(false);
    setElapsedMs(0);
    setError("");
    setOriginal(null);
    setImitation(null);
    setPhase("home");
  };

  const startRecording = async (target: "original" | "imitate") => {
    setError("");
    stopPlayback();
    recordTargetRef.current = target;

    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This browser can’t access the microphone.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      ensureAudioCtx();

      const mimeType = pickMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];
      startedAtRef.current = performance.now();
      setElapsedMs(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        clearTick();
        setRecording(false);
        const durationMs = performance.now() - startedAtRef.current;
        setElapsedMs(durationMs);
        const type = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        stopMic();

        if (blob.size < 800) {
          setError("That take was too short — try a longer snatch of the song.");
          return;
        }

        try {
          const ctx = ensureAudioCtx();
          if (ctx.state === "suspended") await ctx.resume();
          const buffer = await blobToAudioBuffer(ctx, blob);
          const reversed = reverseAudioBuffer(ctx, buffer);
          const clip: Clip = { blob, durationMs, buffer, reversed };

          if (recordTargetRef.current === "original") {
            setOriginal(clip);
            setImitation(null);
            setPhase("pass");
          } else {
            setImitation(clip);
            setPhase("reveal");
          }
        } catch {
          setError("Couldn’t decode that recording. Try again.");
        }
      };

      recorder.start(120);
      setRecording(true);
      setPhase(target === "original" ? "record" : "imitate");
      tickRef.current = window.setInterval(() => {
        setElapsedMs(performance.now() - startedAtRef.current);
      }, 200);
    } catch {
      setError("Microphone permission denied. Allow mic access and try again.");
      stopMic();
    }
  };

  const stopRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    recorder.stop();
  };

  const playBuffer = async (buffer: AudioBuffer, label: string) => {
    setError("");
    stopPlayback();
    const ctx = ensureAudioCtx();
    if (ctx.state === "suspended") await ctx.resume();
    setPlaying(true);
    setPlayingLabel(label);
    sourceRef.current = playAudioBuffer(ctx, buffer, () => {
      sourceRef.current = null;
      setPlaying(false);
      setPlayingLabel("");
    });
  };

  return (
    <main className="flex flex-1 flex-col">
      <header className="mb-6 flex items-start justify-between gap-3 animate-riseIn">
        <div className="flex items-center gap-3">
          <Image
            src="/reversemelody-logo.svg"
            alt=""
            width={52}
            height={52}
            className="rounded-2xl shadow-lg shadow-orange-500/20"
            priority
          />
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--RM-muted)]">
              AkxH Games
            </p>
            <h1 className="RM-brand text-3xl leading-none sm:text-4xl">Reverse Melody</h1>
          </div>
        </div>
        {phase !== "home" && (
          <button type="button" className="RM-btn-ghost text-sm px-3 py-2" onClick={resetGame}>
            New game
          </button>
        )}
      </header>

      {phase === "home" && (
        <section className="RM-panel animate-scaleIn rounded-3xl p-6 sm:p-7">
          <p className="text-base leading-relaxed text-[color:var(--RM-text)] sm:text-lg">
            Pass one phone. Someone sings a snatch of a song. The next person hears it{" "}
            <span className="text-[color:var(--RM-accent-2)]">backwards</span> and tries to guess —
            or imitate the reverse and flip it forward.
          </p>
          <ol className="mt-5 space-y-2 text-sm text-[color:var(--RM-muted)]">
            <li>1. Record a short sing-along.</li>
            <li>2. Hand the phone over — they hear it reversed.</li>
            <li>3. Guess the song, or mimic the reverse for a forward reveal.</li>
          </ol>
          <button
            type="button"
            className="RM-btn mt-7 w-full"
            onClick={() => void startRecording("original")}
          >
            Start singing
          </button>
          {error && <p className="mt-3 text-sm text-red-300">{error}</p>}
        </section>
      )}

      {phase === "record" && (
        <section className="RM-panel animate-scaleIn flex flex-1 flex-col rounded-3xl p-6 sm:p-7">
          <p className="text-sm uppercase tracking-[0.16em] text-[color:var(--RM-teal)]">
            Player A · recording
          </p>
          <h2 className="mt-2 font-display text-2xl">Sing into the mic</h2>
          <p className="mt-2 text-[color:var(--RM-muted)]">
            A few bars is enough. Keep it recognizable — then end your turn.
          </p>
          <Waveform active={recording} />
          <p className="mt-4 text-center font-display text-4xl tabular-nums tracking-tight">
            {formatDuration(elapsedMs)}
          </p>
          <div className="mt-auto space-y-3 pt-8">
            {recording ? (
              <button type="button" className="RM-btn-danger w-full" onClick={stopRecording}>
                End turn
              </button>
            ) : (
              <button
                type="button"
                className="RM-btn w-full"
                onClick={() => void startRecording("original")}
              >
                Record again
              </button>
            )}
            {error && <p className="text-sm text-red-300">{error}</p>}
          </div>
        </section>
      )}

      {phase === "pass" && original && (
        <section className="RM-panel animate-scaleIn flex flex-1 flex-col rounded-3xl p-6 sm:p-7">
          <p className="text-sm uppercase tracking-[0.16em] text-[color:var(--RM-accent-2)]">
            Pass the phone
          </p>
          <h2 className="mt-2 font-display text-2xl">Hand it to the next player</h2>
          <p className="mt-2 text-[color:var(--RM-muted)]">
            Don’t peek. They’ll hear your {formatDuration(original.durationMs)} take in reverse.
          </p>
          <div className="mt-8 flex flex-1 items-center justify-center">
            <div className="rounded-full border border-[color:var(--RM-border)] px-8 py-10 text-center">
              <p className="font-display text-5xl text-[color:var(--RM-accent)]">↻</p>
              <p className="mt-2 text-sm text-[color:var(--RM-muted)]">ready to reverse</p>
            </div>
          </div>
          <button type="button" className="RM-btn mt-6 w-full" onClick={() => setPhase("guess")}>
            I’m the next player
          </button>
        </section>
      )}

      {phase === "guess" && original && (
        <section className="RM-panel animate-scaleIn flex flex-1 flex-col rounded-3xl p-6 sm:p-7">
          <p className="text-sm uppercase tracking-[0.16em] text-[color:var(--RM-teal)]">
            Guess the song
          </p>
          <h2 className="mt-2 font-display text-2xl">Play it backwards</h2>
          <p className="mt-2 text-[color:var(--RM-muted)]">
            Listen, shout your guess, then try mimicking the reverse if you want a forward reveal.
          </p>
          <Waveform active={playing} />
          <div className="mt-6 space-y-3">
            <button
              type="button"
              className="RM-btn w-full"
              onClick={() => void playBuffer(original.reversed, "Reversed take")}
              disabled={playing}
            >
              {playing && playingLabel === "Reversed take" ? "Playing…" : "Play reversed"}
            </button>
            {playing && (
              <button type="button" className="RM-btn-ghost w-full" onClick={stopPlayback}>
                Stop
              </button>
            )}
            <button
              type="button"
              className="RM-btn-ghost w-full"
              onClick={() => void startRecording("imitate")}
            >
              Imitate the reverse
            </button>
            <button
              type="button"
              className="RM-btn-danger w-full"
              onClick={() => void playBuffer(original.buffer, "Original forward")}
              disabled={playing}
            >
              {playing && playingLabel === "Original forward"
                ? "Playing…"
                : "Reveal original song"}
            </button>
            <button type="button" className="RM-btn-ghost w-full" onClick={resetGame}>
              New game
            </button>
          </div>
          {error && <p className="mt-3 text-sm text-red-300">{error}</p>}
        </section>
      )}

      {phase === "imitate" && (
        <section className="RM-panel animate-scaleIn flex flex-1 flex-col rounded-3xl p-6 sm:p-7">
          <p className="text-sm uppercase tracking-[0.16em] text-[color:var(--RM-accent)]">
            Imitation take
          </p>
          <h2 className="mt-2 font-display text-2xl">Copy the reversed sound</h2>
          <p className="mt-2 text-[color:var(--RM-muted)]">
            Mimic what you heard backwards. We’ll reverse your take so you can hear a forward guess.
          </p>
          <Waveform active={recording} />
          <p className="mt-4 text-center font-display text-4xl tabular-nums tracking-tight">
            {formatDuration(elapsedMs)}
          </p>
          <div className="mt-auto space-y-3 pt-8">
            {recording ? (
              <button type="button" className="RM-btn-danger w-full" onClick={stopRecording}>
                Stop &amp; reverse mine
              </button>
            ) : (
              <button
                type="button"
                className="RM-btn w-full"
                onClick={() => void startRecording("imitate")}
              >
                Record imitation
              </button>
            )}
            <button type="button" className="RM-btn-ghost w-full" onClick={() => setPhase("guess")}>
              Back to guess
            </button>
            {error && <p className="text-sm text-red-300">{error}</p>}
          </div>
        </section>
      )}

      {phase === "reveal" && original && (
        <section className="RM-panel animate-scaleIn flex flex-1 flex-col rounded-3xl p-6 sm:p-7">
          <p className="text-sm uppercase tracking-[0.16em] text-[color:var(--RM-accent-2)]">
            Reveal
          </p>
          <h2 className="mt-2 font-display text-2xl">Compare the takes</h2>
          <p className="mt-2 text-[color:var(--RM-muted)]">
            Play your imitation reversed (forward-ish), or hear the original singing forward.
          </p>
          <Waveform active={playing} />
          <div className="mt-6 space-y-3">
            {imitation && (
              <button
                type="button"
                className="RM-btn w-full"
                onClick={() => void playBuffer(imitation.reversed, "Imitation → forward")}
                disabled={playing}
              >
                {playing && playingLabel === "Imitation → forward"
                  ? "Playing…"
                  : "Play my take reversed"}
              </button>
            )}
            <button
              type="button"
              className="RM-btn-danger w-full"
              onClick={() => void playBuffer(original.buffer, "Original forward")}
              disabled={playing}
            >
              {playing && playingLabel === "Original forward"
                ? "Playing…"
                : "Reveal original song"}
            </button>
            <button
              type="button"
              className="RM-btn-ghost w-full"
              onClick={() => void playBuffer(original.reversed, "Original reversed")}
              disabled={playing}
            >
              Play original reversed
            </button>
            {playing && (
              <button type="button" className="RM-btn-ghost w-full" onClick={stopPlayback}>
                Stop
              </button>
            )}
            <button type="button" className="RM-btn w-full" onClick={resetGame}>
              New game
            </button>
          </div>
          {error && <p className="mt-3 text-sm text-red-300">{error}</p>}
        </section>
      )}

      <footer className="mt-8 text-center text-xs text-[color:var(--RM-muted)]">
        Local pass-the-phone · no accounts · mic stays on this device
      </footer>
    </main>
  );
}

function Waveform({ active }: { active: boolean }) {
  const bars = [0.35, 0.7, 0.45, 0.9, 0.55, 0.8, 0.4, 0.65, 0.5, 0.75, 0.42, 0.88];
  return (
    <div
      className="mt-8 flex h-24 items-end justify-center gap-1.5 rounded-2xl border border-[color:var(--RM-border)] bg-black/20 px-4 py-3"
      aria-hidden
    >
      {bars.map((h, i) => (
        <span
          key={i}
          className={`w-1.5 rounded-full bg-gradient-to-t from-[color:var(--RM-accent)] to-[color:var(--RM-accent-2)] ${
            active ? "animate-wave" : "opacity-40"
          }`}
          style={{
            height: `${h * 100}%`,
            animationDelay: active ? `${i * 0.08}s` : undefined,
          }}
        />
      ))}
    </div>
  );
}
