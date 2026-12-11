//! Fixed floating-point reference cases; no production authority.
fn main() {
    let (a, b, d) = (2.0_f64, 1.0_f64, 2.0_f64);
    let mid = (a + d) / 2.0;
    let radius = ((a - d) / 2.0).hypot(b);
    println!("eigen\t{}\t{}", mid - radius, mid + radius);
    let (a, b, d) = (4.0_f64, 2.0_f64, 2.0_f64);
    let l = a.sqrt();
    let m = b / l;
    println!("cholesky\t{}\t{}\t{}", l, m, (d - m*m).sqrt());
    let (x, h) = (3.0_f64, 1e-4_f64);
    let grad = ((x+h-2.0).powi(2) - (x-h-2.0).powi(2)) / (2.0*h);
    println!("gradient\t{grad}");
    let x = [0.0_f64, 1.0, 2.0];
    let y = [1.0_f64, 3.0, 5.0];
    let mx = x.iter().sum::<f64>() / 3.0;
    let my = y.iter().sum::<f64>() / 3.0;
    let numerator = x.iter().zip(y).map(|(&a,b)| (a-mx)*(b-my)).sum::<f64>();
    let denominator = x.iter().map(|&a| (a-mx).powi(2)).sum::<f64>();
    let slope = numerator / denominator;
    println!("regression\t{}\t{}", my-slope*mx, slope);
    let z = [1.0_f64, 2.0].iter().zip([2.0_f64,-1.0]).map(|(&a,b)| a*b).sum::<f64>();
    println!("neuron\t{}", 1.0/(1.0+(-z).exp()));
}
