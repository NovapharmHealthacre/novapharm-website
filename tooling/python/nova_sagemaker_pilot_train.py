"""Synthetic pilot only. SageMaker runs this container with the train argument."""
import json
import sys
from pathlib import Path
from nova_synthetic_training_baseline import train_synthetic_baseline

def write_pilot_artifacts(output_dir):
    output = Path(output_dir)
    output.mkdir(parents=True, exist_ok=True)
    result = train_synthetic_baseline()
    if result["status"] != "synthetic_cpu_baseline_passed":
        raise RuntimeError("synthetic acceptance failed")
    model = {"schema":1,"kind":"linear-regression","data_class":"synthetic",
             "feature_order":["intercept","a","b"],"weights":result["weights"],
             "clinical_validation":False,"production_approved":False}
    for name, value in (("model.json",model),("evaluation.json",result)):
        path = output / name
        with path.open("x",encoding="utf-8") as handle:
            json.dump(value,handle,sort_keys=True,allow_nan=False)
            handle.write("\n")
    return result

if __name__ == "__main__":
    if sys.argv[1:] != ["train"]:
        raise SystemExit("expected exactly the SageMaker train argument")
    print(json.dumps(write_pilot_artifacts("/opt/ml/model"),sort_keys=True))
