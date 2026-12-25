/** The words for what lies over him or hangs on his body. One list: what he makes under a name he can wear, dry, lay down and look at under the same name. */
export const CLOTHS = {
  blanket: String.raw`blankets?|quilts?|duvets?|bed ?covers?`,
  cloak: String.raw`cloaks?|capes?|coats?|shawls?|ponchos?|mantles?|jackets?|robes?|clothes|clothing|garments?`,
  pillow: String.raw`pillows?|cushions?`,
} as const
/** "A wrap" is a cloak. "Wrap it round the stick" and "the grass wraps round it" are work. */
export const BARE_WRAP = String.raw`(?<=^\W*(?:(?:an?|the|my|this|that|\d+|two|both|new|old|warm|reed|reeds|woven|grass|small|soft) )*)wraps?(?=\W*$)`
export const WRAP = String.raw`(?<=\b(a|the|my|warm|reed|reeds|woven|grass|small|soft) )wrap`
