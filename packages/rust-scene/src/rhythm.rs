#[derive(Clone, Copy, PartialEq)]
pub enum Mode {
    Typing,
    Waiting,
    Idle,
}

#[derive(Clone, Copy, PartialEq)]
enum Key {
    Letter,
    Space,
    Enter,
    Mouse,
}

#[derive(Clone, Copy, PartialEq)]
enum HandsUsed {
    Alternating,
    Both,
    One,
}

struct Pattern {
    strokes: (f64, f64),
    interval: (f64, f64),
    lift: f64,
    energy: f64,
    enter_chance: f64,
    hands: HandsUsed,
}

const PATTER: Pattern = Pattern {
    strokes: (9.0, 20.0),
    interval: (0.078, 0.112),
    lift: 0.4,
    energy: 0.6,
    enter_chance: 0.35,
    hands: HandsUsed::Alternating,
};
const FRENZY: Pattern = Pattern {
    strokes: (22.0, 40.0),
    interval: (0.062, 0.076),
    lift: 0.72,
    energy: 1.0,
    enter_chance: 0.9,
    hands: HandsUsed::Alternating,
};
const MASH: Pattern = Pattern {
    strokes: (4.0, 8.0),
    interval: (0.17, 0.21),
    lift: 1.0,
    energy: 0.9,
    enter_chance: 0.6,
    hands: HandsUsed::Both,
};
const PECK: Pattern = Pattern {
    strokes: (3.0, 6.0),
    interval: (0.22, 0.38),
    lift: 0.85,
    energy: 0.12,
    enter_chance: 0.5,
    hands: HandsUsed::One,
};

const PRESS_SECONDS: f64 = 0.045;
const TRAVEL_SECONDS: f64 = 0.055;
const DROP_SECONDS: f64 = 0.045;
const ENTER_DROP_SECONDS: f64 = 0.075;
const DRUM_SECONDS: f64 = 0.11;
const ENTER_LIFT: f64 = 2.3;
const ENTER_ROW: f64 = 2.0;
const SPACE_ROW: f64 = 4.0;
const NEVER: f64 = f64::INFINITY;

pub const LEFT: usize = 0;
pub const RIGHT: usize = 1;

pub struct Reach {
    pub home_column: f64,
    pub inner_column: f64,
    pub last_column: f64,
}

pub struct Hand {
    pub column: f64,
    pub row: f64,
    pub lift: f64,
    pub is_index_down: bool,
    pub is_fingers_down: bool,
    press_in: f64,
    release_in: f64,
    next_lift: f64,
    is_index_next: bool,
    next_key: Key,
}

pub struct Rhythm {
    pub hands: [Hand; 2],
    pub is_on_mouse: bool,
    pub is_looking_down: bool,
    pub is_winding_up: bool,
    pub has_slammed: bool,
    pub energy: f64,
    pub gaze: f64,
    last_key: Key,
    noise: u32,
    reach: Reach,
    pattern: &'static Pattern,
    is_left_next: bool,
    strokes_left: f64,
    next_stroke_in: f64,
    mouse_left: f64,
    glance_in: f64,
    drum_left: f64,
}

pub fn round(value: f64) -> f64 {
    (value + 0.5).floor()
}

fn random(noise: &mut u32) -> f64 {
    *noise ^= *noise << 13;
    *noise ^= *noise >> 17;
    *noise ^= *noise << 5;
    *noise as f64 / 4294967296.0
}

fn between(noise: &mut u32, (from, to): (f64, f64)) -> f64 {
    from + (to - from) * random(noise)
}

impl Rhythm {
    pub fn new(seed: f64, reach: Reach) -> Rhythm {
        let mut noise = ((seed * 2147483647.0).floor() as u32 ^ 0x5f3759df).max(1);
        let hand = |sign: f64| Hand {
            column: sign * reach.home_column,
            row: 2.0,
            lift: 0.0,
            is_index_down: false,
            is_fingers_down: false,
            press_in: NEVER,
            release_in: NEVER,
            next_lift: 0.0,
            is_index_next: false,
            next_key: Key::Letter,
        };
        let hands = [hand(-1.0), hand(1.0)];
        let is_left_next = random(&mut noise) < 0.5;
        let strokes_left = between(&mut noise, (5.0, 14.0)).floor();
        let next_stroke_in = between(&mut noise, (0.1, 0.8));
        let glance_in = between(&mut noise, (0.4, 2.0));
        let gaze = if random(&mut noise) < 0.5 { -1.0 } else { 1.0 };
        Rhythm {
            hands,
            is_on_mouse: false,
            is_looking_down: false,
            is_winding_up: false,
            has_slammed: false,
            energy: 0.0,
            gaze,
            last_key: Key::Letter,
            noise,
            reach,
            pattern: &PATTER,
            is_left_next,
            strokes_left,
            next_stroke_in,
            mouse_left: 0.0,
            glance_in,
            drum_left: 0.0,
        }
    }

