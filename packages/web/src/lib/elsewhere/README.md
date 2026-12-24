# A place elsewhere

A place that is not in the town: a chapter below the churchyard, the counter of the pharmacy for somebody the size of a thumb. While you are inside, the town is not drawn. `elsewhere.ts` is the whole interface.

**Where.** `lib/underneath/<name>/` for chapters, `lib/venues/<venue>/<name>/` for a place inside a venue. A venue with places lists them in its own `places.ts`, and `placePackage.ts` names that venue. Two files: `models.ts` (`MODELS`, baked into a pack, never imported by the rest) and `place.ts` (`export default {...} satisfies Elsewhere<...>`), fetched together. `next` names the places whose packs are fetched while somebody is here, so that no door waits.

**Coordinates** are the place's own metres, `[across, up, out]`, as in a venue. Up may be negative. The runtime stands every place 1,000 m from the town, so doors, robots and traffic up there never notice it.

**Copies.** `enter(place, copy)` takes a short string of `a-z0-9`. At most 24 of them. Whoever is in the same place with the same copy sees each other and shares its log, all others do not exist. A pharmacy passes its seed, the chapters pass the party. A venue has `prepare(place)` to fetch a place before somebody needs it and `enter(place, copy)` in its `LiveRoom`; `Upstairs.door` is where that venue stands. Its `Moment.away` are all who are elsewhere, in the metres of their place.

**State.** `log` is what happened here: `tell` adds a deed of up to 64 characters, the server stamps who and when, and `read` returns all of them in order. Everything others must see is worked out from the log and `clock`, so a late joiner, a reload and a test see the same. It holds 512 deeds; a place that can go on for ever calls `restart` at a quiet moment with its state as the new brief. The `brief` (up to 8 kB) is what the first visitor of a copy leaves for all, and `furnish` depends on nothing else. `notes` are the last-writer notes of a venue, for things where a lost write does not matter.

**People.** `guests` are those in your copy. `cast` shows a figure that looks like one of them, anywhere, at any size; without a `bend` it does what that person does. With `wears` instead of `like` it is a character of the place. `upstairs` are the people in the town, in the town's metres. `overhead` is where people and robots stand in the office above, in metres, positions only. `become` moves you to another copy of the same place between two frames.

**Standing.** `floors` may pass above and below each other, a coil is a row of slopes. `gates` are walls that `bar` opens and shuts. `footings` are floors that `lay` moves or takes away. `pieces` are solid by their own shape, `moving` are not. `borrowed` are solid too, and are models of the venue that `lender` names, or of the office kit where `lender` is null: nobody downloads the same model twice.

**Ways on and out.** `go` leads to another place, `leave` back to the exact spot where you entered; a key does the same at any time and no place can stop it. `wake` puts only you back at an arrival, `rest` remembers one for your next visit.

**Music.** `voices` are scores that all start together and loop by the server clock at one tempo, `sing` sets how loud each is now. `beat` counts from the same clock. Below the churchyard every tempo is 96 in four or a simple fraction of it, so that four bars are ten seconds. `underneath/motif.ts` holds the motif: three knocks on the D of the stone, then D F E A, a question; backwards it comes home. The raised F is saved for the first room.

**Dark.** `air` is the grade the town already uses for day and night. `spaces` are boxes: the camera stays in the one you are in, its lamps do not shine out of it, and `echo` is its reverberation in seconds. At most eight lamps shine at once until #201 is in main; use surfaces that glow for the rest.

**Tests.** `testing/rehearse.ts` plays a place without a browser: `new Rehearsal(place, "party")`, then `walk`, `press` and `wait`, with its real floors, walls and gates. Every riddle is solved this way in a test, on foot.
