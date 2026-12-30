// Shared by the three pages: numbers that count up, and cards that open large when clicked (src/pages/deck.js).
{const TEXTS=/*TEXTS*/{};GwentDeck.zoom(document.body,n=>TEXTS[n]);window.dlcTag=GwentDeck.tag;
window.countUp=root=>{if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;for(const el of root.querySelectorAll('[data-n]')){const to=+el.dataset.n,t0=performance.now(),f=t=>{const k=Math.min(1,(t-t0)/900);el.textContent=Math.round(to*(1-(1-k)**3)).toLocaleString('en');if(k<1)requestAnimationFrame(f)};requestAnimationFrame(f)}};}
