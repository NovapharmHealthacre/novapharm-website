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

/// Offline reference for bounded synthetic agent plans. Never authenticates a caller,
/// grants source rights, authorises a tool call, or executes any external effect.
pub mod policy {
    #[derive(Clone, Copy, Debug, PartialEq, Eq)]
    pub enum Operation {
        SyntheticRead,
        SyntheticCompute,
        ExternalRead,
        ExternalWrite,
        Spend,
        PermissionChange,
        Unknown,
    }

    #[derive(Clone, Copy, Debug, PartialEq, Eq)]
    pub struct Step {
        pub operation: Operation,
        pub units: u64,
    }

    #[derive(Clone, Copy, Debug, PartialEq, Eq)]
    pub enum PolicyError {
        Cancelled,
        InvalidBudget,
        StepLimit,
        DeniedOperation,
        InvalidUnits,
        BudgetExceeded,
    }

    /// Validate a synthetic-only plan against caller-supplied bounds, with hard
    /// ceilings independent of those bounds. Success is structural validation,
    /// not a permission decision, runtime receipt, or production acceptance.
    pub fn validate_synthetic_plan(
        steps: &[Step],
        max_steps: usize,
        max_units: u64,
        cancelled: bool,
    ) -> Result<u64, PolicyError> {
        if cancelled {
            return Err(PolicyError::Cancelled);
        }
        if max_steps == 0 || max_steps > 1_024 || max_units == 0 || max_units > 1_000_000 {
            return Err(PolicyError::InvalidBudget);
        }
        if steps.len() > max_steps {
            return Err(PolicyError::StepLimit);
        }
        steps.iter().try_fold(0_u64, |total, step| {
            if !matches!(
                step.operation,
                Operation::SyntheticRead | Operation::SyntheticCompute
            ) {
                return Err(PolicyError::DeniedOperation);
            }
            if step.units == 0 {
                return Err(PolicyError::InvalidUnits);
            }
            total
                .checked_add(step.units)
                .filter(|&sum| sum <= max_units)
                .ok_or(PolicyError::BudgetExceeded)
        })
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        fn step(operation: Operation, units: u64) -> Step {
            Step { operation, units }
        }

        #[test]
        fn exact_budget_and_empty_plan() {
            let plan = [
                step(Operation::SyntheticRead, 2),
                step(Operation::SyntheticCompute, 3),
            ];
            assert_eq!(validate_synthetic_plan(&plan, 2, 5, false), Ok(5));
            assert_eq!(validate_synthetic_plan(&[], 1, 1, false), Ok(0));
        }

        #[test]
        fn external_and_unknown_effects_denied() {
            for operation in [
                Operation::ExternalRead,
                Operation::ExternalWrite,
                Operation::Spend,
                Operation::PermissionChange,
                Operation::Unknown,
            ] {
                assert_eq!(
                    validate_synthetic_plan(&[step(operation, 1)], 1, 1, false),
                    Err(PolicyError::DeniedOperation)
                );
            }
        }

        #[test]
        fn cancellation_and_hard_bounds() {
            assert_eq!(
                validate_synthetic_plan(&[], 1, 1, true),
                Err(PolicyError::Cancelled)
            );
            for (count, units) in [(0, 1), (1_025, 1), (1, 0), (1, 1_000_001)] {
                assert_eq!(
                    validate_synthetic_plan(&[], count, units, false),
                    Err(PolicyError::InvalidBudget)
                );
            }
            let plan = [step(Operation::SyntheticRead, 1); 2];
            assert_eq!(
                validate_synthetic_plan(&plan, 1, 2, false),
                Err(PolicyError::StepLimit)
            );
        }

        #[test]
        fn zero_units_overflow_and_excess_denied() {
            let plan = [step(Operation::SyntheticRead, 0)];
            assert_eq!(
                validate_synthetic_plan(&plan, 1, 1, false),
                Err(PolicyError::InvalidUnits)
            );
            let plan = [step(Operation::SyntheticRead, 1), step(Operation::SyntheticCompute, u64::MAX)];
            assert_eq!(
                validate_synthetic_plan(&plan, 2, 1_000_000, false),
                Err(PolicyError::BudgetExceeded)
            );
            let plan = [step(Operation::SyntheticRead, 3), step(Operation::SyntheticCompute, 3)];
            assert_eq!(
                validate_synthetic_plan(&plan, 2, 5, false),
                Err(PolicyError::BudgetExceeded)
            );
        }
    }
}
