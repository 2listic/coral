"""Add the deterministic point field sample = x + 2y to a legacy VTK grid."""
import argparse
from pathlib import Path

from vtkmodules.vtkCommonCore import vtkDoubleArray
from vtkmodules.vtkIOLegacy import vtkUnstructuredGridReader, vtkUnstructuredGridWriter
from vtkmodules.vtkIOXML import vtkXMLUnstructuredGridWriter


def read_grid(filename):
    reader = vtkUnstructuredGridReader()
    reader.SetFileName(str(filename))
    reader.ReadAllScalarsOn()
    reader.Update()
    grid = reader.GetOutput()
    if reader.GetErrorCode() or grid.GetNumberOfCells() == 0:
        raise ValueError(f"{filename}: expected a nonempty legacy VTK unstructured grid")
    return grid


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mesh")
    parser.add_argument("output")
    args = parser.parse_args()
    grid = read_grid(args.mesh)
    field = vtkDoubleArray()
    field.SetName("sample")
    for index in range(grid.GetNumberOfPoints()):
        x, y, _ = grid.GetPoint(index)
        field.InsertNextValue(x + 2 * y)
    grid.GetPointData().SetScalars(field)
    writer = (
        vtkXMLUnstructuredGridWriter()
        if Path(args.output).suffix.lower() == ".vtu"
        else vtkUnstructuredGridWriter()
    )
    writer.SetInputData(grid)
    writer.SetFileName(args.output)
    if not writer.Write() or writer.GetErrorCode():
        raise OSError(f"{args.output}: VTK writer failed")


if __name__ == "__main__":
    main()
