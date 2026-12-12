"""Verify the same-run ADAN56 to CORAL-ImmersX pressure transfer and field."""
import argparse
import json
from math import isclose
from pathlib import Path

from vtkmodules.vtkIOXML import vtkXMLUnstructuredGridReader

from pressure_to_poisson import last_pressure


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path, help="JSON returned by the orchestrator run command")
    run = json.loads(parser.parse_args().run.read_text())
    if run["state"] != "succeeded":
        raise ValueError("The workflow did not succeed")
    output_nodes = {
        filename: node
        for node in run["nodes"].values()
        for filename in node.get("declared_outputs", {})
    }
    trace, params, result = "output/terminals.csv", "boundary_pressure.prm", "output/boundary_pressure_0.vtu"
    for filename, downstream in ((trace, params), (params, result)):
        if output_nodes[filename]["output_hashes"][filename] != output_nodes[downstream]["input_hashes"][filename]:
            raise ValueError(f"The consumer of {filename} used a different input")
    time, pressure = last_pressure(Path(output_nodes[trace]["declared_outputs"][trace]), 31)
    expected = pressure / 10000.0
    reader = vtkXMLUnstructuredGridReader()
    reader.SetFileName(output_nodes[result]["declared_outputs"][result])
    reader.Update()
    field = reader.GetOutput().GetPointData().GetArray("solution")
    if field is None or not field.GetNumberOfTuples() or not all(
        isclose(field.GetValue(index), expected, rel_tol=1e-6, abs_tol=1e-12)
        for index in range(field.GetNumberOfTuples())
    ):
        raise ValueError("The ImmersX field does not match the sampled terminal pressure")
    print(f"Verified the pressure transfer at {time:g} s and {field.GetNumberOfTuples()} solution values")


if __name__ == "__main__":
    main()
