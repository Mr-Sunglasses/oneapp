/**
 * 256 common, easy-to-spell words for passphrases. Exactly 256 gives a clean
 * 8 bits of entropy per word; the test suite checks uniqueness and length.
 */
export const PASSPHRASE_WORDS: readonly string[] = [
  'able', 'acid', 'acre', 'aged', 'air', 'alarm', 'album', 'alert', 'alien', 'alley', 'amber', 'angel', 'anger', 'angle', 'ankle', 'apple',
  'april', 'apron', 'arena', 'armor', 'arrow', 'aspen', 'atlas', 'atom', 'attic', 'audio', 'august', 'aunt', 'autumn', 'avenue', 'awake', 'axis',
  'bacon', 'badge', 'baker', 'balance', 'bamboo', 'banana', 'bank', 'banner', 'barley', 'barn', 'basil', 'basin', 'basket', 'beach', 'beacon', 'bean',
  'bear', 'beaver', 'berry', 'bicycle', 'birch', 'bird', 'bison', 'blanket', 'blossom', 'blue', 'board', 'boat', 'bonus', 'book', 'border', 'bottle',
  'branch', 'brave', 'bread', 'breeze', 'brick', 'bridge', 'bright', 'brook', 'broom', 'brown', 'brush', 'bubble', 'bucket', 'budget', 'buffalo', 'bundle',
  'butter', 'button', 'cabin', 'cable', 'cactus', 'cake', 'camera', 'camp', 'candle', 'candy', 'canoe', 'canvas', 'canyon', 'carbon', 'cargo', 'carpet',
  'carrot', 'castle', 'cattle', 'cedar', 'cello', 'chalk', 'cherry', 'chicken', 'chief', 'child', 'chili', 'chime', 'circle', 'citrus', 'city', 'clay',
  'clean', 'clear', 'clever', 'cliff', 'cloud', 'clover', 'coast', 'cocoa', 'coffee', 'coin', 'collar', 'comet', 'compass', 'copper', 'coral', 'cotton',
  'county', 'cousin', 'cover', 'coyote', 'crane', 'crater', 'cream', 'creek', 'crisp', 'crown', 'crystal', 'cube', 'cup', 'curious', 'curtain', 'cycle',
  'daisy', 'dance', 'dawn', 'deer', 'delta', 'denim', 'desert', 'desk', 'diamond', 'dinner', 'dolphin', 'donkey', 'doodle', 'door', 'dragon', 'dream',
  'drift', 'drum', 'duck', 'dune', 'eagle', 'earth', 'easel', 'echo', 'eclipse', 'edge', 'elbow', 'elder', 'ember', 'emerald', 'empty', 'engine',
  'orchid', 'otter', 'owl', 'oyster', 'paint', 'palace', 'palm', 'panda', 'paper', 'parcel', 'park', 'parrot', 'path', 'peach', 'pearl', 'pebble',
  'pelican', 'pencil', 'pepper', 'petal', 'piano', 'pigeon', 'pillow', 'pine', 'pixel', 'planet', 'plaza', 'plum', 'pocket', 'polar', 'pond', 'poppy',
  'porch', 'potato', 'powder', 'prairie', 'prism', 'puffin', 'pumpkin', 'puppy', 'purple', 'puzzle', 'quartz', 'quiet', 'quilt', 'rabbit', 'raccoon', 'radar',
  'radio', 'rain', 'raisin', 'ranch', 'raven', 'ribbon', 'rice', 'ridge', 'river', 'robin', 'rocket', 'rodeo', 'roof', 'root', 'rose', 'ruby',
  'shell', 'sherry', 'shield', 'shore', 'shrimp', 'signal', 'silver', 'sketch', 'sky', 'slate', 'sled', 'sloth', 'smile', 'smoke', 'snail', 'snow',
];

// Keep the literal at 16 rows × 16 words = 256 entries.
if (PASSPHRASE_WORDS.length !== 256) {
  throw new Error(`PASSPHRASE_WORDS must contain 256 words, got ${PASSPHRASE_WORDS.length}`);
}
