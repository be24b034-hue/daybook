import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Camera, Check, ChevronLeft, ChevronRight, ImagePlus, X, type LucideIcon } from 'lucide-react';
import { getPhoto } from './data';
import { useAction, useJournal } from './state';
import { useReactive } from './reactive';
import { Capacitor } from '@capacitor/core';

export const swatches = [
  { label: 'Tangerine', value: '#FF5A1F' }, { label: 'Ultramarine', value: '#6270FF' },
  { label: 'Jade', value: '#50BA88' }, { label: 'Orchid', value: '#DA73BC' },
];
export const categoryColors = ['#A68CFA', '#67BDA3', '#E9A777', '#E38AAC'];
export const spring = { type: 'spring', stiffness: 490, damping: 36, mass: 0.48 } as const;
export const pageMotion = { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -5 }, transition: { duration: 0.21 } };
export function Mark({ animated = false, size = 35 }: { animated?: boolean; size?: number }) {
  const reduced = useReducedMotion();
  const draw = animated && !reduced;
  return <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="brand-mark">
    <motion.path d="M13 11h21c13 0 22 8 22 20S47 51 34 51H13V11Zm0 6h-5v39h27" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" initial={draw ? { pathLength: 0 } : false} animate={{ pathLength: 1 }} transition={{ duration: 0.24, ease: 'easeOut' }} />
    <path d="M23 11v24l6-5 6 5V11" stroke="currentColor" strokeWidth="3.7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

export function Action({ children, icon: Icon, variant = 'subtle', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: LucideIcon; variant?: 'primary' | 'subtle' | 'quiet' | 'danger' }) {
  const { onAnimationStart: _start, onDrag: _drag, onDragStart: _dragStart, onDragEnd: _dragEnd, onDragOver: _dragOver, style, ...rest } = props;
  const reactive = useReactive(variant === 'primary' ? 4 : 0);
  const reduce = useReducedMotion();
  return <motion.button type="button" className={'action ' + variant + ' ' + className} whileTap={props.disabled || reduce ? undefined : { scale: 0.97 }} transition={spring} style={{ ...reactive.points, ...style }} {...reactive.events} {...rest}>
    {Icon && <Icon size={16} />}{children}
  </motion.button>;
}
export function IconAction({ icon: Icon, label, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return <Action {...props} className={'icon-action ' + className} variant="quiet" aria-label={label} title={label}><Icon size={19} /></Action>;
}
export function Header({ title, subtitle, kicker, action }: { title: string; subtitle?: string; kicker?: string; action?: ReactNode }) {
  return <header className="page-header">
    <div><h1>{title}</h1></div>{action}
  </header>;
}
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  const reactive = useReactive(0);
  return <motion.section className={'glass interactive-surface ' + className} {...reactive.events}>
    <motion.span className="cursor-spot" style={reactive.spot} aria-hidden="true" />{children}
  </motion.section>;
}
export function NumberUp({ value }: { value: number }) {
  const reduced = useReducedMotion();
  return <span className="number" aria-label={String(value)}>{String(value).split('').map((digit, index) =>
    <span className="digit" key={index} aria-hidden="true"><AnimatePresence initial={false} mode="popLayout">
      <motion.span key={digit} initial={reduced ? false : { y: '72%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={reduced ? undefined : { y: '-72%', opacity: 0 }} transition={spring}>{digit}</motion.span>
    </AnimatePresence></span>)}</span>;
}
export function Ring({ value, size = 144, children }: { value: number; size?: number; children: ReactNode }) {
  const reduced = useReducedMotion();
  return <div className="ring" style={{ width: size }}>
    <svg viewBox="0 0 130 130" aria-hidden="true">
      <circle cx="65" cy="65" r="57" fill="none" stroke="var(--line)" strokeWidth="8" />
      <circle cx="65" cy="65" r="46" fill="none" stroke="var(--line)" strokeWidth="1" strokeDasharray="2 5" />
      <motion.circle cx="65" cy="65" r="57" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" transform="rotate(-90 65 65)"
        initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: Math.max(0.012, Math.min(1, value / 100)) }} transition={{ duration: 0.23, ease: 'easeOut' }} />
    </svg><div className="ring-center">{children}</div>
  </div>;
}
export function Flame({ className = '' }: { className?: string }) {
  return <svg className={'flame ' + className} viewBox="0 0 88 88" fill="none" aria-hidden="true">
    <circle cx="44" cy="44" r="40" stroke="currentColor" strokeOpacity=".12" strokeDasharray="2 6" />
    <circle cx="44" cy="44" r="32" stroke="currentColor" strokeOpacity=".23" />
    <motion.path d="M47 22c2 11-5 14-5 21-4-2-6-6-7-10-6 6-9 12-9 18a18 18 0 0 0 36 0c0-11-7-20-15-29Z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round"
      initial={{ pathLength: 0.15 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8 }} />
    <path d="M44 67c-7-3-8-10 0-16 7 5 8 12 0 16Z" fill="currentColor" fillOpacity=".42" stroke="currentColor" strokeWidth="1.8" />
  </svg>;
}
export function EmptyArt({ kind = 'sun' }: { kind?: 'sun' | 'photo' }) {
  const reduce = useReducedMotion(), reactive = useReactive(3);
  return <motion.svg className="empty-art" viewBox="0 0 156 93" fill="none" aria-hidden="true" initial={reduce ? false : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} style={reactive.points} {...reactive.events}>
    {kind === 'photo' ? <>
      <rect x="39" y="19" width="78" height="52" rx="10" transform="rotate(-8 78 45)" stroke="currentColor" strokeOpacity=".35" />
      <rect x="46" y="20" width="70" height="53" rx="9" stroke="currentColor" strokeWidth="1.4" fill="var(--art-surface)" />
      <path d="m48 60 18-17 14 13 12-11 23 18" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="94" cy="36" r="4.5" stroke="currentColor" strokeWidth="1.4" /><path d="M25 47h7m-3.5-3.5v7M126 27h10m-5-5v10M121 74h7" stroke="currentColor" strokeOpacity=".65" strokeLinecap="round" />
    </> : <>
      <motion.path d="M22 71h112M40 64a40 40 0 0 1 76 0M58 71a24 24 0 0 1 40 0M78 12v10m-29 1 5 9m53-9-5 9M28 39l9 5m91-5-9 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: .25 }} />
      <path d="M35 81h86" stroke="currentColor" strokeOpacity=".35" strokeLinecap="round" />
    </>}
  </motion.svg>;
}
export function Empty({ title, text, kind = 'sun' }: { title: string; text: string; kind?: 'sun' | 'photo' }) {
  return <div className="empty"><EmptyArt kind={kind} /><h3>{title}</h3><p className="muted">{text}</p></div>;
}
export function Toggle({ title, detail, checked, onChange, icon: Icon }: { title: string; detail?: string; checked: boolean; onChange: (value: boolean) => void; icon?: LucideIcon }) {
  return <button type="button" className="toggle-row" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}>
    {Icon && <span className="tile-icon"><Icon size={17} /></span>}<span className="toggle-label"><strong>{title}</strong>{detail && <small>{detail}</small>}</span>
    <span className={'switch ' + (checked ? 'on' : '')}><motion.span layout transition={spring}>{checked && <Check size={10} />}</motion.span></span>
  </button>;
}
export function Modal({ title, onClose, children, className = '' }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null), titleId = useId();
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog ref={ref} className={'dialog ' + className} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <motion.section initial={{ opacity: 0, y: 12, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={spring} className="dialog-inner">
      <div className="dialog-head"><h2 id={titleId}>{title}</h2><IconAction icon={X} label="Close dialog" onClick={onClose} /></div>{children}
    </motion.section>
  </dialog>;
}
export function DateArrows({ previous, next, label }: { previous: () => void; next: () => void; label: string }) {
  return <div className="arrows"><IconAction icon={ChevronLeft} label={'Previous ' + label} onClick={previous} /><IconAction icon={ChevronRight} label={'Next ' + label} onClick={next} /></div>;
}
export function usePhoto(name?: string) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let active = true, url: string | undefined;
    setSrc(undefined);
    if (name) void getPhoto(name).then(blob => {
      if (active && blob) { url = URL.createObjectURL(blob); setSrc(url); }
    }).catch(() => {});
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [name]);
  return src;
}
export function Photo({ name, alt, className = '' }: { name?: string; alt: string; className?: string }) {
  const src = usePhoto(name);
  return src ? <img className={className} src={src} alt={alt} /> : null;
}
export function PhotoActions({ date, hasPhoto = false }: { date: string; hasPhoto?: boolean }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => setConfirmDelete(false), [date, hasPhoto]);
  const { attach, removeDailyPhoto, notice } = useJournal(), run = useAction();
  const camera = useRef<HTMLInputElement>(null), gallery = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const select = (file?: File) => {
    if (!file) return;
    setBusy(true);
    run(attach(date, file).then(() => notice('Photo saved.')).finally(() => setBusy(false)));
  };
  const takeNative = async () => {
    const { Camera, CameraResultType, CameraSource } = await import('@capacitor/camera');
    let result;
    try {
      result = await Camera.getPhoto({ source: CameraSource.Camera, resultType: CameraResultType.DataUrl, quality: 88, width: 1600, height: 1600 });
    } catch (error) {
      if (error instanceof Error && /cancel/i.test(error.message)) return;
      throw error;
    }
    if (result.dataUrl) select(new File([await (await fetch(result.dataUrl)).blob()], 'Daybook-camera.jpg', { type: 'image/jpeg' }));
  };
  return <div className="photo-actions">
    <input hidden ref={camera} type="file" accept="image/*" capture="environment" aria-label="Camera upload" onChange={event => { select(event.target.files?.[0]); event.target.value = ''; }} />
    <input hidden ref={gallery} type="file" accept="image/*" aria-label="Gallery upload" onChange={event => { select(event.target.files?.[0]); event.target.value = ''; }} />
    <Action icon={Camera} disabled={busy} onClick={() => Capacitor.isNativePlatform() ? run(takeNative()) : camera.current?.click()}>Camera</Action>
    <Action icon={ImagePlus} disabled={busy} onClick={() => gallery.current?.click()}>{busy ? 'Saving…' : hasPhoto ? 'Replace' : 'Gallery'}</Action>
    {hasPhoto && (confirmDelete ? <><Action disabled={busy} onClick={() => run(removeDailyPhoto(date).then(() => notice('Daily photo deleted.')))}>Confirm photo deletion</Action>
      <Action onClick={() => setConfirmDelete(false)}>Keep photo</Action></> : <Action variant="quiet" onClick={() => setConfirmDelete(true)}>Delete daily photo</Action>)}
  </div>;
}
export function Proceed({ children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <Action {...props} variant="primary" className={'proceed ' + (props.className ?? '')}>{children}<ArrowRight size={18} /></Action>;
}

