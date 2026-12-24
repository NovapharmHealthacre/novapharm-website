"""Local synthetic-only execution boundary. No network, credentials or persistence."""
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from integrated import (pharmaceutical, cpu_reference, model_lifecycle,
                        transformer_reference, quantum_learning, chemistry, quantum_benchmark)
from quantum_models import vqe_grid, qft_resources
from learning import alignment_score

OPERATIONS = {
    'pharmaceutical.reference': pharmaceutical,
    'cpu.matrix.reference': cpu_reference,
    'model.lifecycle.reference': model_lifecycle,
    'transformer.reference': transformer_reference,
    'quantum.learning.reference': quantum_learning,
    'quantum.chemistry.reference': chemistry,
    'quantum.benchmark.reference': quantum_benchmark,
    'quantum.vqe.reference': vqe_grid,
    'quantum.resources.reference': lambda: qft_resources(4),
    'biology.alignment.reference': lambda: alignment_score('ACGT','AGT'),
}


def execute(request):
    if type(request) is not dict or set(request)!={'schema','operation','mode'} or type(request['schema']) is not int or request['schema']!=1 or request['mode']!='synthetic-reference' or type(request['operation']) is not str or request['operation'] not in OPERATIONS:
        raise ValueError('unsupported request')
    return {'schema':1,'operation':request['operation'],'mode':'synthetic-reference',
            'production_accepted':False,'result':OPERATIONS[request['operation']]()}


def main():
    try:
        data=sys.stdin.buffer.read(4097)
        if len(data)>4096:
            raise ValueError('request too large')
        response=execute(json.loads(data))
        print(json.dumps(response,allow_nan=False,separators=(',',':')))
    except (ValueError,TypeError,UnicodeError):
        print('{"error":"invalid_request"}',file=sys.stderr)
        return 2
    return 0


if __name__=='__main__':
    sys.exit(main())
