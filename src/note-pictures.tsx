import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { NoteImage } from './model';
import { useAction } from './state';
import { Action, IconAction, Photo } from './ui';

export function NotePicture({ image, index, resize, remove }: {
  image: NoteImage; index: number;
  resize: (width: number) => Promise<void>; remove: () => Promise<void>;
}) {
  const run = useAction();
  const [width, setWidth] = useState(image.width);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => setWidth(image.width), [image.width]);
  const apply = () => { if (width !== image.width) run(resize(width)); };
  return <figure className="document-picture">
    <div className="document-picture-image" style={{ width: width + '%' }}><Photo name={image.id} alt={image.name} /></div>
    <figcaption>
      <label>Image {index + 1} size <input type="range" min={25} max={100} step={5}
        aria-label={'Image ' + (index + 1) + ' size'} value={width}
        onChange={event => setWidth(Number(event.target.value))} onPointerUp={apply} onBlur={apply} onKeyUp={apply} /></label>
      <output>{width}%</output>
      <IconAction icon={Trash2} label={'Remove image ' + (index + 1)} onClick={() => setConfirm(true)} />
    </figcaption>
    {confirm && <div className="document-confirm">
      <Action onClick={() => run(remove())}>Delete image</Action>
      <Action variant="quiet" onClick={() => setConfirm(false)}>Keep image</Action>
    </div>}
  </figure>;
}
