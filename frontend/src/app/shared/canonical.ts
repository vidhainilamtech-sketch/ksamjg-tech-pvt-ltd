export const SITE = 'https://ksamjg.vidhainilam.com';

/**
 * Tells Google the real address of the current page. index.html is shared by every page,
 * so it has no canonical of its own; the link is created here the first time.
 */
export function setCanonical(doc: Document, path: string) {
  let link = doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = doc.createElement('link');
    link.rel = 'canonical';
    doc.head.appendChild(link);
  }
  link.href = SITE + path;
}
