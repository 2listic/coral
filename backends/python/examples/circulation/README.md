# MOX to MetricFlowX

This command-line exercise uses the orchestrator adapter’s native input format with positional edges. Run it from the checkout with the prepared data and solver binaries. The generated graph is specific to the CLI.

The exported MOX CSV is the source node. **Filter MOX QAV** selects `time`
and signed `QAV`, converts mL/s to m³/s, and binds its output to the solver
inlet. **CirculationParameters** edits the solver settings and generates the PRM
file passed to MetricFlowX. The input
mesh, filtering script and terminal CSV are declared file nodes.

The ADAN56 smoke uses the normal-pressure source, the prepared ADAN56 mesh
and parameters from the integration example, zero refinements, and a 2 ms
solve. This exercises the file handoff and numerical startup. The upstream
8 s validation is tracked separately. [MOX inputs and model preparation](https://github.com/dealii-X/dealii-X/issues/42) · [ADAN56 validation](https://github.com/dealii-X/dealii-X/issues/33)

Use Node.js 22 and activate the Python environment for the preparation script. Run from the Coral checkout.

```sh
example=backends/python/examples/circulation
workspace=$(mktemp -d)
mkdir "$workspace/inputs"
ln -s /path/to/electromechanics.csv "$workspace/inputs/electromechanics.csv"
ln -s /path/to/prepared/adan56/network/network.vtk "$workspace/inputs/adan56.vtk"
ln -s "$PWD/$example/filter_mox.py" "$workspace/inputs/filter_mox.py"
python "$example/prepare.py" --output "$workspace" --workspace "$workspace" \
  --python "$(command -v python)" --blood-flow /path/to/blood_flow \
  --parameters /path/to/prepared/adan56/parameters.prm
backends/node/bin/coral-backend --configuration "$workspace/backend.config.json" \
  validate "$workspace/network.json"
backends/node/bin/coral-backend --configuration "$workspace/backend.config.json" \
  run "$workspace/network.json"
```

For Slurm, put the same named inputs in the remote workspace and pass
`--host top`, the remote paths for `--workspace`, `--python` and `--blood-flow`,
and optionally `--partition`. `--output` and `--parameters` are local paths.
Use paths shared by the submission server and compute nodes. Add
`--full-adan56 --ranks 8 --mpi-launcher /remote/path/to/mpirun` to keep the
prepared case's full 8 s and run it with eight ranks.
If a runtime needs a library search path or thread limits, put them in the
executable's `environment` section under `configuration.Executables` in
`backend.config.json`. Execution environments live under `configuration.Hosts`. For Slurm,
the generator creates a named `batch` profile in `slurm_profiles` and
selects it through each compute program’s `slurm_profile`. For the pinned
calibration build, use the compute-visible directory containing
`libmetric_flow_x.so` and set `DEAL_II_NUM_THREADS`, `OMP_NUM_THREADS` and
`OPENBLAS_NUM_THREADS` to `1`.
Use the matching profile for the generated network. Inspect run records, logs and
output paths with the returned run ID. For an example saved in canonical v1,
see [Mesh, field and ParaView scene](../mesh_scene/README.md).

## CORAL–ImmersX pressure transfer

For the reduced ADAN56 case, add
`--pressure-smoke /path/to/coral-cpp /path/to/libcoral_backend_immersx_2.so /path/to/immersx/coral/examples/poisson_2d.json`
to the generator. Use a coral-cpp executable with v1 `exchange` built against the same installation
as the ImmersX plugin. Put `pressure_to_poisson.py` under `inputs/` in the
execution workspace. The generator reads the graph locally.

MetricFlowX publishes its terminal CSV. The next stage samples the last
pressure at boundary 31 and writes a Poisson parameter file. The embedded
CORAL graph reads that file in the same run and writes
`output/boundary_pressure_0.vtu`. The dimensionless constant solution
`pressure_Pa / 10000` makes this a numerical transfer test.
Save the CLI run's JSON response and run
`python verify_pressure.py /path/to/run.json` with a Python interpreter that
has VTK. It checks both handoff digests and every solution value.

### Mock life-X heart source

Pass `--lifex-example-directory "$PWD/$example"` to `prepare.py` to generate
the MOX input file in the workflow. For a remote profile, copy `lifex_heart.py`
and `lifex_heart.parameters.json` to the directory on the target passed to this
option. The target needs `curl` and access to the
[dealii-X assets release](https://github.com/dealii-X/dealii-X/releases/tag/assets).

The mock downloads one published history and verifies its SHA-256 checksum.
Use **Configure** on **HeartParameters** and choose `normal pressure` or `hypertension`.
The latter uses the severe systemic hypertension history. To drive this from
the canvas, expose `parameters / condition` as an input, add a **Selection**
node with `["normal pressure", "hypertension"]` as its choices, and connect its
**Selected value** output to the exposed input.
