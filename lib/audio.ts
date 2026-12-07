/** Web Audio helpers for reverse playback of recorded blobs. */

export async function blobToAudioBuffer(
  ctx: AudioContext,
  blob: Blob
): Promise<AudioBuffer> {
  const arrayBuffer = await blob.arrayBuffer();
  return ctx.decodeAudioData(arrayBuffer.slice(0));
}

/** Reverse every channel of an AudioBuffer in place (returns a new buffer). */
export function reverseAudioBuffer(ctx: AudioContext, source: AudioBuffer): AudioBuffer {
  const reversed = ctx.createBuffer(
    source.numberOfChannels,
    source.length,
    source.sampleRate
  );

  for (let ch = 0; ch < source.numberOfChannels; ch += 1) {
    const input = source.getChannelData(ch);
    const output = reversed.getChannelData(ch);
    for (let i = 0, j = input.length - 1; i < input.length; i += 1, j -= 1) {
      output[i] = input[j];
    }
  }

  return reversed;
}

export function playAudioBuffer(
  ctx: AudioContext,
  buffer: AudioBuffer,
  onEnded?: () => void
): AudioBufferSourceNode {
  if (ctx.state === "suspended") {
    void ctx.resume();
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  if (onEnded) {
    source.onended = () => onEnded();
  }
  source.start(0);
  return source;
}

export function stopSource(source: AudioBufferSourceNode | null) {
  if (!source) return;
  try {
    source.onended = null;
    source.stop();
  } catch {
    // already stopped
  }
  try {
    source.disconnect();
  } catch {
    // already disconnected
  }
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t));
}
