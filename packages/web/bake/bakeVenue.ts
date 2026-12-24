import type { RaisedWalls, Recipes, VenuePack, Walls } from "../src/lib/venues/venue.ts";
import { wrapVenue } from "../src/lib/venues/venuePack.ts";
import type { Parcel } from "../src/lib/world/parcel.ts";
import { packProps } from "../src/lib/world/propPack.ts";
import { Site } from "../src/lib/world/site.ts";

function raiseWalls({ raise, solids }: Walls): RaisedWalls {
  const site = new Site();
  site.clear(0, 0);
  raise(site);
  return { block: { x: 0, z: 0, stone: site.stone.pack(), glass: site.glass.outline(), shade: site.shade.outline(), outdoors: [] }, solids };
}

export function bakeVenue(recipes: Recipes, walls: Walls | null = null): Parcel<VenuePack> {
  return wrapVenue({ ...packProps(recipes), walls: walls && raiseWalls(walls) });
}
