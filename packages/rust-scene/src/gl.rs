use crate::reader::Reader;
use js_sys::{Float32Array, Int32Array, Uint8Array, Uint32Array, WebAssembly};
use wasm_bindgen::prelude::*;
pub use web_sys::WebGl2RenderingContext as Gl;
use web_sys::{WebGlBuffer, WebGlFramebuffer, WebGlProgram, WebGlRenderbuffer, WebGlTexture, WebGlUniformLocation, WebGlVertexArrayObject};

#[wasm_bindgen]
extern "C" {
    pub type MultiDraw;
    #[wasm_bindgen(method, js_name = multiDrawElementsWEBGL)]
    pub fn draw(this: &MultiDraw, mode: u32, counts: &[i32], from: u32, kind: u32, starts: &[i32], start: u32, count: i32);
}

const UPLOAD_UNIT: u32 = 31;
const ANISOTROPY: u32 = 0x84fe;
const TEXTURE_FIELDS: [u32; 7] =
    [Gl::TEXTURE_MIN_FILTER, Gl::TEXTURE_MAG_FILTER, Gl::TEXTURE_WRAP_S, Gl::TEXTURE_WRAP_T, Gl::TEXTURE_WRAP_R, 0x884c, 0x884d];
const CAPABILITIES: [u32; 7] = [
    Gl::BLEND,
    Gl::CULL_FACE,
    Gl::DEPTH_TEST,
    Gl::POLYGON_OFFSET_FILL,
    Gl::SCISSOR_TEST,
    Gl::SAMPLE_ALPHA_TO_COVERAGE,
    Gl::STENCIL_TEST,
];
const STATE_LENGTH: usize = 20;

pub enum Value {
    Floats(Vec<f32>),
    Ints(Vec<i32>),
}

impl Value {
    pub fn read(reader: &mut Reader) -> Value {
        if reader.u32() == 1 { Value::Floats(reader.list(Reader::f32)) } else { Value::Ints(reader.list(Reader::i32)) }
    }

    pub fn floats(&self) -> &[f32] {
        match self {
            Value::Floats(floats) => floats,
            Value::Ints(_) => unreachable!("an integer value where floats were captured"),
        }
    }
}

pub struct Program {
    pub object: WebGlProgram,
    names: Vec<String>,
    kinds: Vec<u32>,
    locations: Vec<Option<WebGlUniformLocation>>,
    pub held: Vec<i32>,
    pub frame_version: u32,
}

pub struct Texture {
    pub object: WebGlTexture,
    target: u32,
    format: u32,
    kind: u32,
    pub width: usize,
    pub data: Vec<u8>,
}

pub struct Device {
    pub gl: Gl,
    multi_draw: MultiDraw,
    pub programs: Vec<Program>,
    vertex_arrays: Vec<WebGlVertexArrayObject>,
    pub textures: Vec<Texture>,
    framebuffers: Vec<WebGlFramebuffer>,
    _renderbuffers: Vec<WebGlRenderbuffer>,
    _buffers: Vec<WebGlBuffer>,
    bound_program: usize,
    bound_vertex_array: usize,
    bound_textures: [i32; 32],
    active_unit: u32,
    state: [f32; STATE_LENGTH],
    state_id: usize,
}

fn floats_of(data: &[u8]) -> Float32Array {
    let memory = wasm_bindgen::memory().unchecked_into::<WebAssembly::Memory>();
    Float32Array::new_with_byte_offset_and_length(&memory.buffer(), data.as_ptr() as u32, data.len() as u32 / 4)
}

fn view_of(kind: u32, data: &[u8]) -> js_sys::Object {
    let memory = wasm_bindgen::memory().unchecked_into::<WebAssembly::Memory>();
    let start = data.as_ptr() as u32;
    let length = data.len() as u32;
    match kind {
        Gl::FLOAT => floats_of(data).into(),
        Gl::UNSIGNED_INT => Uint32Array::new_with_byte_offset_and_length(&memory.buffer(), start, length / 4).into(),
        _ => Uint8Array::new_with_byte_offset_and_length(&memory.buffer(), start, length).into(),
    }
}

