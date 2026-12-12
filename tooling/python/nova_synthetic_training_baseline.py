"""Deterministic CPU-only synthetic NOVA training baseline. No AWS or external data."""
import json
import math

def samples(seed, count):
    state = seed
    def uniform():
        nonlocal state
        state = (1664525 * state + 1013904223) % (2**32)
        return state / (2**32)
    result = []
    for _ in range(count):
        a, b = 2*uniform()-1, 2*uniform()-1
        y = 0.7 + 1.8*a - 0.9*b + 0.08*uniform()-0.04
        result.append((a,b,y))
    return result

def mse(rows, weights):
    return sum((weights[0]+weights[1]*a+weights[2]*b-y)**2
               for a,b,y in rows)/len(rows)

def train_synthetic_baseline():
    train, test = samples(31415,256), samples(27182,128)
    weights = [0.0,0.0,0.0]
    baseline = [sum(y for _,_,y in train)/len(train),0.0,0.0]
    for _ in range(250):
        gradients = [0.0,0.0,0.0]
        for a,b,y in train:
            error = weights[0]+weights[1]*a+weights[2]*b-y
            for j,x in enumerate((1.0,a,b)):
                gradients[j] += 2*error*x/len(train)
        weights = [w-0.08*g for w,g in zip(weights,gradients)]
    heldout, baseline_error = mse(test,weights), mse(test,baseline)
    assert all(math.isfinite(w) for w in weights)
    assert heldout < 0.002 and heldout < 0.01*baseline_error
    return {"status":"synthetic_cpu_baseline_passed",
            "training_rows":len(train),"heldout_rows":len(test),"epochs":250,
            "weights":[round(w,8) for w in weights],
            "heldout_mse":round(heldout,8),"baseline_heldout_mse":round(baseline_error,8),
            "actual_weight_updates":True,"clinical_validation":False,
            "ergo_invoked":False,"aws_training_job_created":False}

if __name__ == "__main__":
    print(json.dumps(train_synthetic_baseline(),sort_keys=True))
