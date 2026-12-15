# Run a Custom Executable Locally (no Docker, no SSH)

This approach uses the **local + executable** execution mode with any deal.II-based program that follows the DealiiX executable contract. Serial and single-host MPI runs are supported; MPI uses `mpirun`.

The contract is simple: when called with a parameters file path that **does not exist**, the binary writes a template with all parameters and exits. When the file **exists**, it reads it and runs the simulation. DealiiX accepts either JSON (`.json`) or deal.II-style text parameters (`.prm`) and translates between the two formats internally.

## Example: deal.II step-70 (Stokes immersed boundary)

The standard deal.II tutorial step-70 works out of the box as an executable backend.

### Get the source

The source files are already in the repo at `examples/executables/step-70/`. No download needed.

### Build

```bash
cd examples/executables/step-70
cmake -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j4
```

### Dimension suffix convention

step-70 (and DealiiX-compatible executables in general) pick up the spatial dimension from a numeric suffix on the parameters file name. For example:

| File name                                 | Dimension      |
| ----------------------------------------- | -------------- |
| `parameters.json` or `parameters.prm`     | default (2D)   |
| `parameters2.json` or `parameters2.prm`   | 2D             |
| `parameters3.json` or `parameters3.prm`   | 3D             |
| `parameters23.json` or `parameters23.prm` | 2D in 3D space |

### Manually verify the executable contract

```bash
cd examples/executables/step-70/build

# Probe: file does not exist -> deal.II writes a template and exits
./step-70 parameters.json
cat parameters.json   # valid JSON with all parameters and their defaults

./step-70 parameters.prm
cat parameters.prm    # valid PRM with the same parameters

# Run: file exists -> reads it and runs the simulation
./step-70 parameters.json
```

### Configure the app

In **Frontend Settings**, select the Python workflow service command and an absolute backend profile path. Start with the [example profile](../tools/orchestrator/examples/backend.config.json). Open **Backend Settings** to edit the installation. Saving writes the selected profile and refreshes the registry.

Declare a local executable target with the built binary, working directory and parameter template. After discovery, place it on the canvas and open its gear. For a smoke test set **Number of time steps** to 1, validate and submit. Declare MPI resources in the profile when required.
