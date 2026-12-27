"""Verify the Warp by Vector recording against the final 4C frame."""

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
    mesh = reader.GetOutput()
    if mesh.GetNumberOfPoints() != 2952 or mesh.GetNumberOfCells() != 369:
        raise ValueError(f"Unexpected 4C mesh in {path}")
    return mesh


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("source", type=Path)
parser.add_argument("warped", type=Path)
args = parser.parse_args()
source = grid(args.source)
warped = grid(args.warped)
field = source.GetPointData().GetArray("displacement")
if not field or field.GetNumberOfComponents() != 3:
    raise ValueError("Expected the 4C displacement point vectors")
if not math.isclose(field.GetRange(-1)[1], 0.08544713, abs_tol=1e-7):
    raise ValueError("Use the last frame at pressure -40")
for i in range(source.GetNumberOfPoints()):
    expected = [x + 10 * u for x, u in zip(source.GetPoint(i), field.GetTuple3(i))]
    if not math.dist(expected, warped.GetPoint(i)) < 1e-6:
        raise ValueError(f"Point {i} does not match the displacement at scale 10")
print("Verified all 4C point coordinates at scale 10")
