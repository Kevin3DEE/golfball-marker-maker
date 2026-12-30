// The design document: defaults, ready-made designs and colour schemes.
export const BASE = {
  v: 1, name: 'My marker', shape: 'circle', size: 32, thick: 3.2, corner: 1, turn: 0, aspect: .7, sides: 6, points: 10, bite: .5, leaves: 4, seed: 3, artGap: 2,
  edgeStyle: 'round', edge: .6, rim: 'plain', rimW: 1.8, rimH: 0, rimSide: false, dome: 0, grip: false, gripSize: 1.6, spots: 0, spotW: 5, spotD: 3.4,
  pattern: 'none', patSize: 4, patWeight: .5, patAngle: 0, patDepth: .4, patMode: 'inlay', patSeed: 4,
  sight: 'none', sightW: 1.4, sightL: 100, sightGap: 4, sightAngle: 0, sightY: 0, sightH: .6, sightMode: 'inlay', sightUnder: false, sightEdge: false,
  magnet: 'none', magD: 10, magT: 1.5, magFit: .2, stem: 'one', stemD: 3, stemL: 6, loop: false, loopAngle: 90, loopHole: 4,
  holder: 'none', hold: 'magnet', finish: 'matte', team: '',
  st: { text: 'ABC', font: 'anton', textSize: 8, textX: 0, textY: 0, textRot: 0, icon: 'none', layer: null, picSize: 9, picX: 0, picY: 0, line: 'line', lineW: 1.4, lineL: 85, gap: 3.4, links: true, cover: 50, thick: 1.6, fit: .2, notch: true, colour: '#ff5a1f', ink: '#17191b' }, colors: { base: '#0b5d3b', rim: '#f4f1e6', pattern: '#0f7a4d', sight: '#f4f1e6', spots: '#f4f1e6', text: '#f4f1e6', holder: '#1d2321' }, layers: []
};
let n = 0; export const uid = () => Date.now().toString(36) + (n++).toString(36);
export const LAYER = { side: 'top', x: 0, y: 0, rot: 0, size: 18, mode: 'inlay', h: .6, clip: true };
export const icon = (icon, o = {}) => ({ ...LAYER, id: uid(), type: 'icon', name: 'Icon', icon, ...o });
export const text = (t, o = {}) => ({ ...LAYER, id: uid(), type: 'text', name: 'Text', text: t, font: 'anton', size: 8, bend: 'none', spacing: 0, fit: false, ...o });
const c = (base, rim, pattern, sight, spots, text) => ({ base, rim, pattern, sight, spots, text, holder: '#1d2321' });
const W = '#f7f5ee', K = '#17191b';
export const PRESETS = [
  ['Pin high', () => ({ colors: c('#0b5d3b', W, '#0f7a4d', W, W, W), pattern: 'stripes', patSize: 6, patAngle: 35, layers: [icon('flag', { size: 21, y: .3, name: 'Pin flag' })] })],
  ['Final round', () => ({ colors: c('#c8102e', K, '#a50d26', W, K, W), rim: 'plain', rimSide: true, layers: [text('SUN\nDAY', { font: 'anton', size: 7.6, name: 'Words' })] })],
  ['Poker chip', () => ({ size: 38, colors: c('#1b2a6b', '#1b2a6b', '#24398f', W, W, W), rim: 'plain', rimW: 4.2, rimSide: true, spots: 8, spotW: 5.4, spotD: 4.2, layers: [icon('spade', { size: 17, name: 'Spade' })] })],
  ['Lucky four', () => ({ magD: 8, magT: 2, thick: 3.6, shape: 'clover', size: 36, corner: 1.2, colors: c('#138a43', '#0b5d3b', '#0b5d3b', W, W, W), rim: 'plain', rimW: 1.3, layers: [text('4', { font: 'alfa', size: 6.5, y: 1.6, name: 'Number' })] })],
  ['The dimple', () => ({ colors: c('#f7f7f4', '#f7f7f4', '#dddddd', '#d7262b', K, K), pattern: 'dimples', patSize: 3.6, patDepth: .5, rim: 'none', edge: 1.2, sight: 'triple', sightGap: 3.2, sightW: 1.3, sightH: .6 })],
  ['Half a ball', () => ({ size: 34, thick: 3, dome: 100, rim: 'none', edge: .5, stem: 'none', magnet: 'open', pattern: 'dimples', patSize: 4.1, patDepth: .5, colors: c('#f7f7f4', '#f7f7f4', '#dddddd', '#d7262b', K, K), layers: [text('BIRDIE', { font: 'anton', size: 4.4, y: 2.6, name: 'Words' }), text('1', { font: 'anton', size: 5.4, y: -4.2, colors: ['#d7262b'], name: 'Number' })] })],
  ['Line it up', () => ({ shape: 'poly', sides: 8, corner: 1.5, size: 36, colors: c('#16191c', '#ff5a1f', '#23282d', '#ff5a1f', W, W), pattern: 'honey', patSize: 3.4, patWeight: .3, rimW: 1.2, sight: 'arrow', sightW: 2, sightL: 86, sightH: .6 })],
  ['Green reader', () => ({ shape: 'green', seed: 3, size: 38, colors: c('#1f8f4e', W, '#0b5d3b', W, W, W), pattern: 'topo', patSize: 4.4, patWeight: .42, rimW: 1.2, layers: [icon('flag', { size: 13, x: 4, y: 3, colors: ['#ffd400'], h: .8, name: 'Pin flag' })] })],
  ['19th hole', () => ({ shape: 'gear', points: 21, size: 36, colors: c('#1d2321', '#e0a100', '#2b3330', W, W, W), rim: 'none', layers: [icon('beer', { size: 16, y: 2.6, colors: ['#e0a100'], name: 'Beer' }), text('19TH HOLE', { bend: 'bottom', size: 3.8, font: 'anton', spacing: .3, name: 'Words' })] })],
  ['Clubhouse argyle', () => ({ shape: 'squircle', size: 34, colors: c('#0f2a4a', W, '#3d86c6', W, W, W), pattern: 'argyle', patSize: 6, patWeight: .5, layers: [icon('clubs', { size: 21, h: .8, name: 'Crossed clubs' })] })],
  ['Sinking feeling', () => ({ colors: c('#17191b', '#17191b', '#26292c', W, W, W), rim: 'beads', rimW: 1.8, layers: [icon('skull', { size: 18, y: .8, name: 'Skull' })] })],
  ['Happy place', () => ({ colors: c('#ffcf24', '#ffcf24', '#f2b900', K, K, K), rim: 'none', edge: 1.2, thick: 3.6, layers: [icon('smiley', { size: 24, mode: 'inlay', colors: [K], name: 'Smile' })] })],
  ['Club crest', () => ({ shape: 'crest', size: 38, corner: .8, colors: c('#5b1024', '#d9b45b', '#701a31', '#d9b45b', W, '#d9b45b'), pattern: 'stripes', patSize: 5, patAngle: 0, finish: 'silk', layers: [icon('clubs', { size: 18, y: 4, name: 'Crossed clubs' }), text('EST 1998', { font: 'playfair', size: 2.4, y: -7.6, name: 'Year' })] })],
  ['Ace', () => ({ shape: 'seal', points: 24, bite: .35, size: 38, corner: .4, colors: c('#d9b45b', '#fff6da', '#c69f43', W, W, '#3a2a08'), finish: 'metal', layers: [text('HOLE IN ONE', { bend: 'top', size: 3.8, font: 'anton', spacing: .4, name: 'Words' }), text('1', { font: 'alfa', size: 13, y: -2, name: 'Number' })] })],
  ['Night golf', () => ({ colors: c('#101418', '#b8ffb0', '#1a2026', '#b8ffb0', W, '#b8ffb0'), finish: 'glow', rim: 'ticks', rimW: 3, sight: 'cross', sightL: 60, sightW: 1.2, sightUnder: true, layers: [icon('ball', { size: 13, h: .9, name: 'Ball' })] })],
  ['Team set', () => ({ shape: 'shield', size: 36, colors: c('#123c8c', W, '#1c50b5', W, W, W), pattern: 'rays', patSize: 4, team: 'SAM\nALEX\nCHRIS\nJO', layers: [text('{name}', { font: 'anton', size: 8, fit: true, y: 3, name: 'Player name' }), icon('flag', { size: 9, y: -8.5, name: 'Pin flag' })] })],
  ['Monogram', () => ({ shape: 'poly', sides: 6, corner: 1.4, size: 34, colors: c('#efe9d8', '#0b5d3b', '#e0d8c0', W, W, '#0b5d3b'), rim: 'double', rimW: 1.3, layers: [text('AB', { font: 'playfair', size: 9.5, name: 'Initials' })] })]
];
export const SCHEMES = [
  ['Fairway', c('#0b5d3b', W, '#0f7a4d', '#ffd400', W, W)], ['Sunday', c('#c8102e', K, '#a50d26', W, K, W)], ['Links', c('#27506b', '#e9e2cf', '#3a6b8a', '#e9e2cf', '#e9e2cf', '#e9e2cf')], ['Bunker', c('#e3cfa0', '#7d5a2e', '#d3bb84', '#7d5a2e', '#7d5a2e', '#5a3d1a')],
  ['Tuxedo', c(K, W, '#2a2e31', W, W, W)], ['Tour white', c(W, '#0b5d3b', '#e2dfd3', '#c8102e', '#0b5d3b', '#0b5d3b')], ['Royal', c('#1b2a6b', '#d9b45b', '#24398f', '#d9b45b', W, '#d9b45b')], ['Clubhouse', c('#5b1024', '#d9b45b', '#701a31', '#d9b45b', '#d9b45b', '#fff6da')],
  ['Safety', c(K, '#ff5a1f', '#26292c', '#ff5a1f', '#ff5a1f', '#ff5a1f')], ['Azalea', c('#e2437f', W, '#c92e69', W, W, W)], ['Water hazard', c('#0083c2', W, '#006a9e', '#ffd400', W, W)], ['Night glow', c('#101418', '#b8ffb0', '#1a2026', '#b8ffb0', '#b8ffb0', '#b8ffb0')]
];
export const FILAMENT = [['White', '#f7f5ee'], ['Bone', '#e3d9c0'], ['Sand', '#d3b27a'], ['Gold', '#d9b45b'], ['Sunflower', '#ffcf24'], ['Orange', '#ff6a13'], ['Safety', '#ff5a1f'], ['Red', '#c8102e'], ['Maroon', '#5b1024'], ['Pink', '#f472a8'], ['Magenta', '#d6257f'], ['Purple', '#5e3a9e'], ['Navy', '#0f2a4a'], ['Royal', '#1f46c4'], ['Sky', '#4fb3e8'], ['Teal', '#008c8c'], ['Mint', '#8fdcb8'], ['Lime', '#9bd21c'], ['Green', '#138a43'], ['Fairway', '#0b5d3b'], ['Brown', '#6b4226'], ['Silver', '#a9b0b4'], ['Grey', '#565d61'], ['Black', '#17191b']];
