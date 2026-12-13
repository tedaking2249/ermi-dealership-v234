import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import './ChatShell.css';

// One frame for every chat page.
// The frame is fixed to the screen, so the page never scrolls. Only the message list
// and the conversation list scroll inside it.
//   Phone:   sits between the site navbar and the bottom tab bar.
//            While the keyboard is open it covers the whole visible screen, so the
//            bottom tab bar can never ride up above the keyboard.
//   Desktop: fills everything under the site navbar.
const COMPACT = '(max-width: 859px)';
const KEYBOARD_MIN = 120;

function readBars() {
  let top = 0;
  document.querySelectorAll('.site-header, .admin-navbar').forEach((el) => {
    const cs = window.getComputedStyle(el);
    if (cs.display === 'none') return;
    const r = el.getBoundingClientRect();
    if (r.height > 0 && r.top <= 2) top = Math.max(top, r.bottom);
  });
  let bottom = 0;
  const nav = document.querySelector('.bottom-nav');
  if (nav && window.getComputedStyle(nav).display !== 'none') {
    const r = nav.getBoundingClientRect();
    if (r.height > 0) bottom = Math.max(0, window.innerHeight - r.top);
  }
  return { top: Math.max(0, top), bottom };
}

function ChatShell({ chatOpen, list, main }) {
  const pageRef = useRef(null);

  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page) return undefined;
    const html = document.documentElement;
    const vv = window.visualViewport;
    html.classList.add('ec-locked');
    window.scrollTo(0, 0);

    let maxH = 0;
    let lastW = window.innerWidth;
    let bars = readBars();

    const apply = () => {
      const vh = window.innerHeight;
      const visibleH = vv ? vv.height : vh;
      if (window.innerWidth !== lastW) {
        lastW = window.innerWidth;
        maxH = 0;
      }
      if (maxH === 0) maxH = Math.max(vh, visibleH);
      const compact = window.matchMedia(COMPACT).matches;
      const keyboard = compact && maxH - visibleH > KEYBOARD_MIN;
      if (!keyboard) {
        maxH = Math.max(vh, visibleH);
        bars = readBars();
      }
      let top = bars.top;
      let height = vh - bars.top - bars.bottom;
      if (keyboard) {
        top = vv ? vv.offsetTop : 0;
        height = visibleH;
      }
      page.style.top = top + 'px';
      page.style.height = Math.max(0, height) + 'px';
      if (keyboard) page.classList.add('ec-kb');
      else page.classList.remove('ec-kb');
    };

    apply();
    const t1 = setTimeout(apply, 250);
    const t2 = setTimeout(apply, 900);
    const onFocusOut = () => {
      setTimeout(apply, 120);
      setTimeout(apply, 450);
    };
    window.addEventListener('resize', apply);
    window.addEventListener('orientationchange', apply);
    window.addEventListener('focusout', onFocusOut);
    if (vv) {
      vv.addEventListener('resize', apply);
      vv.addEventListener('scroll', apply);
    }
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(apply);
      document.querySelectorAll('.site-header, .admin-navbar, .bottom-nav').forEach((el) => ro.observe(el));
    }

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('resize', apply);
      window.removeEventListener('orientationchange', apply);
      window.removeEventListener('focusout', onFocusOut);
      if (vv) {
        vv.removeEventListener('resize', apply);
        vv.removeEventListener('scroll', apply);
      }
      if (ro) ro.disconnect();
      html.classList.remove('ec-locked');
    };
  }, []);

  // Keep the page locked while the frame is on screen (route changes inside the app)
  useEffect(() => {
    document.documentElement.classList.add('ec-locked');
  }, [chatOpen]);

  return createPortal(
    <div className="ec-page" ref={pageRef}>
      <div className={'ec-shell' + (chatOpen ? ' is-chat-open' : '')}>
        <aside className="ec-list-pane">{list}</aside>
        <section className="ec-main-pane">{main}</section>
      </div>
    </div>,
    document.body
  );
}

export default ChatShell;
