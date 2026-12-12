"""Check the mesh, point data and relocated ParaView state."""
import argparse
from math import isclose
from pathlib import Path

from paraview.simple import GetRenderViews, GetSources, LoadState

from populate_field import read_grid


def require(condition, message):
    if not condition:
        raise ValueError(message)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="Directory holding mesh.vtk, field.vtk and scene.pvsm")
    bundle = parser.parse_args().directory.resolve()
    mesh = read_grid(bundle / "mesh.vtk")
    field = read_grid(bundle / "field.vtk")
    require(mesh.GetNumberOfPoints() == field.GetNumberOfPoints(), "Point count changed")
    require(mesh.GetNumberOfCells() == field.GetNumberOfCells(), "Cell count changed")
    values = field.GetPointData().GetArray("sample")
    require(values is not None, "Missing sample point data")
    for index in range(mesh.GetNumberOfPoints()):
        point = mesh.GetPoint(index)
        require(point == field.GetPoint(index), f"Point {index} changed")
        require(isclose(values.GetValue(index), point[0] + 2 * point[1]),
                f"Unexpected sample value at point {index}")
    for index in range(mesh.GetNumberOfCells()):
        original = mesh.GetCell(index)
        current = field.GetCell(index)
        expected_ids = tuple(original.GetPointId(i) for i in range(original.GetNumberOfPoints()))
        ids = tuple(current.GetPointId(i) for i in range(current.GetNumberOfPoints()))
        require(original.GetCellType() == current.GetCellType() and expected_ids == ids,
                f"Connectivity changed at cell {index}")

    LoadState(str(bundle / "scene.pvsm"), data_directory=str(bundle), restrict_to_data_directory=True)
    source, = GetSources().values()
    view, = GetRenderViews()
    source.UpdatePipeline()
    require([Path(name).resolve() for name in source.FileNames] == [bundle / "field.vtk"],
            "State opened a dataset outside the relocated bundle")
    require(source.GetDataInformation().GetNumberOfPoints() == field.GetNumberOfPoints(),
            "State did not load the complete dataset")
    require(any(list(representation.ColorArrayName) == ["POINTS", "sample"]
                for representation in view.Representations if hasattr(representation, "ColorArrayName")),
            "State did not restore coloring by sample")
    print(f"Verified {mesh.GetNumberOfPoints()} points and {mesh.GetNumberOfCells()} cells, sample values and relocated scene")


if __name__ == "__main__":
    main()
