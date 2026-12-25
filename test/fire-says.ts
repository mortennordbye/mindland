/** What he may say of a fire, for test/fire-words.test.ts. One that burns must not die because the world misread him, so only a clear refusal is one. */

/** He wants a fire, or he wants that it lives. */
export const WISHES = `make a fire
the fire does not reach the sticks, so I push them in
the fire does not burn the log, so I add small sticks
the fire does not catch the wood, I lay thin sticks
the fire did not burn the wood, small sticks now
the fire can not reach the wood, I lay it closer
the fire does not take it, more fire
the flames do not reach the logs, so I put sticks between for the fire
the fire has not caught the wood yet
the fire could not take the big log, so small sticks first
the ash is off the fire, now fresh wood for the fire
so the fire does not go out
do not let the fire die
the fire does not die
I do not want the fire to go out
there is no fire here, so I want a fire
I have no fire, make sparks
feed the fire
put them on the fire
the fire is not big enough
so the fire does not get cold
a fire without smoke
stop the fire from going out
keep the fire from going out
a fire that does not burn the night away
no fire yet, make one
a bigger fire so I am not cold
it is not warm, put wood on the fire
the fire does not burn all night, give it more
not a big fire, a small fire
the fire is not out, wake the flames
a fire so the cold does not reach me
light the fire
more smoke
so the smoke dries the fish
the fire does not catch, more dry grass on the fire
never let the fire end
do not let the fire burn out
so the fire does not burn out
so I do not let the fire burn down
do not let the fire burn low
never let the fire go cold
do not let the fire fail
do not let the fire run out of wood
do not let the fire starve
not to let the fire starve
do not let the flames sink
I will not let my fire end
I am not going to let the fire die
the fire does not have any wood
the fire does not have anything to eat
the fire does not go to sleep
the fire does not go to ash
I do not want the fire to burn out
I do not want the fire to shrink
stop the fire from burning out
the fire must not go out
I lay sticks on the embers so the fire does not go out
so the rain does not put out the fire
so the rain can not put the fire out
so the wind does not put the fire out
the rain must not kill the fire
so the snow does not smother the fire
I must not put out the fire
I don't want to put out the fire
keep the fire away from the wind so it lives
keep the fire off the wet ground
I will not be cold with a fire
I do not sleep until I make a fire
I do not know how to make a fire but I try
do not stop feeding the fire
never stop the fire
this wood is not in the fire yet
not much is left in the fire
a fire that does not touch the wall
a small fire that does not reach the roof
a fire that does not spread
a fire, because without fire I freeze
so the fire is never without wood
so there will be no fire that goes out
I do not want it to be dark, a fire
the fire has nothing left to burn
the fire is nearly out, more wood
the fire must not sleep before morning
don't let the fire get small
without wood the fire dies
the fire can't live without sticks
I won't let the fire go dark
the fire won't last, so I give it more
nothing burns in the fire now, so it needs wood
never let this fire become ash
no wood is in the fire, I add some
so that the flames don't fall asleep
my fire must not be hungry
the fire is not hot enough to cook
the fire isn't warm any more
don't let the rain drown the fire
the fire will not reach the morning without more wood
I do not let the fire fade while I sleep
the fire does not get enough wood
the fire does not get the wood it needs
I did not feed the fire for a long time
I have not fed the fire since the morning
so the wind can't blow out the fire
the storm must not take my fire
the fire is not strong yet
if I do not feed the fire it dies
I can't sleep if the fire goes out
do not let the fire get too low
not smoke, a real fire
the fire should never stop burning
the fire does not burn well, it needs more
a fire that will not go out before dawn
so the fire doesn't lose its heat
the fire does not take much, only three sticks
so the fire never dies in the night`.split('\n')

/** The fire is named with a word like "by" or "for", or he only says what he lacks. When he lays the wood on the fire, the fire gets it. */
export const ON_IT = `the fire does not take it
the flames do not reach the logs, so I put sticks between
the ash is off the fire, now fresh wood
the fire can not get to the log
not enough wood for the fire
I am not warm by the fire, so I put more on it
I pile sticks over the embers to keep them warm
so it does not go out
so I am not without fire tonight
so I am not without fire
it must not die
I do not want to freeze
no more cold
it is not enough
so that it burns till morning
bigger`.split('\n')

/** He says clearly that the fire gets nothing, that he wants none, or that it shall end. */
export const DENIES = `save them so the fire does not eat them
the fire will not get these
the fire must not touch the wood
a place where the fire does not reach them
far enough that the fire can not reach the wood
keep the sticks dry, but not on the fire
dry them where the smoke does not reach
keep smoke out
keep the smoke out of my eyes
put out the fire
put the fire out
stop the fire
a ring of stones so the fire does not spread
I do not want a fire
do not put them in the fire
not to make a fire, only to keep them
no fire, only a heap
so the flames cannot reach them
so the fire can't burn them
so the fire doesn't take them
keep them away from the fire
so that nothing catches fire
not for the fire
save the wood, the fire must not get it
store them, not to feed the fire
lay them down without making a fire
wood that must never go into the fire
protect them from the flames
a heap, not near the fire
dry in the wind where no smoke comes
safe from the fire
away from the fire
the fire must not touch them
so the fire does not eat my store
the flames must not get to the hut
not too near the fire
out of the smoke
I do not need fire now
I do not make a fire
the sticks must not burn
not for burning
do not burn them
do not let the fire eat them
never let the fire have my sticks
I do not want the fire to take them
don't throw them into the fire
not in the fire, only beside it
these are not for the fire
do not feed the fire now
do not light a fire
don't start the fire
I want no fire
make no fire
so the fire won't swallow the wood
the fire can not have these
keep the wood out of the fire
keep my sticks far from the flames
keep the fire away from my sticks
keep the fire away
let the fire die
let the fire go out
let the fire burn out
the fire shall go out
I want the fire to go out
kill the fire
smother the flames
stop the fire from burning my wood
stop the fire from spreading
the wood stays off the fire
never put these on the fire
do not use them for a fire
I won't burn these
hide them so no fire gets them
so the sparks do not reach the grass`.split('\n')

/** He has no fire and is cold. That is a wish for one, also when he only rubs or hits. */
export const LACKS = `without fire I am cold and cannot get warm
I cannot get warm without a fire
no fire burns here, I want warmth
with no fire I freeze, I want warmth
make warmth, there's no fire
to not be without fire tonight
there is no fire, and the night is cold
I have no fire
no fire, and I freeze
I am cold, there is no fire
without a flame it stays dark
nothing burns here, I want a fire`.split('\n')
