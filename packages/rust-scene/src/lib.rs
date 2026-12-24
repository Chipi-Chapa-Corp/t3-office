mod agent;
mod batch;
mod gl;
mod math;
mod reader;
mod rhythm;
mod worker;

use agent::Agent;
use batch::{Batch, planes_of};
use gl::{Device, Gl, Value};
use math::{Mat4, Vec3};
use reader::Reader;
use wasm_bindgen::prelude::*;

const SCENE: usize = 1;
const FRAME_SECONDS: f64 = 1.0 / 60.0;

enum Command {
    Draw(usize),
    Pass(usize),
    BindFramebuffer(u32, i32),
    Viewport([i32; 4]),
    Clear { mask: u32, state: usize, color: usize },
    Blit([i32; 10]),
    Invalidate(u32, Vec<i32>),
}

struct FrameUniform {
    index: usize,
    kind: u32,
    world: [f32; 3],
}

enum Shape {
    Arrays,
    Elements,
    ArraysInstanced,
    ElementsInstanced,
    Batch(usize),
}

struct Packet {
    program: usize,
    vertex_array: usize,
    state: usize,
    shape: Shape,
    mode: u32,
    count: i32,
    first: i32,
    index_kind: u32,
    instances: i32,
    is_transparent: bool,
    render_order: i32,
    matrix: Mat4,
    center: [f32; 3],
    radius: f32,
    values: Vec<(usize, i32)>,
    objects: Vec<(usize, i32)>,
    textures: Vec<(u32, u32, i32)>,
}

struct View {
    version: u32,
    view: Mat4,
    projection: Mat4,
    combined: Mat4,
    planes: [[f32; 4]; 6],
    eye: [f32; 3],
    fog: [f32; 2],
}

impl View {
    fn new(version: u32, view: Mat4, projection: Mat4, eye: [f32; 3], fog: [f32; 2]) -> View {
        let combined = projection.mul(&view);
        View { version, view, projection, combined, planes: planes_of(&combined), eye, fog }
    }
}

#[wasm_bindgen]
pub struct Scene {
    device: Device,
    states: Vec<Value>,
    values: Vec<Value>,
    frame_uniforms: [Vec<Vec<FrameUniform>>; 2],
    packets: Vec<Packet>,
    order: [Vec<usize>; 2],
    commands: Vec<Command>,
    batches: Vec<Batch>,
    agents: Vec<Agent>,
    views: [View; 2],
    camera: [f64; 8],
}

#[wasm_bindgen]
impl Scene {
    #[wasm_bindgen(constructor)]
    pub fn new(canvas: web_sys::HtmlCanvasElement, data: &[u8]) -> Result<Scene, JsValue> {
        let reader = &mut Reader::new(data);
        assert_eq!(reader.u32(), 0x53433354, "not a scene file");
        canvas.set_width(reader.u32());
        canvas.set_height(reader.u32());
        let aspect = canvas.width() as f32 / canvas.height() as f32;
        let attributes = web_sys::WebGlContextAttributes::new();
        attributes.set_antialias(false);
        attributes.set_alpha(false);
        attributes.set_power_preference(web_sys::WebGlPowerPreference::HighPerformance);
        let gl = canvas.get_context_with_context_options("webgl2", &attributes)?.ok_or("WebGL 2 is missing")?;

        let [fov, near, far] = reader.floats();
        let shadow_projection = Mat4(reader.floats());
        let shadow_view = Mat4(reader.floats());
        let mut device = Device::load(gl.unchecked_into::<Gl>(), reader)?;
        let states = reader.list(Value::read);
        let values = reader.list(Value::read);
        let program_count = device.programs.len();
        let mut frame_uniforms: [Vec<Vec<FrameUniform>>; 2] =
            std::array::from_fn(|_| (0..program_count).map(|_| Vec::new()).collect());
        for _ in 0..reader.count() {
            let (pass, program) = (reader.count(), reader.count());
            let uniform = FrameUniform { index: reader.count(), kind: reader.u32(), world: reader.floats() };
            frame_uniforms[pass][program].push(uniform);
        }

        let mut order = [Vec::new(), Vec::new()];
        let mut packets = Vec::new();
        for id in 0..reader.count() {
            let [pass, program, vertex_array, state, shape, mode, count, first, index_kind, instances, batch, transparent, render_order] =
                std::array::from_fn(|_| reader.i32());
            let matrix = Mat4(reader.floats());
            let center = reader.floats();
            let radius = reader.f32();
            let (uniform_count, texture_count) = (reader.count(), reader.count());
            let uniforms: Vec<(usize, i32)> = (0..uniform_count).map(|_| (reader.count(), reader.i32())).collect();
            let (objects, values) = uniforms.into_iter().partition(|&(_, value)| value < 0);
            if let Some(list) = order.get_mut(pass as usize) {
                list.push(id);
            }
            packets.push(Packet {
                program: program as usize,
                vertex_array: vertex_array as usize,
                state: state as usize,
                shape: match shape {
                    0 => Shape::Arrays,
                    1 => Shape::Elements,
                    2 => Shape::ArraysInstanced,
                    3 => Shape::ElementsInstanced,
                    _ => Shape::Batch(batch as usize),
                },
                mode: mode as u32,
                count,
                first,
                index_kind: index_kind as u32,
                instances,
                is_transparent: transparent == 1,
                render_order,
                matrix,
                center,
                radius,
                values,
                objects,
                textures: (0..texture_count).map(|_| (reader.u32(), reader.u32(), reader.i32())).collect(),
            });
        }
        order[SCENE].sort_by_key(|&id| {
            let packet: &Packet = &packets[id];
            (packet.is_transparent, packet.render_order, packet.program, packet.state)
        });

        let commands = reader.list(|reader| {
            let words = reader.list(Reader::i32);
            match words[0] {
                0 => Command::Draw(words[1] as usize),
                1 => Command::Pass(words[1] as usize),
                2 => Command::BindFramebuffer(words[1] as u32, words[2]),
                3 => Command::Viewport(words[1..5].try_into().unwrap()),
                4 => Command::Clear { mask: words[1] as u32, state: words[2] as usize, color: words[3] as usize },
                5 => Command::Blit(words[1..11].try_into().unwrap()),
                _ => Command::Invalidate(words[1] as u32, words[2..].to_vec()),
            }
        });
        let batches = reader.list(|reader| Batch::read(reader, &mut device));
        let agents = reader.list(Agent::read);
        let projection = Mat4::perspective(fov, aspect, near, far);
        let shadow = View::new(1, shadow_view, shadow_projection, [0.0; 3], [0.0; 2]);
        let scene = View::new(2, Mat4::IDENTITY, projection, [0.0; 3], [0.0; 2]);
        Ok(Scene {
            device,
            states,
            values,
            frame_uniforms,
            packets,
            order,
            commands,
            batches,
            agents,
            views: [shadow, scene],
            camera: [f64::NAN; 8],
        })
    }

