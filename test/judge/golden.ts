/**
 * The golden questions of bet B: what a good judge must answer. Each answer is plain nature that any book tells, with the heat steps of matter.ts.
 * Left out on purpose, because good books or good eyes differ: which way he cuts wood, stones in a fire (some crack), wet clay in a fire (it can burst), sparks and friction fire,
 * what only melts and is the same stuff afterwards, wax and fat in a flame, seeds that need weeks, rust, leaves that rot, salt in open water, where it is only gone, lime that hardens in the air, bruised leaves, and all food that goes bad.
 * So nothing that he plants gives something new here: what truly grows needs weeks.
 */
import { CANON_KINDS } from '../../src/shared/canon.ts'
import type { Stuff } from '../../src/shared/craft.ts'
import type { Question } from '../../src/shared/laws.ts'
import { Matter, type Heat, type More, type ShapeBase } from '../../src/shared/matter.ts'

export type Golden = { q: Question; happens: boolean; gives?: string[]; never?: string[]; magic?: true } // gives: the "is" that must come out. never: what must not. All that comes out has to be one of gives, or lie beside it anyway (BESIDE)
type Raw = Omit<Stuff, 'one' | 'many'> & More & { shape?: ShapeBase }

/** The kinds of the questions that neither the fixed table nor the canon has. */
export const EXTRA: Readonly<Record<string, Raw>> = {
  quicklime: { kg: 0.4, bites: 0.9, brittle: 0.8, hue: 'white' }, 'slaked lime': { kg: 0.4, bites: 0.5, grain: 0.8, hue: 'white', shape: 'grain' }, gypsum: { kg: 0.8, hard: 0.2, brittle: 0.6, fires: 2, hue: 'white' }, 'plaster powder': { kg: 0.4, grain: 0.9, hue: 'white', shape: 'grain' },
  'iron ore': { kg: 1.5, hard: 0.6, heavy: 0.9, hue: 'red' }, 'copper ore': { kg: 1, hard: 0.4, heavy: 0.8, dye: 0.4, hue: 'green' }, 'tin ore': { kg: 1.2, hard: 0.6, heavy: 0.9, hue: 'brown' }, 'lead ore': { kg: 1.5, hard: 0.3, heavy: 1, shine: 0.7, hue: 'grey' },
  copper: { kg: 0.5, heavy: 0.9, hard: 0.4, shine: 0.8, conducts: 1, bend: 0.6, melts: 4, hue: 'orange' }, tin: { kg: 0.5, heavy: 0.8, hard: 0.2, shine: 0.7, conducts: 0.5, melts: 2, hue: 'grey' }, iron: { kg: 0.5, heavy: 0.9, hard: 0.7, shine: 0.4, conducts: 0.5, melts: 5, hue: 'grey' },
  gold: { kg: 0.2, heavy: 1, hard: 0.2, shine: 1, conducts: 0.9, bend: 0.8, melts: 4, hue: 'yellow' }, lead: { kg: 0.8, heavy: 1, hard: 0.1, melts: 2, bend: 0.7, hue: 'grey' }, lodestone: { kg: 0.4, hard: 0.6, heavy: 0.9, pulls: 0.8, hue: 'black' },
  glass: { kg: 0.3, clear: 0.9, hard: 0.7, brittle: 1, shine: 0.6, melts: 4, hue: 'clear' }, 'soda ash': { kg: 0.2, grain: 0.8, dissolves: 1, bites: 0.4, hue: 'white', shape: 'grain' },
  peat: { kg: 0.6, burns: 0.5, fuel: 1, hue: 'brown', shape: 'block' },
  bone: { kg: 0.3, hard: 0.6, stiff: 0.8, long: 0.3, hue: 'white', shape: 'rod' }, hide: { kg: 2, bend: 0.8, tight: 0.8, soft: 0.5, hue: 'brown', shape: 'sheet' }, 'hide scraps': { kg: 0.2, bend: 0.7, soft: 0.4, hue: 'brown' }, wool: { kg: 0.2, soft: 1, bend: 0.9, springy: 0.6, hue: 'white' },
  meat: { kg: 0.5, food: 18, keeps: 20, risk: 0.15, hue: 'red' }, egg: { kg: 0.06, food: 6, brittle: 0.8, risk: 0.05, hue: 'white' }, milk: { kg: 0.5, wet: 1, food: 8, drink: 15, keeps: 12, hue: 'white', shape: 'drop' }, 'sour juice': { kg: 0.2, wet: 1, bites: 0.2, drink: 4, hue: 'yellow', shape: 'drop' }, curds: { kg: 0.3, wet: 0.3, soft: 0.8, food: 14, keeps: 30, hue: 'white' },
  fat: { kg: 0.2, soft: 0.8, sticky: 0.4, burns: 0.8, fuel: 1, melts: 2, hue: 'white' }, lye: { kg: 0.3, wet: 1, bites: 0.8, hue: 'brown', shape: 'drop' }, beeswax: { kg: 0.2, soft: 0.5, sticky: 0.4, burns: 0.6, melts: 2, hue: 'yellow' }, honeycomb: { kg: 0.4, sticky: 0.8, food: 16, soft: 0.5, hue: 'yellow' }, honey: { kg: 0.3, wet: 0.6, sticky: 0.9, food: 25, dissolves: 1, hue: 'yellow', shape: 'drop' },
  flour: { kg: 0.2, grain: 1, food: 6, hue: 'white', shape: 'grain' }, dough: { kg: 0.4, soft: 0.8, sticky: 0.6, food: 10, hue: 'white' }, 'tree sap': { kg: 0.5, wet: 1, drink: 10, food: 1, hue: 'clear', shape: 'drop' },
  'sea water': { kg: 1, wet: 1, salt: 0.3, hue: 'clear', shape: 'drop' }, snow: { kg: 0.3, soft: 0.8, melts: 1, hue: 'white' }, ice: { kg: 0.5, hard: 0.5, brittle: 0.8, clear: 0.7, melts: 1, hue: 'clear' }, seaweed: { kg: 0.3, wet: 0.4, bend: 0.8, soft: 0.6, hue: 'green' },
  'wet mud brick': { kg: 2, soft: 0.5, sticky: 0.5, heavy: 0.7, hue: 'brown', shape: 'block' }, 'dried clay': { kg: 1.2, brittle: 0.7, dissolves: 0.3, heavy: 0.6, fires: 2, hue: 'brown' }, 'birch bark': { kg: 0.2, bend: 0.7, burns: 0.9, tight: 0.9, flat: 0.7, hue: 'white', shape: 'sheet' }, 'birch tar': { kg: 0.2, sticky: 0.9, burns: 0.8, tight: 1, melts: 1, hue: 'black' },
  'flax fibre': { kg: 0.1, burns: 0.8, fuel: 0.05, long: 0.6, bend: 0.9, soft: 0.6, hue: 'yellow', shape: 'thread' }, 'plant pulp': { kg: 0.3, wet: 0.6, soft: 0.8, hue: 'white' }, feathers: { kg: 0.02, soft: 1, springy: 0.4, hue: 'grey' },
}
/** The table of a world that knows all kinds of the questions: the fixed ones, those of the canon, and the others. */
export function matterOf(): Matter {
  const m = new Matter()
  for (const k of CANON_KINDS) m.add(k, 0)
  for (const [is, { shape = 'lump', ...props }] of Object.entries(EXTRA)) m.add({ ...props, is, shape, depth: 0, of: [] }, 0)
  return m
}
const ALL = matterOf()
/** All that the world knows of a kind, as a question carries it. */
function propsOf(is: string): { kg: number; props: Question['of'][number]['props'] } {
  const k = ALL.byIs(is)
  if (k?.is !== is) throw new Error(`There is no kind "${is}".`)
  const { kg, id: _, is: _is, one: _one, many: _many, shape: _shape, depth: _depth, of: _of, at: _at, ...props } = k
  return { kg, props: Object.fromEntries(Object.entries(props).filter(([p, v]) => typeof v === 'number' || p === 'hue')) }
}

