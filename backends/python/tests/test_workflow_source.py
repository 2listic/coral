"""Backend-level translation tests. Input source must never reach an interpreter."""

import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

from orchestrator_cli import BACKEND
from executable_ports import compile_tree
from protocol import Error, check, configuration, describe
from public_registry import public_registry, python_input_orders

if BACKEND == "node":
    from node_source import import_source, parse, propose, python_graph, registered
else:
    from bash_import import parse, propose, registered
    from workflow_source import import_source, python_graph


class SourceTest(unittest.TestCase):
    def setUp(self):
        self.profile = configuration(compile_tree(dict(General={"runs_directory": "/records"}, Hosts={}, Executables={})))
        self.target = "orchestrator::Python"
        number = {"name": "result", "type": "int"}
        arg = {"name": "x", "type": "float"}
        child = {
            "__backend": {"type_matching": "coral-python"},
            "int": {"node_type": "primitive", "inputs": {}, "outputs": {"result": number}},
            "math.square": {"node_type": "function", "inputs": {"x": arg}, "outputs": {"out": arg}},
            "show": {"node_type": "function", "inputs": {"x": arg}, "outputs": {}},
        }
        self.registry = {self.target: {"inputs": {}, "outputs": {}, "value": {"registry": child}}}
        self.orders = {"math.square": ("x",), "show": ("x",)}

    def test_registered_python_calls(self):
        source = "import math as m\nx = m.square(-3)\nshow(x)\nshow(m.square(x=x))"
        draft = python_graph(source, self.registry, self.target, input_orders=self.orders)
        check("workflow-v1", draft, "invalid_workflow")
        child = draft["workflow"]["nodes"]["0"]["workflow"]
        self.assertEqual(len(child["nodes"]), 5)
        self.assertEqual(len(child["edges"]), 4)
        self.assertEqual(child["nodes"]["0"]["value"], "-3")
        self.assertEqual(child["nodes"]["1"]["type"], "math.square")
        self.assertEqual(child["edges"]["1"]["source"], {"node": "1", "port": "out"})

    def test_positional_calls_use_native_signature_even_if_public_ports_are_reordered(self):
        native = {"compute": {
            "type": "compute", "node_type": "function",
            "arguments": [{"name": "second", "port_id": "b", "type": "int"},
                          {"name": "first", "port_id": "a", "type": "int"}],
            "inputs": [1, 0], "outputs": [],
        }}
        orders = python_input_orders(native)
        compute = public_registry(native)["compute"]
        self.registry[self.target]["value"]["registry"]["compute"] = compute
        for order in [("a", "b"), ("b", "a")]:
            compute["inputs"] = {name: compute["inputs"][name] for name in order}
            for source in ["compute(1, 2)", "compute(1, b=2)", "compute(b=2, a=1)"]:
                with self.subTest(order=order, source=source):
                    draft = python_graph(source, self.registry, self.target, input_orders=orders)
                    check("workflow-v1", draft, "invalid_workflow")
                    graph = draft["workflow"]["nodes"]["0"]["workflow"]
                    self.assertEqual({
                        edge["target"]["port"]: graph["nodes"][edge["source"]["node"]]["value"]
                        for edge in graph["edges"].values()
                    }, {"a": "1", "b": "2"})
        with self.assertRaisesRegex(Error, "repeated"):
            python_graph("compute(1, a=2)", self.registry, self.target, input_orders=orders)
        for missing in [None, {"compute": ("a",)}, {"compute": ("a", "a")}, {"compute": ("a", "c")}]:
            with self.subTest(missing=missing), self.assertRaisesRegex(Error, "Use named arguments") as failure:
                python_graph("compute(1, 2)", self.registry, self.target, input_orders=missing)
            self.assertEqual(failure.exception.code, "unsupported_source")
            python_graph("compute(b=2, a=1)", self.registry, self.target, input_orders=missing)

    def test_python_rejects_unsupported_source_without_running_it(self):
        with tempfile.TemporaryDirectory() as root:
            marker = Path(root) / "executed"
            for source in [f"open({str(marker)!r},'w')", "import os\nos.system('id')",
                           "if True: show(1)", "show(missing)", "show()", "x = show(1)",
                           "show(2, 3)", "show(**values)", "show(x=1, x=2)", "show(",
                           "show(1+2)", "show(1)\n" * 129]:
                with self.subTest(source=source), self.assertRaises(Error):
                    python_graph(source, self.registry, self.target, input_orders=self.orders)
            self.assertFalse(marker.exists())

    def test_python_nested_calls_and_incomplete_targets_report_diagnostics(self):
        source = "import math\n" + "math.square(" * 500 + "1" + ")" * 500
        with self.assertRaises(Error) as failure:
            python_graph(source, self.registry, self.target)
        self.assertEqual(failure.exception.code, "unsupported_source")
        for entry in [None, {}, {"value": None}, {"value": {}}, {"value": {"registry": []}}]:
            with self.subTest(entry=entry), self.assertRaises(Error) as failure:
                python_graph("show(1)", {self.target: entry}, self.target)
            self.assertEqual(failure.exception.code, "target_unavailable")

    def test_python_target_must_be_unambiguous(self):
        from protocol import configuration_digest
        target = {"value":{"registry":{"__backend":{"id":"coral-python"}}}}
        config = SimpleNamespace(tree={}, targets={"a": target, "b": target})
        fields = dict(configuration_digest=configuration_digest(config), source="f(3)", language="python")
        with self.assertRaisesRegex(Error, "options.target"):
            import_source(config, fields, lambda: config.targets)

    def test_ssh_proposal_keeps_users_and_paths_separate(self):
        source = ('count="$1"\nssh a@host "cd case && /bin/tool --n $count"\n'
                  "ssh a@host 'cd case && /bin/pwd'\nssh b@host 'cd case && /bin/pwd'\n"
                  "ssh a@host 'cd /work && /bin/pwd'\n/usr/bin/sort 'a b'")
        result = propose(parse(source, ["3"]), {"remote_home": "/home dir", "local_workdir": "/work"}, self.profile)
        edits = result["edits"]
        check("workflow-v1", result["document"], "invalid_workflow")
        self.assertEqual([e["path"][1] for e in edits if e["path"][0] == "Hosts"],
                         ["host", "host_2", "host_3", "local"])
        self.assertEqual(edits[0]["entry"]["directories"]["workdir"]["value"], "/home dir/case")
        self.assertEqual(edits[1]["entry"]["argv"]["4"]["value"], "{config.arg2}")
        self.assertEqual(edits[1]["entry"]["config"]["arg2"]["value"], "3")
        self.assertEqual(len(result["document"]["workflow"]["edges"]), 4)

    def test_ssh_rejects_ambiguous_commands(self):
        for source in ["ssh host 'cd relative && /bin/pwd'", "ssh host 'cd - && /bin/pwd'",
                       "ssh host -c 'cd /work && /bin/pwd'", "ssh -bad 'cd /work && /bin/pwd'",
                       "ssh host 'cd /work; /bin/pwd'", "ssh host 'cd /work && /bin/pwd && /bin/pwd'",
                       "ssh host 'cd /work && /bin/echo $(date)'", "ssh host 'cd /work && /bin/echo $HOME'",
                       "ssh host 'cd /work && /bin/pwd | sort'", "ssh host 'cd /work && relative'",
                       "ssh host 'cd /work && /bin/pwd\n/bin/pwd'", "/bin/pwd"]:
            with self.subTest(source=source), self.assertRaises(Error):
                propose(parse(source), {}, self.profile)

    def pipeline(self, source, argument="Ada's notes.txt", duplicate=False, remote=False):
        copy = dict(kind="General executable", target="local", node_id="Copy", binary="/bin/filter", instance_file_ports=True,
                    argv=["copy", "{input:src}", "{output:dst}", "{config.n}"], config={"n": "2"})
        combine = dict(kind="General executable", target="local", node_id="Combine", binary="/bin/filter",
                       argv=["combine", "{inputs.a}", "{inputs.b}", "{outputs.out}"],
                       inputs={"a": {"type": "file"}, "b": {"type": "file"}},
                       outputs={"out": {"type": "file", "path": "result.txt"}})
        programs = {"Copy": copy, "Combine": combine}
        if duplicate:
            programs["Second"] = dict(copy, node_id="Second")
        host = dict(root="/work", directories=dict(workdir="/work", rundir="/jobs"), connection="SSH" if remote else "Local")
        if remote:
            host["address"] = "remote"
        config = configuration(compile_tree(dict(General={"runs_directory": "/records"}, Hosts={"local": host},
                                                 Executables=programs)))
        registry = public_registry(describe(config, {key: {} for key in config.targets}))
        return registered(parse(source, [argument]), config, registry)

    def test_file_dependencies_and_literals(self):
        result = self.pipeline('set -euo pipefail\nscan="$1"\nfilter copy "$scan" "left branch" 7\n'
                               'filter copy "$scan" right 9 # sibling\n/bin/filter combine "left branch" right result.txt')
        self.assertEqual(result["inputs"], ["Ada's notes.txt"])
        self.assertEqual(result["outputs"], ["left branch", "right", "result.txt"])
        check("workflow-v1", result["document"], "invalid_workflow")
        graph = result["document"]["workflow"]
        self.assertEqual(len(graph["nodes"]), 7)
        self.assertEqual(len(graph["edges"]), 7)
        self.assertEqual(graph["nodes"]["0"]["configuration"], {"n": "7"})
        for edge in graph["edges"].values():
            self.assertLess(graph["nodes"][edge["source"]["node"]]["position"]["x"],
                            graph["nodes"][edge["target"]["node"]]["position"]["x"])
        literal = "a'b$(false);$HOME *"
        self.assertEqual(self.pipeline('filter copy "$1" out 1', literal)["inputs"], [literal])

    def test_rejects_unsupported_pipelines(self):
        for source in ["filter copy data temp 1 | cat", "filter copy data temp 1 >out",
                       "filter copy data temp 1; echo more", 'filter copy "$HOME" temp 1',
                       'filter copy "${scan:-default}" temp 1', 'filter copy "$(date)" temp 1',
                       "filter copy *.csv temp 1", "filter copy 'oops temp 1", "filter copy data ../temp 1",
                       "filter copy data data 1", "filter copy a out 1\nfilter copy b out 2",
                       "filter copy data out 1\nfilter copy other data 2", "filter combine data a wrong-output",
                       "filter unknown data temp 1", 'filter copy data out "$2"']:
            with self.subTest(source=source), self.assertRaises(Error):
                self.pipeline(source)
        with self.assertRaisesRegex(Error, "ambiguous"):
            self.pipeline("filter copy a b 2", duplicate=True)
        with self.assertRaisesRegex(Error, "no matching"):
            self.pipeline("filter copy a b 2", remote=True)
        with self.assertRaisesRegex(Error, "exceeds"):
            parse('x="12345678"\n' + 'x="$x$x"\n' * 20 + 'filter copy "$x" out 1')
