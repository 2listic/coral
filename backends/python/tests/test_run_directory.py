"""Exercise run directories independently of the backend profile parser."""

import base64
import runpy
import subprocess
import tempfile
import unittest
from dataclasses import replace
from pathlib import Path

from protocol import Error, configuration, describe, leaf, read, write

from orchestrator_cli import COMMAND
from test_orchestrator import CLI, file_edge, file_node, fixture_file_ports

backend = runpy.run_path(str(CLI))


class RunDirectoryTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="orchestrator-run-root-")
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name).resolve()

    def run_worker(self, run):
        process = subprocess.run(
            [*COMMAND, "_worker", str(run)],
            capture_output=True,
            text=True,
            timeout=12,
            check=False,
        )
        result = backend["status"](run)
        self.assertEqual(process.returncode, 0, (process.stderr, result))
        self.assertEqual(result["state"], "succeeded")
        return result

    def test_group_status_for_nested_and_replayed_runs(self):
        def group(qid, nodes, kind="coral::Network"):
            return {
                "type": kind, "node_type": "network", "qualified_id": qid,
                "value": {"workflow": {"nodes": nodes, "edges": {}}},
            }

        run = backend["allocate_run"](self.root)
        network = {"workflow": {"nodes": {
            "9": group("iheart", {
                "0": group("simulator", {
                    "4": {"type": "orchestrator::LifeX", "qualified_id": "heart"},
                }),
                "1": {"type": "orchestrator::Filter", "qualified_id": "filter"},
                "2": {"type": "orchestrator::LocalFile", "qualified_id": "input"},
            }),
            "8": group("native", {"0": group("opaque", {
                "1": {"type": "coral::Action", "qualified_id": "native-action"},
            })}, kind="orchestrator::CORAL"),
        }, "edges": {}}}
        write(run / "network.json", network)
        write(run / "backend.config.json", {})
        (run / "effective").mkdir()
        snapshot = {
            "stages": {qid: {"qid": qid} for qid in ("heart", "filter", "native")},
            "evaluated": ["input"],
        }
        snapshot["groups"] = list(backend["workflow_group_members"](network))
        write(run / "plan.json", snapshot)
        write(run / "state.json", {"run_id": run.name, "state": "running"})
        (run / "status" / "native-action.running").touch()
        for qid in snapshot["stages"]:
            (run / qid).mkdir()
            (run / "effective" / qid).mkdir()

        def record(qid, state, **fields):
            write(run / qid / "state.json", {
                "qualified_id": qid, "state": state, **fields,
            })

        def phases():
            nodes = backend["public_status"](backend["status"](run))["nodes"]
            self.assertNotIn("opaque", nodes)
            return tuple(nodes[qid]["state"] for qid in ("iheart", "simulator"))

        self.assertEqual(phases(), ("queued", "queued"))
        record("heart", "running")
        self.assertEqual(phases(), ("running", "running"))
        record("heart", "succeeded", reused=True)
        self.assertEqual(phases(), ("running", "succeeded"))
        record("filter", "cancelled")
        self.assertEqual(phases(), ("cancelled", "succeeded"))
        error = {"code": "missing_input", "message": "Missing file", "qualified_id": "input"}
        record("heart", "running")
        record("filter", "failed", error=error)
        self.assertEqual(phases(), ("failed", "running"))
        self.assertEqual(backend["status"](run)["nodes"]["iheart"]["error"], error)

        for qid in snapshot["stages"]:
            record(qid, "succeeded", reused=True)
        write(run / "state.json", {"run_id": run.name, "state": "succeeded"})
        self.assertEqual(phases(), ("succeeded", "succeeded"))
        with self.assertRaisesRegex(Error, "no recorded replay context"):
            backend["new_replay"](run)

    def run_graph(self, *, separate):
        producer = self.root / "produce"
        producer.write_text(
            '#!/bin/sh\nset -eu\ntest "$PWD" = "$3"\ncp -- "$1" "$2"\n'
            'printf "produced\\n"\n'
        )
        consumer = self.root / "consume"
        consumer.write_text(
            '#!/bin/sh\nset -eu\ntest "$PWD" = "$4"\n'
            'test -d "$3"\ntest -d "$5"\ncp -- "$1" "$2"\n'
        )
        workflow_directory = self.root / "workflow"
        workflow_directory.mkdir()
        producer_workdir = self.root / "producer"
        producer_workdir.mkdir()
        (producer_workdir / "source.txt").write_text("input\n")
        consumer_workdir = self.root / "consumer"

        tree = {
            "General": {"runs_directory": leaf(str(self.root / "records"), "[Anything]", "")},
            "Hosts": {},
            "Executables": {},
        }
        for name, binary, workdir, arguments in (
            ("Producer", producer, producer_workdir,
             ["{input:source.txt}", "{output:linked.txt}", "{rundir}"]),
            ("Consumer", consumer, consumer_workdir,
             ["{input:linked.txt}", "{output:permanent.txt}", "{workdir}", "{rundir}", "{workflowdir}"]),
        ):
            binary.chmod(0o700)
            tree["Hosts"][name] = {"connection": leaf("Local", "", ""), "root": leaf(str(workdir), "", ""),
                "directories": {
                key: leaf(str(workdir), "[Anything]", "") for key in ("workdir", "rundir")
            }}
            tree["Executables"][name] = {
                "kind": leaf("General executable", "[Anything]", ""),
                "target": leaf(name, "[Anything]", ""),
                "node_id": leaf(name, "[Anything]", ""),
                "binary": leaf(str(binary), "[Anything]", ""),
                "instance_file_ports": leaf("true", "[Bool]", ""),
                "dependency_ports": leaf("true", "[Bool]", ""),
                "argv": {
                    str(index): leaf(argument, "[Anything]", "")
                    for index, argument in enumerate(arguments)
                },
            }
        config = configuration(tree)
        config.targets = {
            key: replace(
                target,
                run_directory=str(self.root / f"{target.name}-runs") if separate else "",
                workflow_directory=str(workflow_directory),
            )
            for key, target in config.targets.items()
        }
        registry = describe(config, {key: {} for key in config.targets})
        network = {
            "backend": {"id": "orchestrator"},
            "workflow": {
                "nodes": {
                    "0": {"type": "orchestrator::Producer"},
                    "1": file_node("source.txt", input_file=True, kind="LocalFile"),
                    "2": file_node(
                        "linked.txt", input_file=True, output_file=True,
                        location="rundir", kind="LocalFile",
                    ),
                    "3": {
                        "type": "orchestrator::Consumer",
                        "configuration": {"run_policy": leaf("if_missing", "[Anything]", "")},
                    },
                    "4": file_node("permanent.txt", output_file=True, kind="LocalFile"),
                },
                "edges": {
                    "0": file_edge(1, 0, produced=False),
                    "1": file_edge(0, 2, produced=True),
                    "2": file_edge(2, 3, produced=False),
                    "3": file_edge(3, 4, produced=True),
                },
            },
        }
        graph = network["workflow"]
        graph["nodes"], graph["edges"] = fixture_file_ports(graph["nodes"], graph["edges"], tree)
        prepared = backend["preparation"](network, config, registry)
        run = backend["new_run"](config, prepared)
        return run, self.run_worker(run)

    def test_distinct_run_roots_follow_the_producer_and_keep_permanent_outputs(self):
        run, result = self.run_graph(separate=True)
        producer = self.root / "Producer-runs" / run.name / "0"
        consumer = self.root / "Consumer-runs" / run.name / "3"
        permanent = self.root / "consumer" / "permanent.txt"
        self.assertEqual(result["nodes"]["0"]["directory"], str(producer))
        self.assertEqual(result["nodes"]["3"]["directory"], str(consumer))
        self.assertEqual(result["nodes"]["3"]["argv"][1], str(producer / "linked.txt"))
        self.assertEqual(permanent.read_text(), "input\n")
        self.assertFalse((self.root / "producer" / run.name).exists())

        reports = backend["inspect_run"](run, "outputs")["outputs"]
        self.assertEqual(reports, {"0": ["linked.txt"], "3": [str(permanent)]})
        self.assertEqual(backend["inspect_run"](run, "logs")["logs"]["0"], "produced\n")
        rundir_artifact = backend["artifact"](run, "0", "linked.txt", 0)
        permanent_artifact = backend["artifact"](run, "3", str(permanent), 0)
        for artifact in (rundir_artifact, permanent_artifact):
            self.assertEqual(base64.b64decode(artifact["data"]), b"input\n")

        replay = backend["new_replay"](run)
        replayed = self.run_worker(replay)
        self.assertEqual(replayed["source_run_id"], run.name)
        self.assertEqual(
            replayed["nodes"]["0"]["directory"],
            str(self.root / "Producer-runs" / replay.name / "0"),
        )
        self.assertTrue(replayed["nodes"]["3"]["reused"])

    def test_replay_rejects_snapshots_without_run_roots(self):
        run, _ = self.run_graph(separate=False)
        snapshot = read(run / "plan.json")
        for stage in snapshot["stages"].values():
            stage["target"].pop("run_directory")
            for field in ("inputs", "outputs"):
                for binding in stage[field].values():
                    binding.pop("producer_run_root")
                    if binding["target"] is not None:
                        binding["target"].pop("run_directory")
        write(run / "plan.json", snapshot)

        with self.assertRaisesRegex(Error, "missing its run directory") as failure:
            backend["new_replay"](run)
        self.assertEqual(failure.exception.code, "replay_unavailable")