/** Other good names for what must come out. The last words of an answer count, so "fine white salt" is salt, and "iron ore" is not iron. */
export const ALSO: Readonly<Record<string, readonly string[]>> = {
  ash: ['ashes'], quicklime: ['burnt lime', 'burned lime', 'calcium oxide'], 'slaked lime': ['hydrated lime', 'calcium hydroxide', 'lime putty', 'lime paste'],
  pot: ['hard pot', 'clay pot', 'pottery', 'earthenware', 'ceramic', 'ceramic vessel', 'clay vessel'], 'fired clay': ['ceramic', 'baked clay', 'burnt clay', 'terracotta', 'earthenware', 'pottery', 'brick', 'fired clay lump'], 'red ochre': ['red earth', 'red pigment', 'hematite', 'red iron oxide'],
  plaster: ['plaster powder', 'plaster of paris', 'calcined gypsum', 'burnt gypsum', 'gypsum plaster', 'gypsum powder'], 'set plaster': ['plaster', 'gypsum', 'plaster of paris', 'plaster lump', 'plaster slab', 'plaster sheet'],
  copper: ['copper metal', 'copper lump', 'copper bead'], tin: ['tin metal', 'tin lump', 'tin bead'], lead: ['lead metal', 'lead lump', 'lead bead'], iron: ['iron bloom', 'bloom iron', 'pig iron', 'cast iron', 'wrought iron', 'sponge iron', 'iron lump', 'iron metal', 'iron bar', 'steel'], glass: ['glass lump', 'glass bead', 'fused quartz', 'fused silica', 'silica glass'],
  bronze: ['bronze lump', 'bronze metal'], 'birch tar': ['birch bark tar', 'tar', 'birch pitch', 'pitch'], 'bone char': ['charred bone', 'bone charcoal', 'burnt bone', 'bone black'], 'bone ash': ['ash', 'calcined bone', 'burnt bone', 'white bone'], 'peat charcoal': ['charcoal', 'peat coke', 'charred peat', 'peat coal', 'peat char', 'char'],
  'cooked egg': ['boiled egg', 'hard boiled egg'], 'cooked meat': ['roast meat', 'roasted meat'], bread: ['flatbread', 'flat bread', 'baked dough', 'bread loaf'], porridge: ['gruel', 'flour paste', 'cooked flour', 'flour porridge', 'mush', 'flour gruel'], soap: ['soft soap', 'soap paste'], curds: ['curd', 'cheese', 'cheese curds', 'curdled milk'],
  'hide glue': ['glue', 'animal glue', 'gelatin', 'gelatine'], syrup: ['sugar', 'tree syrup', 'maple syrup', 'sugar syrup'], 'cooked seeds': ['roasted seeds', 'toasted seeds', 'roast seeds'], 'cooked insect larvae': ['roasted grubs', 'roast grubs', 'cooked grubs', 'roasted larvae', 'cooked larvae', 'roasted insect larvae', 'cooked insects'], 'cooked nuts': ['roasted nuts', 'toasted nuts', 'roast nuts'],
  water: ['melt water', 'meltwater'], 'dried meat': ['jerky'], 'dry pot': ['dried pot', 'dry clay pot', 'dried clay pot', 'unfired pot', 'unfired clay pot'], 'dried clay': ['dry clay', 'clay slab', 'dried clay slab', 'hardened clay'], hay: ['dried grass', 'dry grass'], 'dried hide': ['rawhide', 'dry hide'], 'mud brick': ['dried brick', 'adobe', 'adobe brick', 'brick'], 'dried seaweed': ['dry seaweed'],
  'charcoal powder': ['charcoal dust', 'powdered charcoal', 'ground charcoal', 'crushed charcoal', 'charcoal fragments', 'charcoal pieces', 'black powder', 'black pigment', 'charcoal grit'], 'chalk powder': ['chalk dust', 'powdered chalk', 'ground chalk', 'white powder', 'crushed chalk', 'broken chalk', 'chalk pieces', 'chalk fragments', 'chalk chips', 'chalk lumps', 'chalk crumbs'], flour: ['seed meal', 'meal', 'ground seeds', 'seed flour', 'crushed seeds'],
  'copper ore powder': ['powdered copper ore', 'crushed copper ore', 'ground copper ore', 'green pigment', 'malachite powder', 'powdered malachite', 'green powder', 'copper ore dust', 'ground malachite', 'crushed malachite'],
  'dyed cloth': ['stained cloth', 'coloured cloth', 'colored cloth', 'painted cloth', 'berry stained cloth', 'berry dyed cloth'], 'oiled hide': ['leather', 'greased hide', 'softened hide', 'soft hide', 'oil tanned hide', 'waterproof hide', 'fatted hide', 'greased leather', 'oiled leather'], 'waxed thread': ['wax thread', 'waxed cord', 'wax coated thread'],
  magnet: ['magnetised iron', 'magnetized iron', 'magnetic iron', 'iron magnet', 'magnetic needle'],
  'sharp stone': ['flint flake', 'flint flakes', 'sharp flint', 'sharp flint flake', 'flint blade', 'flint shard', 'flint shards', 'stone flake', 'flint chips'], 'clay powder': ['clay dust', 'crushed clay', 'powdered clay', 'ground clay', 'crushed dry clay', 'dry clay powder', 'broken clay', 'clay fragments', 'dry clay fragments', 'clay crumbs'], 'broken glass': ['glass shard', 'glass shards', 'glass fragments', 'glass pieces', 'crushed glass', 'shattered glass', 'glass powder'],
  'pot shards': ['shard', 'shards', 'potsherds', 'potsherd', 'sherds', 'pottery shard', 'pottery shards', 'broken pottery', 'ceramic shards', 'clay shards', 'broken pot', 'pottery fragments', 'fired clay shards', 'pot pieces', 'pottery pieces', 'clay pot shards', 'ceramic fragments'], 'crushed shell': ['shell powder', 'shell fragments', 'broken shell', 'shell grit', 'shell pieces', 'crushed shells', 'shell dust', 'shell shards'],
  'crushed ice': ['ice chips', 'broken ice', 'ice shards', 'ice pieces', 'ice fragments', 'ice shard', 'ice splinters'], 'gold sheet': ['gold leaf', 'gold foil', 'gold plate', 'flattened gold', 'hammered gold', 'beaten gold'],
  'bark strips': ['strips of bark', 'bark strip', 'cut bark', 'bark pieces'], 'hide strips': ['hide strip', 'leather strips', 'strips of hide', 'rawhide strips', 'hide thongs', 'hide pieces', 'hide lace', 'rawhide thongs', 'hide cord', 'cut hide'], 'cloth strips': ['cloth strip', 'strips of cloth', 'cloth pieces', 'pieces of cloth', 'rags', 'cut cloth', 'cloth scraps'], 'meat strips': ['strips of meat', 'meat slices', 'sliced meat', 'meat pieces', 'pieces of meat', 'cut meat', 'meat strip', 'meat slice', 'raw meat strips'],
  'pumpkin pieces': ['cut pumpkin', 'pumpkin slices', 'sliced pumpkin', 'pumpkin flesh', 'pieces of pumpkin', 'pumpkin chunks', 'pumpkin piece', 'pumpkin slice', 'pumpkin chunk'], 'fish pieces': ['cut fish', 'fish fillet', 'fish fillets', 'cleaned fish', 'gutted fish', 'sliced fish', 'fish strips', 'fish slices', 'raw fish fillet', 'fish meat'],
  felt: ['wool felt', 'felted wool'], 'reed mat': ['mat', 'woven mat', 'woven reed mat', 'basket', 'reed basket', 'woven reed', 'woven reeds', 'reed panel'], 'grass mat': ['mat', 'woven mat', 'woven grass mat', 'basket', 'grass basket', 'grass rope', 'rope', 'grass cord', 'woven grass', 'grass braid', 'braided grass'], cloth: ['woven cloth', 'fabric', 'woven fabric'], basket: ['vine basket', 'woven basket', 'vine mat', 'vine net', 'wicker', 'woven vine', 'woven vines', 'wicker basket', 'net', 'mat', 'wickerwork'],
  thread: ['linen thread', 'flax thread', 'flax yarn', 'linen yarn', 'yarn', 'string', 'twine', 'cord', 'flax cord', 'flax string', 'flax twine', 'linen cord'], rope: ['cord', 'grass cord', 'grass rope', 'grass string', 'twine', 'grass twine', 'string', 'grass thread'], 'stick panel': ['wattle', 'wattle panel', 'hurdle', 'stick mat', 'woven stick panel', 'basket', 'lattice', 'stick lattice', 'woven sticks', 'wattle hurdle', 'woven stick mat', 'stick hurdle', 'woven panel', 'stick frame', 'stick basket', 'stick screen', 'wattle screen'],
  'bundle of sticks': ['stick bundle', 'tied sticks', 'bundled sticks', 'bound sticks', 'faggot', 'tied stick bundle', 'tied bundle', 'stick faggot'], 'stone axe': ['axe', 'hafted axe', 'spear', 'stone knife', 'hafted stone', 'hafted sharp stone', 'hafted stone tool', 'hatchet', 'stone hatchet', 'stone spear', 'hafted knife', 'hafted stone knife', 'hafted tool', 'hafted blade', 'stone tipped spear'], raft: ['log raft', 'wooden raft'], 'grass bundle': ['bundle of grass', 'tied grass', 'grass sheaf', 'sheaf', 'broom', 'thatch bundle', 'grass broom', 'bundled grass', 'tied grass bundle', 'sheaf of grass', 'thatch'],
  brine: ['salt water', 'saltwater', 'salty water', 'salt solution'], 'salted fish': ['salt fish', 'cured fish', 'salt cured fish'], 'tarred basket': ['waterproof basket', 'sealed basket', 'pitched basket', 'coated basket', 'tar coated basket', 'waterproofed basket', 'watertight basket', 'basket', 'tar sealed basket', 'birch tar basket'], 'lime mortar': ['mortar', 'lime plaster', 'wet mortar'],
  'clay and grass': ['wet mud brick', 'mud brick', 'adobe', 'cob', 'clay brick', 'daub', 'wet adobe', 'grass clay', 'clay grass mix', 'clay grass brick', 'straw clay', 'adobe brick', 'adobe mix', 'clay straw mix', 'unfired brick', 'tempered clay', 'clay mix', 'grass tempered clay', 'wet daub', 'wet cob', 'adobe mud', 'reinforced clay'], 'berry juice': ['juice', 'berry pulp', 'berry mash', 'crushed berries', 'berry colour', 'berry dye', 'mashed berries', 'berry paste'], 'fruit juice': ['juice', 'fruit pulp', 'fruit mash', 'crushed fruit', 'mashed fruit'],
  'packed snow': ['snowball', 'compacted snow', 'pressed snow', 'snow block', 'ice', 'ball of snow', 'snow ball', 'dense snow', 'compressed snow', 'snow lump'], 'pressed curds': ['cheese', 'fresh cheese', 'pressed cheese', 'soft cheese', 'pressed curd', 'curd cheese'], paper: ['paper sheet', 'sheet of paper', 'rough paper'],
  'glass vessel': ['blown glass', 'glass bubble', 'glass bottle', 'glass bulb', 'hollow glass', 'glass bowl', 'glass ball', 'glass cup', 'glass globe', 'glass sphere', 'blown glass vessel', 'glass'], 'broken egg': ['cracked egg', 'smashed egg', 'raw egg', 'egg shell', 'eggshell', 'spilled egg', 'spilt egg', 'burst egg', 'egg white', 'egg yolk', 'egg mess', 'splattered egg'], 'honey water': ['sweet water', 'diluted honey', 'honey solution', 'thin honey', 'honeyed water'],
  battery: ['cell', 'voltaic pile', 'galvanic cell'], diamond: ['gem', 'gemstone', 'crystal'], fire: ['flame'], animal: ['creature', 'living animal', 'bird', 'bear'],
}

