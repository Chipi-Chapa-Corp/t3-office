use crate::gl::Device;
use crate::math::Mat4;
use crate::reader::Reader;
use std::arch::wasm32::*;

const RESORT_DISTANCE: f32 = 1.5;
const SLOT_FLOATS: usize = 16;

#[derive(Clone, Copy, Default)]
#[repr(C, align(16))]
struct Four([f32; 4]);

struct Dirty {
    first: usize,
    last: usize,
}

impl Dirty {
    const NONE: Dirty = Dirty { first: usize::MAX, last: 0 };

    fn add(&mut self, slot: usize) {
        self.first = self.first.min(slot);
        self.last = self.last.max(slot);
    }

    fn upload(&mut self, device: &mut Device, texture: usize) {
        if self.first > self.last {
            return;
        }
        let slots_per_row = device.textures[texture].width / 4;
        device.upload_rows(texture, self.first / slots_per_row, self.last / slots_per_row);
        *self = Dirty::NONE;
    }
}

#[derive(Clone, Copy)]
struct Slot {
    slot: u32,
    start: i32,
    count: i32,
    center: [f32; 3],
    radius: f32,
}

pub struct Batch {
    matrices: usize,
    indirect: usize,
    surfaces: Option<usize>,
    slots: Vec<Slot>,
    rank: Vec<u32>,
    spheres: [Vec<Four>; 4],
    sorted_at: [f32; 3],
    moved: Dirty,
    painted: Dirty,
    pub starts: Vec<i32>,
    pub counts: Vec<i32>,
    pub is_drawn: bool,
}

fn floats(data: &mut [u8]) -> &mut [f32] {
    unsafe { std::slice::from_raw_parts_mut(data.as_mut_ptr() as *mut f32, data.len() / 4) }
}

pub fn planes_of(view_projection: &Mat4) -> [[f32; 4]; 6] {
    let m = &view_projection.0;
    std::array::from_fn(|plane| {
        let row = plane >> 1;
        let sign = if plane & 1 == 1 { -1.0 } else { 1.0 };
        let raw: [f32; 4] = std::array::from_fn(|column| m[column * 4 + 3] + sign * m[column * 4 + row]);
        let scale = 1.0 / (raw[0] * raw[0] + raw[1] * raw[1] + raw[2] * raw[2]).sqrt();
        raw.map(|value| value * scale)
    })
}

impl Batch {
    pub fn read(reader: &mut Reader, device: &mut Device) -> Batch {
        let [matrices, indirect, surfaces] = std::array::from_fn(|_| reader.i32());
        let all = reader.list(|reader| {
            let slot = reader.u32();
            let (start, count) = (reader.i32(), reader.i32());
            let is_shown = reader.u32() == 1;
            (Slot { slot, start, count, center: reader.floats(), radius: reader.f32() }, is_shown)
        });
        let highest = all.iter().map(|(slot, _)| slot.slot).max().unwrap_or(0) as usize;
        let slots: Vec<Slot> = all.into_iter().filter_map(|(slot, is_shown)| is_shown.then_some(slot)).collect();
        let mut batch = Batch {
            matrices: matrices as usize,
            indirect: indirect as usize,
            surfaces: usize::try_from(surfaces).ok(),
            rank: vec![u32::MAX; highest + 1],
            spheres: std::array::from_fn(|_| vec![Four([0.0; 4]); slots.len().div_ceil(4)]),
            starts: vec![0; slots.len()],
            counts: vec![0; slots.len()],
            is_drawn: matrices >= 0,
            slots,
            sorted_at: [f32::INFINITY; 3],
            moved: Dirty::NONE,
            painted: Dirty::NONE,
        };
        if batch.is_drawn {
            batch.rank_slots();
            for index in 0..batch.slots.len() {
                let at = batch.slots[index].slot as usize * SLOT_FLOATS;
                let matrix = Mat4(floats(&mut device.textures[batch.matrices].data)[at..at + SLOT_FLOATS].try_into().unwrap());
                batch.place_sphere(index, &matrix);
            }
        }
        batch
    }

    fn rank_slots(&mut self) {
        for (rank, slot) in self.slots.iter().enumerate() {
            self.rank[slot.slot as usize] = rank as u32;
        }
    }

