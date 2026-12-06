import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FiChevronLeft, FiChevronRight, FiX } from 'react-icons/fi';
import './PhotoSlider.css';

// One row of photos that you swipe sideways. It is used twice:
// small on the car page, and full screen when a photo is tapped.
function Track({ photos, index, onIndexChange, alt, onTap, imgClass }) {
  const ref = useRef(null);
  const reported = useRef(index);
  const timer = useRef(null);
  const drag = useRef(null);
  const justDragged = useRef(false);

  // Start on the right photo without animating
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) el.scrollLeft = index * el.clientWidth;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Slide to a photo chosen from outside (thumbnails, arrows, keyboard)
  useEffect(() => {
    const el = ref.current;
    if (!el || index === reported.current) return;
    reported.current = index;
    el.scrollTo({ left: index * el.clientWidth, behavior: 'smooth' });
  }, [index]);

  useEffect(() => () => clearTimeout(timer.current), []);

  // Tell the page which photo the swipe ended on
  const handleScroll = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const el = ref.current;
      if (!el || !el.clientWidth) return;
      const i = Math.max(0, Math.min(photos.length - 1, Math.round(el.scrollLeft / el.clientWidth)));
      if (i !== reported.current) {
        reported.current = i;
        onIndexChange(i);
      }
    }, 90);
  };

  // Phones swipe natively. A mouse can drag the photos too.
  const onPointerDown = (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !ref.current) return;
    drag.current = { x: e.clientX, left: ref.current.scrollLeft, moved: false };
    ref.current.classList.add('ps-dragging');
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || !ref.current) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 5) d.moved = true;
    ref.current.scrollLeft = d.left - dx;
  };
  const endDrag = () => {
    const d = drag.current;
    const el = ref.current;
    if (!d || !el) return;
    drag.current = null;
    el.classList.remove('ps-dragging');
    if (d.moved) {
      const i = Math.max(0, Math.min(photos.length - 1, Math.round(el.scrollLeft / el.clientWidth)));
      el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
      justDragged.current = true;
      setTimeout(() => { justDragged.current = false; }, 0);
    }
  };
  const handleTap = () => {
    if (justDragged.current) return;
    onTap();
  };

  return (
    <div
      className="ps-track"
      ref={ref}
      onScroll={handleScroll}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerLeave={endDrag}
      onPointerCancel={endDrag}
    >
      {photos.map((src, i) => (
        <img
          key={`${src}-${i}`}
          src={src}
          alt={i === index ? alt : ''}
          className={imgClass}
          draggable={false}
          loading={i === index ? 'eager' : 'lazy'}
          onClick={handleTap}
        />
      ))}
    </div>
  );
}

// Full screen photo with nothing else on the screen, so it is clean for a screenshot.
// Tap the photo to show or hide the close button and the photo count.
function Viewer({ photos, index, onIndexChange, alt, onClose }) {
  const [showUi, setShowUi] = useState(false);
  const many = photos.length > 1;

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') onIndexChange(Math.min(index + 1, photos.length - 1));
      if (e.key === 'ArrowLeft') onIndexChange(Math.max(index - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [index, photos.length, onClose, onIndexChange]);

  return createPortal(
    <div className="ps-viewer" role="dialog" aria-modal="true" aria-label={alt}>
      <Track
        photos={photos}
        index={index}
        onIndexChange={onIndexChange}
        alt={alt}
        imgClass="ps-viewer-img"
        onTap={() => setShowUi((v) => !v)}
      />
      <div className={`ps-ui ${showUi ? 'show' : ''}`}>
        <button type="button" className="ps-close" onClick={onClose} aria-label="Close photo">
          <FiX />
        </button>
        {many && <span className="ps-count">{index + 1} / {photos.length}</span>}
        {many && index > 0 && (
          <button type="button" className="ps-viewer-arrow ps-viewer-prev" onClick={() => onIndexChange(index - 1)} aria-label="Previous photo">
            <FiChevronLeft />
          </button>
        )}
        {many && index < photos.length - 1 && (
          <button type="button" className="ps-viewer-arrow ps-viewer-next" onClick={() => onIndexChange(index + 1)} aria-label="Next photo">
            <FiChevronRight />
          </button>
        )}
      </div>
    </div>,
    document.body
  );
}

function PhotoSlider({ photos, index, onIndexChange, alt, open: openProp, onOpenChange }) {
  const [openInner, setOpenInner] = useState(false);
  // The page can open the large view too (for example from the thumbnails)
  const controlled = openProp !== undefined && typeof onOpenChange === 'function';
  const open = controlled ? openProp : openInner;
  const setOpen = controlled ? onOpenChange : setOpenInner;
  const many = photos.length > 1;
  const go = (step) => onIndexChange((index + step + photos.length) % photos.length);

  return (
    <>
      <div className="ps-main">
        <Track
          photos={photos}
          index={index}
          onIndexChange={onIndexChange}
          alt={alt}
          imgClass="ps-slide"
          onTap={() => setOpen(true)}
        />
        {many && (
          <>
            <button type="button" className="ps-arrow ps-prev" onClick={() => go(-1)} aria-label="Previous photo">
              <FiChevronLeft />
            </button>
            <button type="button" className="ps-arrow ps-next" onClick={() => go(1)} aria-label="Next photo">
              <FiChevronRight />
            </button>
          </>
        )}
      </div>
      {open && (
        <Viewer
          photos={photos}
          index={index}
          onIndexChange={onIndexChange}
          alt={alt}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

export default PhotoSlider;