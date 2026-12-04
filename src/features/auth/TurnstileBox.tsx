import { useEffect, useRef } from 'react';

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface TurnstileApi {
  render: (
    el: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    },
  ) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
}

function api(): TurnstileApi | undefined {
  return (window as unknown as { turnstile?: TurnstileApi }).turnstile;
}

let loading: Promise<void> | undefined;

/** Loads the Cloudflare script on first use only, so other pages never fetch it. */
function loadScript(): Promise<void> {
  if (api()) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = SCRIPT_SRC;
    tag.async = true;
    tag.onload = () => resolve();
    tag.onerror = () => {
      loading = undefined;
      reject(new Error('turnstile'));
    };
    document.head.appendChild(tag);
  });
  return loading;
}

/**
 * Cloudflare Turnstile box (T-181). `resetKey` changes after each failed try, which asks
 * Cloudflare for a fresh token (a token works only once).
 */
export function TurnstileBox(props: {
  siteKey: string;
  onToken: (token: string | undefined) => void;
  resetKey: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const widget = useRef<string>();
  const onToken = useRef(props.onToken);
  useEffect(() => {
    onToken.current = props.onToken;
  }, [props.onToken]);

  useEffect(() => {
    let live = true;
    loadScript()
      .then(() => {
        const t = api();
        if (!live || !t || !host.current) return;
        widget.current = t.render(host.current, {
          sitekey: props.siteKey,
          callback: (token) => onToken.current(token),
          'expired-callback': () => onToken.current(undefined),
          'error-callback': () => onToken.current(undefined),
        });
      })
      .catch(() => onToken.current(undefined));
    return () => {
      live = false;
      if (widget.current) api()?.remove(widget.current);
      widget.current = undefined;
    };
  }, [props.siteKey]);

  useEffect(() => {
    if (props.resetKey > 0 && widget.current) api()?.reset(widget.current);
  }, [props.resetKey]);

  return <div ref={host} data-testid="turnstile-box" />;
}
