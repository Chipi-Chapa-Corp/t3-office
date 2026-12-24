import type { MOUTHS } from "../things/goals.ts";
import type { USES } from "../things/uses.ts";
import type { BIRD_PROPS } from "./birdProps.ts";
import type { CELLAR_ROOM_PROPS } from "./cellar/cellarProps.ts";
import type { HALLWAY_PROPS } from "./houses/open/hallwayProps.ts";
import type { YARD_PROPS } from "./houses/open/yardProps.ts";
import type { CELLAR_PROPS } from "./cellar/cellarSteps.ts";
import type { CENTRE_PIECES } from "./centrePieces.ts";
import type { CINEMA_PROPS } from "./cinemaProps.ts";
import type { CITY_PROPS } from "./cityProps.ts";
import type { SHOP_EASTER_EGG_PROPS, TOWN_EASTER_EGG_PROPS } from "./easterEggProps.ts";
import type { INTERACT_META } from "./easterEggs.ts";
import type { PlantName } from "./flora.ts";
import type { FLORIST_PROPS } from "./floristProps.ts";
import type { GUITAR_SHOP_PROPS } from "./guitarShopProps.ts";
import type { OFFICE_PROPS } from "./officeProps.ts";
import type { PARK_PROPS } from "./parkProps.ts";
import type { PERENNIAL_RECIPES } from "./perennials.ts";
import type { SEAT_POSES } from "./seatPoses.ts";
import type { SHOP_DOOR_PROPS } from "./shopDoorProps.ts";
import type { FACADE_PROPS, SHOP_PROPS } from "./shopProps.ts";
import type { SHRUB_RECIPES } from "./shrubs.ts";
import type { STREET_PROPS } from "./street.ts";
import type { TOWN_PROPS } from "./townProps.ts";
import type { TREE_FORMS } from "./trees.ts";
import type { VAKHTER_PROPS } from "./vakhterProps.ts";
import type { CarName, HiredName, TwoWheelerName } from "./vehicles/catalog.ts";

type Carved =
  | typeof BIRD_PROPS
  | typeof CELLAR_PROPS
  | typeof CELLAR_ROOM_PROPS
  | typeof CENTRE_PIECES
  | typeof CINEMA_PROPS
  | typeof CITY_PROPS
  | typeof FACADE_PROPS
  | typeof FLORIST_PROPS
  | typeof GUITAR_SHOP_PROPS
  | typeof HALLWAY_PROPS
  | typeof OFFICE_PROPS
  | typeof PARK_PROPS
  | typeof SHOP_DOOR_PROPS
  | typeof SHOP_EASTER_EGG_PROPS
  | typeof SHOP_PROPS
  | typeof STREET_PROPS
  | typeof TOWN_EASTER_EGG_PROPS
  | typeof TOWN_PROPS
  | typeof VAKHTER_PROPS
  | typeof YARD_PROPS;
type NameIn<Recipes> = Recipes extends Recipes ? keyof Recipes : never;

type VehicleName = CarName | HiredName | TwoWheelerName;
export type ModelName = Exclude<NameIn<Carved>, `${string}#${string}`> | PlantName | VehicleName | "tram" | "porter" | "crate";

export type Reason = "built in" | "grown" | "out of reach" | "backdrop" | "alive" | "in traffic";
export type Owed = "owes take" | "owes use";
export type Answer = "take" | "use" | Reason | Owed;

type Answered = keyof typeof SEAT_POSES | keyof typeof MOUTHS | keyof typeof USES | keyof typeof INTERACT_META;
type Plant = keyof typeof TREE_FORMS | keyof typeof SHRUB_RECIPES | keyof typeof PERENNIAL_RECIPES;