    #[wasm_bindgen(js_name = isCompiled)]
    pub fn is_compiled(&self) -> bool {
        self.device.is_compiled()
    }

    #[wasm_bindgen(js_name = findUniforms)]
    pub fn find_uniforms(&mut self) -> Result<(), JsValue> {
        self.device.find_uniforms()
    }

    pub fn simulate(&mut self, index: u32) {
        let time = index as f64 * FRAME_SECONDS;
        for agent in &mut self.agents {
            if agent.is_seen(&self.views[SCENE].planes) {
                agent.step(FRAME_SECONDS, time, &mut self.device, &mut self.batches);
            }
        }
    }

    #[allow(clippy::too_many_arguments)]
    pub fn frame(&mut self, index: u32, eye_x: f64, eye_y: f64, eye_z: f64, x: f64, z: f64, fog_near: f64, fog_far: f64) {
        self.aim([eye_x, eye_y, eye_z, x, 0.0, z, fog_near, fog_far]);
        self.simulate(index);
        for batch in &mut self.batches {
            batch.upload(&mut self.device);
        }
        for command in 0..self.commands.len() {
            self.run(command);
        }
    }
}

impl Scene {
    fn aim(&mut self, camera: [f64; 8]) {
        if self.camera == camera {
            return;
        }
        self.camera = camera;
        let [eye_x, eye_y, eye_z, x, y, z, fog_near, fog_far] = camera;
        let eye = [eye_x as f32, eye_y as f32, eye_z as f32];
        let scene = &self.views[SCENE];
        let view = Mat4::view(Vec3::new(eye_x, eye_y, eye_z), Vec3::new(x, y, z));
        self.views[SCENE] = View::new(scene.version + 1, view, scene.projection, eye, [fog_near as f32, fog_far as f32]);
        for batch in &mut self.batches {
            batch.sort_from(eye);
        }
        let combined = self.views[SCENE].combined;
        let packets = &self.packets;
        let first = self.order[SCENE].partition_point(|&id| !packets[id].is_transparent);
        self.order[SCENE][first..].sort_by_cached_key(|&id| {
            let packet = &packets[id];
            let m = &combined.0;
            let along = |row: usize| {
                let [x, y, z] = packet.center;
                m[row] * x + m[4 + row] * y + m[8 + row] * z + m[12 + row]
            };
            (packet.render_order, Descending(along(2) / along(3)), id)
        });
    }

