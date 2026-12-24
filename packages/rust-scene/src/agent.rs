use crate::batch::Batch;
use crate::gl::Device;
use crate::math::{Mat4, Quat, Vec3};
use crate::reader::Reader;
use crate::worker::{Activity, ArmBones, Pose, Seating, Worker};

const JOINTS: usize = 18;
const CHAIR_BASE: usize = JOINTS;
const CHAIR_SEAT: usize = JOINTS + 1;
const HEAD: usize = 2;
const LEFT_SHOULDER: usize = 7;
const ARM_JOINTS: usize = 5;
const EMBLEM: usize = 17;
const REACH: f32 = 3.5;
const UP: Vec3 = Vec3::new(0.0, 1.0, 0.0);

struct Joint {
    parent: usize,
    before: Mat4,
    position: Vec3,
    scale: Vec3,
}

struct Leaf {
    joint: usize,
    batch: usize,
    slot: usize,
    offset: Mat4,
}

struct Screen {
    batch: usize,
    slot: usize,
    emissive: [f32; 3],
}

struct Chair {
    position: Vec3,
    scale: f64,
    seat_lift: f64,
    turn: f64,
    roll_direction: f64,
}

pub struct Agent {
    activity: Activity,
    center: [f32; 3],
    station: Mat4,
    joints: Vec<Joint>,
    leaves: Vec<Leaf>,
    screens: Vec<Screen>,
    chair: Chair,
    worker: Worker,
}

fn vector([x, y, z]: [f64; 3]) -> Vec3 {
    Vec3::new(x, y, z)
}

fn joint_turn(pose: &Pose, joint: usize, emblem_yaw: f64) -> Quat {
    match joint {
        0 => Quat::around_y(pose.root_yaw),
        1 => pose.body_turn,
        HEAD => pose.head_turn,
        3 | 4 => Quat::around_x(pose.thigh),
        5 | 6 => Quat::around_x(pose.knees[joint - 5]),
        EMBLEM => Quat::around_y(emblem_yaw),
        _ => {
            let arm = &pose.arms[(joint - LEFT_SHOULDER) / ARM_JOINTS];
            [arm.shoulder, arm.elbow, arm.hand, arm.index, arm.fingers][(joint - LEFT_SHOULDER) % ARM_JOINTS]
        }
    }
}

impl Agent {
    pub fn read(reader: &mut Reader) -> Agent {
        let activity =
            [Activity::Typing, Activity::Waiting, Activity::Failed, Activity::Resting][reader.count()];
        let [world_x, world_z, seed, z, rot_y] = reader.doubles();
        let [seat_to_desk, chair_behind_seat, root_y, desk_scale_x, desk_scale_z, robot_scale, side_monitors] =
            reader.doubles();
        let [chair_x, chair_z, chair_scale, seat_lift, chair_turn, roll_direction] = reader.doubles();
        let mut station = Mat4::IDENTITY;
        let joints: Vec<Joint> = (0..JOINTS)
            .map(|index| {
                let parent = reader.i32();
                if parent == -2 {
                    assert_eq!(index, EMBLEM, "joint {index} is missing");
                    return Joint { parent: 0, before: Mat4::IDENTITY, position: Vec3::default(), scale: Vec3::default() };
                }
                let before = Mat4(reader.floats());
                if parent == -1 {
                    station = before;
                }
                Joint {
                    parent: parent.max(0) as usize,
                    before,
                    position: vector(reader.doubles()),
                    scale: vector(reader.doubles()),
                }
            })
            .collect();
        let leaves = reader.list(|reader| Leaf {
            joint: reader.count(),
            batch: reader.count(),
            slot: reader.count(),
            offset: Mat4(reader.floats()),
        });
        let screens = reader.list(|reader| Screen { batch: reader.count(), slot: reader.count(), emissive: reader.floats() });
        let bones = [LEFT_SHOULDER, LEFT_SHOULDER + ARM_JOINTS].map(|shoulder| ArmBones {
            shoulder: joints[shoulder].position,
            upper: -joints[shoulder + 1].position.y,
            lower: -joints[shoulder + 2].position.y,
        });
        let seating = Seating {
            seed,
            z,
            rot_y,
            head: joints[HEAD].position,
            seat_to_desk,
            chair_behind_seat,
            root_y,
            desk_scale_x,
            desk_scale_z,
            robot_scale,
            has_side_monitors: side_monitors == 1.0,
        };
        Agent {
            activity,
            center: [world_x as f32, 1.0, world_z as f32],
            station,
            worker: Worker::new(seating, bones),
            chair: Chair {
                position: Vec3::new(chair_x, 0.0, chair_z),
                scale: chair_scale,
                seat_lift,
                turn: chair_turn,
                roll_direction,
            },
            joints,
            leaves,
            screens,
        }
    }

    pub fn is_seen(&self, planes: &[[f32; 4]; 6]) -> bool {
        let [x, y, z] = self.center;
        planes.iter().all(|plane| plane[0] * x + plane[1] * y + plane[2] * z + plane[3] >= -REACH)
    }

    pub fn step(&mut self, dt: f64, time: f64, device: &mut Device, batches: &mut [Batch]) {
        self.worker.step(dt, self.activity);
        let pose = &self.worker.pose;
        let emblem_yaw = time
            * match self.activity {
                Activity::Typing => 5.4,
                Activity::Failed => 7.5,
                _ => 0.9,
            };
        let mut worlds = [Mat4::IDENTITY; JOINTS + 2];
        for (index, joint) in self.joints.iter().enumerate() {
            let position = match index {
                0 => pose.root,
                1 => pose.body,
                HEAD => Vec3::new(joint.position.x, pose.head_y, joint.position.z),
                _ => joint.position,
            };
            let local = Mat4::compose(position, joint_turn(pose, index, emblem_yaw), joint.scale);
            worlds[index] = if index == 0 {
                self.station.mul(&local)
            } else {
                worlds[joint.parent].mul(&joint.before).mul(&local)
            };
        }
        let chair = &self.chair;
        let rolled = Vec3::new(0.0, 0.0, self.worker.scoot() * chair.roll_direction);
        let scale = Vec3::new(chair.scale, chair.scale, chair.scale);
        let lift = UP * ((chair.seat_lift + self.worker.bounce() / chair.scale) * chair.scale);
        worlds[CHAIR_BASE] = Mat4::compose(chair.position + rolled, Quat::around_y(chair.turn), scale);
        worlds[CHAIR_SEAT] =
            Mat4::compose(chair.position + rolled + lift, Quat::around_y(chair.turn + self.worker.yaw()), scale);
        for leaf in &self.leaves {
            batches[leaf.batch].place(device, leaf.slot, &worlds[leaf.joint].mul(&leaf.offset));
        }

        let glow = match self.activity {
            Activity::Failed => 0.65 + (time * 16.0).sin().abs() * 0.75,
            Activity::Typing => 1.05 + (time * 18.0).sin() * 0.24,
            Activity::Waiting => 0.8,
            Activity::Resting => 0.72,
        } as f32;
        for screen in &self.screens {
            batches[screen.batch].paint(device, screen.slot, screen.emissive.map(|channel| channel * glow));
        }
    }
}
