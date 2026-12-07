"""Validate the supplemental programme without changing parent milestone status."""
import json
from pathlib import Path

root = Path(__file__).resolve().parents[2]
data = json.loads((root / "nova-core/science/programme-v2.json").read_text())
parent = json.loads((root / data["parent"]).read_text())
ids = {item["id"] for item in parent["milestones"]}
assert len(ids) == 120
assert [d["id"] for d in data["departments"]] == [f"D{i:02}" for i in range(1, 21)]
assert [q["id"] for q in data["quantum"]] == [f"Q{i:02}" for i in range(1, 21)]
assert all(d["parents"] and set(d["parents"]) <= ids for d in data["departments"])
assert all(q["parent"] in ids for q in data["quantum"])
assert len(data["engines"]) == 8 and len(data["quantumApplications"]) == 9
assert len(data["phases"]) == 6
assert sum(v for v in data["workloadAllocation"].values() if type(v) is int) == 100
assert "Q#" in data["technology"]["conditional"]
assert all(set(parent["technology"][k]) <= set(data["technology"][k]) for k in ("foundation", "conditional", "frameworks"))
assert data["productionAccepted"] is False
assert all(item["productionAccepted"] is False for item in data["departments"] + data["quantum"])
assert data["constraints"]["monthlyAwsCeilingUsd"] == 30
assert data["constraints"]["protectedReferences"] == [1467, 495]
assert data["constraints"]["independentReviewRequired"] is True
assert all(data["constraints"][k] is False for k in ("hardwareQuantum", "paidInference", "productionDeployment"))
print("Programme register: 20 departments, 20 quantum submilestones, valid parent mapping; no acceptance promoted.")

audit = json.loads((root / "nova-core/science/evidence-v3.json").read_text())
assert [m["id"] for m in audit["parent"]] == [m["id"] for m in parent["milestones"]]
for old, new in zip(parent["milestones"], audit["parent"]):
    assert all(old[k] == new[k] for k in ("id", "state", "productionAccepted", "workPackage", "relatedPrs"))
for category, mapping in (("departments", "parents"), ("quantum", "parent")):
    assert len(audit[category]) == len(data[category])
    for old, new in zip(data[category], audit[category]):
        assert all(old[k] == new[k] for k in ("id", "state", "productionAccepted", mapping))
assert audit["constraints"] == data["constraints"]
print("V3 evidence snapshot: parent, department and quantum states preserved.")

# V3.1 comprehensive evidence register and V3.2 observations are additive.
v31 = json.loads((root / "nova-core/science/evidence-v31.json").read_text())
assert len(v31["milestones"]) == 120
assert [m["id"] for m in v31["milestones"]] == [m["id"] for m in parent["milestones"]]
for old, new in zip(parent["milestones"], v31["milestones"]):
    assert all(old[k] == new[k] for k in ("id", "title", "state", "productionAccepted", "workPackage", "relatedPrs"))
    assert new["evidence"] is None or isinstance(new["evidence"], str) and new["evidence"]
    assert isinstance(new["remaining"], str) and new["remaining"]
for category, mapping in (("departments", "parents"), ("quantum", "parent")):
    assert len(v31[category]) == 20
    for old, new in zip(data[category], v31[category]):
        assert all(old[k] == new[k] for k in ("id", "state", "productionAccepted", mapping))
assert v31["constraints"] == data["constraints"]
v32 = json.loads((root / "nova-core/science/evidence-v32.json").read_text())
assert v32["productionAccepted"] is False
assert v32["priorEvidence"] == "nova-core/science/evidence-v31.json"
assert len({x["id"] for x in v32["observations"]}) == len(v32["observations"])
assert all(x["id"] in ids and isinstance(x["evidence"], str) and x["evidence"] for x in v32["observations"])
print("V3.1/V3.2 evidence: 120 parent, 20 department and 20 quantum records preserved; additive observations only.")

