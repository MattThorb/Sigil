import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';

interface Props { onDetected: (code: string) => void; onClose: () => void }

/** Full-screen camera view that reads a food barcode (EAN-13/8, UPC). The scanning library only loads when this opens. */
export default function BarcodeScanner({ onDetected, onClose }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<'starting' | 'scanning' | 'error'>('starting');
  const [error, setError] = useState('');
  const [manual, setManual] = useState('');
  const done = useRef(false);
  const detected = useRef(onDetected);
  detected.current = onDetected;

  // Starts once; the latest onDetected is read through a ref so a parent re-render doesn't restart the camera.
  useEffect(() => {
    let stop: (() => void) | null = null;
    let live = true;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NoCamera' });
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
        const hints = new Map<number, unknown>([
          [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]],
          [DecodeHintType.TRY_HARDER, true],
        ]);
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 });
        if (!live || !video.current) return;
        const controls = await reader.decodeFromConstraints(
          { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } },
          video.current,
          (result, _err, ctrl) => {
            if (!result || done.current) return;
            done.current = true;
            ctrl.stop();
            navigator.vibrate?.(40);
            detected.current(result.getText());
          },
        );
        stop = () => controls.stop();
        if (!live) stop();
        else setStatus('scanning');
      } catch (e) {
        if (!live) return;
        const name = (e as Error).name;
        setStatus('error');
        setError(
          name === 'NotAllowedError' || name === 'SecurityError'
            ? 'Camera access is turned off for Sigil. Allow it when asked, or in iPhone Settings, then try again. You can also type the number under the barcode.'
            : name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'NoCamera'
              ? 'No camera found. Type the number under the barcode instead.'
              : 'The camera couldn’t start. Type the number under the barcode instead.',
        );
      }
    })();
    return () => {
      live = false;
      stop?.();
    };
  }, []);

  const digits = manual.replace(/\D/g, '');
  const submitManual = () => {
    if (digits.length < 8 || digits.length > 14 || done.current) return;
    done.current = true;
    detected.current(digits);
  };

  // On the page itself (not inside the sheet, which is transformed), so it really fills the screen.
  return createPortal(
    <div className="scanner" role="dialog" aria-label="Scan a barcode" onClick={(e) => e.stopPropagation()}>
      <video ref={video} className="scanner-video" playsInline muted autoPlay />
      <div className="scanner-shade">
        <div className="scanner-top">
          <span className="meal-title">Scan barcode</span>
          <button className="close-btn" onClick={onClose} aria-label="Close"><Icon name="x" size={22} /></button>
        </div>
        <div className="scanner-frame" aria-hidden="true">{status === 'scanning' && <i />}</div>
        <p className="scanner-msg">
          {status === 'starting' ? 'Starting the camera…' : status === 'scanning' ? 'Hold the barcode inside the box, about a hand’s width away.' : error}
        </p>
        <div className="scanner-manual">
          <input
            inputMode="numeric"
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submitManual()}
            placeholder="Or type the number"
            aria-label="Barcode number"
          />
          <button className="btn primary" disabled={digits.length < 8 || digits.length > 14} onClick={submitManual}>Look up</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