export const REGISTER: Readonly<Record<Exclude<ModelName, Answered | Plant | VehicleName>, Answer>> = {
  arcade_row: "owes use",
  balloon_basket: "use",
  balloon_canopy: "out of reach",
  balloon_flame: "out of reach",
  balloon_mooring: "owes use",
  balloon_rope: "out of reach",
  balloon_stand: "built in",
  bandstand: "built in",
  barrier: "owes use",
  bee_hive: "owes use",
  bike_rack: "built in",
  bike_shed: "built in",
  bird_bath: "owes use",
  bird_house: "owes use",
  blueprint_table: "owes use",
  boiler: "use",
  bollard: "built in",
  book_box: "built in",
  bookcase: "built in",
  botanical_print: "out of reach",
  boule_rack: "built in",
  bucket_asters: "built in",
  bucket_buttons: "built in",
  bucket_daisies: "built in",
  bucket_dark_tulips: "built in",
  bucket_eucalyptus: "built in",
  bucket_gypsophila: "built in",
  bucket_larkspur: "built in",
  bucket_pale_roses: "built in",
  bucket_ranunculus: "built in",
  bucket_red_roses: "built in",
  bucket_white_larkspur: "built in",
  bucket_yellow_tulips: "built in",
  bunting: "out of reach",
  carousel_horse: "owes use",
  case_pastry: "built in",
  ceiling_pipes: "out of reach",
  cellar_door: "use",
  cellar_joist: "out of reach",
  cellar_railing: "built in",
  cellar_steps: "use",
  chain_fence: "built in",
  chair_stack: "owes take",
  chandelier: "out of reach",
  cinema_screen: "built in",
  claw_cable: "built in",
  claw_carriage: "built in",
  claw_open: "built in",
  claw_shut: "built in",
  coat_rack: "built in",
  compost_bin: "owes use",
  crane: "out of reach",
  crate: "owes take",
  crate_stack: "owes take",
  door_arches: "use",
  door_steel: "use",
  door_timber: "use",
  duck_drake: "alive",
  duck_feed: "built in",
  duck_hen: "alive",
  fence: "built in",
  fern: "grown",
  firefly: "alive",
  florist_counter: "built in",
  florist_wall: "built in",
  flower_buckets: "built in",
  flower_steps: "built in",
  food_truck: "owes use",
  fruit_crates: "built in",
  globe_stand: "owes use",
  guitar_wall_acoustic: "built in",
  guitar_wall_electric: "built in",
  guitar_wall_low: "built in",
  hall_baluster: "built in",
  hall_bells: "owes use",
  hall_ceiling_lamp: "out of reach",
  hall_coat_hooks: "built in",
  hall_cupboard_door: "owes use",
  hall_flat_door: "use",
  hall_flat_mat_blue: "built in",
  hall_flat_mat_green: "built in",
  hall_flat_mat_red: "built in",
  hall_front_door: "use",
  hall_handrail: "built in",
  hall_lantern: "out of reach",
  hall_letterboxes: "owes use",
  hall_mat: "built in",
  hall_newel: "built in",
  hall_noticeboard: "built in",
  hall_print_hills: "built in",
  hall_print_sea: "built in",
  hall_print_town: "built in",
  hall_radiator: "built in",
  hall_runner_a: "built in",
  hall_runner_b: "built in",
  hall_stair_rod: "built in",
  hall_switch: "owes use",
  hall_tread: "built in",
  hall_umbrellas: "owes take",
  hammock_sling: "use",
  hanging_fern: "out of reach",
  hay: "owes use",
  headstone: "built in",
  hoop: "use",
  hydrant: "owes use",
  kitchen_line: "owes use",
  lamp: "owes use",
  lamp_dome: "out of reach",
  lamp_globe: "out of reach",
  lamp_neon: "out of reach",
  lantern: "take",
  lantern_red: "out of reach",
  laundry: "out of reach",
  lever_board: "built in",
  lever_handle: "use",
  lever_lamp: "built in",
  lever_lamp_lit: "built in",
  light_pole: "built in",
  lily: "grown",
  mailbox: "owes use",
  menu_board: "built in",
  menu_strips: "built in",
  mirror: "use",
  mirror_ball: "out of reach",
  mirror_station: "owes use",
  moped: "owes use",
  neon_tube: "out of reach",
  neon_tube_off: "out of reach",
  office_sign: "built in",
  palm_pot: "grown",
  paper_blind: "built in",
  parasol: "owes use",
  party_can_0: "out of reach",
  party_can_1: "out of reach",
  party_can_2: "out of reach",
  party_can_3: "out of reach",
  pavement_menu: "take",
  petal_drift: "grown",
  pizza_counter: "built in",
  pizza_oven: "owes use",
  plane_mobile: "out of reach",
  planter: "built in",
  porter: "in traffic",
  poster_column: "built in",
  poster_wall: "built in",
  projector: "out of reach",
  record_bin: "built in",
  reeds: "grown",
  rocking_horse: "owes use",
  rocks_a: "built in",
  rocks_b: "built in",
  rubber_duck: "owes use",
  scaffold: "built in",
  shelf_books: "built in",
  shelf_bottles: "built in",
  shelf_bread: "built in",
  shelf_curios: "built in",
  shelf_jars: "built in",
  shelf_office: "owes take",
  shelf_paint: "owes take",
  shelf_toys: "built in",
  shop_bell: "use",
  site_frame: "built in",
  site_supplies: "built in",
  sleeve_wall: "built in",
  slide: "owes use",
  small_plant: "take",
  sparrow: "alive",
  sparrow_wing: "alive",
  speaker: "built in",
  stall_bread: "built in",
  stall_craft: "built in",
  stall_flowers: "built in",
  stall_fruit: "built in",
  street_tree: "grown",
  string_lights: "out of reach",
  swing_set: "built in",
  table_books: "built in",
  teddy: "take",
  telescope: "use",
  tool_rack: "built in",
  traffic_light: "owes use",
  tram: "use",
  tree_pit: "built in",
  turntable_counter: "owes use",
  vakhter_booth: "built in",
  vakhter_desk: "built in",
  vegetable_bed: "built in",
  wall_trim: "built in",
  wall_lantern: "out of reach",
  washing_machines: "use",
  water_tank: "built in",
  wet_ring: "built in",
  wheelbarrow: "owes use",
  wild_grape: "grown",
  windmill: "backdrop",
  window_bike: "built in",
  window_books: "built in",
  window_box_mixed: "out of reach",
  window_box_red: "out of reach",
  window_bread: "built in",
  window_cakes: "built in",
  window_curios: "built in",
  window_guitars: "built in",
  window_plants: "built in",
  window_toys: "built in",
  wisteria_gate: "grown",
  workbench: "owes take",
  yard_chair: "owes use",
  yard_festoon: "built in",
  yard_finial: "built in",
  yard_landing: "built in",
  yard_table: "owes use",
  yard_tread: "built in",
  yard_wash_basket: "owes take",
  yard_washed_shirt: "built in",
  yard_washed_socks: "built in",
  yard_washed_towel: "built in",
  yard_washed_trousers: "built in",
};