    fn run(&mut self, command: usize) {
        match &self.commands[command] {
            &Command::Draw(packet) => self.draw(packet, None),
            &Command::Pass(pass) => {
                for at in 0..self.order[pass].len() {
                    self.draw(self.order[pass][at], Some(pass));
                }
            }
            &Command::BindFramebuffer(target, framebuffer) => self.device.bind_framebuffer(target, framebuffer),
            &Command::Viewport([x, y, width, height]) => self.device.gl.viewport(x, y, width, height),
            &Command::Clear { mask, state, color } => {
                self.device.use_state(state, self.states[state].floats());
                let color = self.values[color].floats();
                self.device.gl.clear_color(color[0], color[1], color[2], color[3]);
                self.device.gl.clear(mask);
            }
            &Command::Blit([x0, y0, x1, y1, to_x0, to_y0, to_x1, to_y1, mask, filter]) => self
                .device
                .gl
                .blit_framebuffer(x0, y0, x1, y1, to_x0, to_y0, to_x1, to_y1, mask as u32, filter as u32),
            Command::Invalidate(target, attachments) => self.device.invalidate(*target, attachments),
        }
    }

    fn draw(&mut self, id: usize, pass: Option<usize>) {
        let packet = &self.packets[id];
        let device = &mut self.device;
        let mut batch_length = 0;
        if let Some(pass) = pass {
            let planes = &self.views[pass].planes;
            if let Shape::Batch(batch) = packet.shape {
                batch_length = self.batches[batch].select(device, planes);
                if batch_length == 0 {
                    return;
                }
            } else if packet.radius >= 0.0 {
                let [x, y, z] = packet.center;
                let is_seen = |plane: &[f32; 4]| plane[0] * x + plane[1] * y + plane[2] * z + plane[3] >= -packet.radius;
                if !planes.iter().all(is_seen) {
                    return;
                }
            }
        }
        device.use_program(packet.program);
        if let Some(pass) = pass {
            let view = &self.views[pass];
            if device.programs[packet.program].frame_version != view.version {
                device.programs[packet.program].frame_version = view.version;
                for uniform in &self.frame_uniforms[pass][packet.program] {
                    let transformed;
                    let data: &[f32] = match uniform.kind {
                        0 => &view.view.0,
                        1 => &view.projection.0,
                        2 => &view.eye,
                        3 => &view.fog[..1],
                        4 => &view.fog[1..],
                        kind => {
                            transformed = view.view.transform(uniform.world, if kind == 6 { 1.0 } else { 0.0 });
                            &transformed
                        }
                    };
                    device.set_floats(packet.program, uniform.index, data);
                }
                for &(uniform, _) in &packet.objects {
                    device.programs[packet.program].held[uniform] = -1;
                }
            }
            for &(uniform, kind) in &packet.objects {
                let holder = -2 - id as i32;
                if device.programs[packet.program].held[uniform] == holder {
                    continue;
                }
                device.programs[packet.program].held[uniform] = holder;
                match kind {
                    -1 => device.set_floats(packet.program, uniform, &packet.matrix.0),
                    -2 => device.set_floats(packet.program, uniform, &view.view.mul(&packet.matrix).0),
                    _ => device.set_floats(packet.program, uniform, &view.view.mul(&packet.matrix).normal_matrix()),
                }
            }
        }
        device.use_state(packet.state, self.states[packet.state].floats());
        for &(uniform, value) in &packet.values {
            if device.programs[packet.program].held[uniform] != value {
                device.programs[packet.program].held[uniform] = value;
                device.set_value(packet.program, uniform, &self.values[value as usize]);
            }
        }
        for &(unit, target, texture) in &packet.textures {
            device.use_texture(unit, target, texture);
        }
        device.use_vertex_array(packet.vertex_array);
        let &Packet { mode, count, first, index_kind, instances, .. } = packet;
        match packet.shape {
            Shape::Arrays => device.gl.draw_arrays(mode, first, count),
            Shape::Elements => device.gl.draw_elements_with_i32(mode, count, index_kind, first),
            Shape::ArraysInstanced => device.gl.draw_arrays_instanced(mode, first, count, instances),
            Shape::ElementsInstanced => {
                device.gl.draw_elements_instanced_with_i32(mode, count, index_kind, first, instances)
            }
            Shape::Batch(batch) => {
                let batch = &self.batches[batch];
                device.draw_many(mode, &batch.counts[..batch_length], &batch.starts[..batch_length]);
            }
        }
    }
}

struct Descending(f32);

impl PartialEq for Descending {
    fn eq(&self, other: &Self) -> bool {
        self.cmp(other).is_eq()
    }
}

impl Eq for Descending {}

impl PartialOrd for Descending {
    fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
        Some(self.cmp(other))
    }
}

impl Ord for Descending {
    fn cmp(&self, other: &Self) -> std::cmp::Ordering {
        other.0.total_cmp(&self.0)
    }
}
