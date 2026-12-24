"""Check a mesh and point field from a run or a relocated ParaView scene."""
import argparse
from math import isclose
from pathlib import Path

from populate_field import read_grid


def require(condition, message):
    if not condition:
        raise ValueError(message)


def check_field(mesh, field):
    require(mesh.GetNumberOfPoints() == field.GetNumberOfPoints(), "Point count changed")
    require(mesh.GetNumberOfCells() == field.GetNumberOfCells(), "Cell count changed")
    values = field.GetPointData().GetArray("sample")
    require(values is not None, "Missing sample point data")
    require(values.GetNumberOfTuples() == mesh.GetNumberOfPoints(), "Incomplete sample point data")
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

    print(f"Verified {mesh.GetNumberOfPoints()} points, {mesh.GetNumberOfCells()} cells and sample values")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="Run directory or relocated scene bundle")
    parser.add_argument("--vtu", action="store_true", help="Check the two-stage workflow without ParaView")
    args = parser.parse_args()
    bundle = args.directory.resolve()
    if args.vtu:
        from vtkmodules.vtkIOXML import vtkXMLUnstructuredGridReader

        reader = vtkXMLUnstructuredGridReader()
        reader.SetFileName(str(bundle / "2" / "field.vtu"))
        reader.Update()
        require(not reader.GetErrorCode(), "Cannot read field.vtu")
        check_field(read_grid(bundle / "0" / "mesh.vtk"), reader.GetOutput())
        return

    from paraview.simple import GetRenderViews, GetSources, LoadState

    mesh = read_grid(bundle / "mesh.vtk")
    field = read_grid(bundle / "field.vtk")
    check_field(mesh, field)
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
    print("Verified relocated scene and coloring")


if __name__ == "__main__":
    main()
