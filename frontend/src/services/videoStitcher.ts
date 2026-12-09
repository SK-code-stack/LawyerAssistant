import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoadPromise: Promise<FFmpeg> | null = null;

async function getFFmpeg(): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegInstance.loaded) {
    return ffmpegInstance;
  }
  if (ffmpegLoadPromise) {
    return ffmpegLoadPromise;
  }

  ffmpegLoadPromise = (async () => {
    const ffmpeg = new FFmpeg();
    const coreBases = [
      'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm',
      'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm',
    ];

    let lastErr: unknown = null;
    for (const baseURL of coreBases) {
      try {
        await ffmpeg.load({
          coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
          wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
        });
        ffmpegInstance = ffmpeg;
        return ffmpeg;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('Failed to load FFmpeg WebAssembly core.');
  })();

  try {
    return await ffmpegLoadPromise;
  } catch (err) {
    ffmpegLoadPromise = null;
    throw err;
  }
}

/**
 * Stitches a 3-second Chambers Outro Card image onto the end of an MP4 video
 * directly in the browser using FFmpeg WebAssembly.
 */
export async function stitchOutroInBrowser(
  videoUrl: string,
  outroImageUrl: string
): Promise<Blob> {
  const ffmpeg = await getFFmpeg();

  await ffmpeg.writeFile('input.mp4', await fetchFile(videoUrl));
  await ffmpeg.writeFile('outro.png', await fetchFile(outroImageUrl));

  const scalePad =
    'scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p';

  // Try concatenating with audio stream first; fall back to video-only if input has no audio
  let exitCode = await ffmpeg.exec([
    '-i', 'input.mp4',
    '-loop', '1', '-t', '3', '-i', 'outro.png',
    '-f', 'lavfi', '-t', '3', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-filter_complex',
    `[0:v]${scalePad}[v0];[1:v]${scalePad}[v1];[0:a]aformat=sample_rates=44100:channel_layouts=stereo[a0];[v0][a0][v1][2:a]concat=n=2:v=1:a=1[v][a]`,
    '-map', '[v]', '-map', '[a]',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '24',
    '-c:a', 'aac', '-b:a', '128k',
    '-movflags', '+faststart',
    'output.mp4',
  ]);

  if (exitCode !== 0) {
    exitCode = await ffmpeg.exec([
      '-i', 'input.mp4',
      '-loop', '1', '-t', '3', '-i', 'outro.png',
      '-filter_complex',
      `[0:v]${scalePad}[v0];[1:v]${scalePad}[v1];[v0][v1]concat=n=2:v=1:a=0[v]`,
      '-map', '[v]',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '24',
      '-movflags', '+faststart',
      'output.mp4',
    ]);
  }

  if (exitCode !== 0) {
    throw new Error(`Browser FFmpeg exited with code ${exitCode}`);
  }

  const data = await ffmpeg.readFile('output.mp4');
  const bytes = data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array();
  // Clean up temporary WASM files
  await Promise.allSettled([
    ffmpeg.deleteFile('input.mp4'),
    ffmpeg.deleteFile('outro.png'),
    ffmpeg.deleteFile('output.mp4'),
  ]);

  return new Blob([bytes.buffer], { type: 'video/mp4' });
}
