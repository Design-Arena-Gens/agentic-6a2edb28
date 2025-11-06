'use client';

import { useCallback, useMemo, useRef, useState } from 'react';

type OutputFormat = 'image/jpeg' | 'image/webp' | 'image/png';

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

async function loadImage(file: File): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = 'async';
  img.loading = 'eager';
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = url;
  });
}

async function imageToCanvas(image: HTMLImageElement, maxWidth: number, maxHeight: number) {
  const { naturalWidth, naturalHeight } = image;
  let targetWidth = naturalWidth;
  let targetHeight = naturalHeight;

  if (maxWidth > 0 || maxHeight > 0) {
    const ratio = Math.min(
      maxWidth > 0 ? maxWidth / naturalWidth : 1,
      maxHeight > 0 ? maxHeight / naturalHeight : 1,
      1
    );
    targetWidth = Math.round(naturalWidth * ratio);
    targetHeight = Math.round(naturalHeight * ratio);
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) throw new Error('Canvas not supported');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, targetWidth, targetHeight);
  return canvas;
}

async function canvasToBlob(canvas: HTMLCanvasElement, type: OutputFormat, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error('Compression failed'));
      resolve(blob);
    }, type, quality);
  });
}

export default function Page() {
  const [file, setFile] = useState<File | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [outputType, setOutputType] = useState<OutputFormat>('image/webp');
  const [quality, setQuality] = useState<number>(0.8);
  const [maxWidth, setMaxWidth] = useState<number>(0);
  const [maxHeight, setMaxHeight] = useState<number>(0);
  const [processing, setProcessing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const dropRef = useRef<HTMLLabelElement | null>(null);

  const fileSizes = useMemo(() => {
    if (!file || !resultUrl) return null;
    const originalSize = file.size;
    return { originalSize };
  }, [file, resultUrl]);

  const onPick = useCallback(() => inputRef.current?.click(), []);

  const onFile = useCallback(async (f: File) => {
    setError(null);
    setFile(f);
    setResultUrl(null);
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    setOriginalUrl(URL.createObjectURL(f));
  }, [originalUrl]);

  const onFiles = useCallback(async (files: FileList | null) => {
    const first = files?.[0];
    if (!first) return;
    await onFile(first);
  }, [onFile]);

  const onDrop = useCallback(async (ev: React.DragEvent) => {
    ev.preventDefault();
    ev.stopPropagation();
    const dt = ev.dataTransfer;
    const f = dt?.files?.[0];
    if (f) await onFile(f);
  }, [onFile]);

  const onDragOver = useCallback((ev: React.DragEvent) => {
    ev.preventDefault();
  }, []);

  const compress = useCallback(async () => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    try {
      const img = await loadImage(file);
      const canvas = await imageToCanvas(img, maxWidth, maxHeight);
      const blob = await canvasToBlob(canvas, outputType, quality);
      if (resultUrl) URL.revokeObjectURL(resultUrl);
      const url = URL.createObjectURL(blob);
      setResultUrl(url);
    } catch (e: any) {
      setError(e?.message || 'Failed to compress image');
    } finally {
      setProcessing(false);
    }
  }, [file, maxWidth, maxHeight, outputType, quality, resultUrl]);

  const download = useCallback(() => {
    if (!resultUrl || !file) return;
    const a = document.createElement('a');
    const ext = outputType === 'image/jpeg' ? 'jpg' : outputType === 'image/webp' ? 'webp' : 'png';
    const base = file.name.replace(/\.[^.]+$/, '');
    a.href = resultUrl;
    a.download = `${base}.compressed.${ext}`;
    a.click();
  }, [resultUrl, file, outputType]);

  const resultSizeText = useMemo(() => {
    if (!file || !resultUrl) return null;
    // We need to fetch the blob size from the object URL
    return (async () => {
      const res = await fetch(resultUrl);
      const blob = await res.blob();
      return formatBytes(blob.size);
    })();
  }, [file, resultUrl]);

  const [resultSize, setResultSize] = useState<string | null>(null);
  const [origSize, setOrigSize] = useState<string | null>(null);

  // Keep sizes in sync when file or result changes
  useMemo(() => {
    if (file) setOrigSize(formatBytes(file.size));
    else setOrigSize(null);

    let active = true;
    if (resultSizeText) {
      resultSizeText.then((s) => active && setResultSize(s));
    } else {
      setResultSize(null);
    }
    return () => { active = false; };
  }, [file, resultSizeText]);

  // Drag highlight
  useMemo(() => {
    const el = dropRef.current;
    if (!el) return;
    const onEnter = () => el.classList.add('highlight');
    const onLeave = () => el.classList.remove('highlight');
    el.addEventListener('dragenter', onEnter);
    el.addEventListener('dragleave', onLeave);
    return () => {
      el.removeEventListener('dragenter', onEnter);
      el.removeEventListener('dragleave', onLeave);
    };
  }, []);

  return (
    <div className="container">
      <div className="card" style={{ marginBottom: 16 }}>
        <h1 className="h1">Image Compress App</h1>
        <p className="muted">Compress images in your browser. No uploads required.</p>
      </div>

      <div className="grid">
        <div className="card">
          <div className="row" style={{ marginBottom: 12 }}>
            <div className="col">
              <label ref={dropRef as any} onDrop={onDrop} onDragOver={onDragOver} className="drop">
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontWeight: 700, marginBottom: 8 }}>Drop image here</div>
                  <div className="small">or</div>
                  <button type="button" className="btn ghost" onClick={onPick} style={{ marginTop: 8 }}>Choose file</button>
                  <input ref={inputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => onFiles(e.target.files)} />
                </div>
              </label>
            </div>
            <div className="col">
              <div className="label"><span>Output format</span>
                <span className="badge">{outputType.replace('image/', '')}</span></div>
              <select className="input" value={outputType} onChange={(e) => setOutputType(e.target.value as OutputFormat)}>
                <option value="image/webp">WEBP (best compression)</option>
                <option value="image/jpeg">JPEG</option>
                <option value="image/png">PNG</option>
              </select>

              <div style={{ height: 12 }} />

              <div className="label"><span>Quality</span><span className="small">{Math.round(quality * 100)}%</span></div>
              <input className="range" type="range" min={0.1} max={1} step={0.01} value={quality} onChange={(e) => setQuality(parseFloat(e.target.value))} />

              <div style={{ height: 12 }} />

              <div className="label"><span>Max width (px)</span><span className="small">0 = original</span></div>
              <input className="input" type="number" min={0} placeholder="0" value={maxWidth} onChange={(e) => setMaxWidth(parseInt(e.target.value || '0', 10))} />

              <div style={{ height: 12 }} />

              <div className="label"><span>Max height (px)</span><span className="small">0 = original</span></div>
              <input className="input" type="number" min={0} placeholder="0" value={maxHeight} onChange={(e) => setMaxHeight(parseInt(e.target.value || '0', 10))} />

              <div style={{ height: 16 }} />

              <div className="row">
                <button className="btn" onClick={compress} disabled={!file || processing}>{processing ? 'Compressing?' : 'Compress'}</button>
                <button className="btn ghost" onClick={download} disabled={!resultUrl}>Download</button>
              </div>
            </div>
          </div>

          <div className="row">
            <div className="col">
              <div className="label"><span>Original</span>{file && <span className="small">{origSize}</span>}</div>
              {originalUrl ? (
                <img className="preview" src={originalUrl} alt="original" />
              ) : (
                <div className="preview" />
              )}
            </div>
            <div className="col">
              <div className="label"><span>Compressed</span>{resultUrl && <span className="small">{resultSize || ''}</span>}</div>
              {resultUrl ? (
                <img className="preview" src={resultUrl} alt="compressed" />
              ) : (
                <div className="preview" />
              )}
            </div>
          </div>

          {error && (
            <div className="small" style={{ color: '#fca5a5', marginTop: 10 }}>{error}</div>
          )}
        </div>
      </div>

      <div className="footer">All processing happens locally in your browser.</div>
    </div>
  );
}
