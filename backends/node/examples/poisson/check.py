"""Check the VTU written by the introductory workflow or either interactive lab."""

import argparse
import math
from pathlib import Path

import vtk


def grid(path):
    if not path.is_file():
        raise FileNotFoundError(path)
    reader = vtk.vtkXMLUnstructuredGridReader()
    reader.SetFileName(str(path))
    reader.Update()
    return reader.GetOutput()


def check_points(mesh, field, expected):
    array = mesh.GetPointData().GetArray(field)
    if not array or array.GetNumberOfComponents() != 1:
        raise ValueError(f"Expected scalar point field {field}")
    for i in range(mesh.GetNumberOfPoints()):
        xyz = mesh.GetPoint(i)
        if not math.isclose(array.GetValue(i), expected(*xyz), abs_tol=1e-6):
            raise ValueError(f"Unexpected {field} at {xyz}")


def check_source(mesh, dim):
    ids = mesh.GetCellData().GetArray("BoundaryID")
    if mesh.GetNumberOfPoints() != 5**dim or not ids:
        raise ValueError("Check the refinement and the BoundaryID cell array")
    tagged = 0
    for i in range(mesh.GetNumberOfCells()):
        cell = mesh.GetCell(i)
        on_left = all(
            abs(mesh.GetPoint(cell.GetPointId(j))[0]) < 1e-8
            for j in range(cell.GetNumberOfPoints())
        )
        if ids.GetValue(i) == 7:
            if cell.GetCellDimension() != dim - 1 or not on_left:
                raise ValueError("Tag only the boundary at x = 0")
            tagged += 1
    if tagged != 4 ** (dim - 1):
        raise ValueError(f"Found {tagged} cells tagged 7, expected {4 ** (dim - 1)}")
    check_points(mesh, "rhs", lambda x, y, z: 1 + x)


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("result", type=Path, nargs="?", help="Solution VTU")
parser.add_argument(
    "--source", type=Path, help="Edited source.vtu for the interactive labs"
)
args = parser.parse_args()
if not args.result:
    if not args.source:
        parser.error("Provide a solution VTU or --source")
    source = grid(args.source)
    dim = source.GetCell(0).GetCellDimension() if source.GetNumberOfCells() else 0
    if dim not in (2, 3):
        raise ValueError("Expected a square or cube mesh")
    check_source(source, dim)
    print(f"Verified the {dim}D mesh, BoundaryID and rhs")
    raise SystemExit(0)

solution = grid(args.result)
if not solution.GetNumberOfCells():
    raise ValueError("Empty solution")
dim = solution.GetCell(0).GetCellDimension()
if dim not in (2, 3) or solution.GetNumberOfCells() != 4**dim:
    raise ValueError("Use the tutorial mesh with two global refinements")
if args.source:
    check_source(grid(args.source), dim)
    # The static term enters the residual with a plus sign.
    check_points(solution, "u", lambda x, y, z: x**2 / 2 + x**3 / 6 - 1.5 * x)
else:
    field = solution.GetPointData().GetArray("solution")
    if (
        dim != 2
        or not field
        or not math.isclose(field.GetRange()[1], 0.07767857, abs_tol=1e-6)
    ):
        raise ValueError("Check the source, Dirichlet IDs and mesh")
print(f"Verified the {dim}D solution on {solution.GetNumberOfCells()} cells")