impl Device {
    pub fn load(gl: Gl, reader: &mut Reader) -> Result<Device, JsValue> {
        gl.get_extension("EXT_color_buffer_float")?;
        gl.get_extension("OES_texture_float_linear")?;
        gl.get_extension("EXT_texture_filter_anisotropic")?;
        gl.get_extension("KHR_parallel_shader_compile")?;
        let multi_draw = gl.get_extension("WEBGL_multi_draw")?.ok_or("WEBGL_multi_draw is missing")?.unchecked_into();
        gl.pixel_storei(Gl::UNPACK_ALIGNMENT, 1);

        let programs = reader.list(|reader| {
            let object = gl.create_program().unwrap();
            for kind in [Gl::VERTEX_SHADER, Gl::FRAGMENT_SHADER] {
                let shader = gl.create_shader(kind).unwrap();
                gl.shader_source(&shader, reader.text());
                gl.compile_shader(&shader);
                gl.attach_shader(&object, &shader);
            }
            let uniforms = reader.list(|reader| (reader.text().to_owned(), reader.u32(), reader.u32()));
            for (name, location) in reader.list(|reader| (reader.text(), reader.u32())) {
                gl.bind_attrib_location(&object, location, name);
            }
            gl.link_program(&object);
            Program {
                object,
                held: vec![-1; uniforms.len()],
                kinds: uniforms.iter().map(|&(_, kind, _)| kind).collect(),
                names: uniforms.into_iter().map(|(name, ..)| name).collect(),
                locations: Vec::new(),
                frame_version: 0,
            }
        });

        let buffers = reader.list(|reader| {
            let target = reader.u32();
            let buffer = gl.create_buffer().unwrap();
            gl.bind_buffer(target, Some(&buffer));
            gl.buffer_data_with_u8_array(target, reader.bytes(), Gl::STATIC_DRAW);
            buffer
        });
        let vertex_arrays = reader.list(|reader| {
            let vertex_array = gl.create_vertex_array().unwrap();
            gl.bind_vertex_array(Some(&vertex_array));
            let index = reader.i32();
            for _ in 0..reader.count() {
                let [location, buffer, size, kind, normalized, integer, stride, offset, divisor] =
                    std::array::from_fn(|_| reader.i32());
                let location = location as u32;
                gl.bind_buffer(Gl::ARRAY_BUFFER, Some(&buffers[buffer as usize]));
                gl.enable_vertex_attrib_array(location);
                if integer == 1 {
                    gl.vertex_attrib_i_pointer_with_i32(location, size, kind as u32, stride, offset);
                } else {
                    gl.vertex_attrib_pointer_with_i32(location, size, kind as u32, normalized == 1, stride, offset);
                }
                gl.vertex_attrib_divisor(location, divisor as u32);
            }
            if index >= 0 {
                gl.bind_buffer(Gl::ELEMENT_ARRAY_BUFFER, Some(&buffers[index as usize]));
            }
            vertex_array
        });
        gl.bind_vertex_array(None);

        gl.active_texture(Gl::TEXTURE0 + UPLOAD_UNIT);
        let mut textures = Vec::new();
        for _ in 0..reader.count() {
            let [target, levels, internal, format, kind, width, height, depth, has_data] = std::array::from_fn(|_| reader.u32());
            let object = gl.create_texture().unwrap();
            gl.bind_texture(target, Some(&object));
            let (w, h) = (width as i32, height as i32);
            if depth > 0 {
                gl.tex_storage_3d(target, levels as i32, internal, w, h, depth as i32);
            } else {
                gl.tex_storage_2d(target, levels as i32, internal, w, h);
            }
            for field in TEXTURE_FIELDS {
                gl.tex_parameteri(target, field, reader.i32());
            }
            gl.tex_parameterf(target, ANISOTROPY, reader.f32());
            let data = if has_data == 1 { reader.bytes() } else { &[] };
            if has_data == 1 {
                let view = view_of(kind, data);
                if target == Gl::TEXTURE_CUBE_MAP {
                    let mut rest = data;
                    for level in 0..levels {
                        let side = (width >> level).max(1);
                        for face in 0..6 {
                            let (texels, after) = rest.split_at((side * side * 16) as usize);
                            rest = after;
                            gl.tex_sub_image_2d_with_i32_and_i32_and_u32_and_type_and_opt_array_buffer_view(
                                Gl::TEXTURE_CUBE_MAP_POSITIVE_X + face,
                                level as i32,
                                0,
                                0,
                                side as i32,
                                side as i32,
                                format,
                                kind,
                                Some(&view_of(kind, texels)),
                            )?;
                        }
                    }
                } else if depth > 0 {
                    gl.tex_sub_image_3d_with_opt_array_buffer_view(
                        target, 0, 0, 0, 0, w, h, depth as i32, format, kind, Some(&view),
                    )?;
                } else {
                    gl.tex_sub_image_2d_with_i32_and_i32_and_u32_and_type_and_opt_array_buffer_view(
                        target, 0, 0, 0, w, h, format, kind, Some(&view),
                    )?;
                }
                if levels > 1 && target != Gl::TEXTURE_CUBE_MAP {
                    gl.generate_mipmap(target);
                }
            }
            textures.push(Texture { object, target, format, kind, width: width as usize, data: data.to_vec() });
        }

        let renderbuffers = reader.list(|reader| {
            let [samples, format, width, height] = std::array::from_fn(|_| reader.i32());
            let renderbuffer = gl.create_renderbuffer().unwrap();
            gl.bind_renderbuffer(Gl::RENDERBUFFER, Some(&renderbuffer));
            gl.renderbuffer_storage_multisample(Gl::RENDERBUFFER, samples, format as u32, width, height);
            renderbuffer
        });
        let framebuffers = reader.list(|reader| {
            let framebuffer = gl.create_framebuffer().unwrap();
            gl.bind_framebuffer(Gl::FRAMEBUFFER, Some(&framebuffer));
            let draws_color = reader.u32() == 1;
            for _ in 0..reader.count() {
                let [attachment, is_texture, id] = std::array::from_fn(|_| reader.u32());
                if is_texture == 1 {
                    let texture = &textures[id as usize];
                    gl.framebuffer_texture_2d(Gl::FRAMEBUFFER, attachment, texture.target, Some(&texture.object), 0);
                } else {
                    let renderbuffer = Some(&renderbuffers[id as usize]);
                    gl.framebuffer_renderbuffer(Gl::FRAMEBUFFER, attachment, Gl::RENDERBUFFER, renderbuffer);
                }
            }
            if !draws_color {
                gl.draw_buffers(&js_sys::Array::of1(&Gl::NONE.into()));
            }
            framebuffer
        });

        Ok(Device {
            gl,
            multi_draw,
            programs,
            vertex_arrays,
            textures,
            framebuffers,
            _renderbuffers: renderbuffers,
            _buffers: buffers,
            bound_program: usize::MAX,
            bound_vertex_array: usize::MAX,
            bound_textures: [-1; 32],
            active_unit: UPLOAD_UNIT,
            state: [f32::NAN; STATE_LENGTH],
            state_id: usize::MAX,
        })
    }