    fn random(&mut self) -> f64 {
        random(&mut self.noise)
    }

    fn between(&mut self, range: (f64, f64)) -> f64 {
        between(&mut self.noise, range)
    }

    pub fn step(&mut self, dt: f64, mode: Mode, mouse_held: f64) {
        self.has_slammed = false;
        self.move_hands(dt);
        if mode == Mode::Typing {
            self.glance(dt);
            if self.is_on_mouse {
                self.use_mouse(dt, mouse_held);
            } else {
                self.type_keys(dt, mouse_held);
            }
            return;
        }
        for hand in &mut self.hands {
            hand.press_in = NEVER;
            hand.lift = 0.0;
        }
        self.is_on_mouse = false;
        self.is_winding_up = false;
        self.energy = 0.0;
        if mode == Mode::Waiting {
            self.drum(dt);
        }
    }

    fn aim(&mut self, hand: usize, key: Key, is_index: bool, lift: f64, delay: f64) {
        let hand = &mut self.hands[hand];
        hand.next_key = key;
        hand.is_index_next = is_index;
        hand.next_lift = lift;
        hand.press_in = delay;
    }

    fn press(&mut self, hand: usize) {
        let hand = &mut self.hands[hand];
        hand.is_index_down = hand.is_index_next;
        hand.is_fingers_down = !hand.is_index_next;
        hand.press_in = NEVER;
        hand.release_in = PRESS_SECONDS;
        self.last_key = hand.next_key;
        if hand.next_key == Key::Enter {
            self.has_slammed = true;
            self.is_winding_up = false;
        }
    }

    fn move_hands(&mut self, dt: f64) {
        for index in 0..2 {
            let released_lift = self.energy * self.pattern.lift;
            let hand = &mut self.hands[index];
            hand.press_in -= dt;
            hand.release_in -= dt;
            if hand.release_in <= 0.0 {
                hand.is_index_down = false;
                hand.is_fingers_down = false;
                hand.release_in = NEVER;
                hand.lift = released_lift;
            }
            let drop_seconds = if hand.next_key == Key::Enter { ENTER_DROP_SECONDS } else { DROP_SECONDS };
            if hand.press_in != NEVER {
                hand.lift = if hand.press_in > drop_seconds { hand.next_lift } else { 0.0 };
            }
            if hand.press_in <= 0.0 {
                self.press(index);
            }
        }
    }

    fn glance(&mut self, dt: f64) {
        self.glance_in -= dt;
        if self.glance_in > 0.0 {
            return;
        }
        self.is_looking_down = !self.is_looking_down && self.random() < 0.3;
        if !self.is_looking_down {
            self.gaze = -self.gaze;
        }
        self.glance_in = self.between(if self.is_looking_down { (0.3, 0.7) } else { (0.6, 1.7) });
    }

    fn start_pattern(&mut self) {
        let mood = self.random();
        self.pattern = match mood {
            mood if mood < 0.42 => &FRENZY,
            mood if mood < 0.72 => &PATTER,
            mood if mood < 0.87 => &MASH,
            _ => &PECK,
        };
        self.strokes_left = self.between(self.pattern.strokes).floor();
        self.is_left_next = self.random() < 0.5;
        if self.pattern.hands == HandsUsed::One {
            self.is_looking_down = true;
            self.glance_in = 1.5;
        }
    }

    fn pause(&mut self) {
        let mood = self.random();
        self.energy = 0.0;
        for hand in &mut self.hands {
            hand.lift = 0.0;
        }
        if mood < 0.12 {
            self.is_on_mouse = true;
            self.mouse_left = self.between((1.1, 2.2));
            self.next_stroke_in = self.between((0.3, 0.5));
        } else {
            self.next_stroke_in = self.between(if mood < 0.27 {
                (1.0, 1.7)
            } else if self.last_key == Key::Enter {
                (0.4, 0.65)
            } else {
                (0.2, 0.42)
            });
        }
        self.start_pattern();
    }