    fn sphere(&self, rank: usize) -> [f32; 4] {
        std::array::from_fn(|axis| self.spheres[axis][rank / 4].0[rank % 4])
    }

    fn set_sphere(&mut self, rank: usize, sphere: [f32; 4]) {
        for (axis, value) in sphere.into_iter().enumerate() {
            self.spheres[axis][rank / 4].0[rank % 4] = value;
        }
    }

    fn place_sphere(&mut self, rank: usize, matrix: &Mat4) {
        let Slot { center, radius, .. } = self.slots[rank];
        let [x, y, z] = matrix.transform(center, 1.0);
        self.set_sphere(rank, [x, y, z, radius * matrix.max_scale()]);
    }

    pub fn place(&mut self, device: &mut Device, slot: usize, matrix: &Mat4) {
        let at = slot * SLOT_FLOATS;
        floats(&mut device.textures[self.matrices].data)[at..at + SLOT_FLOATS].copy_from_slice(&matrix.0);
        self.place_sphere(self.rank[slot] as usize, matrix);
        self.moved.add(slot);
    }

    pub fn paint(&mut self, device: &mut Device, slot: usize, emissive: [f32; 3]) {
        let texture = self.surfaces.unwrap();
        let at = slot * SLOT_FLOATS + 4;
        floats(&mut device.textures[texture].data)[at..at + 3].copy_from_slice(&emissive);
        self.painted.add(slot);
    }

    pub fn upload(&mut self, device: &mut Device) {
        self.moved.upload(device, self.matrices);
        if let Some(surfaces) = self.surfaces {
            self.painted.upload(device, surfaces);
        }
    }

    pub fn sort_from(&mut self, eye: [f32; 3]) {
        let square = |a: [f32; 3], b: [f32; 3]| (0..3).map(|axis| (a[axis] - b[axis]).powi(2)).sum::<f32>();
        if square(self.sorted_at, eye) < RESORT_DISTANCE * RESORT_DISTANCE {
            return;
        }
        self.sorted_at = eye;
        let mut order: Vec<(f32, Slot, [f32; 4])> = (0..self.slots.len())
            .map(|rank| {
                let sphere = self.sphere(rank);
                (square([sphere[0], sphere[1], sphere[2]], eye), self.slots[rank], sphere)
            })
            .collect();
        order.sort_by(|a, b| a.0.total_cmp(&b.0));
        for (rank, (_, slot, sphere)) in order.into_iter().enumerate() {
            self.slots[rank] = slot;
            self.set_sphere(rank, sphere);
        }
        self.rank_slots();
    }

    pub fn select(&mut self, device: &mut Device, planes: &[[f32; 4]; 6]) -> usize {
        let indirect = &mut device.textures[self.indirect];
        let width = indirect.width;
        let drawn = unsafe { std::slice::from_raw_parts_mut(indirect.data.as_mut_ptr() as *mut u32, indirect.data.len() / 4) };
        let mut length = 0;
        let mut changed = Dirty::NONE;
        let total = self.slots.len();
        for group in 0..total.div_ceil(4) {
            let mut visible = unsafe {
                let [x, y, z, radius] = std::array::from_fn(|axis| {
                    v128_load(self.spheres[axis].as_ptr().add(group) as *const v128)
                });
                let mut inside = u32x4_splat(u32::MAX);
                for plane in planes {
                    let distance = f32x4_add(
                        f32x4_add(f32x4_mul(f32x4_splat(plane[0]), x), f32x4_mul(f32x4_splat(plane[1]), y)),
                        f32x4_add(f32x4_mul(f32x4_splat(plane[2]), z), f32x4_splat(plane[3])),
                    );
                    inside = v128_and(inside, f32x4_ge(f32x4_add(distance, radius), f32x4_splat(0.0)));
                }
                u32x4_bitmask(inside)
            };
            while visible != 0 {
                let rank = group * 4 + visible.trailing_zeros() as usize;
                visible &= visible - 1;
                if rank >= total {
                    break;
                }
                let Slot { slot, start, count, .. } = self.slots[rank];
                self.starts[length] = start;
                self.counts[length] = count;
                if drawn[length] != slot {
                    drawn[length] = slot;
                    changed.add(length);
                }
                length += 1;
            }
        }
        if changed.first <= changed.last {
            device.upload_rows(self.indirect, changed.first / width, changed.last / width);
        }
        length
    }
}
