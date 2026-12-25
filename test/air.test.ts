import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HOUR, MINUTE } from '../src/shared/clock.ts'
import { ground, water } from '../src/shared/land.ts'
import { mist, rainAt, snowfall, sunAt, type Since } from '../src/shared/seasons.ts'
import { aloft, flockAt, type Weather } from '../src/web/aloft.ts'
import { Relief } from '../src/web/relief.ts'
import { cloudy } from '../src/web/sky.ts'
import { LAND } from './home.ts'

const born = Date.UTC(2026, 0, 1), life: Since = { born }, times = Array.from({ length: 48 * 24 * 2 }, (_, i) => born + (i * HOUR) / 2)

test('the clouds follow the weather that the world really has', () => {
  for (const t of times) {
    const c = cloudy(t, life)
    assert(c >= 0 && c <= 1 && c === cloudy(t, life), `${c}`)
    if (mist(t, life) > 0.4) assert(c < 0.15, 'in mist he is told that there is only mist above him')
    else if (rainAt(t, life) > 0 || snowfall(t, life) > 0) { if (mist(t, life) === 0) assert(c > 0.9, 'rain falls out of a closed sky') }
  }
  assert(times.some(t => cloudy(t, life) > 0.2 && cloudy(t, life) < 0.5), 'a fair day has some')
  for (const t of times.slice(0, 400)) assert(Math.abs(cloudy(t, life) - cloudy(t + MINUTE, life)) < 0.12, 'no jump from one minute to the next')
  const dry = times.find(t => !rainAt(t, life) && mist(t, life) === 0 && cloudy(t, life) > 0.3)!
  assert(cloudy(dry, { born, sky: [{ kind: 'sun', from: dry - HOUR, until: dry + HOUR }] } as unknown as Since) < 0.3 * cloudy(dry, life), 'a clear sky that was sent is clear')
})

test('what is in the air belongs to the hour, the weather and the season', () => {
  const w: Weather = { sun: 30, grey: 0, rain: 0, snow: 0, mist: 0, warm: 5, wind: 0.1 }
  assert(aloft(w).dust > 0.9 && aloft(w).birds > 0.9 && aloft(w).fireflies === 0 && aloft(w).splash === 0 && aloft(w).mist === 0)
  const night = aloft({ ...w, sun: -12 }); assert(night.fireflies > 0.9 && night.dust === 0 && night.birds === 0)
  const winter = aloft({ ...w, warm: -12 }); for (const k of ['dust', 'midges', 'birds'] as const) assert.equal(winter[k], 0)
  assert.equal(aloft({ ...w, warm: -12, sun: -12 }).fireflies, 0)
  const rain = aloft({ ...w, rain: 0.6, grey: 1 }); assert.equal(rain.splash, 0.6); for (const k of ['dust', 'midges', 'birds'] as const) assert.equal(rain[k], 0)
  for (const t of times) for (const v of Object.values(aloft({ ...w, sun: sunAt(t, life).elevation, rain: rainAt(t, life), mist: mist(t, life) }))) assert(v >= 0 && v <= 1)
})

test('a flock goes over now and then, high up, and the same one in each window', () => {
  const seen = Array.from({ length: 2000 }, (_, i) => flockAt(born + i * 20_000))
  assert.deepEqual(flockAt(born + 40_000), flockAt(born + 40_000))
  const some = seen.filter(f => !!f); assert(some.length > 50 && some.length < 700, `${some.length}`)
  for (const f of some) assert(f.high >= 60 && Math.abs(f.along) <= 300)
})

test('the picture of the ground round the camera is the ground, also after the camera has moved', () => {
  const r = new Relief(), [x, z] = LAND.at
  ground(x, z)
  for (const [a, b] of [[x, z], [x + 13.3, z - 7.1], [x + 40, z + 25]] as const) {
    for (let i = -30; i <= 30; i += 10) for (let j = -30; j <= 30; j += 10) ground(a + i, b + j) // the land is there
    r.update(a, b, 0, true)
    for (let i = -28; i <= 28; i += 3.5) for (let j = -28; j <= 28; j += 3.5) { const px = Math.round((a + i) * 2) / 2, pz = Math.round((b + j) * 2) / 2, [g, w] = r.says(px, pz); assert(Math.abs(g - ground(px, pz)) < 0.02 && Math.abs(w - water(px, pz)) < 0.002, `${px} ${pz}: ${g}`) }
  }
})
