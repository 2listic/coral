"""Regression tests for structured installation profiles."""

import json
from pathlib import Path
import tempfile
import unittest

from executable_ports import compile_tree
from protocol import Error, configuration, describe, leaf, plan


def tree(values):
    return {
        key: tree(value) if isinstance(value, dict) else leaf(value, "[Anything]", "")
        for key, value in values.items()
    }


class HostConfigurationTest(unittest.TestCase):
    def test_scientific_computing_profile(self):
        source = Path(__file__).resolve().parents[3] / "public/manual/examples/flow.source.json"
        config = configuration(compile_tree(json.loads(source.read_text(encoding="utf-8"))))
        local = config.targets["orchestrator::flow_local"]
        cluster = config.targets["orchestrator::flow_cluster"]
        self.assertFalse(local.ssh)
        self.assertEqual(local.argv, cluster.argv)
        self.assertEqual(cluster.ssh["host"], "login.a.example.org")
        self.assertEqual((cluster.scheduler, cluster.launcher), ("slurm", "srun"))
        self.assertEqual((cluster.mpi_enabled, cluster.mpi_processes), ("true", "8"))
        self.assertEqual(cluster.slurm["nodes"], "2")
        self.assertEqual(Path(cluster.run_directory).relative_to(cluster.visualizer_root), Path("runs"))
        self.assertEqual(cluster.visualizer_url.rstrip("/"), "https://viz.a.example.org")

    def test_docker_lab_profile(self):
        guide = Path(__file__).resolve().parents[3] / "docs" / "run-coral-docker.md"
        source = guide.read_text(encoding="utf-8").split("```json\n")[1].split("\n```")[0]
        config = configuration(compile_tree(json.loads(source)))
        target, = config.targets.values()
        self.assertEqual(target.scheduler, "slurm")
        self.assertEqual(target.ssh["port"], "2222")

    def test_programs_share_named_profiles_and_explicit_locations(self):
        settings = {
            "General": {"runs_directory": "/tmp/records"},
            "Hosts": {
                "alpha": {
                    "connection": "SSH", "root": "/scratch", "address": "alpha",
                    "display_name": "Alpha cluster",
                    "directories": {"workdir": "/scratch/work",
                    "rundir": "/scratch/runs",
                    "workflowdir": "/scratch/workflows"},

                    "mpi": {"launcher": "/opt/mpi/bin/mpirun"},
                    "slurm_profiles": {"batch": {"nodes": "4", "partition": "batch", "time_limit": "01:00:00"}},
                },
                "beta": {"connection": "Local", "root": "/tmp"},
            },
            "workflow_locations": {
                "archive": {"target": "alpha", "label": "Alpha archive", "writable": "true"},
                "examples": {"target": "alpha", "directory": "/scratch/examples"},
            },
            "Executables": {
                "Program": {
                    "kind": "General executable", "slurm_profile": "batch", "target": "alpha", "node_id": "program", "binary": "/bin/true",
                    "mpi_enabled": "true", "mpi_processes": "2",
                },
                "Plugin": {
                    "kind": "General executable", "target": "alpha", "node_id": "plugin", "binary": "/bin/true",
                    "slurm_profile": "batch",
                },
            },
        }
        config = configuration(tree(settings))
        program, plugin = config.targets.values()
        self.assertEqual(program.launcher, plugin.launcher)
        self.assertEqual(program.launcher, "/opt/mpi/bin/mpirun")
        self.assertEqual((program.scheduler, plugin.scheduler), ("slurm", "slurm"))
        self.assertEqual((program.mpi_mode, plugin.mpi_mode), ("backend", "backend"))
        self.assertEqual(set(config.workflow_locations), {"archive", "examples"})
        archive = config.workflow_locations["archive"]
        self.assertEqual(archive.directory, "/scratch/workflows")
        self.assertTrue(archive.writable)
        self.assertEqual(archive.target.ssh, program.ssh)
        self.assertEqual(config.workflow_locations["examples"].directory, "/scratch/examples")

        registry = describe(config, {name: {} for name in config.targets})
        self.assertEqual(registry["orchestrator::program"]["palette_subsection"], "Alpha cluster")
        self.assertEqual(registry["std::string"]["display_name"], "string")
        self.assertNotIn("slurm", registry["orchestrator::program"]["configuration"])
        graph = {"workflow": {"nodes": {
            "0": {"type": "orchestrator::program"},
            "1": {"type": "orchestrator::program", "configuration": tree({
                "mpi_enabled": "false",
            })},
        }, "edges": {}}}
        _, stages, *_ = plan(graph, config, registry, None)
        self.assertEqual(stages["0"].resources, (True, 2, 2, "batch", "01:00:00"))
        self.assertEqual(stages["1"].resources, (False, 2, 1, "batch", "01:00:00"))
        graph["workflow"]["nodes"]["1"]["configuration"]["slurm"] = tree({"partition": "old"})
        with self.assertRaisesRegex(Error, "unknown node configuration"):
            plan(graph, config, registry, None)

        settings["Executables"]["Program"]["scheduler"] = "none"
        with self.assertRaisesRegex(Error, "Executables / Program / scheduler: This entry is not allowed"):
            configuration(tree(settings))
        del settings["Executables"]["Program"]["scheduler"]
        settings["Hosts"]["alpha"]["workflow_locations"] = {}
        with self.assertRaisesRegex(Error, "workflow_locations: This entry is not allowed"):
            configuration(tree(settings))

    def test_rename_patterns_match_the_section_names_accepted_on_save(self):
        settings = {
            "General": {"runs_directory": "/tmp/records"},
            "Hosts": {"a" * 64: {"connection": "Local", "root": "/tmp"}},
            "Executables": {},
            "Default node settings": {"Parameters": {}},
        }
        config = configuration(tree(settings))
        rules = describe(config, {})["__backend"]["configuration_section_renames"]
        patterns = {rule["path"][-1]: rule["key_pattern"] for rule in rules}
        self.assertIn(["Default node settings", "Parameters", "*", "target"], rules[0]["references"])
        self.assertEqual(rules[-1]["path"], ["Default node settings", "Parameters"])
        self.assertRegex("a" * 64, patterns["Hosts"])
        self.assertNotRegex("a" * 65, patterns["Hosts"])
        for section in ("Executables", "Parameters"):
            self.assertRegex("a" * 65, patterns[section])
        settings["Hosts"]["a" * 65] = settings["Hosts"].pop("a" * 64)
        with self.assertRaisesRegex(Error, "Hosts / a{65}: .*At most 64 characters"):
            configuration(tree(settings))

    def test_host_references_survive_section_renames(self):
        root = Path(tempfile.mkdtemp())
        self.addCleanup(root.rmdir)
        settings = {
            "General": {"runs_directory": str(root / "records")},
            "Hosts": {"alpha": {
                "connection": "SSH", "root": "/scratch", "address": "top",
                "ssh": {"user": "runner"},
                "directories": {"workdir": "/scratch/inputs",
                "rundir": "/scratch/runs",
                "workflowdir": "/home/runner/workflows"},
            }},
            "workflow_locations": {"archive": {"target": "alpha", "writable": "true"}},
            "Executables": {"temporary_name": {
                "kind": "General executable", "target": "alpha", "node_id": "portable", "binary": "/bin/true",
            }},
        }

        def resolve(settings):
            config = configuration(tree(settings))
            target = config.targets["orchestrator::portable"]
            self.assertEqual(target.ssh["host"], "top")
            self.assertEqual(target.run_root, "/scratch/runs")
            self.assertEqual(target.directory, "/scratch/inputs")
            self.assertEqual(target.workflow_directory, "/home/runner/workflows")
            self.assertEqual(target.name, "portable")
            location = config.workflow_locations["archive"]
            self.assertTrue(location.writable)
            self.assertEqual(location.target.ssh, target.ssh)
            self.assertIn(["Executables", "*", "target"],
                          describe(config, {"orchestrator::portable": {}})["__backend"]
                          ["configuration_section_renames"][0]["references"])
            return config

        resolve(settings)
        settings["Hosts"]["renamed"] = settings["Hosts"].pop("alpha")
        with self.assertRaisesRegex(Error, "Executables / temporary_name / target: Choose a configured execution environment"):
            configuration(tree(settings))
        settings["Executables"]["permanent_name"] = settings["Executables"].pop("temporary_name")
        settings["Executables"]["permanent_name"]["target"] = "renamed"
        settings["workflow_locations"]["archive"]["target"] = "renamed"
        resolve(settings)

    def test_local_rundir_cannot_overlap_orchestration_records(self):
        settings = {"General": {"runs_directory": "/tmp/records"}, "Hosts": {"local": {
            "connection": "Local", "root": "/tmp", "directories": {"rundir": "/tmp/records"},
        }}, "Executables": {}}
        with self.assertRaisesRegex(Error, "distinct from runs_directory"):
            configuration(tree(settings))
