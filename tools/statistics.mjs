// Visitor statistics (Plausible on the owner's own server, without cookies), in the <head> of every page.
// Only on the live address: not on localhost, previews or the old workers.dev address. _headers must allow the host.
export const SCRIPT = 'https://stats.gregoryg.dev/js/pa-2VHFMeBxwLp0w-W4X-wzB.js';  // the site's script address, printed by `make stats-site DOMAIN=gwentm.app` in home-infra
export const statistics = `<script>if(location.hostname==='gwentm.app'){window.plausible=window.plausible||function(){(plausible.q=plausible.q||[]).push(arguments)};plausible.init=plausible.init||function(i){plausible.o=i||{}};plausible.init();document.head.append(Object.assign(document.createElement('script'),{async:true,src:'${SCRIPT}'}))}</script>\n`;
