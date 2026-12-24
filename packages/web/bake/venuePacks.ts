import path from "node:path";
import { type Plugin, runnerImport, type ViteDevServer } from "vite";
import type { Recipes, Walls } from "../src/lib/venues/venue.ts";
import { bakeVenue } from "./bakeVenue.ts";

const PACK = "?pack";
const SERVED_AT = "/venue-pack";

interface VenueModels {
  readonly MODELS: Recipes;
  readonly WALLS?: Walls;
}

const bakeModule = ({ MODELS, WALLS }: VenueModels) => bakeVenue(MODELS, WALLS);

export function venuePacks(): Plugin {
  let dev: ViteDevServer | null = null;
  return {
    name: "venue-packs",
    configureServer(server) {
      dev = server;
      server.middlewares.use(SERVED_AT, (request, response, next) => {
        server.ssrLoadModule(request.url!).then((module) => response.end(new Uint8Array(bakeModule(module as VenueModels))), next);
      });
    },
    async load(id) {
      if (!id.endsWith(PACK)) return undefined;
      const file = id.slice(0, -PACK.length);
      if (dev) return `export default ${JSON.stringify(SERVED_AT + file)};`;
      const { module } = await runnerImport<VenueModels>(file, { configFile: false });
      const pack = this.emitFile({ type: "asset", name: `${path.basename(path.dirname(file))}.bin`, source: new Uint8Array(bakeModule(module)) });
      return `export default import.meta.ROLLUP_FILE_URL_${pack};`;
    },
  };
}
