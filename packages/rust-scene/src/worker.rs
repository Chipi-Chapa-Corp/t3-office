use crate::math::{Quat, Vec3};
use crate::rhythm::{LEFT, Mode, Reach, Rhythm, round};
use std::f64::consts::{PI, TAU};

#[derive(Clone, Copy, PartialEq)]
pub enum Activity {
    Typing,
    Waiting,
    Failed,
    Resting,
}

const KEY_PITCH_X: f64 = 0.042;
const KEY_ROW_NEAR: f64 = 0.3654;
const KEY_ROW_FAR: f64 = 0.5394;
const KEY_TOP_Y: f64 = 0.9175;
const KEY_ROW_DROP: f64 = 0.003;
const LAST_COLUMN: f64 = 7.0;
const MOUSE_X: f64 = 0.442;
const MOUSE_FINGERS_Z: f64 = 0.412;
const MOUSE_FINGERS_Y: f64 = 0.899;

const CHAIR_ROLL_BACK: f64 = 0.36;
const ROBOT_HIP_Y: f64 = 0.355;
const THIGH_PITCH: f64 = -1.2;
const LAP: f64 = 0.0;
const READY: f64 = 0.5;
const KEYS: f64 = 1.0;
const HOME_SPREAD: f64 = 0.122;
const CLOSEST_TO_MIDDLE: f64 = 0.098;
const KEY_HOVER: f64 = 0.024;
const FINGER_PRESS: f64 = 0.4;
const HAND_PRESS: f64 = 0.02;
const MOUSE_ARC: f64 = 0.035;
const KEYS_ARC: f64 = 0.02;
const STROKE_LIFT: f64 = 0.095;
const CHIN_RAISE: f64 = 0.038;
const CHIN_WIDTH: f64 = 0.2;
const HEAD_LAG: f64 = 0.5;
const CHIN_TILT: f64 = 0.18;
const RECOIL_DELAY: f64 = 0.05;
const LIFTED_WRIST: f64 = -0.3;
const LONGEST_REACH: f64 = 0.985;
const FINGERTIP: Vec3 = Vec3::new(0.0, -0.128, -0.024);

#[derive(Clone, Copy, Default)]
struct Spring {
    at: f64,
    speed: f64,
}

impl Spring {
    fn new(at: f64) -> Spring {
        Spring { at, speed: 0.0 }
    }

    #[inline]
    fn settle(&mut self, target: f64, stiffness: f64, dt: f64) {
        self.settle_with(target, stiffness, (-stiffness * dt).exp(), dt);
    }

    #[inline]
    fn settle_with(&mut self, target: f64, stiffness: f64, decay: f64, dt: f64) {
        let offset = self.at - target;
        let drift = (self.speed + stiffness * offset) * dt;
        self.speed = (self.speed - stiffness * drift) * decay;
        self.at = target + (offset + drift) * decay;
    }

    fn wobble(&mut self, stiffness: f64, dt: f64) {
        let damping = stiffness * 0.3;
        let pace = (stiffness * stiffness - damping * damping).sqrt();
        let decay = (-damping * dt).exp();
        let (sin, cos) = (pace * dt).sin_cos();
        let Spring { at, speed } = *self;
        self.at = decay * (at * cos + ((speed + damping * at) / pace) * sin);
        self.speed = decay * (speed * cos - ((damping * speed + stiffness * stiffness * at) / pace) * sin);
    }
}

