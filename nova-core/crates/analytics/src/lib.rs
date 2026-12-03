#![forbid(unsafe_code)]
//! Offline reference calculations; never a data-rights or release authority.
#[derive(Debug, PartialEq, Eq)]
pub enum CalcError {
    InvalidInput,
    Overflow,
}

/// Checked minor-unit total, with nonnegative quantities and prices.
/// Callers must enforce common currency and source rights externally.
pub fn spend_total(lines: &[(u64, u64)]) -> Result<u64, CalcError> {
    lines.iter().try_fold(0_u64, |total, &(quantity, price)| {
        let subtotal = quantity.checked_mul(price).ok_or(CalcError::Overflow)?;
        total.checked_add(subtotal).ok_or(CalcError::Overflow)
    })
}

/// Great-circle distance in km using a mean spherical Earth, not a routing estimate.
pub fn great_circle_km(a: (f64, f64), b: (f64, f64)) -> Result<f64, CalcError> {
    for (lat, lon) in [a, b] {
        if !lat.is_finite() || !lon.is_finite() || lat.abs() > 90.0 || lon.abs() > 180.0 {
            return Err(CalcError::InvalidInput);
        }
    }
    let (lat1, lat2) = (a.0.to_radians(), b.0.to_radians());
    let dlat = lat2 - lat1;
    let dlon = (b.1 - a.1).to_radians();
    let h = ((dlat / 2.0).sin().powi(2)
        + lat1.cos() * lat2.cos() * (dlon / 2.0).sin().powi(2))
    .clamp(0.0, 1.0);
    Ok(2.0 * 6371.0088 * h.sqrt().asin())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn exact_spend() {
        assert_eq!(spend_total(&[(2, 150), (3, 20)]), Ok(360));
        assert_eq!(spend_total(&[]), Ok(0));
    }
    #[test]
    fn overflow_fails_closed() {
        assert_eq!(spend_total(&[(2, u64::MAX)]), Err(CalcError::Overflow));
        assert_eq!(spend_total(&[(1, u64::MAX), (1, 1)]), Err(CalcError::Overflow));
    }
    #[test]
    fn geography_reference() {
        assert_eq!(great_circle_km((0.0, 0.0), (0.0, 0.0)), Ok(0.0));
        let d = great_circle_km((0.0, 179.0), (0.0, -179.0)).unwrap();
        assert!((d - 222.39016).abs() < 0.001);
        assert!((great_circle_km((0.0, 0.0), (0.0, 180.0)).unwrap() - 20015.1144).abs() < 0.001);
    }
    #[test]
    fn invalid_coordinates_rejected() {
        for a in [(91.0, 0.0), (0.0, 181.0), (f64::NAN, 0.0), (0.0, f64::INFINITY)] {
            assert_eq!(great_circle_km(a, (0.0, 0.0)), Err(CalcError::InvalidInput));
        }
    }
}
