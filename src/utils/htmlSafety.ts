/**
 * Escapes HTML special characters to prevent XSS when building
 * printable HTML documents.
 */
export function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Prints an HTML document using a hidden offscreen iframe so mobile and
 * desktop popup blockers never prevent label printing.
 */
export function printHtmlViaIframe(html: string): boolean {
  if (typeof document === "undefined") return false;

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.left = "-9999px";
  iframe.style.top = "0";
  iframe.style.width = "8.5in";
  iframe.style.height = "11in";
  iframe.style.border = "0";
  iframe.style.pointerEvents = "none";

  const cleanup = () => {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  };

  let printed = false;
  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    const win = iframe.contentWindow;
    if (!win) {
      cleanup();
      return;
    }

    const doPrint = () => {
      win.onafterprint = cleanup;
      win.focus();
      win.print();
      // Fallback cleanup if onafterprint does not fire
      window.setTimeout(cleanup, 60_000);
    };

    const imgs = Array.from(win.document?.images || []);
    const pending = imgs.filter((img) => !img.complete);
    if (pending.length === 0) {
      requestAnimationFrame(doPrint);
    } else {
      let remaining = pending.length;
      const onImgDone = () => {
        remaining -= 1;
        if (remaining <= 0) {
          requestAnimationFrame(doPrint);
        }
      };
      pending.forEach((img) => {
        img.addEventListener("load", onImgDone, { once: true });
        img.addEventListener("error", onImgDone, { once: true });
      });
    }
  };

  iframe.onload = triggerPrint;
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    window.setTimeout(triggerPrint, 250);
    return true;
  }

  cleanup();
  return false;
}
