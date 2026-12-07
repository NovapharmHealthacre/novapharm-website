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
