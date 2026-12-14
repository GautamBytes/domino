import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Award, Download, X } from 'lucide-react';
import { dispatchStory, type DispatchStory } from '../domain/story';
import type { SimulationResult } from '../domain/types';
import { paintCertificate } from './certificateArt';
import './certificate.css';

type Props = { a: SimulationResult; b: SimulationResult; completed: boolean };

function RecoveryCard({
  a,
  b,
  story,
  close,
}: Omit<Props, 'completed'> & { story: DispatchStory; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const title = useId();
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      modal.close();
      document.body.style.overflow = oldOverflow;
    };
  }, []);
  useEffect(() => {
    const render = () => {
      if (canvas.current) paintCertificate(canvas.current, name, a, b, story);
    };
    render();
    let active = true;
    void document.fonts.ready.then(() => {
      if (active) render();
    });
    return () => {
      active = false;
    };
  }, [name, a, b, story]);
  const download = () => {
    if (!canvas.current) return;
    paintCertificate(canvas.current, name, a, b, story);
    canvas.current.toBlob((blob) => {
      if (!blob) {
        setError('Unable to save the image. Please try another browser.');
        return;
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'DOMINO-recovery.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    }, 'image/png');
  };
  return (
    <dialog
      className="recovery-card"
      aria-labelledby={title}
      ref={dialog}
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <Award size={24} color="#ffd58d" />
        <h2 id={title}>Recovery certificate</h2>
        <button type="button" onClick={close} aria-label="Close certificate">
          <X size={19} />
        </button>
      </header>
      <div className="recovery-preview">
        <canvas
          ref={canvas}
          role="img"
          width="1800"
          height="1200"
          aria-label={`DOMINO simulation result for ${name.trim() || 'Shift operator'} at ${a.config.layout.name}. Branch ${story.winner} delivered ${story.delta} more on time, including ${story.early.order.id}.`}
        />
      </div>
      <footer>
        <label>
          Name on certificate
          <input
            type="text"
            autoComplete="off"
            maxLength={42}
            placeholder="Shift operator"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button type="button" onClick={download}>
          <Download size={17} />
          Download PNG
        </button>
      </footer>
      <p>{error || 'Your name stays in this browser tab. Only your downloaded image includes it.'}</p>
    </dialog>
  );
}

export function CertificateButton({ a, b, completed }: Props) {
  const [open, setOpen] = useState(false);
  const story = useMemo(() => (completed ? dispatchStory(a, b) : null), [a, b, completed]);
  if (!story) return null;
  return (
    <>
      <button type="button" className="recovery-trigger" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Award size={16} />
        Recovery certificate
      </button>
      {open &&
        createPortal(<RecoveryCard a={a} b={b} story={story} close={() => setOpen(false)} />, document.body)}
    </>
  );
}
