import { useEffect, useRef } from "react";
import {
  createOrb,
  ORB_CANVAS_SIZE,
  type Orb,
} from "../../../extension/orb.js";

interface OrbPictureProps {
  playing: boolean;
  speed: number;
  reverb: number;
}

/**
 * The popup's dust orb (DESIGN.md "Orb", extension/orb.js) as a picture, not
 * a button: condensed with no file or while paused, open while playing. Its
 * tempo follows the speed and its spread the reverb; it never reacts to the
 * music. Hidden from screen readers: the Play button says the same.
 *
 * The page sets the canvas's size (index.css); the drawing is scaled to it,
 * so it stays sharp. It animates only while something moves (the popup's
 * loop), and honours "reduce motion".
 */
export function OrbPicture({ playing, speed, reverb }: OrbPictureProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const orbRef = useRef<Orb>(null);
  const settings = useRef({ on: playing, speed, reverb });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const orb = createOrb(canvas, {
      scale: () => canvas.clientWidth / ORB_CANVAS_SIZE || 1,
    });
    orbRef.current = orb;
    // A resting orb draws nothing new; redraw it once at a new size.
    const resize =
      globalThis.ResizeObserver &&
      new ResizeObserver(() => orb.update(settings.current));
    resize?.observe(canvas);
    return () => {
      resize?.disconnect();
      orb.destroy();
      orbRef.current = null;
    };
  }, []);

  useEffect(() => {
    settings.current = { on: playing, speed, reverb };
    orbRef.current?.update(settings.current);
  }, [playing, speed, reverb]);

  return <canvas ref={canvasRef} className="orb-picture" aria-hidden="true" />;
}
