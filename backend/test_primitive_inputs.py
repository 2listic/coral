"""Resolve primitive value ports and delegated stage inputs from saved workflows."""

import unittest
from copy import deepcopy

from canonical_workflow import resolve
from parameter_files import lower_coral_values, parameter_handle
from protocol import Error, check, identify, native_graph
from public_registry import public_registry

PRIMITIVE = {"type": "int", "node_type": "elementary_constructor", "arguments": [{"port_id": "result", "name": "result", "type": "int", "connection_type": "output"}], "inputs": [], "outputs": [0]}
CHILD_REGISTRY = {"int": PRIMITIVE}
REGISTRY = {
    "__backend": {"id": "test"},
    "int": PRIMITIVE,
    "Stage": {"type": "Stage", "node_type": "void_function", "arguments": [], "inputs": [], "outputs": [],
              "workflow_inputs": True, "value": {"registry": CHILD_REGISTRY}},
}
SIGNATURE = public_registry({"int": PRIMITIVE})["int"]
SIGNATURE = {"inputs": SIGNATURE["inputs"], "outputs": SIGNATURE["outputs"]}
VALUE_HANDLE = parameter_handle(["value"], "input")


def literal(value, **fields):
    return {"kind": "registered", "type": "int", "value": value, **fields}


def edge(source, target, port):
    return {"source": {"node": source, "port": "result"}, "target": {"node": target, "port": port}}


def document(nodes, edges):
    return {
        "version": 1, "registry": "root",
        "registries": {"root": {"int": SIGNATURE, "Stage": {"inputs": {}, "outputs": {}}},
                       "coral": {"int": SIGNATURE}},
        "workflow": {"nodes": nodes, "edges": edges},
    }


def stage(inputs=None, edges=None):
    return {
        "kind": "delegated", "type": "Stage", "registry": "coral",
        "workflow": {"nodes": {"3": literal(2), "4": literal(5)}, "edges": edges or {}},
        **({"inputs": inputs} if inputs is not None else {}),
    }


class PrimitiveValuePortTest(unittest.TestCase):
    def test_discovery_publishes_the_value_input(self):
        self.assertEqual(SIGNATURE["inputs"], {
            "value": {"name": "value", "type": "int", "configuration_path": ["value"]},
        })

    def test_delegated_discovery_publishes_child_only_primitive(self):
        registry = deepcopy(REGISTRY)
        child = registry["Stage"]["value"]["registry"]
        child["unsigned int"] = {**PRIMITIVE, "type": "unsigned int", "value": "0",
                                 "arguments": [{**PRIMITIVE["arguments"][0], "type": "unsigned int"}]}
        published = public_registry(registry)
        self.assertNotIn("unsigned int", published)
        literal = published["Stage"]["value"]["registry"]["unsigned int"]
        self.assertEqual(literal["inputs"]["value"], {
            "name": "value", "type": "unsigned int", "configuration_path": ["value"],
        })
        self.assertEqual(literal["outputs"]["result"]["type"], "unsigned int")
        self.assertEqual(child["unsigned int"]["inputs"], [])

    def test_saved_signatures_cannot_create_or_retype_live_ports(self):
        saved = deepcopy(document({"0": literal(4), "1": literal(2)}, {"0": edge("0", "1", "value")}))
        output = saved["registries"]["root"]["int"]["outputs"]["result"]
        output["name"] = "A label from another installation"
        resolve(saved, REGISTRY)
        output["type"] = "double"
        with self.assertRaisesRegex(Error, "Incompatible outputs port result"):
            resolve(saved, REGISTRY)

        output["type"] = "int"
        registry = deepcopy(REGISTRY)
        registry["int"]["arguments"][0]["port_id"] = "self"
        with self.assertRaisesRegex(Error, "Incompatible outputs port result"):
            resolve(saved, registry)
        public = public_registry(registry)["int"]
        self.assertNotIn("type", public)
        self.assertEqual(list(public["outputs"]), ["self"])

    def test_a_connection_to_the_value_port_binds_the_configuration_leaf(self):
        network, _ = resolve(document({"0": literal(4), "1": literal(2)}, {"0": edge("0", "1", "value")}), REGISTRY)
        workflow = network["workflow"]
        self.assertEqual(workflow["edges"]["0"], {"source": 0, "source_output": 0, "target": 1,
                                                  "target_handle": VALUE_HANDLE})
        self.assertEqual(workflow["nodes"]["1"]["configuration_exposures"]["exposures"],
                         [{"path": ["value"], "type": "int", "input": True, "output": False}])
        self.assertNotIn("configuration_exposures", workflow["nodes"]["0"])

    def test_materialize_delegated_value_with_inline_fallback(self):
        child = stage(edges={"0": edge("4", "3", "value")})
        network, _ = resolve(document({"0": child}, {}), REGISTRY)
        inner = network["workflow"]["nodes"]["0"]["value"]
        workflow = inner["workflow"]
        workflow["nodes"]["5"] = {"type": "Consumer"}
        workflow["edges"]["1"] = {"source": 3, "source_output": 0, "target": 5, "target_input": 0}
        identify(inner, "0_", set())
        lower_coral_values(workflow, CHILD_REGISTRY, {})
        check("network-execution", inner, "invalid_network")
        self.assertEqual(workflow["edges"], {
            "1": {"source": 4, "source_output": 0, "target": 5, "target_input": 0},
        })
        self.assertEqual(workflow["nodes"]["4"]["value"], "5")

    def test_ordinary_function_output_cannot_supply_a_configuration_input(self):
        child = stage(edges={"0": edge("4", "3", "value")})
        network, _ = resolve(document({"0": child}, {}), REGISTRY)
        inner = network["workflow"]["nodes"]["0"]["value"]
        identify(inner, "0_", set())
        inner["workflow"]["nodes"]["4"] = {"type": "F", "qualified_id": "0_4"}
        registry = {**CHILD_REGISTRY, "F": {**PRIMITIVE, "type": "F", "node_type": "function"}}
        with self.assertRaisesRegex(Error, "requires a literal"):
            lower_coral_values(inner["workflow"], registry, {})

    def test_a_saved_value_exposure_is_rejected(self):
        exposures = {"exposures": [{"path": ["value"], "type": "int", "input": True, "output": False}]}
        with self.assertRaises(Error):
            resolve(document({"0": literal(4, configuration_exposures=exposures)}, {}), REGISTRY)

    def test_a_connection_to_the_former_exposure_is_rejected(self):
        saved = document({"0": literal(4), "1": literal(2)}, {"0": edge("0", "1", VALUE_HANDLE)})
        with self.assertRaises(Error):
            resolve(saved, REGISTRY)