    pub fn is_compiled(&self) -> bool {
        const COMPLETION_STATUS: u32 = 0x91b1;
        self.programs
            .iter()
            .all(|program| self.gl.get_program_parameter(&program.object, COMPLETION_STATUS).as_bool() != Some(false))
    }

    pub fn find_uniforms(&mut self) -> Result<(), JsValue> {
        for program in &mut self.programs {
            if self.gl.get_program_parameter(&program.object, Gl::LINK_STATUS).as_bool() != Some(true) {
                return Err(self.gl.get_program_info_log(&program.object).unwrap_or_default().into());
            }
            program.locations =
                program.names.iter().map(|name| self.gl.get_uniform_location(&program.object, name)).collect();
        }
        Ok(())
    }

    #[inline]
    pub fn use_program(&mut self, program: usize) {
        if self.bound_program != program {
            self.bound_program = program;
            self.gl.use_program(Some(&self.programs[program].object));
        }
    }

    #[inline]
    pub fn use_vertex_array(&mut self, vertex_array: usize) {
        if self.bound_vertex_array != vertex_array {
            self.bound_vertex_array = vertex_array;
            self.gl.bind_vertex_array(Some(&self.vertex_arrays[vertex_array]));
        }
    }

    fn activate(&mut self, unit: u32) {
        if self.active_unit != unit {
            self.active_unit = unit;
            self.gl.active_texture(Gl::TEXTURE0 + unit);
        }
    }

