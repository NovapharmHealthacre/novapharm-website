//! Bounded offline evidence/event reference. No admission, authentication or execution authority.
use std::collections::BTreeMap;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Event {
    pub id: [u8; 16],
    pub timestamp: u64,
    pub digest: [u8; 32],
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum EventError {
    Limit,
    Invalid,
    ConflictingIdentity,
}

/// Deduplicate identical observations and deterministically order by timestamp then ID.
/// Digests are opaque identifiers, not proof of provenance or source rights.
pub fn ordered_events(events: &[Event]) -> Result<Vec<Event>, EventError> {
    if events.len() > 10_000 {
        return Err(EventError::Limit);
    }
    let mut by_id = BTreeMap::new();
    for event in events {
        if event.id == [0; 16] || event.digest == [0; 32] || event.timestamp == 0 {
            return Err(EventError::Invalid);
        }
        if let Some(existing) = by_id.insert(event.id, *event) {
            if existing != *event {
                return Err(EventError::ConflictingIdentity);
            }
        }
    }
    let mut ordered: Vec<Event> = by_id.into_values().collect();
    ordered.sort_unstable_by_key(|event| (event.timestamp, event.id));
    Ok(ordered)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn event(id: u8, time: u64, digest: u8) -> Event {
        Event { id: [id; 16], timestamp: time, digest: [digest; 32] }
    }

    #[test]
    fn ordering_and_exact_duplicates() {
        let a = event(1, 10, 7);
        let b = event(2, 5, 8);
        let c = event(3, 10, 9);
        assert_eq!(ordered_events(&[c, a, b, a]), Ok(vec![b, a, c]));
    }

    #[test]
    fn conflicting_identity_denied() {
        assert_eq!(ordered_events(&[event(1, 10, 7), event(1, 10, 8)]), Err(EventError::ConflictingIdentity));
        assert_eq!(ordered_events(&[event(1, 10, 7), event(1, 11, 7)]), Err(EventError::ConflictingIdentity));
    }

    #[test]
    fn invalid_or_excessive_input_denied() {
        for invalid in [event(0, 1, 1), event(1, 0, 1), event(1, 1, 0)] {
            assert_eq!(ordered_events(&[invalid]), Err(EventError::Invalid));
        }
        assert_eq!(ordered_events(&vec![event(1, 1, 1); 10_001]), Err(EventError::Limit));
        assert_eq!(ordered_events(&[]), Ok(vec![]));
    }
}