class NativeTypeTest(unittest.TestCase):
    def test_type_metadata_is_available_but_not_executable(self):
        for kind in ("abstract", "output_only"):
            with self.subTest(kind=kind):
                registry = {"T": {"type": "T", "node_type": kind, "inputs": [], "outputs": [],
                                  "arguments": [], "bases": ["Base"]}}
                entry = public_registry(registry)["T"]
                self.assertTrue(entry["hidden"])
                self.assertEqual(entry["bases"], ["Base"])
                self.assertNotIn("hidden", registry["T"])
                workflow = {"nodes": {"0": {"type": "T", "qualified_id": "result"}}, "edges": {}}
                with self.assertRaisesRegex(Error, "no constructor"):
                    native_graph({"workflow": workflow}, registry)


class MutableReferenceTest(unittest.TestCase):
    def test_only_the_input_requires_an_edge(self):
        argument = {"port_id": "counter", "type": "int", "name": "counter", "connection_type": "pass_through"}
        registry = {**CHILD_REGISTRY, "bump": {"type": "bump", "node_type": "void_function",
                                              "arguments": [argument], "inputs": [0], "outputs": [0]}}
        entry = public_registry(registry)["bump"]
        self.assertEqual(entry["inputs"]["counter"]["min_connections"], 1)
        self.assertNotIn("min_connections", entry["outputs"]["counter"])
        self.assertEqual(entry["outputs"]["counter"]["passthrough_input"], "counter")
        self.assertNotIn("min_connections", argument)
        workflow = {"nodes": {"0": {"type": "int", "qualified_id": "input", "value": "21"},
                              "1": {"type": "bump", "qualified_id": "change"}}, "edges": {}}
        with self.assertRaisesRegex(Error, "counter requires"):
            native_graph({"workflow": workflow}, registry)
        workflow["edges"]["0"] = {"source": 0, "source_output": 0, "target": 1, "target_input": 0}
        native_graph({"workflow": workflow}, registry)


class DelegatedStageInputTest(unittest.TestCase):
    def test_a_stage_input_forwards_to_the_bound_child_value(self):
        saved = document({"0": literal(4), "1": stage({"refinements": {"node": "3", "port": "value"}})},
                         {"0": edge("0", "1", "refinements")})
        network, _ = resolve(saved, REGISTRY)
        workflow = network["workflow"]
        self.assertEqual(workflow["edges"]["0"]["target_handle"], parameter_handle(["$workflow", "3", "value"], "input"))
        child = workflow["nodes"]["1"]["value"]["workflow"]["nodes"]
        self.assertEqual(child["3"]["configuration_exposures"]["exposures"][0]["path"], ["value"])
        self.assertNotIn("configuration_exposures", child["4"])

    def test_a_connection_to_an_unbound_child_input_is_rejected(self):
        handle = parameter_handle(["$workflow", "4", "value"], "input")
        saved = document({"0": literal(4), "1": stage({"refinements": {"node": "3", "port": "value"}})},
                         {"0": edge("0", "1", handle)})
        with self.assertRaises(Error):
            resolve(saved, REGISTRY)

    def test_a_stage_input_connected_inside_the_stage_is_rejected(self):
        inner = {"0": edge("4", "3", "value")}
        saved = document({"1": stage({"refinements": {"node": "3", "port": "value"}}, inner)}, {})
        with self.assertRaisesRegex(Error, "connected inside the stage"):
            resolve(saved, REGISTRY)

    def test_a_stage_input_must_bind_a_configuration_input(self):
        saved = document({"1": stage({"refinements": {"node": "3", "port": "result"}})}, {})
        with self.assertRaises(Error):
            resolve(saved, REGISTRY)

    def test_a_stage_without_workflow_inputs_binds_none(self):
        registry = deepcopy(REGISTRY)
        del registry["Stage"]["workflow_inputs"]
        saved = document({"1": stage({"refinements": {"node": "3", "port": "value"}})}, {})
        with self.assertRaisesRegex(Error, "does not expose child inputs"):
            resolve(saved, registry)


if __name__ == "__main__":
    unittest.main()