    fn aim_at_key(&mut self, hand: usize, sign: f64) {
        let is_space = self.random() < 0.15;
        let farthest = (self.reach.last_column - 1.0).min(self.reach.home_column + 2.0);
        let column = if is_space {
            self.reach.inner_column
        } else {
            round(self.between((self.reach.inner_column, farthest)))
        };
        self.hands[hand].column = sign * column;
        self.hands[hand].row = if is_space { SPACE_ROW } else { round(self.between((1.0, 3.0))) };
        let is_index = is_space || self.pattern.hands == HandsUsed::One || self.random() < 0.42;
        let key = if is_space { Key::Space } else { Key::Letter };
        self.aim(hand, key, is_index, self.pattern.lift, TRAVEL_SECONDS);
    }

    fn wind_up_for_enter(&mut self) {
        let wind_up = self.between((0.3, 0.42));
        self.hands[LEFT].column = -(self.reach.last_column - 1.0);
        self.hands[LEFT].row = ENTER_ROW;
        self.hands[RIGHT].lift = 0.0;
        self.aim(LEFT, Key::Enter, false, ENTER_LIFT, wind_up);
        self.is_winding_up = true;
        self.energy = 0.3;
        self.next_stroke_in = wind_up + PRESS_SECONDS;
        self.strokes_left = -1.0;
    }

    fn type_keys(&mut self, dt: f64, mouse_held: f64) {
        self.next_stroke_in -= dt;
        if self.next_stroke_in > 0.0 || mouse_held > 0.04 {
            return;
        }
        if self.strokes_left < 0.0 {
            return self.pause();
        }
        if self.strokes_left == 0.0 {
            if self.random() < self.pattern.enter_chance {
                self.wind_up_for_enter();
            } else {
                self.pause();
            }
            return;
        }
        self.strokes_left -= 1.0;
        self.energy = self.pattern.energy;
        if self.pattern.hands == HandsUsed::Both {
            self.aim_at_key(LEFT, -1.0);
            self.aim_at_key(RIGHT, 1.0);
        } else {
            if self.pattern.hands == HandsUsed::Alternating {
                self.is_left_next = !self.is_left_next;
            }
            if self.is_left_next {
                self.aim_at_key(LEFT, -1.0);
            } else {
                self.aim_at_key(RIGHT, 1.0);
            }
        }
        self.next_stroke_in = if self.strokes_left > 0.0 {
            self.between(self.pattern.interval)
        } else {
            TRAVEL_SECONDS + PRESS_SECONDS * 2.0
        };
    }

    fn use_mouse(&mut self, dt: f64, mouse_held: f64) {
        self.mouse_left -= dt;
        if self.mouse_left <= 0.0 {
            self.is_on_mouse = false;
            self.next_stroke_in = self.between((0.05, 0.15));
            return;
        }
        self.next_stroke_in -= dt;
        if self.next_stroke_in > 0.0 || mouse_held < 0.98 {
            return;
        }
        self.aim(LEFT, Key::Mouse, true, 0.0, 0.0);
        self.next_stroke_in = if self.random() < 0.6 { 0.13 } else { self.between((0.3, 0.6)) };
    }

    fn drum(&mut self, dt: f64) {
        self.next_stroke_in -= dt;
        if self.next_stroke_in > 0.0 {
            return;
        }
        if self.drum_left <= 0.0 {
            self.drum_left = 4.0 + 2.0 * self.between((0.0, 4.0)).floor();
            self.next_stroke_in = self.between((0.9, 2.4));
            return;
        }
        self.drum_left -= 1.0;
        let is_even = self.drum_left % 2.0 == 0.0;
        let hand = &mut self.hands[if self.is_left_next { LEFT } else { RIGHT }];
        hand.is_index_down = is_even;
        hand.is_fingers_down = !is_even;
        hand.release_in = DRUM_SECONDS * 0.6;
        self.next_stroke_in = DRUM_SECONDS;
        if self.drum_left == 0.0 {
            self.is_left_next = !self.is_left_next;
        }
    }
}
