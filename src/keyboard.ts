/**
 * iPhone doesn't shrink the page when the keyboard opens: it slides the keyboard (and its toolbar) over the bottom,
 * hiding half of any bottom sheet. This tracks the part of the screen you can actually see (the visual viewport) in
 * CSS variables, so sheets and pickers fit above the keyboard:
 *   --vv-h    visible height in px
 *   --vv-top  how far iOS has scrolled the page up to show the input, in px
 *   html.kb-open  while the keyboard is up
 * It also keeps the field you're typing in visible inside its sheet.
 */
const KEYBOARD_MIN = 120; // px of hidden screen that means a keyboard rather than a browser bar

export function trackKeyboard() {
  const vv = window.visualViewport;
  if (!vv) return;
  const root = document.documentElement;
  let frame = 0;
  let wasOpen = false;

  const update = () => {
    frame = 0;
    const hidden = window.innerHeight - vv.height;
    const open = hidden > KEYBOARD_MIN && isTyping(document.activeElement);
    root.style.setProperty('--vv-h', `${Math.round(vv.height)}px`);
    root.style.setProperty('--vv-top', `${Math.round(vv.offsetTop)}px`);
    root.classList.toggle('kb-open', open);
    if (open && !wasOpen) revealFocused();
    wasOpen = open;
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };

  vv.addEventListener('resize', schedule);
  vv.addEventListener('scroll', schedule);
  // Moving between fields with the keyboard already up: keep the new one in view too.
  document.addEventListener('focusin', () => {
    schedule();
    if (wasOpen) setTimeout(revealFocused, 60);
  });
  document.addEventListener('focusout', () => setTimeout(schedule, 60));
  update();
}

function isTyping(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) return !['checkbox', 'radio', 'button', 'submit', 'range', 'color', 'file'].includes(el.type);
  return (el as HTMLElement).isContentEditable;
}

/** Scroll the focused field into the middle of its sheet (after the sheet has resized). */
function revealFocused() {
  requestAnimationFrame(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || !isTyping(el) || !el.closest('.sheet, .picker')) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });
}