fn ease(value: f64) -> f64 {
    let t = value.clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

fn hand_turn(pitch_down: f64, yaw: f64) -> Quat {
    Quat::from_yxz(pitch_down - PI / 2.0, yaw, 0.0)
}

pub struct Seating {
    pub seed: f64,
    pub z: f64,
    pub rot_y: f64,
    pub head: Vec3,
    pub seat_to_desk: f64,
    pub chair_behind_seat: f64,
    pub root_y: f64,
    pub desk_scale_x: f64,
    pub desk_scale_z: f64,
    pub robot_scale: f64,
    pub has_side_monitors: bool,
}

pub struct ArmBones {
    pub shoulder: Vec3,
    pub upper: f64,
    pub lower: f64,
}

struct Arm {
    side: usize,
    sign: f64,
    bones: ArmBones,
    key_x: Spring,
    key_z: Spring,
    index_press: Spring,
    fingers_press: Spring,
    lift: Spring,
    lap: Vec3,
    ready: Vec3,
    temple: Vec3,
    cheer: Vec3,
    elbow_out: Vec3,
    lap_turn: Quat,
    keys_turn: Quat,
    mouse_turn: Quat,
    temple_turn: Quat,
    cheer_turn: Quat,
}

impl Arm {
    fn new(side: usize, bones: ArmBones, home_column: f64) -> Arm {
        let sign = if side == LEFT { -1.0 } else { 1.0 };
        Arm {
            side,
            sign,
            bones,
            key_x: Spring::new(sign * home_column),
            key_z: Spring::new(2.0),
            index_press: Spring::default(),
            fingers_press: Spring::default(),
            lift: Spring::default(),
            lap: Vec3::new(sign * 0.165, 0.435, 0.195),
            ready: Vec3::new(sign * 0.2, 0.655, 0.25),
            temple: Vec3::new(sign * 0.355, 0.1, 0.035),
            cheer: Vec3::new(sign * 0.4, 0.83, 0.07),
            elbow_out: Vec3::new(sign * 0.95, -0.42, -0.22).normalized(),
            lap_turn: hand_turn(0.42, sign * -0.1),
            keys_turn: hand_turn(0.42, sign * -0.12),
            mouse_turn: hand_turn(0.25, sign * 0.12),
            temple_turn: Quat::from_yxz(0.1, sign * (PI / 2.0 - 0.15), PI - sign * 0.12),
            cheer_turn: Quat::from_yxz(0.15, 0.0, PI + sign * 0.35),
        }
    }
}

#[derive(Clone, Copy)]
pub struct ArmPose {
    pub shoulder: Quat,
    pub elbow: Quat,
    pub hand: Quat,
    pub index: Quat,
    pub fingers: Quat,
}

#[derive(Clone, Copy)]
pub struct Pose {
    pub root: Vec3,
    pub root_yaw: f64,
    pub body: Vec3,
    pub body_turn: Quat,
    pub head_y: f64,
    pub head_turn: Quat,
    pub thigh: f64,
    pub knees: [f64; 2],
    pub arms: [ArmPose; 2],
}

pub struct Worker {
    seating: Seating,
    facing: f64,
    home_column: f64,
    rhythm: Rhythm,
    arms: [Arm; 2],
    hands: Spring,
    despair: Spring,
    scoot: Spring,
    yaw: Spring,
    lean: Spring,
    sway: Spring,
    twist: Spring,
    mouse: Spring,
    head_yaw: Spring,
    head_pitch: Spring,
    head_roll: Spring,
    energy: Spring,
    bounce: Spring,
    recoil: Spring,
    wind_up: Spring,
    cheer: Spring,
    spin: Spring,
    tempo: f64,
    groove: f64,
    has_worked: bool,
    cheer_left: f64,
    recoil_in: f64,
    turned: f64,
    clock: f64,
    pub pose: Pose,
}

impl Worker {
    pub fn new(seating: Seating, bones: [ArmBones; 2]) -> Worker {
        let column_width = KEY_PITCH_X * seating.desk_scale_x;
        let home_column = round(HOME_SPREAD / column_width);
        let reach = Reach {
            home_column,
            inner_column: (CLOSEST_TO_MIDDLE / column_width).ceil(),
            last_column: LAST_COLUMN,
        };
        let seed = seating.seed;
        let [left, right] = bones;
        let still = ArmPose {
            shoulder: Quat::IDENTITY,
            elbow: Quat::IDENTITY,
            hand: Quat::IDENTITY,
            index: Quat::IDENTITY,
            fingers: Quat::IDENTITY,
        };
        let mut worker = Worker {
            facing: seating.rot_y.cos(),
            home_column,
            rhythm: Rhythm::new(seed, reach),
            arms: [Arm::new(0, left, home_column), Arm::new(1, right, home_column)],
            hands: Spring::new(LAP),
            despair: Spring::default(),
            scoot: Spring::new(CHAIR_ROLL_BACK),
            yaw: Spring::default(),
            lean: Spring::new(-0.1),
            sway: Spring::default(),
            twist: Spring::default(),
            mouse: Spring::default(),
            head_yaw: Spring::default(),
            head_pitch: Spring::default(),
            head_roll: Spring::default(),
            energy: Spring::default(),
            bounce: Spring::default(),
            recoil: Spring::default(),
            wind_up: Spring::default(),
            cheer: Spring::default(),
            spin: Spring::default(),
            tempo: 13.5 + seed * 4.0,
            groove: seed * TAU,
            has_worked: false,
            cheer_left: 0.0,
            recoil_in: f64::INFINITY,
            turned: 0.0,
            clock: seed * 97.0,
            pose: Pose {
                root: Vec3::default(),
                root_yaw: 0.0,
                body: Vec3::default(),
                body_turn: Quat::IDENTITY,
                head_y: 0.0,
                head_turn: Quat::IDENTITY,
                thigh: 0.0,
                knees: [0.0; 2],
                arms: [still; 2],
            },
            seating,
        };
        worker.update_pose(Activity::Resting, 0.0);
        worker
    }

    pub fn scoot(&self) -> f64 {
        self.scoot.at
    }

    pub fn yaw(&self) -> f64 {
        self.turned
    }

    pub fn bounce(&self) -> f64 {
        self.bounce.at
    }

    pub fn step(&mut self, dt: f64, activity: Activity) {
        self.clock += dt;
        let can_type = self.hands.at > 0.93 && self.despair.at < 0.05;
        let mode = match activity {
            Activity::Typing if can_type => Mode::Typing,
            Activity::Waiting if can_type => Mode::Waiting,
            _ => Mode::Idle,
        };
        self.rhythm.step(dt, mode, self.mouse.at);
        self.update_pose(activity, dt);
    }

    fn update_pose(&mut self, activity: Activity, dt: f64) {
        self.move_chair(activity, dt);
        self.feel_rhythm(activity, dt);
        self.move_trunk(activity, dt);
        let is_mousing = activity == Activity::Typing && self.rhythm.is_on_mouse;
        self.mouse.settle(if is_mousing { 1.0 } else { 0.0 }, 8.0, dt);
        let behind = self.seating.chair_behind_seat;
        let (sin, cos) = self.turned.sin_cos();
        let forward = behind * cos - behind - self.scoot.at;
        let aside = behind * sin;
        self.pose.root = Vec3::new(
            aside * self.facing,
            self.seating.root_y + self.bounce.at,
            self.seating.z + forward * self.facing,
        );
        self.pose.root_yaw = self.seating.rot_y + self.turned;
        let is_typing = activity == Activity::Typing && self.hands.at > 0.93;
        for arm in &mut self.arms {
            let target = if is_typing { self.rhythm.hands[arm.side].lift } else { 0.0 };
            arm.lift.settle(target, if target > 1.5 { 16.0 } else { 62.0 }, dt);
        }
        self.place_trunk(activity);
        let slow = (-34.0 * dt).exp();
        let quick = (-110.0 * dt).exp();
        for index in 0..2 {
            self.place_hand(index, activity, dt, slow, quick);
        }
    }

    fn to_seat_frame(&self, (sin, cos): (f64, f64), desk_x: f64, y: f64, desk_z: f64) -> Vec3 {
        let s = &self.seating;
        let x = -desk_x * s.desk_scale_x - sin * s.chair_behind_seat;
        let z = s.seat_to_desk - desk_z * s.desk_scale_z + s.chair_behind_seat + self.scoot.at - cos * s.chair_behind_seat;
        Vec3::new(x * cos - z * sin, y - s.root_y - self.bounce.at, x * sin + z * cos) * (1.0 / s.robot_scale)
    }

    fn move_chair(&mut self, activity: Activity, dt: f64) {
        let is_at_desk = activity != Activity::Resting;
        let is_in_front = self.hands.at > READY - 0.08;
        let can_roll_in = is_in_front && self.yaw.at.abs() < 0.06 && self.spin.at < 0.05;
        let can_roll_out = self.hands.at < READY + 0.1 && self.despair.at < 0.1;
        let is_rolled_in = self.scoot.at < 0.06;
        let is_rolled_out = self.scoot.at > CHAIR_ROLL_BACK * 0.72;

        let wants = match activity {
            Activity::Failed => READY,
            Activity::Resting => LAP,
            _ => KEYS,
        };
        let mut target = if self.cheer_left > 0.0 || self.cheer.at > 0.12 { READY } else { wants };
        if wants == KEYS && (!is_rolled_in || self.despair.at > 0.12) {
            target = READY;
        }
        if wants == LAP && (!is_rolled_out || self.despair.at > 0.12) {
            target = READY;
        }
        self.hands.settle(target, 9.0, dt);
        let is_ready = (self.hands.at - READY).abs() < 0.06;
        let despairs = activity == Activity::Failed && is_ready && self.cheer.at < 0.05;
        self.despair.settle(if despairs { 1.0 } else { 0.0 }, 6.5, dt);

        if activity == Activity::Typing {
            self.has_worked = true;
        }
        if activity != Activity::Resting {
            self.cheer_left = 0.0;
        } else if self.has_worked && is_rolled_out && is_ready {
            self.has_worked = false;
            self.cheer_left = 1.7;
            self.spin.at += TAU;
        }
        self.cheer_left -= dt;
        self.cheer.settle(if self.cheer_left > 0.0 && is_rolled_out { 1.0 } else { 0.0 }, 9.0, dt);
        self.spin.settle(0.0, 3.4, dt);

        let scoot_target = if is_at_desk {
            if can_roll_in { 0.0 } else { CHAIR_ROLL_BACK }
        } else if can_roll_out {
            CHAIR_ROLL_BACK
        } else {
            self.scoot.at
        };
        self.scoot.settle(scoot_target, 6.0, dt);

        let is_resting = activity == Activity::Resting;
        let yaw_target = if is_resting && is_rolled_out { (self.clock * 0.42).sin() * 0.2 } else { 0.0 };
        let turn = (yaw_target - self.yaw.at).sin().atan2((yaw_target - self.yaw.at).cos());
        self.yaw.settle(self.yaw.at + turn, if is_resting { 2.4 } else { 5.0 }, dt);
        self.yaw.at = self.yaw.at.sin().atan2(self.yaw.at.cos());
        self.turned = self.yaw.at + self.spin.at;
    }

    fn feel_rhythm(&mut self, activity: Activity, dt: f64) {
        let mood = match activity {
            Activity::Typing => self.rhythm.energy,
            Activity::Failed => self.despair.at * 0.85,
            Activity::Waiting => 0.22,
            Activity::Resting => 0.16,
        };
        self.energy.settle(mood.max(self.cheer.at), 9.0, dt);
        self.groove += dt * self.tempo * (0.35 + 0.65 * self.energy.at);
        if self.rhythm.has_slammed {
            self.recoil_in = RECOIL_DELAY;
        }
        self.recoil_in -= dt;
        if self.recoil_in <= 0.0 {
            self.recoil_in = f64::INFINITY;
            self.recoil.speed += 5.0;
            self.bounce.speed += 1.4;
        }
        self.recoil.wobble(13.0, dt);
        self.bounce.speed += (self.groove * 2.0).cos() * self.energy.at * 23.0 * dt;
        self.bounce.wobble(24.0, dt);
        self.wind_up.settle(if self.rhythm.is_winding_up { 1.0 } else { 0.0 }, 15.0, dt);
    }

    fn move_trunk(&mut self, activity: Activity, dt: f64) {
        let is_mousing = activity == Activity::Typing && self.rhythm.is_on_mouse;
        let side = if self.seating.has_side_monitors { 0.34 } else { 0.12 };
        let beat = self.groove.sin();
        let slow_beat = (self.groove / 2.0).sin();
        let power = self.energy.at;
        let clock = self.clock;
        let cheer = self.cheer.at;
        let mut lean = (clock * 1.5).sin() * 0.008;
        let mut sway = beat * 0.11 * power;
        let (yaw, pitch, roll, neck_speed);
        match activity {
            Activity::Typing => {
                let is_down = self.rhythm.is_looking_down;
                let gaze = self.rhythm.gaze;
                lean += 0.08 + power * 0.07 - self.wind_up.at * 0.2;
                yaw = if is_down { 0.0 } else { gaze * side + slow_beat * 0.16 * power };
                pitch = (if is_down { 0.1 } else { -0.02 }) - beat.abs() * 0.11 * power - self.wind_up.at * 0.3;
                roll = beat * 0.04 * power + gaze * 0.05 * (1.0 - power);
                neck_speed = 15.0;
            }
            Activity::Waiting => {
                lean += 0.03;
                yaw = (clock * 0.6).sin() * 0.6 + (clock * 1.3).sin() * 0.15;
                pitch = -0.06 + (clock * 0.9).sin() * 0.07;
                roll = (clock * 0.75).sin() * 0.13;
                neck_speed = 5.0;
            }
            Activity::Failed => {
                lean += 0.13 + (self.groove / 3.0).sin() * 0.07 * power;
                yaw = beat * 0.24 * ease((clock * 1.1).sin() + 0.8) * self.despair.at;
                pitch = 0.14;
                roll = slow_beat * 0.08 * self.despair.at;
                sway = slow_beat * 0.09 * power;
                neck_speed = 14.0;
            }
            Activity::Resting => {
                lean -= 0.17 * (1.0 - cheer);
                yaw = (clock * 0.31 + 1.0).sin() * 0.42 * (1.0 - cheer);
                pitch = -0.02 + beat.abs() * 0.09 - cheer * 0.14;
                roll = slow_beat * 0.09;
                neck_speed = 9.0;
            }
        }
        self.lean.settle(lean, 9.0, dt);
        self.twist.settle(if is_mousing { 0.13 } else { slow_beat * 0.05 * power }, 12.0, dt);
        self.sway.settle(if is_mousing { 0.07 } else { sway }, 22.0, dt);
        self.head_yaw.settle(yaw, neck_speed * 0.7, dt);
        self.head_pitch.settle(pitch, neck_speed, dt);
        self.head_roll.settle(roll, neck_speed, dt);
    }

    fn place_trunk(&mut self, activity: Activity) {
        let pitch = self.lean.at - self.recoil.at * 0.45;
        let pose = &mut self.pose;
        pose.body_turn = Quat::from_yxz(pitch, self.twist.at, self.sway.at);
        let hip = pose.body_turn.rotate(Vec3::new(0.0, ROBOT_HIP_Y, 0.0));
        pose.body = Vec3::new(-hip.x, ROBOT_HIP_Y - hip.y, -hip.z);
        let highest = self.arms[0].lift.at.max(self.arms[1].lift.at).min(1.0);
        let dip = (-self.bounce.at).max(0.0);
        pose.head_y =
            self.seating.head.y + highest * CHIN_RAISE + self.head_roll.at.abs() * CHIN_WIDTH + dip * HEAD_LAG;
        pose.head_turn = Quat::from_yxz(
            self.head_pitch.at - self.lean.at * 0.6 + self.recoil.at * 0.5 - highest * CHIN_TILT,
            self.head_yaw.at,
            self.head_roll.at,
        );
        let kick = if activity == Activity::Resting { 0.22 } else { 0.05 + self.energy.at * 0.32 };
        pose.thigh = THIGH_PITCH - pitch + self.bounce.at.max(0.0) * 3.2;
        let groove = self.groove;
        let recoil = self.recoil.at;
        pose.knees =
            std::array::from_fn(|side| -THIGH_PITCH - 0.16 - recoil * 0.9 + (groove + side as f64 * PI).sin() * kick);
    }

    fn place_hand(&mut self, index: usize, activity: Activity, dt: f64, slow: f64, quick: f64) {
        let is_typing = activity == Activity::Typing && self.hands.at > 0.93;
        let is_tapping = is_typing || (activity == Activity::Waiting && self.hands.at > 0.93);
        let key = &self.rhythm.hands[index];
        let home = self.home_column;
        let arm = &mut self.arms[index];
        arm.key_x.settle_with(if is_typing { key.column } else { arm.sign * home }, 34.0, slow, dt);
        arm.key_z.settle_with(if is_typing { key.row } else { 2.0 }, 34.0, slow, dt);
        arm.index_press.settle_with(if is_tapping && key.is_index_down { 1.0 } else { 0.0 }, 110.0, quick, dt);
        arm.fingers_press.settle_with(if is_tapping && key.is_fingers_down { 1.0 } else { 0.0 }, 110.0, quick, dt);
        let arm = &self.arms[index];
        let press = arm.index_press.at.max(arm.fingers_press.at);

        let row = arm.key_z.at.clamp(0.0, 4.0);
        let row_depth = KEY_ROW_NEAR + (KEY_ROW_FAR - KEY_ROW_NEAR) * (row / 4.0);
        let key_top = KEY_TOP_Y - row * KEY_ROW_DROP;
        let hover = KEY_HOVER * self.seating.robot_scale;
        let turned = self.turned.sin_cos();
        let mut desk_point =
            self.to_seat_frame(turned, -arm.key_x.at * KEY_PITCH_X, key_top + hover - press * HAND_PRESS, row_depth);
        desk_point = desk_point - arm.keys_turn.rotate(FINGERTIP);
        desk_point.y += arm.lift.at * STROKE_LIFT;
        let mut wrist_turn = arm.keys_turn.then(Quat::around_x(arm.lift.at.min(1.0) * LIFTED_WRIST));

        if arm.side == LEFT && self.mouse.at > 0.001 {
            let on_mouse = ease(self.mouse.at);
            let mouse_point = self.to_seat_frame(turned, MOUSE_X, MOUSE_FINGERS_Y + hover, MOUSE_FINGERS_Z)
                - arm.mouse_turn.rotate(FINGERTIP);
            desk_point = desk_point.lerp(mouse_point, on_mouse);
            desk_point.y += (on_mouse * PI).sin() * MOUSE_ARC;
            wrist_turn = wrist_turn.slerp(arm.mouse_turn, on_mouse);
        }

        let landing = ease((self.hands.at - READY) / (KEYS - READY));
        let raising = ease(self.hands.at / READY);
        let mut wrist = arm.lap.lerp(arm.ready, raising).lerp(desk_point, landing);
        wrist.y += (landing * PI).sin() * KEYS_ARC;
        if raising < 1.0 {
            wrist_turn = wrist_turn.slerp(arm.lap_turn, 1.0 - raising);
        }

        let Pose { body, body_turn, head_turn, head_y, .. } = self.pose;
        if self.despair.at > 0.001 {
            let grip = ease(self.despair.at);
            let held_turn = body_turn.then(head_turn);
            let temple = held_turn.rotate(arm.temple) + body_turn.rotate(Vec3::new(self.seating.head.x, head_y, self.seating.head.z)) + body;
            wrist = wrist.lerp(temple, grip);
            wrist.x += arm.sign * (grip * PI).sin() * 0.14;
            wrist.y -= (grip * PI).sin() * 0.05;
            wrist_turn = wrist_turn.slerp(held_turn.then(arm.temple_turn), grip * grip);
        }

        if self.cheer.at > 0.001 {
            let joy = ease(self.cheer.at);
            let mut raised = body_turn.rotate(arm.cheer) + body;
            raised.y += (self.groove * 2.0 + arm.sign).sin() * 0.03;
            wrist = wrist.lerp(raised, joy);
            wrist.x += arm.sign * (joy * PI).sin() * 0.12;
            wrist_turn = wrist_turn.slerp(body_turn.then(arm.cheer_turn), joy);
        }

        let index_turn = Quat::around_x(arm.index_press.at * FINGER_PRESS - arm.fingers_press.at * 0.05);
        let fingers_turn = Quat::around_x(arm.fingers_press.at * FINGER_PRESS - arm.index_press.at * 0.05);
        let (shoulder, elbow, hand) = reach_with(arm, body, body_turn, wrist, wrist_turn);
        self.pose.arms[index] = ArmPose { shoulder, elbow, hand, index: index_turn, fingers: fingers_turn };
    }
}

fn aim_bone(hinge: Vec3, direction: Vec3) -> Quat {
    let bone_y = direction * -1.0;
    Quat::from_basis(hinge, bone_y, hinge.cross(bone_y))
}

fn reach_with(arm: &Arm, body: Vec3, body_turn: Quat, wrist: Vec3, wrist_turn: Quat) -> (Quat, Quat, Quat) {
    let ArmBones { shoulder, upper, lower } = arm.bones;
    let reach = wrist - (body_turn.rotate(shoulder) + body);
    let distance = reach.length().min((upper + lower) * LONGEST_REACH);
    let reach = reach.normalized();
    let along = (upper * upper - lower * lower + distance * distance) / (2.0 * distance);
    let aside = (upper * upper - along * along).sqrt();
    let bend = (arm.elbow_out + reach * -arm.elbow_out.dot(reach)).normalized();
    let to_elbow = reach * along + bend * aside;
    let lower_direction = (reach * distance - to_elbow).normalized();
    let upper_direction = to_elbow.normalized();
    let hinge = lower_direction.cross(upper_direction).normalized();
    let upper_turn = aim_bone(hinge, upper_direction);
    let lower_turn = aim_bone(hinge, lower_direction);
    (
        body_turn.inverse().then(upper_turn),
        upper_turn.inverse().then(lower_turn),
        lower_turn.inverse().then(wrist_turn),
    )
}
