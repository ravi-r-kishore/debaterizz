// Sets the page title and search-engine tags for public blog pages, and removes them on leave.
import { useEffect } from 'react';

export interface SeoInput {
  title: string;
  description: string;
  path: string;
  jsonLd?: Record<string, unknown>;
}

function upsert(tag: 'meta' | 'link', key: string, keyValue: string, attr: string, value: string): HTMLElement {
  let el = document.head.querySelector<HTMLElement>(`${tag}[${key}="${keyValue}"]`);
  if (!el) {
    el = document.createElement(tag);
    el.setAttribute(key, keyValue);
    el.dataset.seo = '1';
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
  return el;
}

/** Sets the page title, description, canonical link and optional JSON-LD, and removes what it added on leave. */
export function useSeo({ title, description, path, jsonLd }: SeoInput): void {
  const ld = jsonLd ? JSON.stringify(jsonLd) : null;
  useEffect(() => {
    const previousTitle = document.title;
    document.title = title;
    upsert('meta', 'name', 'description', 'content', description);
    upsert('link', 'rel', 'canonical', 'href', `${window.location.origin}${path}`);
    let script: HTMLScriptElement | null = null;
    if (ld) {
      script = document.createElement('script');
      script.type = 'application/ld+json';
      script.dataset.seo = '1';
      script.textContent = ld; // textContent: never parsed as HTML
      document.head.appendChild(script);
    }
    return () => {
      document.title = previousTitle;
      script?.remove();
      document.head.querySelectorAll('[data-seo="1"]').forEach((n) => n.remove());
    };
  }, [title, description, path, ld]);
}
