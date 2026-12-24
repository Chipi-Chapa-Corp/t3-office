# A place elsewhere

A place that is not in the town: a chapter below the churchyard, the counter of the pharmacy for somebody the size of a thumb. While you are inside, the town is not drawn. `elsewhere.ts` is the whole interface.

**Where.** `lib/underneath/<name>/` for chapters, `lib/venues/<venue>/<name>/` for a place inside a venue. Two files: `models.ts` (`MODELS`, baked into a pack, never imported by the rest) and `place.ts` (`export default {...} satisfies Elsewhere<...>`), fetched together. `next` names the places whose packs are fetched while somebody is here, so that no door waits.

**Coordinates** are the place's own metres, `[across, up, out]`, as in a venue. Up may be negative. The runtime stands every place 1,000 m from the town, so doors, robots and traffic up there never notice it.

**Copies.** `enter(place, copy)` takes a short string of `a-z0-9`. Whoever is in the same place with the same copy sees each other and shares its notes, all others do not exist. A pharmacy passes its seed, the chapters pass the party.

**State.** `notes` is the only shared state: up to 64 characters under a short name, kept by the server across restarts. Everything else follows from the notes and `clock`, so a late joiner and a reload see the same. Never keep something others must see in a variable.

**Standing.** `floors` may pass above and below each other, a coil is a row of slopes. `gates` are walls that `bar` opens and shuts. `footings` are floors that `lay` moves or takes away. `pieces` are solid by their own shape, `moving` are not. `borrowed` are models of the office kit.

**Ways on and out.** `go` leads to another place, `leave` back to the exact spot where you entered; a key does the same at any time and no place can stop it. `wake` puts only you back at an arrival, `rest` remembers one for your next visit.

**Music.** `voices` are scores that all start together and loop by the server clock at one tempo, `sing` sets how loud each is now. `beat` counts from the same clock. Below the churchyard every tempo is 72, its half or its double, and `underneath/motif.ts` holds the motif: three knocks, A, B flat, A, and the fall to the D of the stone.

**Dark.** `air` is the grade the town already uses for day and night. `spaces` are boxes: the camera stays in the one you are in, its lamps do not shine out of it, and `echo` is its reverberation in seconds. At most eight lamps shine at once until #201 is in main; use surfaces that glow for the rest.
