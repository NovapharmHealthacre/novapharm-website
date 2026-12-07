"""Opt-in installed CPU framework parity against the existing backprop reference."""
import argparse
import json
import math
from importlib.metadata import version
from learning import backprop

CASES = ((.7, .3, .4, .2), (-.8, .6, -.4, .1), (0., .5, .5, -.2))


def check(actual, expected):
    if len(actual) != len(expected) or any(not math.isfinite(a) or not math.isclose(a, b, rel_tol=1e-10, abs_tol=1e-12) for a, b in zip(actual, expected)):
        raise RuntimeError('framework parity failed')


def qualify(engine, expected_version):
    if version(engine) != expected_version:
        raise RuntimeError('unapproved installed version')
    if engine == 'torch':
        import torch
        for x, w, v, target in CASES:
            p = torch.tensor([w, v], dtype=torch.float64, device='cpu', requires_grad=True)
            loss = .5 * (p[1] * torch.tanh(p[0]*x) - target)**2
            loss.backward()
            ref, grads = backprop(x, w, v, target)
            check([loss.item(), *p.grad.tolist()], [ref, *grads])
    elif engine == 'jax':
        import jax
        jax.config.update('jax_enable_x64', True)
        import jax.numpy as jnp
        with jax.default_device(jax.devices('cpu')[0]):
            for x, w, v, target in CASES:
                def loss(p):
                    return .5 * (p[1] * jnp.tanh(p[0]*x) - target)**2
                value, grad = jax.value_and_grad(loss)(jnp.array([w, v], dtype=jnp.float64))
                ref, grads = backprop(x, w, v, target)
                check([float(value), *map(float, grad)], [ref, *grads])
    else:
        raise ValueError('unsupported engine')
    print(json.dumps({'engine': engine, 'version': expected_version, 'cases': len(CASES), 'backend': 'cpu', 'productionAccepted': False, 'status': 'passed'}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('engine', choices=['torch', 'jax'])
    parser.add_argument('--version', required=True)
    args = parser.parse_args()
    qualify(args.engine, args.version)
