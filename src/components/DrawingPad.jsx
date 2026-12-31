import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  useCallback,
} from 'react';
import {
  Brush,
  PaintBucket,
  Eraser,
  Undo2,
  Redo2,
  Trash2,
  Download,
  Highlighter,
  Palette,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react';
import { PALETTE_COLORS } from '../data/gameModes';

const CANVAS_W = 800;
const CANVAS_H = 540;
const BRUSH_SIZES = [4, 9, 16, 26, 38];
const QUICK_COLORS = ['#0f172a', '#2563eb', '#22c55e', '#f59e0b', '#ef4444'];

function hexToRgba(hex) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 255];
}

function floodFillCanvas(ctx, startX, startY, fillHex) {
  const x0 = Math.floor(startX);
  const y0 = Math.floor(startY);
  if (x0 < 0 || x0 >= CANVAS_W || y0 < 0 || y0 >= CANVAS_H) return;

  const imgData = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
  const data = imgData.data;
  const idx0 = (y0 * CANVAS_W + x0) * 4;
  const targetR = data[idx0];
  const targetG = data[idx0 + 1];
  const targetB = data[idx0 + 2];
  const [fillR, fillG, fillB] = hexToRgba(fillHex);

  if (
    Math.abs(targetR - fillR) < 8 &&
    Math.abs(targetG - fillG) < 8 &&
    Math.abs(targetB - fillB) < 8
  ) {
    return;
  }

  const tol = 36;
  const match = (i) =>
    Math.abs(data[i] - targetR) <= tol &&
    Math.abs(data[i + 1] - targetG) <= tol &&
    Math.abs(data[i + 2] - targetB) <= tol;

  const visited = new Uint8Array(CANVAS_W * CANVAS_H);
  const stack = [x0, y0];

  while (stack.length > 0) {
    const y = stack.pop();
    const x = stack.pop();
    let lx = x;
    while (lx >= 0 && !visited[y * CANVAS_W + lx] && match((y * CANVAS_W + lx) * 4)) {
      lx--;
    }
    lx++;
    let spanAbove = false;
    let spanBelow = false;
    while (lx < CANVAS_W && !visited[y * CANVAS_W + lx] && match((y * CANVAS_W + lx) * 4)) {
      const p = y * CANVAS_W + lx;
      visited[p] = 1;
      const di = p * 4;
      data[di] = fillR;
      data[di + 1] = fillG;
      data[di + 2] = fillB;
      data[di + 3] = 255;

      if (y > 0) {
        const up = (y - 1) * CANVAS_W + lx;
        const upMatch = !visited[up] && match(up * 4);
        if (!spanAbove && upMatch) {
          stack.push(lx, y - 1);
          spanAbove = true;
        } else if (spanAbove && !upMatch) {
          spanAbove = false;
        }
      }
      if (y < CANVAS_H - 1) {
        const dn = (y + 1) * CANVAS_W + lx;
        const dnMatch = !visited[dn] && match(dn * 4);
        if (!spanBelow && dnMatch) {
          stack.push(lx, y + 1);
          spanBelow = true;
        } else if (spanBelow && !dnMatch) {
          spanBelow = false;
        }
      }
      lx++;
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

export const DrawingPad = forwardRef(function DrawingPad(
  {
    canDraw,
    showRating,
    ratingGiven,
    onRate,
    overlay,
    onStroke,
    onFill,
    onClearCanvas,
    hotkeys = { brush: 'b', marker: 'm', fill: 'f', eraser: 'e', undo: 'u', clear: 'c' },
  },
  ref
) {
  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);
  const pointsRef = useRef([]);
  const historyRef = useRef([]);
  const redoRef = useRef([]);
  const onClearCanvasRef = useRef(onClearCanvas);
  onClearCanvasRef.current = onClearCanvas;

  const [color, setColor] = useState('#000000');
  const [isRainbow, setIsRainbow] = useState(false);
  const rainbowHueRef = useRef(0);
  const [brushSize, setBrushSize] = useState(9);
  const [tool, setTool] = useState('brush'); // brush | marker | fill | eraser
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sizeOpen, setSizeOpen] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const syncHistoryFlags = useCallback(() => {
    setCanUndo(historyRef.current.length > 1);
    setCanRedo(redoRef.current.length > 0);
  }, []);

  const pushSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const snap = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
    historyRef.current.push(snap);
    if (historyRef.current.length > 30) historyRef.current.shift();
    redoRef.current = [];
    syncHistoryFlags();
  }, [syncHistoryFlags]);

  const clearToWhite = useCallback((saveSnapshot = true, emit = false) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.restore();
    if (saveSnapshot) {
      pushSnapshot();
    } else {
      historyRef.current = [ctx.getImageData(0, 0, CANVAS_W, CANVAS_H)];
      redoRef.current = [];
      syncHistoryFlags();
    }
    if (emit && onClearCanvasRef.current) onClearCanvasRef.current();
  }, [pushSnapshot, syncHistoryFlags]);

  useEffect(() => {
    clearToWhite(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUndo = useCallback(() => {
    if (historyRef.current.length <= 1) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const current = historyRef.current.pop();
    redoRef.current.push(current);
    const prev = historyRef.current[historyRef.current.length - 1];
    ctx.putImageData(prev, 0, 0);
    syncHistoryFlags();
  }, [syncHistoryFlags]);

  const handleRedo = useCallback(() => {
    if (redoRef.current.length === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const next = redoRef.current.pop();
    historyRef.current.push(next);
    ctx.putImageData(next, 0, 0);
    syncHistoryFlags();
  }, [syncHistoryFlags]);

  // Keyboard shortcuts while drawing (respects customized hotkeys)
  useEffect(() => {
    if (!canDraw) return;
    const onKey = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      const k = e.key.toLowerCase();
      if (k === (hotkeys.brush || 'b').toLowerCase()) setTool('brush');
      else if (k === (hotkeys.fill || 'f').toLowerCase()) setTool('fill');
      else if (k === (hotkeys.eraser || 'e').toLowerCase()) setTool('eraser');
      else if (k === (hotkeys.marker || 'm').toLowerCase()) setTool('marker');
      else if (k === (hotkeys.undo || 'u').toLowerCase() || (e.ctrlKey && k === 'z')) {
        e.preventDefault();
        handleUndo();
      } else if (k === (hotkeys.clear || 'c').toLowerCase() && !e.ctrlKey) {
        clearToWhite(true, true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canDraw, hotkeys, handleUndo, clearToWhite]);

  useImperativeHandle(ref, () => ({
    clear: () => clearToWhite(false),
    drawStroke: (pts, strokeColor = '#000000', strokeSize = 8) => {
      const canvas = canvasRef.current;
      if (!canvas || !pts || pts.length === 0) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = strokeColor;
      ctx.fillStyle = strokeColor;
      ctx.lineWidth = strokeSize;
      if (pts.length === 1) {
        ctx.beginPath();
        ctx.arc(pts[0].x, pts[0].y, strokeSize / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length - 1; i++) {
          const midX = (pts[i].x + pts[i + 1].x) / 2;
          const midY = (pts[i].y + pts[i + 1].y) / 2;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
        ctx.stroke();
      }
      ctx.restore();
    },
    fillAt: (x, y, fillColor) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      floodFillCanvas(ctx, x, y, fillColor);
    },
  }), [clearToWhite]);

  const getCoords = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_W / rect.width;
    const scaleY = CANVAS_H / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const getActiveColor = () => {
    if (!isRainbow) return color;
    rainbowHueRef.current = (rainbowHueRef.current + 6) % 360;
    return `hsl(${rainbowHueRef.current}, 95%, 52%)`;
  };

  const applyContextStyle = (ctx, overrideColor = null) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const strokeCol = overrideColor || getActiveColor();
    if (tool === 'eraser') {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffffff';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = brushSize * 1.35;
    } else if (tool === 'marker') {
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = strokeCol;
      ctx.fillStyle = strokeCol;
      ctx.lineWidth = brushSize * 1.5;
    } else {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = strokeCol;
      ctx.fillStyle = strokeCol;
      ctx.lineWidth = brushSize;
    }
    return strokeCol;
  };

  const onPointerDown = (e) => {
    if (!canDraw) return;
    e.preventDefault();
    setPaletteOpen(false);
    setSizeOpen(false);

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const pt = getCoords(e);

    if (tool === 'fill') {
      const fillHex = isRainbow ? '#f43f5e' : color;
      floodFillCanvas(ctx, pt.x, pt.y, fillHex);
      pushSnapshot();
      onFill?.(pt.x, pt.y, fillHex);
      return;
    }

    canvas.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    pointsRef.current = [pt];

    ctx.save();
    applyContextStyle(ctx);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const onPointerMove = (e) => {
    if (!canDraw || !isDrawingRef.current) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const pt = getCoords(e);
    const pts = pointsRef.current;
    pts.push(pt);

    if (pts.length < 2) return;
    const p1 = pts[pts.length - 2];
    const p2 = pts[pts.length - 1];
    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2;

    ctx.save();
    applyContextStyle(ctx);
    ctx.beginPath();
    if (pts.length === 2) {
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(midX, midY);
    } else {
      const p0 = pts[pts.length - 3];
      const prevMidX = (p0.x + p1.x) / 2;
      const prevMidY = (p0.y + p1.y) / 2;
      ctx.moveTo(prevMidX, prevMidY);
      ctx.quadraticCurveTo(p1.x, p1.y, midX, midY);
    }
    ctx.stroke();
    ctx.restore();
  };

  const onPointerUp = (e) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const finalPts = pointsRef.current;
    pointsRef.current = [];
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (finalPts.length > 0 && onStroke) {
      onStroke(
        finalPts,
        tool === 'eraser' ? '#ffffff' : isRainbow ? `hsl(${rainbowHueRef.current}, 95%, 52%)` : color,
        tool === 'eraser' ? brushSize * 1.35 : tool === 'marker' ? brushSize * 1.5 : brushSize
      );
    }
    pushSnapshot();
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `doodleblitz-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="db-canvas-section">
      <div className="db-canvas-stage">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          className={`db-canvas ${canDraw ? 'db-canvas-drawable' : ''}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />

        {showRating && !canDraw && (
          <div className="db-rate-buttons">
            <button
              type="button"
              className={`db-rate-btn db-rate-up ${ratingGiven === 'up' ? 'active' : ''}`}
              onClick={() => onRate('up')}
              disabled={Boolean(ratingGiven)}
              title="Like drawing"
            >
              <ThumbsUp size={16} />
            </button>
            <button
              type="button"
              className={`db-rate-btn db-rate-down ${ratingGiven === 'down' ? 'active' : ''}`}
              onClick={() => onRate('down')}
              disabled={Boolean(ratingGiven)}
              title="Dislike drawing"
            >
              <ThumbsDown size={16} />
            </button>
          </div>
        )}

        {overlay && <div className="db-canvas-overlay">{overlay}</div>}
      </div>

      {canDraw && (
        <div className="db-toolbar">
          {/* Expandable Color Palette */}
          {paletteOpen && (
            <div className="db-palette-popover">
              <div className="db-palette-grid">
                {PALETTE_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`db-color-dot ${color === c ? 'active' : ''}`}
                    style={{ backgroundColor: c }}
                    onClick={() => {
                      setColor(c);
                      setIsRainbow(false);
                      if (tool === 'eraser') setTool('brush');
                      setPaletteOpen(false);
                    }}
                    aria-label={`Color ${c}`}
                  />
                ))}
              </div>
              <div className="db-custom-row">
                <label className="db-custom-color-label">
                  <Palette size={14} /> Custom:
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => {
                      setColor(e.target.value);
                      setIsRainbow(false);
                      if (tool === 'eraser') setTool('brush');
                    }}
                  />
                </label>
                <button
                  type="button"
                  className={`db-rainbow-btn ${isRainbow ? 'active' : ''}`}
                  onClick={() => {
                    setIsRainbow(true);
                    if (tool === 'eraser') setTool('brush');
                    setPaletteOpen(false);
                  }}
                  title="Rainbow Brush"
                >
                  🌈 Rainbow
                </button>
              </div>
            </div>
          )}

          {/* Expandable Size Popover */}
          {sizeOpen && (
            <div className="db-size-popover">
              {BRUSH_SIZES.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  className={`db-size-opt ${brushSize === sz ? 'active' : ''}`}
                  onClick={() => {
                    setBrushSize(sz);
                    setSizeOpen(false);
                  }}
                  title={`Size ${sz}px`}
                >
                  <span
                    className="db-size-circle"
                    style={{
                      width: Math.min(24, Math.max(5, sz * 0.65)),
                      height: Math.min(24, Math.max(5, sz * 0.65)),
                      backgroundColor: tool === 'eraser' ? '#64748b' : color,
                    }}
                  />
                </button>
              ))}
            </div>
          )}

          <div className="db-toolbar-row">
            <button
              type="button"
              className="db-tool-btn db-current-color"
              onClick={() => {
                setPaletteOpen((v) => !v);
                setSizeOpen(false);
              }}
              title="All Colors & Rainbow"
              style={{
                background: isRainbow
                  ? 'conic-gradient(#ef4444, #f97316, #facc15, #22c55e, #3b82f6, #a855f7, #ef4444)'
                  : color,
              }}
            />

            <div className="db-quick-colors">
              {QUICK_COLORS.map((qc) => (
                <button
                  key={qc}
                  type="button"
                  className={`db-quick-swatch ${!isRainbow && color === qc ? 'active' : ''}`}
                  style={{ backgroundColor: qc }}
                  onClick={() => {
                    setColor(qc);
                    setIsRainbow(false);
                    if (tool === 'eraser') setTool('brush');
                  }}
                  aria-label={`Quick color ${qc}`}
                />
              ))}
            </div>

            <button
              type="button"
              className="db-tool-btn"
              onClick={() => {
                setSizeOpen((v) => !v);
                setPaletteOpen(false);
              }}
              title="Brush Size"
            >
              <span
                className="db-size-circle"
                style={{
                  width: Math.min(20, Math.max(5, brushSize * 0.55)),
                  height: Math.min(20, Math.max(5, brushSize * 0.55)),
                  backgroundColor: '#0f172a',
                }}
              />
            </button>

            <div className="db-tool-divider" />

            <button
              type="button"
              className={`db-tool-btn ${tool === 'brush' ? 'active' : ''}`}
              onClick={() => setTool('brush')}
              title={`Brush (${(hotkeys.brush || 'b').toUpperCase()})`}
            >
              <Brush size={18} />
            </button>
            <button
              type="button"
              className={`db-tool-btn ${tool === 'marker' ? 'active' : ''}`}
              onClick={() => setTool('marker')}
              title={`Marker (${(hotkeys.marker || 'm').toUpperCase()})`}
            >
              <Highlighter size={18} />
            </button>
            <button
              type="button"
              className={`db-tool-btn ${tool === 'fill' ? 'active' : ''}`}
              onClick={() => setTool('fill')}
              title={`Bucket Fill (${(hotkeys.fill || 'f').toUpperCase()})`}
            >
              <PaintBucket size={18} />
            </button>
            <button
              type="button"
              className={`db-tool-btn ${tool === 'eraser' ? 'active' : ''}`}
              onClick={() => setTool('eraser')}
              title={`Eraser (${(hotkeys.eraser || 'e').toUpperCase()})`}
            >
              <Eraser size={18} />
            </button>

            <div className="db-tool-divider" />

            <button
              type="button"
              className="db-tool-btn"
              onClick={handleUndo}
              disabled={!canUndo}
              title={`Undo (${(hotkeys.undo || 'u').toUpperCase()})`}
            >
              <Undo2 size={18} />
            </button>
            <button
              type="button"
              className="db-tool-btn"
              onClick={handleRedo}
              disabled={!canRedo}
              title="Redo"
            >
              <Redo2 size={18} />
            </button>
            <button
              type="button"
              className="db-tool-btn db-tool-danger"
              onClick={() => clearToWhite(true, true)}
              title={`Clear Canvas (${(hotkeys.clear || 'c').toUpperCase()})`}
            >
              <Trash2 size={18} />
            </button>
            <button
              type="button"
              className="db-tool-btn"
              onClick={handleDownload}
              title="Save Drawing PNG"
            >
              <Download size={18} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
