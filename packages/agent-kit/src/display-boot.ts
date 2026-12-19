/**
 * Applies the saved display settings (larger text, dark mode) before the first paint, so
 * the page never flashes at the wrong size or color. Each layout puts it in an inline
 * script in <head>. It is its own module because layouts run on the server. Keep it in
 * step with page-settings.ts.
 */
export const DISPLAY_BOOT = `try{var s=JSON.parse(localStorage.getItem("careroute.display.v1")||"{}");if(s.text)document.documentElement.dataset.text=s.text;if(s.theme)document.documentElement.dataset.theme=s.theme}catch(e){}`;
