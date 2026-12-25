use std::f64::consts::PI;

const TERMS: usize = 11;
const SIN: [f64; TERMS] = shrink(1);
const COS: [f64; TERMS] = shrink(0);

const fn shrink(shift: usize) -> [f64; TERMS] {
    let mut factors = [0.0; TERMS];
    let mut term = 0;
    while term < TERMS {
        let power = (2 * term + 2 + shift) as f64;
        factors[term] = 1.0 / (power * (power - 1.0));
        term += 1;
    }
    factors
}

pub fn sin_cos(cycles: f64) -> (f64, f64) {
    let half = (cycles - cycles.round_ties_even()) * PI;
    let square = half * half;
    let (mut sin, mut cos) = (1.0, 1.0);
    for term in (0..TERMS).rev() {
        sin = 1.0 - sin * square * SIN[term];
        cos = 1.0 - cos * square * COS[term];
    }
    let sin = half * sin;
    (2.0 * sin * cos, 1.0 - 2.0 * sin * sin)
}