    #[inline]
    pub fn use_texture(&mut self, unit: u32, target: u32, texture: i32) {
        if self.bound_textures[unit as usize] == texture {
            return;
        }
        self.bound_textures[unit as usize] = texture;
        self.activate(unit);
        self.gl.bind_texture(target, usize::try_from(texture).ok().map(|id| &self.textures[id].object));
    }

    pub fn upload_rows(&mut self, texture: usize, first: usize, last: usize) {
        self.use_texture(UPLOAD_UNIT, self.textures[texture].target, texture as i32);
        self.activate(UPLOAD_UNIT);
        let Texture { target, format, kind, width, ref data, .. } = self.textures[texture];
        let row_bytes = width * if format == Gl::RGBA { 16 } else { 4 };
        let view = view_of(kind, &data[first * row_bytes..(last + 1) * row_bytes]);
        self.gl
            .tex_sub_image_2d_with_i32_and_i32_and_u32_and_type_and_opt_array_buffer_view(
                target, 0, 0, first as i32, width as i32, (last + 1 - first) as i32, format, kind, Some(&view),
            )
            .unwrap();
    }

    pub fn use_state(&mut self, id: usize, next: &[f32]) {
        if self.state_id == id {
            return;
        }
        self.state_id = id;
        let gl = &self.gl;
        let previous = self.state;
        let changed = |range: std::ops::Range<usize>| previous[range.clone()] != next[range];
        for (index, &capability) in CAPABILITIES.iter().enumerate() {
            if previous[index] != next[index] {
                if next[index] == 1.0 { gl.enable(capability) } else { gl.disable(capability) }
            }
        }
        let at = |index: usize| next[index] as u32;
        if changed(7..8) {
            gl.cull_face(at(7));
        }
        if changed(8..9) {
            gl.front_face(at(8));
        }
        if changed(9..10) {
            gl.depth_mask(next[9] == 1.0);
        }
        if changed(10..11) {
            gl.depth_func(at(10));
        }
        if changed(11..13) {
            gl.blend_equation_separate(at(11), at(12));
        }
        if changed(13..17) {
            gl.blend_func_separate(at(13), at(14), at(15), at(16));
        }
        if changed(17..18) {
            let mask = at(17);
            gl.color_mask(mask & 1 != 0, mask & 2 != 0, mask & 4 != 0, mask & 8 != 0);
        }
        if changed(18..20) {
            gl.polygon_offset(next[18], next[19]);
        }
        self.state.copy_from_slice(next);
    }

    pub fn set_floats(&self, program: usize, uniform: usize, data: &[f32]) {
        let Program { locations, kinds, .. } = &self.programs[program];
        let location = locations[uniform].as_ref();
        let gl = &self.gl;
        match kinds[uniform] {
            Gl::FLOAT => gl.uniform1fv_with_f32_array(location, data),
            Gl::FLOAT_VEC2 => gl.uniform2fv_with_f32_array(location, data),
            Gl::FLOAT_VEC3 => gl.uniform3fv_with_f32_array(location, data),
            Gl::FLOAT_VEC4 => gl.uniform4fv_with_f32_array(location, data),
            Gl::FLOAT_MAT3 => gl.uniform_matrix3fv_with_f32_array(location, false, data),
            Gl::FLOAT_MAT4 => gl.uniform_matrix4fv_with_f32_array(location, false, data),
            kind => unreachable!("uniform type {kind}"),
        }
    }

    pub fn set_value(&self, program: usize, uniform: usize, value: &Value) {
        match value {
            Value::Floats(floats) => self.set_floats(program, uniform, floats),
            Value::Ints(ints) => {
                self.gl.uniform1iv_with_i32_array(self.programs[program].locations[uniform].as_ref(), ints)
            }
        }
    }

    pub fn bind_framebuffer(&self, target: u32, framebuffer: i32) {
        self.gl.bind_framebuffer(target, usize::try_from(framebuffer).ok().map(|id| &self.framebuffers[id]));
    }

    pub fn invalidate(&self, target: u32, attachments: &[i32]) {
        let attachments: Int32Array = attachments.into();
        self.gl.invalidate_framebuffer(target, &attachments).unwrap();
    }

    pub fn draw_many(&self, mode: u32, counts: &[i32], starts: &[i32]) {
        self.multi_draw.draw(mode, counts, 0, Gl::UNSIGNED_INT, starts, 0, counts.len() as i32);
    }
}
