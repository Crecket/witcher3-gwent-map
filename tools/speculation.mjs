// Pages get ready while a visitor hovers or presses a link, in the <head> of every page (Chrome and Edge; other browsers ignore it).
// The map and My collection are only downloaded, never run: they read saves, and My collection shares its stats when it opens.
const run = ['/stats', '/players', '/gwent-cards', '/missable-gwent-cards', '/collect-em-all', '/gwent-players', '/card/*'];
const rule = (paths) => [{ where: { href_matches: paths }, eagerness: 'moderate' }];
export const speculation = `<script type="speculationrules">${JSON.stringify({ prerender: rule(run), prefetch: rule(['/', '/collection']) })}</script>\n`;
