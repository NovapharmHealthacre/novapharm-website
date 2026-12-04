#![forbid(unsafe_code)]
//! Offline reference calculations; never a data-rights or release authority.
pub mod evidence;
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

/// A currency-tagged amount. An ISO-shaped code is not proof of currency admission.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SpendLine {
    pub quantity: u64,
    pub unit_minor: u64,
    pub currency: [u8; 3],
}

/// Bounded offline aggregation; rejects mixed or malformed currency codes.
/// Callers still validate the official currency registry and source permissions.
pub fn currency_spend(lines: &[SpendLine], currency: [u8; 3]) -> Result<u64, CalcError> {
    if lines.len() > 100_000 || !currency.iter().all(u8::is_ascii_uppercase) {
        return Err(CalcError::InvalidInput);
    }
    lines.iter().try_fold(0_u64, |total, line| {
        if line.currency != currency {
            return Err(CalcError::InvalidInput);
        }
        let amount = line.quantity.checked_mul(line.unit_minor).ok_or(CalcError::Overflow)?;
        total.checked_add(amount).ok_or(CalcError::Overflow)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn shared_spend_fixtures() {
        for row in include_str!("../../../fixtures/spend-v1.tsv").lines().skip(1) {
            let cols: Vec<_> = row.split('\t').collect();
            let currency: [u8; 3] = cols[3].as_bytes().try_into().unwrap();
            let line = SpendLine {
                quantity: cols[1].parse().unwrap(),
                unit_minor: cols[2].parse().unwrap(),
                currency,
            };
            let expected = match cols[4] {
                "OVERFLOW" => Err(CalcError::Overflow),
                "INVALID" => Err(CalcError::InvalidInput),
                n => Ok(n.parse().unwrap()),
            };
            assert_eq!(currency_spend(&[line], currency), expected, "{}", cols[0]);
        }
    }

    #[test]
    fn mixed_currency_and_bound_rejected() {
        let line = SpendLine { quantity: 1, unit_minor: 1, currency: *b"EUR" };
        assert_eq!(currency_spend(&[line], *b"GBP"), Err(CalcError::InvalidInput));
        assert_eq!(currency_spend(&vec![line; 100_001], *b"EUR"), Err(CalcError::InvalidInput));
    }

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

/// Decode the canonical decimal-string u64 wire representation for offline calculations.
/// This is structural validation only; no source, runtime or financial authority.
pub fn parse_canonical_u64(input: &str) -> Result<u64, CalcError> {
    if input.is_empty()
        || !input.bytes().all(|b| b.is_ascii_digit())
        || (input.len() > 1 && input.starts_with('0'))
    {
        return Err(CalcError::InvalidInput);
    }
    if input.len() > 20 {
        return Err(CalcError::Overflow);
    }
    input.parse::<u64>().map_err(|_| CalcError::Overflow)
}

#[cfg(test)]
mod wire_tests {
    use super::*;

    #[test]
    fn canonical_u64_vectors() {
        for row in include_str!("../../../fixtures/canonical-u64-v1.tsv").lines().skip(1) {
            let fields: Vec<_> = row.split('\t').collect();
            assert_eq!(fields.len(), 3);
            let expected = match fields[2] {
                "INVALID" => Err(CalcError::InvalidInput),
                "OVERFLOW" => Err(CalcError::Overflow),
                value => Ok(value.parse::<u64>().unwrap()),
            };
            assert_eq!(parse_canonical_u64(fields[1]), expected, "{}", fields[0]);
        }
        for invalid in ["1\n", "1\r", "1\t", "1\0"] {
            assert_eq!(parse_canonical_u64(invalid), Err(CalcError::InvalidInput));
        }
    }
}
