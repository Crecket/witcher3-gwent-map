// The picture file of a card: "Síle de Tansarville" -> cards/sile-de-tansarville.webp, inside public/ and as its address on the site
export const cardFile = (name) => `cards/${name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.webp`;
