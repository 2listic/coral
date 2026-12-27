"""Call the Node translators with the same trees and signatures as the Python tests."""
import json
import subprocess

from orchestrator_cli import BACKENDS, COMMAND
from protocol import Error


def call(operation, *args):
    response = subprocess.run(
        [COMMAND[0], str(BACKENDS / "node/tests/source.mjs")],
        input=json.dumps([operation, *args]), text=True, capture_output=True, check=True, timeout=15,
    )
    reply = json.loads(response.stdout)
    if "error" in reply:
        error = reply["error"]
        raise Error(error["code"], error["message"])
    return reply["result"]


def python_graph(source, registry, target, *, input_orders=None):
    return call("python_graph", source, registry, target, input_orders)


def parse(source, arguments=()):
    return call("parse", source, arguments)


def propose(commands, options, config):
    return call("propose", commands, options, config.tree)


def registered(commands, config, registry):
    return call("registered", commands, config.tree, registry)


def import_source(config, fields, discover):
    targets = {name: vars(value) for name, value in config.targets.items()}
    return call("import_source", {"tree": config.tree, "targets": targets}, fields)
