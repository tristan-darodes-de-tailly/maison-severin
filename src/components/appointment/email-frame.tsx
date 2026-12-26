"use client";

import { useEffect, useRef } from "react";

/**
 * Courriel tel qu'il est enregistré, isolé des styles de l'application. Aucun
 * script n'y tourne ; ses liens s'ouvrent dans la page.
 */
export function EmailFrame({ html, title }: { html: string; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const fit = () => {
      const content = element.contentDocument?.body?.firstElementChild?.nextElementSibling;
      if (content) element.style.height = `${Math.ceil(content.getBoundingClientRect().height)}px`;
    };
    // Le document a pu finir de charger avant l'hydratation.
    fit();
    element.addEventListener("load", fit);
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => {
      element.removeEventListener("load", fit);
      observer.disconnect();
    };
  }, [html]);

  return (
    <iframe
      ref={frame}
      title={title}
      srcDoc={html.replace("<head>", '<head><base target="_top">')}
      sandbox="allow-same-origin allow-top-navigation-by-user-activation"
      className="block h-[60rem] w-full"
    />
  );
}
