// The sandboxed preview document shown in the studio's site preview. The
// generated page is loaded inside an iframe whose sandbox keeps it at an
// opaque origin; this wrapper adds a CSP that allows only inline styling
// and the page's own inline scripts, and a tiny guard script that cancels
// clicks on external links, so a visitor cannot leave the preview by
// tapping a contact link. The downloaded file itself is untouched.
const LT = '<'
const GUARD = "document.addEventListener(\"click\",function(e){if(e.target.closest('a[href^=\"https:\"],a[href^=\"mailto:\"]'))e.preventDefault()})"
export function previewDoc(html:string){
  return html
    .replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">`)
    .replace('</body>', `${LT}script>${GUARD}${LT}/script></body>`)
}