v33 = json.loads((root / "nova-core/science/evidence-v33.json").read_text())
assert v33["productionAccepted"] is False
assert v33["priorEvidence"] == "nova-core/science/evidence-v31.json"
assert len({x["id"] for x in v33["observations"]}) == len(v33["observations"])
assert all(x["id"] in ids and type(x["job"]) is int and x["job"] > 0
           and isinstance(x["evidence"], str) and x["evidence"]
           and isinstance(x["remaining"], str) and x["remaining"] for x in v33["observations"])
covered = {x["id"] for x in v31["milestones"] if x["evidence"]} | {x["id"] for x in v33["observations"]}
assert v33["coverage"] == {
    "parent": 120, "withBoundedObservations": len(covered),
    "withoutBoundedObservations": 120-len(covered),
    "authoritativeSourceCandidates": sum(x["state"]=="source-candidate" for x in parent["milestones"]),
    "unreconciled": sum(x["state"]=="unreconciled" for x in parent["milestones"]),
}
print("V3.3: evidence coverage recomputed without promoting acceptance.")

v36 = json.loads((root / "nova-core/science/evidence-v36.json").read_text())
assert v36["productionAccepted"] is False
assert v36["priorEvidence"] == "nova-core/science/evidence-v33.json"
assert len({x["id"] for x in v36["observations"]}) == len(v36["observations"])
assert all(x["id"] in ids and x["type"] == "dependency-readiness-only"
           and type(x["job"]) is int and x["job"] > 0
           and x["slugs"] and set(x["slugs"]) <= set(parent["modules"])
           and x["evidence"] and x["remaining"] for x in v36["observations"])
readiness_ids = {x["id"] for x in v36["observations"]}
assert v36["coverage"] == {"parent":120, "priorBoundedObservations":len(covered),
    "additionalReadinessOnly":len(readiness_ids-covered),
    "withAnyObservation":len(covered|readiness_ids),
    "withoutObservation":120-len(covered|readiness_ids)}
print("V3.6: dependency-readiness observations validated; original acceptance states unchanged.")

v37 = json.loads((root / "nova-core/science/evidence-v37.json").read_text())
assert v37["productionAccepted"] is False
assert v37["prior"] == "nova-core/science/evidence-v36.json"
local_ids = {x["id"] for x in v37["localFrameworkObservations"]}
assert local_ids == {"NPI-041", "NPI-042"}
assert all(x["productionAccepted"] is False and x["cases"] == 3
           for x in v37["localFrameworkObservations"])
assert not local_ids & (covered | readiness_ids)
all_observed = covered | readiness_ids | local_ids
assert {x["id"] for x in v37["gaps"]} == ids - all_observed
assert len(v37["gaps"]) == len(ids - all_observed)
assert all(x["state"] == "not-observed" and x["requiredEvidence"] for x in v37["gaps"])
assert v37["coverage"] == {"parent":120, "previousBounded":len(covered),
    "readinessOnly":len(readiness_ids-covered), "additionalLocalFramework":len(local_ids),
    "anyObservation":len(all_observed), "withoutObservation":120-len(all_observed)}
print("V3.7: local framework observations and outstanding gap register validated; no acceptance promoted.")

v38 = json.loads((root / "nova-core/science/evidence-v38.json").read_text())
assert v38["productionAccepted"] is False
assert v38["prior"] == "nova-core/science/evidence-v37.json"
interop_ids = {x["id"] for x in v38["observations"]}
assert interop_ids == {"NPI-025", "NPI-026", "NPI-061"}
assert not interop_ids & all_observed
assert all(x["productionAccepted"] is False and x["fixedChecks"] == 9
           and x["expected"] == 1001000 for x in v38["observations"])
observed_v38 = all_observed | interop_ids
assert {x["id"] for x in v38["gaps"]} == ids - observed_v38
assert len(v38["gaps"]) == len(ids - observed_v38)
assert v38["coverage"] == {"parent":120, "priorAnyObservation":len(all_observed),
    "additionalCrossLanguage":len(interop_ids), "anyObservation":len(observed_v38),
    "withoutObservation":120-len(observed_v38)}
print("V3.8: cross-language observations and gap inventory validated; no acceptance promoted.")