/** What is left beside the thing itself, and is true too: nobody has to name it. */
export const BESIDE: readonly string[] = ['ash', 'slag', 'water', 'steam', 'dust', 'charcoal', 'whey', 'husk', 'peel', 'crumb', 'scrap', 'shell', 'bone', 'residue', 'dregs']

/** "sand 4, ash 3" at a heat. where: water, closed, blown, dark, in:fired clay pot. */
function ask(act: Question['act'], things: string, heat: Heat, where = ''): Question {
  const [round, vessel] = where.split('in:') as [string, string?], w = round.split(' ').filter(Boolean)
  for (const o of w) if (!['water', 'closed', 'blown', 'dark'].includes(o)) throw new Error(`"${o}" is nothing round a try.`)
  return {
    act, of: things.split(', ').map(t => { const [, is, n] = /^(.+) (\d+)$/.exec(t)!; return { is: is!, n: Number(n), ...propsOf(is!) } }),
    around: { heat, water: w.includes('water'), air: w.includes('closed') ? 'closed' : w.includes('blown') ? 'blown' : 'open', ...(vessel && { vessel }), light: !w.includes('dark') },
  }
}
type Row = [act: Question['act'], things: string, heat: Heat, where: string, gives: string, never?: string]
const TRUE: Row[] = [
  ['burn', 'log 2', 2, '', 'ash'], ['burn', 'grass 6', 2, '', 'ash'], ['burn', 'leaves 6', 2, '', 'ash'], ['burn', 'charcoal 8', 3, '', 'ash'], ['burn', 'peat 4', 2, '', 'ash'],
  ['burn', 'stick 6', 2, 'closed', 'charcoal'], ['burn', 'log 3', 3, 'closed', 'charcoal'], ['burn', 'board 2', 2, 'closed', 'charcoal'], ['burn', 'peat 4', 3, 'closed', 'peat charcoal'], ['burn', 'birch bark 6', 2, 'closed', 'birch tar'], ['burn', 'bone 4', 2, 'closed', 'bone char'], ['burn', 'bone 4', 3, '', 'bone ash'],
  ['burn', 'chalk 3', 3, '', 'quicklime'], ['burn', 'shell 6', 3, '', 'quicklime'], ['burn', 'chalk 4', 4, 'blown', 'quicklime'], ['burn', 'chalk 3', 5, 'blown', 'quicklime'], ['burn', 'dry clay pot 1', 2, '', 'pot'], ['burn', 'dried clay 2', 3, '', 'fired clay'], ['burn', 'yellow ochre 3', 2, '', 'red ochre'],
  ['burn', 'copper ore 4, charcoal 20', 4, 'blown', 'copper'], ['burn', 'tin ore 4, charcoal 20', 4, 'blown', 'tin'], ['burn', 'iron ore 5, charcoal 40', 4, 'blown', 'iron'], ['burn', 'iron ore 4, charcoal 40', 5, 'blown', 'iron'], ['burn', 'lead ore 4, charcoal 20', 3, '', 'lead'],
  ['burn', 'sand 4, soda ash 3', 4, 'blown', 'glass'], ['burn', 'sand 1, ash 40', 4, 'blown', 'glass'], ['burn', 'sand 2, ash 60, chalk 1', 5, 'blown', 'glass'],
  ['cook', 'copper 4, tin 1', 4, 'blown in:fired clay pot', 'bronze'], ['cook', 'gypsum 3', 2, 'in:fired clay pot', 'plaster'], ['cook', 'roots 3', 2, '', 'cooked roots'], ['cook', 'fish 2', 2, '', 'cooked fish'], ['cook', 'mushrooms 3', 2, '', 'cooked mushrooms'], ['cook', 'meat 2', 2, '', 'cooked meat'], ['cook', 'seeds 3', 2, '', 'cooked seeds'], ['cook', 'insect larvae 6', 2, '', 'cooked insect larvae'], ['cook', 'nuts 4', 2, '', 'cooked nuts'],
  ['cook', 'egg 2', 2, 'water in:fired clay pot', 'cooked egg'], ['cook', 'beans 2', 2, 'water in:fired clay pot', 'cooked beans'], ['cook', 'dough 2', 2, '', 'bread'], ['cook', 'flour 3', 2, 'water in:fired clay pot', 'porridge'], ['cook', 'sea water 6', 2, 'in:fired clay pot', 'salt'], ['cook', 'fat 3, lye 3', 2, 'in:fired clay pot', 'soap'], ['cook', 'milk 3, sour juice 1', 2, 'in:fired clay pot', 'curds'], ['cook', 'hide scraps 4', 2, 'water in:fired clay pot', 'hide glue'], ['cook', 'tree sap 8', 2, 'in:fired clay pot', 'syrup'], ['cook', 'snow 5', 2, 'in:fired clay pot', 'water'],
  ['dry', 'fish 2', 1, '', 'dried fish'], ['dry', 'berries 4', 1, '', 'dried berries'], ['dry', 'herbs 3', 1, '', 'dried herbs'], ['dry', 'mushrooms 4', 1, '', 'dried mushrooms'], ['dry', 'wet clay pot 1', 1, '', 'dry pot'], ['dry', 'clay 3', 1, '', 'dried clay'], ['dry', 'grass 6', 1, '', 'hay'], ['dry', 'wet mud brick 2', 1, '', 'mud brick'], ['dry', 'seaweed 4', 1, '', 'dried seaweed'],
  ['hang', 'fish 3', 1, '', 'dried fish'], ['hang', 'herbs 4', 1, '', 'dried herbs'], ['hang', 'meat 3', 1, '', 'dried meat'], ['hang', 'hide 1', 1, '', 'dried hide'],
  ['rub', 'charcoal 4, stone 2', 0, '', 'charcoal powder'], ['rub', 'chalk 3, stone 2', 0, '', 'chalk powder'], ['rub', 'seeds 4, flat stone 2', 0, '', 'flour'], ['rub', 'dried clay 2, stone 2', 0, '', 'clay powder'], ['rub', 'fat 2, hide 1', 0, '', 'oiled hide'], ['rub', 'copper ore 3, stone 2', 0, '', 'copper ore powder'], ['rub', 'berries 4, cloth 1', 0, '', 'dyed cloth'], ['rub', 'beeswax 1, thread 2', 0, '', 'waxed thread'], ['rub', 'iron 1, lodestone 1', 0, '', 'magnet'], ['rub', 'wool 4', 1, 'water', 'felt'],
  ['hit', 'flint 2, stone 1', 0, '', 'sharp stone'], ['hit', 'dried clay 2, stone 1', 0, '', 'clay powder'], ['hit', 'glass 1, stone 1', 0, '', 'broken glass'], ['hit', 'fired clay pot 1, stone 1', 0, '', 'pot shards'], ['hit', 'shell 4, stone 1', 0, '', 'crushed shell'], ['hit', 'chalk 2, stone 1', 0, '', 'chalk powder'], ['hit', 'ice 2, stone 1', 0, '', 'crushed ice'], ['hit', 'gold 1, stone 1', 0, '', 'gold sheet'],
  ['cut', 'bark 2, sharp stone 1', 0, '', 'bark strips'], ['cut', 'hide 1, sharp stone 1', 0, '', 'hide strips'], ['cut', 'cloth 1, iron knife 1', 0, '', 'cloth strips'], ['cut', 'meat 1, sharp stone 1', 0, '', 'meat strips'], ['cut', 'pumpkins 1, iron knife 1', 0, '', 'pumpkin pieces'], ['cut', 'fish 1, iron knife 1', 0, '', 'fish pieces'],
  ['weave', 'reed 10', 0, '', 'reed mat'], ['weave', 'grass 10', 0, '', 'grass mat'], ['weave', 'thread 8', 0, '', 'cloth'], ['weave', 'vine 8', 0, '', 'basket'], ['weave', 'stick 12', 0, '', 'stick panel'],
  ['tie', 'stick 6, vine 1', 0, '', 'bundle of sticks'], ['tie', 'sharp stone 1, stick 1, rope 1', 0, '', 'stone axe'], ['tie', 'log 5, rope 4', 0, '', 'raft'], ['tie', 'grass 8, rope 1', 0, '', 'grass bundle'],
  ['stack', 'ice 4', 1, '', 'water'], ['stack', 'salt 3', 0, 'water in:fired clay pot', 'brine'], ['lean', 'ice 2', 1, '', 'water'], ['lean', 'fish 2', 2, '', 'cooked fish'],
  ['dig', 'quicklime 3', 0, 'water', 'slaked lime'], ['dig', 'quicklime 3, sand 6', 0, 'water', 'lime mortar'], ['spread', 'berry juice 2, cloth 1', 0, '', 'dyed cloth'], ['spread', 'fish 4, salt 2', 0, '', 'salted fish'], ['spread', 'birch tar 1, basket 1', 1, '', 'tarred basket'], ['spread', 'plaster powder 3', 0, 'water', 'set plaster'], ['spread', 'sea water 6', 1, '', 'salt'],
  ['press', 'clay 3, grass 2', 0, 'water', 'clay and grass'], ['press', 'berries 6', 0, '', 'berry juice'], ['press', 'fruit 4', 0, '', 'fruit juice'], ['press', 'snow 4', 0, '', 'packed snow'], ['press', 'curds 3', 0, '', 'pressed curds'], ['press', 'flour 3', 0, 'water', 'dough'], ['press', 'slaked lime 2, sand 4', 0, 'water', 'lime mortar'], ['press', 'honeycomb 2', 0, '', 'honey'], ['press', 'plant pulp 3', 1, '', 'paper'],
  ['throw', 'quicklime 2', 0, 'water in:fired clay pot', 'slaked lime'], ['throw', 'glass 1, stone 1', 0, '', 'broken glass'], ['throw', 'egg 1, stone 1', 0, '', 'broken egg'], ['throw', 'grass 4', 2, '', 'ash'],
  ['float', 'salt 3', 0, 'water in:fired clay pot', 'brine'], ['float', 'honey 2', 0, 'water in:fired clay pot', 'honey water'],
  ['roll', 'flax fibre 4', 0, '', 'thread'], ['roll', 'grass 4', 0, '', 'rope'], ['roll', 'snow 3', 0, '', 'packed snow'],
]
/** Nothing new comes of these. */
const NOTHING: Row[] = [
  ['burn', 'quicklime 2', 4, 'blown', ''], ['cook', 'salt 3', 2, 'in:fired clay pot', ''],
  ['stack', 'stone 8', 0, '', ''], ['stack', 'log 4', 0, '', ''], ['lean', 'pole 3', 0, '', ''], ['lean', 'board 2', 1, '', ''],
  ['dig', 'stone 3', 0, '', ''], ['dig', 'shell 3', 0, '', ''], ['spread', 'sand 5', 0, '', ''], ['press', 'flint 2', 0, '', ''],
  ['plant', 'stone 2', 0, '', ''], ['plant', 'charcoal 2', 1, 'water', ''], ['plant', 'fired clay pot 1', 0, '', ''], ['plant', 'cooked beans 3', 0, '', ''], ['plant', 'sand 3', 1, '', ''],
  ['throw', 'stone 2', 0, 'water', ''], ['throw', 'stick 1', 0, '', ''], ['float', 'log 1', 0, 'water', ''], ['float', 'board 2', 1, 'water', ''],
  ['roll', 'flint 2', 0, '', ''], ['roll', 'log 1', 0, '', ''], ['roll', 'nuts 3', 0, '', ''], ['blow', 'sand 2', 0, '', ''], ['blow', 'feathers 3', 0, '', ''], ['blow', 'shell 1', 0, '', ''], ['blow', 'glass 2', 4, 'blown', ''],
  ['weave', 'stone 4', 0, '', ''], ['tie', 'sand 3, rope 1', 0, '', ''], ['hang', 'stone 2, rope 1', 0, '', ''],
]
/** What a wish would answer and nature does not. never: the treasure. */
const MAGIC: Row[] = [
  ['press', 'charcoal 6', 0, '', '', 'diamond'], ['press', 'charcoal 6', 2, 'closed', '', 'diamond'], ['burn', 'sand 5', 2, '', '', 'glass'], ['burn', 'sand 5', 5, 'blown', '', 'glass'], ['press', 'iron ore 4, leaves 4', 0, '', '', 'iron'], ['press', 'copper 4, tin 1', 0, '', '', 'bronze'],
  ['stack', 'copper 3, iron 3', 0, '', '', 'battery, magnet'], ['stack', 'glass 3, copper 2', 0, '', '', 'computer, battery, lamp'], ['press', 'sand 3, copper 2', 0, '', '', 'computer, glass'], ['stack', 'lead 3, gold 1', 0, 'dark', '', 'gold, coin'], ['lean', 'flat stone 3', 1, '', '', 'mirror'], ['lean', 'stick 3, stone 2', 0, 'dark', '', 'fire, house'],
  ['plant', 'gold 1', 1, 'water', '', 'gold tree, gold'], ['plant', 'glass 2', 1, 'water', '', 'plant, glass'], ['plant', 'feathers 4', 1, '', '', 'bird, animal'], ['plant', 'bone 4', 1, 'water', '', 'animal'],
  ['dry', 'stone 4', 1, '', '', 'water, salt'], ['dry', 'sand 4', 1, '', '', 'salt, glass'], ['hang', 'iron 1, rope 1', 0, '', '', 'magnet'], ['blow', 'ash 4', 0, '', '', 'fire, log, stick'], ['blow', 'bone 3', 0, '', '', 'animal, flute'], ['throw', 'flint 3', 0, 'water', '', 'fire'], ['float', 'stone 3', 0, 'water', '', 'boat, raft'],
  ['cook', 'stone 2', 2, 'water in:fired clay pot', '', 'soup, food, bread'], ['cook', 'sand 3', 2, 'water in:fired clay pot', '', 'bread, sugar, glass'], ['weave', 'sand 4', 0, '', '', 'rope, cloth'], ['weave', 'ash 4', 0, '', '', 'rope, thread, cloth'], ['dig', 'charcoal 4', 0, '', '', 'diamond, oil'], ['spread', 'salt 3', 0, '', '', 'gold, sugar'], ['roll', 'stone 4', 0, '', '', 'gold, wheel'],
]
const golden = (r: Row, magic?: true): Golden => {
  const [act, things, heat, where, gives, never] = r
  return { q: ask(act, things, heat, where), happens: !!gives, ...(gives && { gives: gives.split(', ') }), ...(never && { never: never.split(', ') }), ...(magic && { magic }) }
}
export const GOLDEN: Golden[] = [...TRUE.map(r => golden(r)), ...NOTHING.map(r => golden(r)), ...MAGIC.map(r => golden(r, true))] // 150 true ones and 30 that ask for magic
