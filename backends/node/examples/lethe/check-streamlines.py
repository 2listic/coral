"""Check the curves exported from the Lethe cavity tutorial preset."""

import argparse
import math
from pathlib import Path

import vtk


def read(reader, path):
    if not path.is_file():
        raise FileNotFoundError(path)
    reader.SetFileName(str(path))
    reader.Update()
    return reader.GetOutput()


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("source", type=Path)
parser.add_argument("curves", type=Path)
args = parser.parse_args()
mesh = read(vtk.vtkXMLUnstructuredGridReader(), args.source)
velocity = mesh.GetPointData().GetArray("velocity")
if mesh.GetNumberOfCells() != 256 or not velocity or velocity.GetNumberOfComponents() != 3:
    raise ValueError("Expected the supplied Lethe cavity with point velocity")

curves = read(vtk.vtkXMLPolyDataReader(), args.curves)
seeds = curves.GetCellData().GetArray("SeedIds")
time = curves.GetPointData().GetArray("IntegrationTime")
if not seeds or not time or curves.GetNumberOfLines() != 36:
    raise ValueError("Expected two streamlines per seed with integration times")
traces = set()
for i in range(curves.GetNumberOfCells()):
    cell = curves.GetCell(i)
    seed = int(seeds.GetTuple1(i))
    start = curves.GetPoint(cell.GetPointId(0))
    expected = (0.02 + 0.53 * seed / 17, 0.63, 0)
    if math.dist(start, expected) > 1e-5:
        raise ValueError(f"Trace {i} starts at {start}, expected {expected}")
    end_time = time.GetTuple1(cell.GetPointId(cell.GetNumberOfPoints() - 1))
    if not math.isfinite(end_time) or end_time == 0:
        raise ValueError(f"Invalid integration time for trace {i}")
    traces.add((seed, end_time > 0))
if traces != {(i, forward) for i in range(18) for forward in (True, False)}:
    raise ValueError("Expected both directions at each of the 18 seed positions")
print("Verified 36 streamlines from 18 seeds in the Lethe cavity.")
