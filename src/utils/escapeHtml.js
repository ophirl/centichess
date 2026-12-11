// Escapes text so it can be placed inside HTML (element text or a quoted attribute).
// Use for ANY text that came from a PGN, a website or a user before it goes into
// innerHTML / .html() / template strings that become HTML.
export function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
