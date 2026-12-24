use std::alloc::{GlobalAlloc, Layout};
use std::arch::wasm32::{memory_grow, memory_size};
use std::cell::Cell;
use std::ptr::null_mut;

const PAGE: usize = 65536;

pub struct Shelf(Cell<usize>);

unsafe impl Sync for Shelf {}

unsafe extern "C" {
    static __heap_base: u8;
}

impl Shelf {
    pub const fn new() -> Self {
        Self(Cell::new(0))
    }
}

unsafe impl GlobalAlloc for Shelf {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        let top = self.0.get().max(&raw const __heap_base as usize);
        let start = top.next_multiple_of(layout.align());
        let end = start + layout.size();
        let missing = end.div_ceil(PAGE).saturating_sub(memory_size::<0>());
        if missing > 0 && memory_grow::<0>(missing) == usize::MAX {
            return null_mut();
        }
        self.0.set(end);
        start as *mut u8
    }

    unsafe fn dealloc(&self, start: *mut u8, layout: Layout) {
        if start as usize + layout.size() == self.0.get() {
            self.0.set(start as usize);
        }
    }
}
