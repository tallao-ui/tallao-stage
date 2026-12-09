// Turns PNG frames (and an optional voice-over) into an MP4 inside the browser with WebCodecs, so
// recording needs no ffmpeg. Video: H.264 when the browser can encode it, VP9 otherwise. Audio: AAC
// when available, Opus otherwise. Both fit in an .mp4, written by Mediabunny.
import { BufferTarget, EncodedAudioPacketSource, EncodedPacket, EncodedVideoPacketSource, Mp4OutputFormat, Output } from "mediabunny";

export interface EncoderInfo {
  codec: "avc" | "vp9";
  audio: "aac" | "opus" | null;
}

export interface AudioInput {
  /** URL the page can fetch */
  url: string;
  /** seconds of the file that match the first frame */
  from: number;
  /** length to keep, in seconds */
  length: number;
}

const SAMPLE_RATE = 48_000;

export async function createEncoder(width: number, height: number, fps: number, audio?: AudioInput, bitrate = 12_000_000) {
  const video = await pick([
    { kind: "avc" as const, codec: "avc1.640033" }, // High profile, level 5.1: up to 4096x2304
    { kind: "vp9" as const, codec: "vp09.00.51.08" },
  ], (c) => VideoEncoder.isConfigSupported({ codec: c.codec, width, height, bitrate, framerate: fps }));
  if (!video) throw new Error("this browser cannot encode H.264 or VP9 with WebCodecs");

  let pcm: AudioBuffer | null = null;
  let audioCodec: { kind: "aac" | "opus"; codec: string } | null = null;
  if (audio) {
    const res = await fetch(audio.url);
    if (!res.ok) throw new Error(`could not read the audio file (${res.status})`);
    pcm = await new OfflineAudioContext(2, 1, SAMPLE_RATE).decodeAudioData(await res.arrayBuffer());
    const channels = Math.min(2, pcm.numberOfChannels);
    audioCodec = await pick([
      { kind: "aac" as const, codec: "mp4a.40.2" },
      { kind: "opus" as const, codec: "opus" },
    ], (c) => AudioEncoder.isConfigSupported({ codec: c.codec, sampleRate: SAMPLE_RATE, numberOfChannels: channels, bitrate: 192_000 }));
    if (!audioCodec) throw new Error("this browser cannot encode AAC or Opus with WebCodecs");
  }

  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const videoTrack = new EncodedVideoPacketSource(video.kind);
  output.addVideoTrack(videoTrack, { frameRate: fps });
  const audioTrack = pcm && audioCodec ? new EncodedAudioPacketSource(audioCodec.kind) : null;
  if (audioTrack) output.addAudioTrack(audioTrack);
  await output.start();

  let failure: Error | null = null;
  const fail = (e: unknown) => (failure = e instanceof Error ? e : new Error(String(e)));
  // encoders hand chunks over synchronously; the muxer takes them one at a time, in order
  let written: Promise<void> = Promise.resolve();
  const write = (add: () => Promise<void>) => void (written = written.then(add).catch((e) => void fail(e)));

  if (pcm && audioCodec && audio && audioTrack) {
    await encodeAudio(pcm, audioCodec.codec, audio, fail, (chunk, meta) => write(() => audioTrack.add(EncodedPacket.fromEncodedChunk(chunk), meta)));
    await written;
    audioTrack.close();
  }
  if (failure) throw failure;

  const encoder = new VideoEncoder({ output: (chunk, meta) => write(() => videoTrack.add(EncodedPacket.fromEncodedChunk(chunk), meta)), error: fail });
  encoder.configure({
    codec: video.codec,
    width,
    height,
    bitrate,
    framerate: fps,
    latencyMode: "quality",
    ...(video.kind === "avc" ? { avc: { format: "avc" as const } } : {}),
  });

  const frameUs = 1_000_000 / fps;

  return {
    info: { codec: video.kind, audio: audioCodec?.kind ?? null } satisfies EncoderInfo,

    async add(png: Blob, index: number) {
      if (failure) throw failure;
      const bitmap = await createImageBitmap(png);
      const frame = new VideoFrame(bitmap, { timestamp: Math.round(index * frameUs), duration: Math.round(frameUs) });
      encoder.encode(frame, { keyFrame: index % (fps * 2) === 0 });
      frame.close();
      bitmap.close();
      // keep memory flat: wait while the encoder has a backlog
      while (encoder.encodeQueueSize > 4) await new Promise((r) => encoder.addEventListener("dequeue", r, { once: true }));
    },

    async finish(): Promise<ArrayBuffer> {
      await encoder.flush();
      await written;
      if (failure) throw failure;
      encoder.close();
      videoTrack.close();
      await output.finalize();
      return target.buffer!;
    },
  };
}

async function encodeAudio(
  pcm: AudioBuffer,
  codec: string,
  audio: AudioInput,
  fail: (e: unknown) => void,
  output: (chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata) => void,
) {
  const channels = Math.min(2, pcm.numberOfChannels);
  const encoder = new AudioEncoder({ output, error: fail });
  encoder.configure({ codec, sampleRate: SAMPLE_RATE, numberOfChannels: channels, bitrate: 192_000 });
  const first = Math.round(audio.from * SAMPLE_RATE);
  const last = Math.min(pcm.length, first + Math.round(audio.length * SAMPLE_RATE));
  const block = 4096;
  for (let start = first; start < last; start += block) {
    const frames = Math.min(block, last - start);
    const data = new Float32Array(frames * channels);
    for (let c = 0; c < channels; c++) data.set(pcm.getChannelData(c).subarray(start, start + frames), c * frames);
    const chunk = new AudioData({
      format: "f32-planar",
      sampleRate: SAMPLE_RATE,
      numberOfFrames: frames,
      numberOfChannels: channels,
      timestamp: Math.round(((start - first) / SAMPLE_RATE) * 1_000_000),
      data,
    });
    encoder.encode(chunk);
    chunk.close();
  }
  await encoder.flush();
  encoder.close();
}

async function pick<T>(candidates: T[], supported: (c: T) => Promise<{ supported?: boolean }>): Promise<T | null> {
  for (const c of candidates) if ((await supported(c)).supported) return c;
  return null;
}
