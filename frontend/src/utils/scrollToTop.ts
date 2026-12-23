/**
 * Scrolls whatever scrolls `element` back to its top: the drawer it sits in,
 * the page container on mobile, or the document on desktop.
 */
export function scrollToTop(element: Element) {
  let node: Element | null = element;
  while (node && !/auto|scroll/.test(getComputedStyle(node).overflowY)) node = node.parentElement;
  (node ?? document.scrollingElement ?? document.documentElement).scrollTop = 0;
}
